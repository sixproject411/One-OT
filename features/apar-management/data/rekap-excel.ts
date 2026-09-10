import { APAR_CHECKLIST_KEYS } from "@/features/apar-management/model/constants"
import type { AparAsset, AparEvent } from "@/features/apar-management/model/types"
import type { Workbook, Worksheet } from "exceljs"

const RECAP_TEMPLATE_URL = "/api/apar/recap-template"
const DATA_START_ROW = 9
const LAST_TEMPLATE_DATA_ROW = 27
const TEMPLATE_FOOTER_ROW = 29
const WRITABLE_DATA_COLUMNS = [4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 19, 20]
const RECAP_PREPARED_BY = "Krisna"
const RECAP_CHECKED_BY = "Eko Setiawan"

export type AparRecapRow = {
  serialNumber: string
  locationId: string
  location: string
  type: string
  capacity: number
  expiryDate: Date | null
  pressureRed: number | ""
  pressureGreen: "V" | ""
  checklistMarks: Array<"V" | "">
  hrgaNote: string
}

export type AparRecapSheet = {
  area: string
  rows: AparRecapRow[]
}

function isInMonth(event: AparEvent, monthKey: string): boolean {
  if ((event.type !== "inspection" && event.type !== "report") || !event.createdAt) return false
  const date = event.createdAt.toDate()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}` === monthKey
}

function latestByType(events: AparEvent[], monthKey: string, type: AparEvent["type"]): Map<string, AparEvent> {
  const latest = new Map<string, AparEvent>()
  for (const event of events) {
    if (event.type !== type || !isInMonth(event, monthKey)) continue
    const current = latest.get(event.serialNumber)
    if (!current || event.createdAt.toMillis() > current.createdAt.toMillis()) latest.set(event.serialNumber, event)
  }
  return latest
}

function latestInspections(events: AparEvent[], monthKey: string): Map<string, AparEvent> {
  return latestByType(events, monthKey, "inspection")
}

function latestReports(events: AparEvent[], monthKey: string): Map<string, AparEvent> {
  return latestByType(events, monthKey, "report")
}

function isPowder(asset: AparAsset): boolean {
  return asset.type.toLowerCase().includes("powder")
}

function buildRecapRow(asset: AparAsset, inspection: AparEvent | undefined, report: AparEvent | undefined): AparRecapRow {
  const checklistMarks = APAR_CHECKLIST_KEYS.map((key) => {
    if (!inspection?.checklist) return "" as const
    return inspection.checklist[key] === "OK" ? "V" : ""
  })
  const notes: string[] = []
  if (inspection?.result === "N.OK" && inspection.description?.trim()) notes.push(inspection.description.trim())
  if (report?.description?.trim()) notes.push(report.description.trim())
  return {
    serialNumber: asset.serialNumber,
    locationId: asset.locationId,
    location: asset.currentLocation,
    type: asset.type,
    capacity: asset.capacity,
    expiryDate: asset.expiryDate?.toDate() ?? null,
    pressureRed: inspection && !isPowder(asset) && inspection.pressurePsi != null ? inspection.pressurePsi : "",
    pressureGreen: inspection && isPowder(asset) && inspection.result === "OK" ? "V" : "",
    checklistMarks,
    hrgaNote: notes.join(", "),
  }
}

export function sanitizeWorksheetName(area: string, taken: Set<string>): string {
  const cleaned = area.replace(/[/\\?*[\]:]/g, "-").slice(0, 31).trim() || "Area"
  let name = cleaned
  let counter = 2
  while (taken.has(name.toLowerCase())) {
    const suffix = ` (${counter})`
    name = `${cleaned.slice(0, 31 - suffix.length)}${suffix}`
    counter += 1
  }
  taken.add(name.toLowerCase())
  return name
}

export function mapRecapRowToColumns(row: AparRecapRow): Record<number, string | number | Date | null> {
  const columns: Record<number, string | number | Date | null> = {
    4: row.locationId,
    5: row.location,
    6: row.type,
    8: row.capacity,
    9: row.pressureRed,
    10: row.pressureGreen,
  }
  const checklistColumns = [11, 12, 13, 14, 15]
  if (row.checklistMarks.length !== checklistColumns.length) throw new Error("Jumlah kolom checklist tidak selaras dengan template")
  row.checklistMarks.forEach((mark, index) => { columns[checklistColumns[index]] = mark })
  columns[16] = row.expiryDate
  columns[18] = null
  columns[19] = null
  columns[20] = row.hrgaNote
  return columns
}

export function buildAparRecapSheets(assets: AparAsset[], events: AparEvent[], monthKey: string, areas: readonly string[]): AparRecapSheet[] {
  const latestBySerial = latestInspections(events, monthKey)
  const latestReportBySerial = latestReports(events, monthKey)
  return areas.map((area) => ({
    area,
    rows: assets
      .filter((asset) => asset.currentArea === area)
      .sort((a, b) => a.locationId.localeCompare(b.locationId, "id"))
      .map((asset) => buildRecapRow(asset, latestBySerial.get(asset.serialNumber), latestReportBySerial.get(asset.serialNumber))),
  }))
}

function monthLabel(monthKey: string): string {
  const [year, month] = monthKey.split("-").map(Number)
  return new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(new Date(year, month - 1, 1))
}

function downloadBlob(fileName: string, blob: Blob): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = fileName
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

function copyCellStyle(source: Worksheet, target: Worksheet, sourceAddress: string, targetAddress: string): void {
  const sourceCell = source.getCell(sourceAddress)
  const targetCell = target.getCell(targetAddress)
  targetCell.style = structuredClone(sourceCell.style)
  targetCell.numFmt = sourceCell.numFmt
}

function cloneWorksheet(workbook: Workbook, template: Worksheet, name: string): Worksheet {
  const worksheet = workbook.addWorksheet(name)
  const model = structuredClone(template.model) as typeof template.model & { mergeCells: string[] }
  model.id = worksheet.id
  model.name = name
  // ExcelJS serializes merges as `merges` but restores from `mergeCells`.
  model.mergeCells = model.merges
  worksheet.model = model
  return worksheet
}

function normalizeTemplateMergedBorders(ws: Worksheet, template: Worksheet): void {
  for (const range of template.model.merges) {
    const [startAddress, endAddress] = range.split(":") as [string, string]
    const start = template.getCell(startAddress)
    const end = template.getCell(endAddress)
    let top = start.border.top
    let right = start.border.right
    let bottom = start.border.bottom
    let left = start.border.left
    for (let column = start.col; column <= end.col; column += 1) {
      const topBorder = template.getCell(start.row, column).border.top
      const bottomBorder = template.getCell(end.row, column).border.bottom
      if (!top?.style && topBorder?.style) top = topBorder
      if (!bottom?.style && bottomBorder?.style) bottom = bottomBorder
    }
    for (let row = start.row; row <= end.row; row += 1) {
      const rightBorder = template.getCell(row, end.col).border.right
      const leftBorder = template.getCell(row, start.col).border.left
      if (!right?.style && rightBorder?.style) right = rightBorder
      if (!left?.style && leftBorder?.style) left = leftBorder
    }
    ws.unMergeCells(range)
    copyCellStyle(template, ws, startAddress, startAddress)
    ws.getCell(startAddress).border = {
      ...structuredClone(ws.getCell(startAddress).border),
      ...(top ? { top: structuredClone(top) } : {}),
      ...(right ? { right: structuredClone(right) } : {}),
      ...(bottom ? { bottom: structuredClone(bottom) } : {}),
      ...(left ? { left: structuredClone(left) } : {}),
    }
    ws.mergeCells(range)
  }
}

function normalizeWorksheetAppearance(ws: Worksheet): void {
  ws.removeConditionalFormatting(null)
  ws.eachRow({ includeEmpty: false }, (row) => {
    row.eachCell({ includeEmpty: false }, (cell) => {
      if (cell.value !== null && cell.value !== "") cell.font = { ...cell.font, color: { argb: "FF000000" } }
      cell.fill = { type: "pattern", pattern: "none" }
    })
  })
}

function prepareDataRows(ws: Worksheet, rowCount: number): number {
  const extraRows = Math.max(0, rowCount - (LAST_TEMPLATE_DATA_ROW - DATA_START_ROW + 1))
  if (extraRows > 0) {
    const mergeIndex = (ws as unknown as { _merges: Record<string, unknown> })._merges
    ws.spliceRows(TEMPLATE_FOOTER_ROW, 0, ...Array.from({ length: extraRows }, () => []))
    for (let index = 0; index < extraRows; index += 1) {
      const rowNumber = LAST_TEMPLATE_DATA_ROW + 1 + index
      ws.getRow(rowNumber).height = ws.getRow(LAST_TEMPLATE_DATA_ROW).height
      for (let column = 4; column <= 20; column += 1) {
        copyCellStyle(ws, ws, `${String.fromCharCode(64 + column)}${LAST_TEMPLATE_DATA_ROW}`, `${String.fromCharCode(64 + column)}${rowNumber}`)
      }
      if (!mergeIndex[`F${rowNumber}`]) ws.mergeCells(`F${rowNumber}:G${rowNumber}`)
      if (!mergeIndex[`P${rowNumber}`]) ws.mergeCells(`P${rowNumber}:Q${rowNumber}`)
    }
  }
  for (let rowNumber = DATA_START_ROW; rowNumber < DATA_START_ROW + Math.max(rowCount, LAST_TEMPLATE_DATA_ROW - DATA_START_ROW + 1); rowNumber += 1) {
    for (const column of WRITABLE_DATA_COLUMNS) ws.getCell(rowNumber, column).value = column === 19 ? "" : null
  }
  return TEMPLATE_FOOTER_ROW + extraRows
}

function populateDataSheet(ws: Worksheet, rows: AparRecapRow[]): void {
  const footerRow = prepareDataRows(ws, rows.length)
  const today = new Date()
  const recapDate = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()))
  ws.getCell("S6").value = recapDate
  ws.getCell("S6").numFmt = "mm-dd-yy"
  ws.getCell("T6").value = null
  for (const [index, row] of rows.entries()) {
    const rowNumber = DATA_START_ROW + index
    const columns = mapRecapRowToColumns(row)
    WRITABLE_DATA_COLUMNS.forEach((column) => { ws.getCell(rowNumber, column).value = columns[column] ?? null })
    const hrgaCell = ws.getCell(rowNumber, 20)
    hrgaCell.alignment = { ...hrgaCell.alignment, wrapText: true }
    if (row.hrgaNote.length > 14) {
      const baseHeight = ws.getRow(rowNumber).height ?? 15.75
      ws.getRow(rowNumber).height = baseHeight * Math.ceil(row.hrgaNote.length / 14)
    }
    ws.getCell(`P${rowNumber}`).numFmt = "mm-dd-yy"
    if (row.expiryDate) {
      ws.getCell(`R${rowNumber}`).value = { formula: `P${rowNumber}-30` }
      ws.getCell(`R${rowNumber}`).numFmt = "mm-dd-yy"
      ws.getCell(`S${rowNumber}`).value = { formula: `P${rowNumber}-$S$6` }
    } else {
      ws.getCell(`R${rowNumber}`).value = ""
      ws.getCell(`S${rowNumber}`).value = ""
    }
  }
  const signatureRow = footerRow + 5
  ws.getCell(`H${signatureRow}`).value = RECAP_PREPARED_BY
  ws.getCell(`R${signatureRow}`).value = RECAP_CHECKED_BY
  ws.getCell(`H${signatureRow + 2}`).value = { formula: `R${signatureRow + 2}` }
  ws.getCell(`R${signatureRow + 2}`).value = { formula: "S6" }
  ws.pageSetup.printArea = `B1:V${footerRow + 11}`
}

function populateNumberSheet(ws: Worksheet, sheets: AparRecapSheet[]): void {
  for (let rowNumber = 1; rowNumber <= ws.rowCount; rowNumber += 1) {
    for (let column = 1; column <= 23; column += 1) ws.getCell(rowNumber, column).value = null
  }
  sheets.forEach((sheet, index) => {
    const startColumn = 1 + index * 3
    ws.getCell(1, startColumn).value = sheet.area
    sheet.rows.forEach((row, rowIndex) => {
      const rowNumber = rowIndex + 2
      ws.getCell(rowNumber, startColumn).value = row.serialNumber
      ws.getCell(rowNumber, startColumn + 1).value = row.location
    })
  })
}

export async function buildAparRecapWorkbook(assets: AparAsset[], events: AparEvent[], monthKey: string, template: ArrayBuffer | Uint8Array, areas: readonly string[]): Promise<Workbook> {
  const { default: ExcelJS } = await import("exceljs")
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(template as ArrayBuffer)
  const recapTemplate = workbook.getWorksheet("line 09 dan 18")
  const numberTemplate = workbook.getWorksheet("nomor apar")
  if (!recapTemplate || !numberTemplate) throw new Error("Template rekap APAR tidak lengkap")
  const originalSheets = [...workbook.worksheets]
  workbook.removeWorksheet(numberTemplate.id)
  const sheets = buildAparRecapSheets(assets, events, monthKey, areas)
  // Clone under temporary names: an area can share its name with a template
  // sheet (e.g. "area luar"), and ExcelJS rejects duplicate sheet names.
  const clones = sheets.map((sheet, index) => {
    const worksheet = cloneWorksheet(workbook, recapTemplate, `__recap_${index}`)
    normalizeTemplateMergedBorders(worksheet, recapTemplate)
    populateDataSheet(worksheet, sheet.rows)
    normalizeWorksheetAppearance(worksheet)
    return { worksheet, name: sheet.area }
  })
  const numberWorksheet = cloneWorksheet(workbook, numberTemplate, "__nomor_apar")
  populateNumberSheet(numberWorksheet, sheets)
  normalizeWorksheetAppearance(numberWorksheet)
  originalSheets
    .filter((sheet) => sheet.id !== numberTemplate.id)
    .forEach((sheet) => workbook.removeWorksheet(sheet.id))
  const takenNames = new Set<string>()
  for (const clone of clones) clone.worksheet.name = sanitizeWorksheetName(clone.name, takenNames)
  numberWorksheet.name = sanitizeWorksheetName("nomor apar", takenNames)
  return workbook
}

export async function downloadAparMonthlyRecap(assets: AparAsset[], events: AparEvent[], monthKey: string, areas: readonly string[]): Promise<void> {
  const response = await fetch(RECAP_TEMPLATE_URL)
  if (!response.ok) throw new Error("Template rekap APAR tidak dapat dimuat")
  const workbook = await buildAparRecapWorkbook(assets, events, monthKey, await response.arrayBuffer(), areas)
  const buffer = await workbook.xlsx.writeBuffer()
  downloadBlob(`F.425.IC CO Rekap Pemeriksaan APAR BULAN ${monthLabel(monthKey)}.xlsx`, new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }))
}
