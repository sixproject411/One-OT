import * as XLSX from "xlsx-js-style"

import { findSheet } from "@/features/production-flow/model/xlsx-sheet-utils"

const DT_OVEN_SHEET_NAME = "DT Oven"
const DT_OVEN_DAILY_HEADERS = [
  "Tanggal",
  "Line",
  "Rencana Produksi (menit)",
  "Waktu Down Time (menit)",
  "Jam Produksi Efektif (menit)",
] as const

const JAKARTA_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})

export interface DtOvenDailyRow {
  dateKey: string
  line: number
  rencanaProduksiMinutes: number
  downtimeMinutes: number
  effectiveProductionMinutes: number
}

function normalizeText(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : ""
}

function normalizeNumber(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string") {
    const parsed = Number(value.trim().replace(/,/g, "."))
    return Number.isFinite(parsed) ? parsed : 0
  }
  return 0
}

function toDateKey(value: unknown): string | null {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null
    // SheetJS cellDates can land date-only Excel values a few seconds before
    // Jakarta midnight because of its historical Excel epoch conversion.
    const normalizedDate = new Date(value.getTime() + 60_000)
    const parts = JAKARTA_DATE_FORMATTER.formatToParts(normalizedDate)
    const year = parts.find((part) => part.type === "year")?.value
    const month = parts.find((part) => part.type === "month")?.value
    const day = parts.find((part) => part.type === "day")?.value
    return year && month && day ? `${year}-${month}-${day}` : null
  }

  if (typeof value !== "number") return null
  const parsed = XLSX.SSF.parse_date_code(value)
  return parsed ? `${parsed.y}-${String(parsed.m).padStart(2, "0")}-${String(parsed.d).padStart(2, "0")}` : null
}

function findHeaderRow(rows: unknown[][]): number {
  return rows.findIndex((row) => normalizeText(row[0]) === "line" && normalizeText(row[1]) === "keterangan")
}

export function hasDtOvenSheet(workbook: XLSX.WorkBook): boolean {
  const worksheet = findSheet(workbook, DT_OVEN_SHEET_NAME)
  if (!worksheet) return false
  const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: null, raw: true }) as unknown[][]
  return findHeaderRow(rows) >= 0
}

export function parseDtOvenSheet(workbook: XLSX.WorkBook): DtOvenDailyRow[] {
  const worksheet = findSheet(workbook, DT_OVEN_SHEET_NAME)
  if (!worksheet) return []

  const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: null, raw: true }) as unknown[][]
  const headerRowIndex = findHeaderRow(rows)
  if (headerRowIndex < 0) return []

  const dateColumns = (rows[headerRowIndex] ?? [])
    .map((value, index) => ({ index, dateKey: toDateKey(value) }))
    .filter((column): column is { index: number; dateKey: string } => column.dateKey !== null)
  if (dateColumns.length === 0) return []

  const results: DtOvenDailyRow[] = []
  for (let rowIndex = headerRowIndex + 1; rowIndex < rows.length - 2; rowIndex += 1) {
    const lineLabel = rows[rowIndex]?.[0]
    const lineMatch = typeof lineLabel === "string" ? lineLabel.match(/^line\s*(\d+)$/i) : null
    if (!lineMatch) continue
    if (normalizeText(rows[rowIndex + 1]?.[1]) !== "waktu down time (menit)") continue

    const line = Number(lineMatch[1])
    const rencanaRow = rows[rowIndex] ?? []
    const downtimeRow = rows[rowIndex + 1] ?? []
    const effectiveRow = rows[rowIndex + 2] ?? []

    for (const { index, dateKey } of dateColumns) {
      results.push({
        dateKey,
        line,
        rencanaProduksiMinutes: normalizeNumber(rencanaRow[index]),
        downtimeMinutes: normalizeNumber(downtimeRow[index]),
        effectiveProductionMinutes: normalizeNumber(effectiveRow[index]),
      })
    }
  }

  return results
}

export function buildDtOvenAoA(rows: DtOvenDailyRow[]): (string | number)[][] {
  return [
    [...DT_OVEN_DAILY_HEADERS],
    ...rows.map((row) => [
      row.dateKey,
      row.line,
      row.rencanaProduksiMinutes,
      row.downtimeMinutes,
      row.effectiveProductionMinutes,
    ]),
  ]
}

export { DT_OVEN_DAILY_HEADERS, DT_OVEN_SHEET_NAME }
