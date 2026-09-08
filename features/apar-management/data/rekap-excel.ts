import { APAR_AREAS, APAR_CHECKLIST_KEYS } from "@/features/apar-management/model/constants"
import type { AparArea, AparAsset, AparEvent } from "@/features/apar-management/model/types"

export type AparRecapRow = {
  aparId: string
  location: string
  type: string
  capacity: number
  expiryDate: Date | null
  pressureRed: number | ""
  pressureGreen: "V" | ""
  checklistMarks: Array<"V" | "">
}

export type AparRecapSheet = {
  area: AparArea
  rows: AparRecapRow[]
}

function isInMonth(event: AparEvent, monthKey: string): boolean {
  if (event.type !== "inspection" || !event.createdAt) return false
  const date = event.createdAt.toDate()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}` === monthKey
}

function latestInspections(events: AparEvent[], monthKey: string): Map<string, AparEvent> {
  const latest = new Map<string, AparEvent>()
  for (const event of events) {
    if (!isInMonth(event, monthKey)) continue
    const current = latest.get(event.aparId)
    if (!current || event.createdAt.toMillis() > current.createdAt.toMillis()) latest.set(event.aparId, event)
  }
  return latest
}

function isPowder(asset: AparAsset): boolean {
  return asset.type.toLowerCase().includes("powder")
}

function buildRecapRow(asset: AparAsset, inspection: AparEvent | undefined): AparRecapRow {
  const checklistMarks = APAR_CHECKLIST_KEYS.map((key) => {
    if (!inspection?.checklist) return "" as const
    return inspection.checklist[key] === "OK" ? "V" : ""
  })
  return {
    aparId: asset.aparId,
    location: asset.currentLocation,
    type: asset.type,
    capacity: asset.capacity,
    expiryDate: asset.expiryDate?.toDate() ?? null,
    pressureRed: inspection && !isPowder(asset) && inspection.pressurePsi != null ? inspection.pressurePsi : "",
    pressureGreen: inspection && isPowder(asset) ? "V" : "",
    checklistMarks,
  }
}

export function buildAparRecapSheets(assets: AparAsset[], events: AparEvent[], monthKey: string): AparRecapSheet[] {
  const latestByAparId = latestInspections(events, monthKey)
  return APAR_AREAS.map((area) => ({
    area,
    rows: assets
      .filter((asset) => asset.currentArea === area)
      .sort((a, b) => a.aparId.localeCompare(b.aparId, "id"))
      .map((asset) => buildRecapRow(asset, latestByAparId.get(asset.aparId))),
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

export async function downloadAparMonthlyRecap(assets: AparAsset[], events: AparEvent[], monthKey: string): Promise<void> {
  const ExcelJS = await import("exceljs")
  const workbook = new ExcelJS.Workbook()
  const sheets = buildAparRecapSheets(assets, events, monthKey)
  const thinBorder = { top: { style: "thin" as const }, left: { style: "thin" as const }, bottom: { style: "thin" as const }, right: { style: "thin" as const } }
  const center = { horizontal: "center" as const, vertical: "middle" as const, wrapText: true }

  for (const sheet of sheets) {
    const ws = workbook.addWorksheet(sheet.area, { pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 } })
    const widths: Record<string, number> = { D: 11, E: 37, F: 10, G: 2, H: 15, I: 8, J: 8, K: 5, L: 5, M: 5, N: 5, O: 5, P: 15, Q: 2, R: 17, S: 12, T: 15 }
    Object.entries(widths).forEach(([column, width]) => { ws.getColumn(column).width = width })
    ws.mergeCells("D3:T4")
    ws.getCell("D3").value = "REKAP PEMERIKSAAN ALAT PEMADAM API RINGAN (APAR)"
    ws.getCell("D3").font = { name: "Arial", bold: true, size: 20 }
    ws.getCell("D3").alignment = center
    ws.getCell("P6").value = "Tanggal Pemeriksaan :"
    ws.getCell("P6").font = { name: "Arial", bold: true, size: 12 }
    ws.getCell("T6").numFmt = "dd-mm-yyyy"

    const mergedHeaders = ["D7:D8", "E7:E8", "F7:G8", "H7:H8", "I7:J7", "K7:O7", "P7:Q8", "R7:R8", "S7:S8", "T7:T8"]
    mergedHeaders.forEach((range) => ws.mergeCells(range))
    const headers: Array<[string, string]> = [
      ["D7", "Kode APAR"], ["E7", "Lokasi APAR"], ["F7", "Jenis APAR"], ["H7", "Kapasitas APAR (kg)"],
      ["I7", "Tekanan Tabung"], ["K7", "Kondisi Fisik Tabung"], ["P7", "Tanggal Expired"],
      ["R7", "Tanggal Pengisian Ulang"], ["S7", "Catatan"], ["T7", "Checklist\nHRGA"],
      ["I8", "Merah"], ["J8", "Hijau"], ["K8", "TB"], ["L8", "T"], ["M8", "S"], ["N8", "KP"], ["O8", "C"],
    ]
    headers.forEach(([cell, value]) => {
      const target = ws.getCell(cell)
      target.value = value
      target.font = { name: "Arial", bold: cell.endsWith("7"), size: 11 }
      target.alignment = center
      target.border = thinBorder
    })
    for (const rowNumber of [7, 8]) {
      for (let column = 4; column <= 20; column += 1) {
        const cell = ws.getCell(rowNumber, column)
        cell.border = thinBorder
        cell.alignment = center
      }
      ws.getRow(rowNumber).height = 30
    }

    const dataStartRow = 9
    for (const [index, row] of sheet.rows.entries()) {
      const rowNumber = dataStartRow + index
      ws.mergeCells(`F${rowNumber}:G${rowNumber}`)
      ws.mergeCells(`P${rowNumber}:Q${rowNumber}`)
      const values: Array<string | number | Date | null> = [
        row.aparId, row.location, row.type, null, row.capacity, row.pressureRed, row.pressureGreen,
        ...row.checklistMarks, row.expiryDate, null, null, null, null,
      ]
      const columns = [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]
      columns.forEach((column, valueIndex) => {
        const cell = ws.getCell(rowNumber, column)
        cell.value = values[valueIndex] ?? null
        cell.font = { name: "Arial", size: 11 }
        cell.border = thinBorder
        cell.alignment = column === 5 ? { vertical: "middle", wrapText: true } : center
      })
      ws.getCell(`P${rowNumber}`).numFmt = "dd-mm-yyyy"
      ws.getCell(`R${rowNumber}`).value = { formula: `P${rowNumber}-30` }
      ws.getCell(`R${rowNumber}`).numFmt = "dd-mm-yyyy"
      ws.getCell(`S${rowNumber}`).value = { formula: `P${rowNumber}-$T$6` }
      ws.getRow(rowNumber).height = 22
    }

    const footerRow = Math.max(dataStartRow + sheet.rows.length + 2, 29)
    ws.mergeCells(`F${footerRow}:H${footerRow}`)
    ws.mergeCells(`P${footerRow}:R${footerRow}`)
    ws.getCell(`F${footerRow}`).value = "Dibuat Oleh"
    ws.getCell(`P${footerRow}`).value = "Diperiksa Oleh"
    for (const cell of [`F${footerRow}`, `P${footerRow}`]) ws.getCell(cell).alignment = center
    const footerFields = ["Nama", "Jabatan", "Tanggal"]
    footerFields.forEach((label, index) => {
      const rowNumber = footerRow + 5 + index
      ws.getCell(`F${rowNumber}`).value = label
      ws.getCell(`G${rowNumber}`).value = ":"
      ws.getCell(`P${rowNumber}`).value = label
      ws.getCell(`Q${rowNumber}`).value = ":"
      ws.getCell(`H${rowNumber}`).alignment = { vertical: "middle" }
      ws.getCell(`R${rowNumber}`).alignment = { vertical: "middle" }
    })
    const noteRow = footerRow + 9
    ws.mergeCells(`D${noteRow}:T${noteRow}`)
    ws.getCell(`D${noteRow}`).value = "Note: TB - Tabung ; T - Tuas ; S - Selang ; KP - Kunci Pengaman ; C - Corong"
    ws.getCell(`D${noteRow}`).font = { name: "Arial", size: 10 }
    ws.getCell(`T${noteRow + 1}`).value = "Rev 0 / F.425.IC.CO"
    ws.getCell(`T${noteRow + 1}`).alignment = { horizontal: "right" }
    ws.pageSetup.printArea = `B1:V${noteRow + 2}`
  }

  const buffer = await workbook.xlsx.writeBuffer()
  downloadBlob(`F.425.IC CO Rekap Pemeriksaan APAR BULAN ${monthLabel(monthKey)}.xlsx`, new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }))
}
