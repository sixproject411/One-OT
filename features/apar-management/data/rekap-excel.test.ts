import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import { fileURLToPath } from "node:url"
import { Timestamp } from "firebase/firestore"

import { buildAparRecapSheets, buildAparRecapWorkbook, mapRecapRowToColumns } from "@/features/apar-management/data/rekap-excel"
import type { AparAsset, AparEvent } from "@/features/apar-management/model/types"
import type { Worksheet } from "exceljs"

const timestamp = (value: string) => Timestamp.fromDate(new Date(value))

function mergedBorderStyles(sheet: Worksheet, range: string): { top?: string; right?: string; bottom?: string; left?: string } {
  const [startAddress, endAddress] = range.split(":") as [string, string]
  const start = sheet.getCell(startAddress)
  const end = sheet.getCell(endAddress)
  const styles: { top?: string; right?: string; bottom?: string; left?: string } = {}
  for (let column = start.col; column <= end.col; column += 1) {
    styles.top ||= sheet.getCell(start.row, column).border.top?.style
    styles.bottom ||= sheet.getCell(end.row, column).border.bottom?.style
  }
  for (let row = start.row; row <= end.row; row += 1) {
    styles.left ||= sheet.getCell(row, start.col).border.left?.style
    styles.right ||= sheet.getCell(row, end.col).border.right?.style
  }
  return styles
}

const asset = (overrides: Partial<AparAsset> = {}): AparAsset => ({
  serialNumber: "WFPDN-CO-001",
  locationId: "01.01.01",
  assetStatus: "active",
  type: "CO2",
  capacity: 3.2,
  brand: "Test",
  legacyId: "",
  currentArea: "Produksi",
  currentLocation: "Line 1",
  emptyWeightKg: 12,
  expiryDate: timestamp("2028-01-10"),
  lastActivityAt: null,
  lastInspectionAt: null,
  lastResult: null,
  nextDueAt: null,
  complianceStatus: "unknown",
  openFindingCount: 0,
  notes: "",
  createdAt: timestamp("2026-01-01"),
  createdBy: "tester",
  updatedAt: timestamp("2026-01-01"),
  updatedBy: "tester",
  ...overrides,
})

const inspection = (overrides: Partial<AparEvent> = {}): AparEvent => ({
  id: "inspection-1",
  serialNumber: "WFPDN-CO-001",
  type: "inspection",
  actor: { uid: "tester", name: "Tester", email: "test@example.com" },
  area: "Produksi",
  location: "Line 1",
  locationId: "01.01.01",
  checklist: { cylinder: "OK", lever: "OK", hose: "OK", safetyLock: "OK", nozzle: "OK" },
  result: "OK",
  categories: [],
  grossWeightKg: 15,
  pressurePsi: 124,
  createdAt: timestamp("2026-08-20"),
  ...overrides,
})

const report = (overrides: Partial<AparEvent> = {}): AparEvent => ({
  id: "report-1",
  serialNumber: "WFPDN-CO-001",
  type: "report",
  actor: { uid: "tester", name: "Tester", email: "test@example.com" },
  area: "Produksi",
  location: "Line 1",
  locationId: "01.01.01",
  categories: ["cylinder"],
  description: "Tabung penyok",
  temporaryAction: "",
  createdAt: timestamp("2026-08-22"),
  ...overrides,
})

test("builds sheets for supplied active areas with latest inspection inside selected month", () => {
  const sheets = buildAparRecapSheets(
    [asset({ currentArea: "line 09 dan 18" }), asset({ serialNumber: "WFPDN-PW-002", locationId: "02.01.01", currentArea: "QC", type: "Powder" })],
    [
      inspection({ id: "older", createdAt: timestamp("2026-08-10"), pressurePsi: 100 }),
      inspection({ id: "latest", createdAt: timestamp("2026-08-20"), pressurePsi: 124 }),
      inspection({ id: "outside", createdAt: timestamp("2026-09-01"), pressurePsi: 200 }),
      inspection({ id: "powder", serialNumber: "WFPDN-PW-002", locationId: "02.01.01", createdAt: timestamp("2026-08-20") }),
    ],
    "2026-08",
    ["line 09 dan 18", "QC"]
  )

  assert.deepEqual(sheets.map((sheet) => sheet.area), ["line 09 dan 18", "QC"])
  assert.equal(sheets[0].rows[0].pressureRed, 124)
  assert.deepEqual(sheets[0].rows[0].checklistMarks, ["V", "V", "V", "V", "V"])
  assert.equal(sheets[1].rows[0].pressureRed, "")
  assert.equal(sheets[1].rows[0].pressureGreen, "V")
})

test("leaves inspection columns blank when asset lacks selected-month inspection", () => {
  const sheets = buildAparRecapSheets(
    [asset()],
    [inspection({ createdAt: timestamp("2026-07-31"), checklist: { cylinder: "N.OK", lever: "OK", hose: "OK", safetyLock: "OK", nozzle: "OK" } })],
    "2026-08",
    ["Produksi"]
  )

  assert.equal(sheets[0].rows[0].pressureRed, "")
  assert.deepEqual(sheets[0].rows[0].checklistMarks, ["", "", "", "", ""])
})

test("joins N.OK inspection and latest report descriptions into HRGA note", () => {
  const sheets = buildAparRecapSheets(
    [asset()],
    [
      inspection({ result: "N.OK", description: "Jarum merah", checklist: { cylinder: "N.OK", lever: "OK", hose: "OK", safetyLock: "OK", nozzle: "OK" } }),
      report({ description: "Tabung penyok" }),
      report({ id: "report-2", description: "Laporan terbaru", createdAt: timestamp("2026-08-25") }),
    ],
    "2026-08",
    ["Produksi"]
  )

  assert.equal(sheets[0].rows[0].hrgaNote, "Jarum merah, Laporan terbaru")
})

test("leaves HRGA note blank when inspection is OK and no report exists", () => {
  const sheets = buildAparRecapSheets([asset()], [inspection({ result: "OK", description: "" })], "2026-08", ["Produksi"])

  assert.equal(sheets[0].rows[0].hrgaNote, "")
})

test("marks only failed checklist item blank", () => {
  const sheets = buildAparRecapSheets(
    [asset()],
    [inspection({ checklist: { cylinder: "OK", lever: "N.OK", hose: "OK", safetyLock: "OK", nozzle: "OK" } })],
    "2026-08",
    ["Produksi"]
  )

  assert.deepEqual(sheets[0].rows[0].checklistMarks, ["V", "", "V", "V", "V"])
})

test("leaves powder green blank when inspection result is N.OK", () => {
  const sheets = buildAparRecapSheets(
    [asset({ serialNumber: "WFPDN-PW-002", locationId: "02.01.01", currentArea: "QC", type: "Powder" })],
    [inspection({ serialNumber: "WFPDN-PW-002", locationId: "02.01.01", result: "N.OK", checklist: { cylinder: "N.OK", lever: "OK", hose: "OK", safetyLock: "OK", nozzle: "OK" } })],
    "2026-08",
    ["QC"]
  )

  assert.equal(sheets[0].rows[0].pressureGreen, "")
})

test("joins inspections by serial and renders locationId in Kode APAR column", () => {
  const sheets = buildAparRecapSheets(
    [
      asset({ serialNumber: "WFPDN-CO-001", locationId: "01.01.01", currentArea: "Produksi", currentLocation: "Line 1" }),
      asset({ serialNumber: "WFPDN-CO-002", locationId: "01.01.02", currentArea: "Produksi", currentLocation: "Line 2" }),
    ],
    [
      inspection({ id: "relocated", serialNumber: "WFPDN-CO-002", locationId: "01.01.01", pressurePsi: 150, createdAt: timestamp("2026-08-20") }),
    ],
    "2026-08",
    ["Produksi"]
  )

  assert.equal(sheets[0].rows[0].serialNumber, "WFPDN-CO-001")
  assert.equal(sheets[0].rows[0].locationId, "01.01.01")
  assert.equal(sheets[0].rows[0].pressureRed, "")
  assert.equal(sheets[0].rows[1].serialNumber, "WFPDN-CO-002")
  assert.equal(sheets[0].rows[1].locationId, "01.01.02")
  assert.equal(sheets[0].rows[1].pressureRed, 150)
  const columns = mapRecapRowToColumns(sheets[0].rows[1])
  assert.equal(columns[4], "01.01.02")
})

test("maps recap rows to template columns by name", () => {
  const sheets = buildAparRecapSheets([asset({ type: "Powder" })], [inspection()], "2026-08", ["Produksi"])
  const columns = mapRecapRowToColumns(sheets[0].rows[0])

  assert.equal(columns[4], "01.01.01")
  assert.equal(columns[5], "Line 1")
  assert.equal(columns[6], "Powder")
  assert.equal(columns[8], 3.2)
  assert.equal(columns[9], "")
  assert.equal(columns[10], "V")
  assert.deepEqual([columns[11], columns[12], columns[13], columns[14], columns[15]], ["V", "V", "V", "V", "V"])
  assert.equal(columns[16]?.toString(), timestamp("2028-01-10").toDate().toString())
})

test("wraps long HRGA note and grows row height", async () => {
  const template = await readFile(fileURLToPath(new URL("../public/apar-recap-template.xlsx", import.meta.url)))
  const longDescription = "Jarum penunjuk tekanan sudah masuk zona merah dan perlu segera diganti tabungnya"
  const workbook = await buildAparRecapWorkbook(
    [asset({ currentArea: "QC" })],
    [inspection({ result: "N.OK", description: longDescription, checklist: { cylinder: "N.OK", lever: "OK", hose: "OK", safetyLock: "OK", nozzle: "OK" } })],
    "2026-08",
    template,
    ["QC"]
  )

  const sheet = workbook.getWorksheet("QC")
  assert.ok(sheet)
  assert.equal(sheet.getCell("T9").alignment.wrapText, true)
  assert.ok((sheet.getRow(9).height ?? 0) > 15.75)
})

test("leaves refill and remaining formulas blank when expiry is missing", async () => {
  const template = await readFile(fileURLToPath(new URL("../public/apar-recap-template.xlsx", import.meta.url)))
  const workbook = await buildAparRecapWorkbook(
    [asset({ serialNumber: "WFPDN-PW-002", locationId: "02.01.01", currentArea: "QC", expiryDate: null })],
    [],
    "2026-08",
    template,
    ["QC"]
  )

  const sheet = workbook.getWorksheet("QC")
  assert.ok(sheet)
  assert.equal(sheet.getCell("R9").value, "")
  assert.equal(sheet.getCell("S9").value, "")
})

test("fills signature block with August signatories", async () => {
  const template = await readFile(fileURLToPath(new URL("../public/apar-recap-template.xlsx", import.meta.url)))
  const workbook = await buildAparRecapWorkbook(
    [asset({ serialNumber: "WFPDN-PW-002", locationId: "02.01.01", currentArea: "QC" })],
    [],
    "2026-08",
    template,
    ["QC"]
  )

  const sheet = workbook.getWorksheet("QC")
  assert.ok(sheet)
  const today = new Date()
  const s6 = sheet.getCell("S6").value
  assert.ok(s6 instanceof Date)
  assert.equal(s6.getFullYear(), today.getFullYear())
  assert.equal(s6.getMonth(), today.getMonth())
  assert.equal(s6.getDate(), today.getDate())
  assert.equal(Number.isInteger(s6.getTime() / 86_400_000), true)
  assert.equal(sheet.getCell("H34").value, "Krisna")
  assert.equal(sheet.getCell("R34").value, "Eko Setiawan")
  assert.equal(sheet.getCell("H36").formula, "R36")
  assert.equal(sheet.getCell("R36").formula, "S6")
})

test("sanitizes illegal and colliding area names for worksheets", async () => {
  const template = await readFile(fileURLToPath(new URL("../public/apar-recap-template.xlsx", import.meta.url)))
  const longArea = "Area Sangat Panjang Sekali Melebihi Tiga Puluh Satu Karakter"
  const workbook = await buildAparRecapWorkbook(
    [
      asset({ serialNumber: "WFPDN-CO-001", locationId: "01.01.01", currentArea: "A/B:C*D?E[F]G", currentLocation: "L1" }),
      asset({ serialNumber: "WFPDN-CO-002", locationId: "01.01.02", currentArea: longArea, currentLocation: "L2" }),
      asset({ serialNumber: "WFPDN-CO-003", locationId: "01.01.03", currentArea: "area luar", currentLocation: "L3" }),
      asset({ serialNumber: "WFPDN-CO-004", locationId: "01.01.04", currentArea: "Area Luar", currentLocation: "L4" }),
    ],
    [],
    "2026-08",
    template,
    ["A/B:C*D?E[F]G", longArea, "area luar", "Area Luar"]
  )

  const names = workbook.worksheets.map((sheet) => sheet.name)
  assert.ok(names.includes("A-B-C-D-E-F-G"))
  assert.ok(names.some((name) => name.length <= 31 && name.startsWith("Area Sangat Panjang")))
  assert.equal(new Set(names).size, names.length)
  assert.equal(names.filter((name) => name.toLowerCase() === "area luar").length, 1)
})

test("builds template-styled area sheets and nomor apar sheet", async () => {
  const template = await readFile(fileURLToPath(new URL("../public/apar-recap-template.xlsx", import.meta.url)))
  const workbook = await buildAparRecapWorkbook(
    [
      asset({ serialNumber: "WFPDN-CO-002", locationId: "01.01.02", currentLocation: "Line 2" }),
      asset({ serialNumber: "WFPDN-PW-003", locationId: "02.01.01", currentArea: "QC", currentLocation: "Lab QC" }),
    ],
    [inspection({ serialNumber: "WFPDN-CO-002", locationId: "01.01.02" })],
    "2026-08",
    template,
    ["Produksi", "QC", "Teknik", "PPIC", "Logistik"]
  )

  assert.deepEqual(workbook.worksheets.map((sheet) => sheet.name), ["Produksi", "QC", "Teknik", "PPIC", "Logistik", "nomor apar"])
  const produksi = workbook.getWorksheet("Produksi")
  const nomorApar = workbook.getWorksheet("nomor apar")
  assert.ok(produksi)
  assert.ok(nomorApar)
  assert.equal(produksi.pageSetup.orientation, "portrait")
  assert.equal(produksi.getCell("D3").font.name, "Times New Roman")
  assert.equal(produksi.getCell("D9").value, "01.01.02")
  assert.equal(produksi.getCell("T6").value, null)
  assert.equal(nomorApar.getCell("A2").value, "WFPDN-CO-002")
  assert.equal(nomorApar.getCell("B2").value, "Line 2")

  const { default: ExcelJS } = await import("exceljs")
  const reloaded = new ExcelJS.Workbook()
  await reloaded.xlsx.load(await workbook.xlsx.writeBuffer())
  const templateWorkbook = new ExcelJS.Workbook()
  await templateWorkbook.xlsx.load(template as never)
  const templateSheet = templateWorkbook.getWorksheet("line 09 dan 18")
  assert.ok(templateSheet)
  assert.deepEqual(reloaded.worksheets.map((sheet) => sheet.name), ["Produksi", "QC", "Teknik", "PPIC", "Logistik", "nomor apar"])
  const reloadedProduksi = reloaded.getWorksheet("Produksi")
  assert.ok(reloadedProduksi)
  assert.equal(reloadedProduksi.model.merges.length, 51)
  assert.ok(reloadedProduksi.model.merges.includes("D3:T4"))
  assert.ok(reloadedProduksi.model.merges.includes("F29:H29"))
  assert.equal(reloadedProduksi.getCell("F29").value, "Dibuat Oleh")
  assert.equal(reloadedProduksi.getCell("D38").value, "Note: TB - Tabung ; T - Tuas ; S - Selang ; KP - Kunci Pengaman ; C - Corong")
  for (const range of templateSheet.model.merges) {
    const actual = reloadedProduksi.getCell(range.split(":")[0])
    const expected = mergedBorderStyles(templateSheet, range)
    assert.equal(actual.border.top?.style, expected.top, `${range} top border`)
    assert.equal(actual.border.right?.style, expected.right, `${range} right border`)
    assert.equal(actual.border.bottom?.style, expected.bottom, `${range} bottom border`)
    assert.equal(actual.border.left?.style, expected.left, `${range} left border`)
  }
   assert.equal(reloadedProduksi.getCell("F9").value, "CO2")
   assert.equal(reloadedProduksi.getCell("P9").value?.toString(), timestamp("2028-01-10").toDate().toString())
   assert.equal(reloadedProduksi.getCell("S9").formula, "P9-$S$6")
   assert.equal(reloadedProduksi.getCell("S12").value, "")
  assert.equal(reloadedProduksi.getCell("F9").border.right?.style, "thin")
  assert.equal(reloadedProduksi.getCell("P9").border.right?.style, "thin")
  for (let rowNumber = 9; rowNumber <= 27; rowNumber += 1) {
    assert.equal(reloadedProduksi.getCell(`F${rowNumber}`).border.right?.style, "thin")
    assert.equal(reloadedProduksi.getCell(`P${rowNumber}`).border.right?.style, "thin")
  }
  for (const sheet of reloaded.worksheets) {
    assert.equal((sheet as unknown as { conditionalFormattings: unknown[] }).conditionalFormattings.length, 0, `${sheet.name} conditional formatting`)
    sheet.eachRow({ includeEmpty: false }, (row) => {
      row.eachCell({ includeEmpty: false }, (cell) => {
        if (cell.value !== null && cell.value !== "") assert.equal(cell.font.color?.argb, "FF000000", `${sheet.name}!${cell.address}`)
        assert.ok(cell.fill.type === "pattern" && cell.fill.pattern === "none", `${sheet.name}!${cell.address} fill`)
      })
    })
  }
})

test("builds area sheets when area names collide with template sheet names", async () => {
  const template = await readFile(fileURLToPath(new URL("../public/apar-recap-template.xlsx", import.meta.url)))
  const workbook = await buildAparRecapWorkbook(
    [asset({ serialNumber: "WFPDN-CO-048", locationId: "06.01.48", currentArea: "area luar", currentLocation: "tangga masuk kantor" })],
    [],
    "2026-08",
    template,
    ["area luar", "ballmill atm"]
  )

  assert.deepEqual(workbook.worksheets.map((sheet) => sheet.name), ["area luar", "ballmill atm", "nomor apar"])
  const areaLuar = workbook.getWorksheet("area luar")
  assert.ok(areaLuar)
  assert.equal(areaLuar.getCell("D9").value, "06.01.48")
  assert.equal(areaLuar.model.merges.length, 51)
})

test("extends nomor apar formatting for areas with more than template rows", async () => {
  const workbook = await buildAparRecapWorkbook(
    Array.from({ length: 27 }, (_, index) => asset({
      serialNumber: `WFPDN-CO-${String(index + 1).padStart(3, "0")}`,
      locationId: `01.01.${String(index + 1).padStart(2, "0")}`,
    })),
    [],
    "2026-08",
    await readFile(fileURLToPath(new URL("../public/apar-recap-template.xlsx", import.meta.url))),
    ["Produksi"]
  )

  const nomorApar = workbook.getWorksheet("nomor apar")
  assert.ok(nomorApar)
  assert.equal(nomorApar.getCell("A28").value, "WFPDN-CO-027")
  assert.equal(nomorApar.getCell("A28").font.name, "Times New Roman")
  assert.equal(nomorApar.getCell("B28").font.name, "Times New Roman")
})
