import type { LineStopInterval } from "../model/types"

const SPACE_DATETIME = /^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}(?::\d{2})?)$/

export function parseLineStopDate(value: unknown): Date | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (!trimmed) return null
  const normalized = SPACE_DATETIME.test(trimmed)
    ? trimmed.replace(SPACE_DATETIME, "$1T$2")
    : trimmed
  const date = new Date(normalized)
  return Number.isNaN(date.getTime()) ? null : date
}

export function calculateLineStopIntervalMinutes(lineStop?: string, lineStart?: string): number {
  const start = parseLineStopDate(lineStop)
  const end = parseLineStopDate(lineStart)
  if (!start || !end) return 0
  return Math.max(0, Math.floor((end.getTime() - start.getTime()) / 60000))
}

export function validateLineStopEntry(entry: LineStopInterval): { valid: boolean; message?: string } {
  const stop = entry.lineStop.trim()
  const start = entry.lineStart.trim()
  if (!stop && !start) return { valid: true }
  if (!stop || !start) {
    return { valid: false, message: "Line Stop dan Line Start harus diisi berpasangan." }
  }
  const stopDate = parseLineStopDate(stop)
  const startDate = parseLineStopDate(start)
  if (!stopDate || !startDate) {
    return { valid: false, message: "Format waktu Line Stop/Line Start tidak valid." }
  }
  if (startDate.getTime() < stopDate.getTime()) {
    return { valid: false, message: "Waktu Line Start tidak boleh lebih awal dari Line Stop." }
  }
  return { valid: true }
}

function cleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : ""
}

/**
 * Menormalkan data line stop dari `recordData.lineStops` (multi kejadian)
 * atau fallback ke field lama `recordData.lineStop` / `recordData.lineStart`.
 */
export function normalizeLineStops(recordData?: Record<string, unknown> | null): LineStopInterval[] {
  if (!recordData) return []

  const rawList = recordData.lineStops
  if (Array.isArray(rawList)) {
    const cleaned = rawList
      .map((item) => {
        if (!item || typeof item !== "object") return null
        const row = item as { lineStop?: unknown; lineStart?: unknown }
        const lineStop = cleanString(row.lineStop)
        const lineStart = cleanString(row.lineStart)
        if (!lineStop && !lineStart) return null
        return { lineStop, lineStart }
      })
      .filter((item): item is LineStopInterval => item !== null)
    if (cleaned.length > 0) return cleaned
  }

  const legacyStop = cleanString(recordData.lineStop)
  const legacyStart = cleanString(recordData.lineStart)
  if (legacyStop || legacyStart) {
    return [{ lineStop: legacyStop, lineStart: legacyStart }]
  }

  return []
}

export function calculateTotalLineStopMinutes(entries: LineStopInterval[]): number {
  return entries.reduce(
    (sum, item) => sum + calculateLineStopIntervalMinutes(item.lineStop, item.lineStart),
    0
  )
}

export function resolveTotalLineStopMinutes(recordData?: Record<string, unknown> | null): number {
  if (!recordData) return 0
  const entries = normalizeLineStops(recordData)
  if (entries.length > 0) return calculateTotalLineStopMinutes(entries)
  const stored = recordData.totalLineStopMenit
  if (typeof stored === "number" && Number.isFinite(stored) && stored >= 0) {
    return Math.floor(stored)
  }
  return 0
}

/**
 * Memformat daftar Line Stop atau Line Start ke satu sel Google Sheet.
 * Satu kejadian ditulis apa adanya; lebih dari satu dipisah dengan baris baru.
 */
export function formatLineStopColumn(
  entries: LineStopInterval[],
  field: keyof LineStopInterval
): string {
  return entries
    .map((item) => item[field].trim())
    .filter(Boolean)
    .join("\n")
}

/**
 * Menghitung total menit line stop dari dua sel Sheet (bisa multi-baris),
 * dipakai saat migrasi otomatis baris lama Google Sheet.
 */
export function calculateLineStopMinutesFromSheetCells(
  lineStopCell: unknown,
  lineStartCell: unknown
): number {
  const stops = typeof lineStopCell === "string"
    ? lineStopCell.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
    : []
  const starts = typeof lineStartCell === "string"
    ? lineStartCell.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
    : []
  const count = Math.min(stops.length, starts.length)
  let total = 0
  for (let index = 0; index < count; index += 1) {
    total += calculateLineStopIntervalMinutes(stops[index], starts[index])
  }
  return total
}
