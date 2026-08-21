import * as XLSX from "xlsx-js-style"

import { findSheet } from "@/features/production-flow/model/xlsx-sheet-utils"

export const DOWNTIME_TARGET_SHEETS = [
  "Oven",
  "ATM",
  "Cooler dan Cutting",
  "MP dan Coding",
  "Ballmill",
] as const

export type DowntimeSheetName = (typeof DOWNTIME_TARGET_SHEETS)[number]

export const DOWNTIME_HEADERS = [
  "Tanggal",
  "Shift",
  "Line",
  "Kode Downtime",
  "No Mesin",
  "Keterangan Jenis Kerusakan",
  "Tindakan Perbaikan",
  "Teknisi",
  "Operator",
  "Jam terima (A)",
  "Jam Mulai Dikerjakan (B)",
  "Jam Selesai (C)",
  "Jam Diterima (D)",
  "Response Time (B-A)",
  "Repair Time (D-B)",
  "Spare Part Terpakai",
  "Line Stop",
  "Start Awal",
  "Stop karena",
] as const

export type DowntimeHeader = (typeof DOWNTIME_HEADERS)[number]

export interface DowntimeRecord {
  tanggal: number
  shift: number
  line: number
  kodeDowntime: number | null
  noMesin: string
  keterangan: string
  tindakan: string
  teknisi: string
  operator: string
  jamTerima: string
  jamMulai: string
  jamSelesai: string
  jamDiterima: string
  responseTime: number
  repairTime: number
  sparePart: string
  lineStop: string
  startAwal: string
  stopKarena: string
}

export interface DowntimeSheetData {
  sheetName: DowntimeSheetName
  records: DowntimeRecord[]
  monthKey: string
}

export function getCellValue(worksheet: XLSX.WorkSheet, cell: string): unknown {
  const cellRef = worksheet[cell]
  if (!cellRef) return undefined
  return cellRef.v
}

export function readString(worksheet: XLSX.WorkSheet, cell: string): string {
  const value = getCellValue(worksheet, cell)
  return typeof value === "string" ? value.trim() : ""
}

export function readNumber(worksheet: XLSX.WorkSheet, cell: string): number | null {
  const value = getCellValue(worksheet, cell)
  if (typeof value === "number") return value
  if (typeof value === "string") {
    const parsed = Number(value)
    return isNaN(parsed) ? null : parsed
  }
  return null
}

export function readDate(worksheet: XLSX.WorkSheet, cell: string): Date | null {
  const value = getCellValue(worksheet, cell)
  if (value instanceof Date) return value
  if (typeof value === "string" || typeof value === "number") {
    const parsed = new Date(value)
    return isNaN(parsed.getTime()) ? null : parsed
  }
  return null
}

export function findHeaderRow(worksheet: XLSX.WorkSheet): number {
  for (let row = 1; row <= 10; row++) {
    const val = readString(worksheet, `A${row}`)
    if (val === "Tanggal" || val === "Tgl") {
      return row
    }
  }
  return 1
}

export function hasDowntimeSheet(workbook: XLSX.WorkBook, sheetName: DowntimeSheetName): boolean {
  const ws = findSheet(workbook, sheetName)
  if (!ws) return false

  const headerRow = findHeaderRow(ws)
  const aVal = readString(ws, `A${headerRow}`)
  return aVal === "Tanggal" || aVal === "Tgl"
}

export function isDowntimeWorkbook(workbook: XLSX.WorkBook): boolean {
  return DOWNTIME_TARGET_SHEETS.some((sheetName) => hasDowntimeSheet(workbook, sheetName))
}

export function parseMonthFromFilename(fileName: string): string | null {
  const months: Record<string, string> = {
    Januari: "01",
    Februari: "02",
    Maret: "03",
    April: "04",
    Mei: "05",
    Juni: "06",
    Juli: "07",
    Agustus: "08",
    September: "09",
    Oktober: "10",
    November: "11",
    Desember: "12",
  }

  const yearMatch = fileName.match(/\b(20\d{2})\b/)
  const year = yearMatch?.[1]

  for (const [monthName, monthNum] of Object.entries(months)) {
    if (fileName.toLowerCase().includes(monthName.toLowerCase())) {
      if (year) {
        return `${year}-${monthNum}`
      }
    }
  }

  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
}

export function parseDowntimeSheet(
  worksheet: XLSX.WorkSheet,
  _sheetName: DowntimeSheetName
): DowntimeRecord[] {
  const records: DowntimeRecord[] = []
  const headerRow = findHeaderRow(worksheet)

  const aoa = XLSX.utils.sheet_to_json(worksheet, {
    header: 1,
    defval: "",
    raw: false,
    range: Math.max(0, headerRow - 1),
  })

  for (let i = 1; i < aoa.length; i++) {
    const row = aoa[i] as unknown[]
    if (!row || row.length === 0) continue

    const tanggal = parseInt(String(row[0])) || 0
    if (!tanggal) continue

    const shift = parseInt(String(row[1])) || 0
    const line = parseInt(String(row[2])) || 0

    if (!shift || !line) continue

    const record: DowntimeRecord = {
      tanggal,
      shift,
      line,
      kodeDowntime: row[3] ? parseInt(String(row[3])) || null : null,
      noMesin: String(row[4] || "").trim(),
      keterangan: String(row[5] || "").trim(),
      tindakan: String(row[6] || "").trim(),
      teknisi: String(row[7] || "").trim(),
      operator: String(row[8] || "").trim(),
      jamTerima: normalizeDowntimeTimeValue(row[9]),
      jamMulai: normalizeDowntimeTimeValue(row[10]),
      jamSelesai: normalizeDowntimeTimeValue(row[11]),
      jamDiterima: normalizeDowntimeTimeValue(row[12]),
      responseTime: parseInt(String(row[13])) || 0,
      repairTime: parseInt(String(row[14])) || 0,
      sparePart: String(row[15] || "").trim(),
      lineStop: String(row[16] || "").trim(),
      startAwal: String(row[17] || "").trim(),
      stopKarena: String(row[18] || "").trim(),
    }

    records.push(record)
  }

  return records
}

export function buildDowntimeAoA(records: DowntimeRecord[]): (string | number | null)[][] {
  const aoa: (string | number | null)[][] = []

  aoa.push([...DOWNTIME_HEADERS])

  for (const record of records) {
    aoa.push([
      record.tanggal,
      record.shift,
      record.line,
      record.kodeDowntime,
      record.noMesin,
      record.keterangan,
      record.tindakan,
      record.teknisi,
      record.operator,
      record.jamTerima,
      record.jamMulai,
      record.jamSelesai,
      record.jamDiterima,
      record.responseTime,
      record.repairTime,
      record.sparePart,
      record.lineStop,
      record.startAwal,
      record.stopKarena,
    ])
  }

  return aoa
}

export function getAvailableDowntimeSheets(workbook: XLSX.WorkBook): DowntimeSheetName[] {
  return DOWNTIME_TARGET_SHEETS.filter((sheetName) => hasDowntimeSheet(workbook, sheetName))
}

function normalizeDowntimeTimeValue(value: unknown): string {
  if (value instanceof Date) {
    return `${value.getHours()}:${String(value.getMinutes()).padStart(2, "0")}`
  }

  if (typeof value === "number") {
    return XLSX.SSF.format("h:mm", value).trim()
  }

  if (typeof value === "string") {
    return value.trim()
  }

  return ""
}

export function extractAllDowntimeData(
  workbook: XLSX.WorkBook,
  fileName: string
): DowntimeSheetData[] {
  const results: DowntimeSheetData[] = []
  const monthKey = parseMonthFromFilename(fileName) || "2026-01"

  for (const sheetName of DOWNTIME_TARGET_SHEETS) {
    if (hasDowntimeSheet(workbook, sheetName)) {
      const ws = findSheet(workbook, sheetName)
      if (ws) {
        const records = parseDowntimeSheet(ws, sheetName)
        results.push({
          sheetName,
          records,
          monthKey,
        })
      }
    }
  }

  return results
}

export function getDowntimeRecordCount(workbook: XLSX.WorkBook): number {
  let total = 0
  for (const sheetName of DOWNTIME_TARGET_SHEETS) {
    if (hasDowntimeSheet(workbook, sheetName)) {
      const ws = findSheet(workbook, sheetName)
      if (ws) {
        const records = parseDowntimeSheet(ws, sheetName)
        total += records.length
      }
    }
  }
  return total
}

export function getDowntimeRecordCountBySheet(workbook: XLSX.WorkBook, _sheetName: DowntimeSheetName): number {
  let total = 0
  for (const name of DOWNTIME_TARGET_SHEETS) {
    if (hasDowntimeSheet(workbook, name)) {
      const ws = findSheet(workbook, name)
      if (ws) {
        const records = parseDowntimeSheet(ws, name)
        total += records.length
      }
    }
  }
  return total
}
