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

const SHIFT_CUTOFF_HOURS = [5, 13, 21] as const

function getShiftWindowStart(date: Date): Date {
  const start = new Date(date.getTime())
  start.setMinutes(0, 0, 0)
  const hour = date.getHours()
  if (hour < 5) {
    start.setDate(start.getDate() - 1)
    start.setHours(21)
  } else if (hour < 13) {
    start.setHours(5)
  } else if (hour < 21) {
    start.setHours(13)
  } else {
    start.setHours(21)
  }
  return start
}

function getNextShiftCutoff(date: Date): Date {
  const next = new Date(date.getTime())
  next.setMinutes(0, 0, 0)
  const hour = date.getHours()
  for (const cutoff of SHIFT_CUTOFF_HOURS) {
    if (hour < cutoff) {
      next.setHours(cutoff)
      return next
    }
  }
  next.setDate(next.getDate() + 1)
  next.setHours(SHIFT_CUTOFF_HOURS[0])
  return next
}

/**
 * Memecah total menit Line Stop berdasarkan batas peralihan shift (05:00, 13:00, 21:00).
 * Jika seluruh kejadian berada dalam 1 shift, mengembalikan 1 nilai saja.
 */
export function calculateLineStopShiftSegments(entries: LineStopInterval[]): number[] {
  const buckets = new Map<number, number>()

  for (const item of entries) {
    const start = parseLineStopDate(item.lineStop)
    const end = parseLineStopDate(item.lineStart)
    if (!start || !end || end.getTime() <= start.getTime()) continue

    let cursor = start
    while (cursor.getTime() < end.getTime()) {
      const nextCutoff = getNextShiftCutoff(cursor)
      const segmentEnd = nextCutoff.getTime() < end.getTime() ? nextCutoff : end
      const minutes = Math.floor((segmentEnd.getTime() - cursor.getTime()) / 60000)
      if (minutes > 0) {
        const key = getShiftWindowStart(cursor).getTime()
        buckets.set(key, (buckets.get(key) ?? 0) + minutes)
      }
      cursor = segmentEnd
    }
  }

  return Array.from(buckets.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, minutes]) => minutes)
}

export function formatLineStopDowntimeDisplay(entries: LineStopInterval[]): string {
  const segments = calculateLineStopShiftSegments(entries)
  if (segments.length === 0) return "0 menit"
  if (segments.length === 1) return `${segments[0]} menit`
  if (segments.length === 2) return `${segments[0]} dan ${segments[1]} menit`
  return `${segments.slice(0, -1).join(", ")} dan ${segments[segments.length - 1]} menit`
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
