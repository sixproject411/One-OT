import * as XLSX from "xlsx-js-style"

import {
  getSanitizedCellValue,
  type SanitizedSheetPreview,
} from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG, markerMatches } from "@/features/production-flow/input/config"

export function pickRpWaferSheetName(workbook: XLSX.WorkBook): string | null {
  const exact = workbook.SheetNames.find((sheet) => sheet.trim().toLowerCase() === "rp feb 26 revisi")
  if (exact) {
    return exact
  }

  return workbook.SheetNames.find((sheet) => /^rp\s+/i.test(sheet)) ?? null
}

export function normalizeRpWaferHeaderDate(cell: XLSX.CellObject | undefined) {
  if (!cell || !(cell.v instanceof Date)) {
    return null
  }

  const shiftedDate = new Date(cell.v.getTime() + 24 * 60 * 60 * 1000)
  const dayFromDisplay = extractDayFromCellText(cell.w)

  if (dayFromDisplay === null) {
    return shiftedDate
  }

  return new Date(Date.UTC(
    shiftedDate.getUTCFullYear(),
    shiftedDate.getUTCMonth(),
    dayFromDisplay
  ))
}

export function extractDayFromCellText(text: string | undefined) {
  if (!text) {
    return null
  }

  const trimmed = text.trim()
  if (!/^\d{1,2}$/.test(trimmed)) {
    return null
  }

  const day = Number(trimmed)
  if (!Number.isFinite(day) || day < 1 || day > 31) {
    return null
  }

  return day
}

export function mapDayCode(dateValue: Date) {
  const dayOfWeek = dateValue.getUTCDay()
  const codes = ["MG", "SN", "SL", "RB", "KM", "JM", "SB"]
  return codes[dayOfWeek] ?? ""
}

export function getWorksheetCell(
  worksheet: XLSX.WorkSheet,
  rowIndex: number,
  colIndex: number
) {
  const address = XLSX.utils.encode_cell({ r: rowIndex, c: colIndex })
  return worksheet[address]
}

export function pickDominantMonthYear(dates: Date[]) {
  if (dates.length === 0) {
    return null
  }

  const counts = new Map<string, number>()
  for (const date of dates) {
    const parts = getDatePartsInJakarta(date)
    const key = `${parts.year}-${parts.month}`
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }

  let bestKey: string | null = null
  let bestCount = -1
  for (const [key, count] of counts) {
    if (count > bestCount) {
      bestCount = count
      bestKey = key
    }
  }

  if (!bestKey) {
    return null
  }

  const [year, month] = bestKey.split("-").map(Number)
  if (!Number.isFinite(year) || !Number.isFinite(month)) {
    return null
  }

  return { year, month }
}

export function findVisibleRowIndexByMarker(preview: SanitizedSheetPreview, marker: string) {
  const target = marker.trim().toUpperCase()
  const markerConfig = resolveMarkerConfig(marker)

  for (let index = 0; index < preview.visibleRows.length; index += 1) {
    const rowIndex = preview.visibleRows[index]
    const hasMarker = preview.visibleCols.slice(0, Math.min(preview.visibleCols.length, 8)).some((colIndex) => {
      const value = getSanitizedCellValue(preview.worksheet, rowIndex, colIndex)
      if (markerConfig) {
        return markerMatches(value, markerConfig)
      }
      return typeof value === "string" && value.trim().toUpperCase() === target
    })

    if (hasMarker) {
      return index
    }
  }

  return -1
}

export function isItemRow(preview: SanitizedSheetPreview, rowIndex: number, cols: number[]) {
  const itemMarker = DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.markers.item
  return cols.slice(0, Math.min(cols.length, 8)).some((colIndex) => {
    const value = getSanitizedCellValue(preview.worksheet, rowIndex, colIndex)
    return markerMatches(value, itemMarker)
  })
}

export function hasMarkerInRow(
  preview: SanitizedSheetPreview,
  rowIndex: number,
  cols: number[],
  marker: string
) {
  const target = marker.trim().toUpperCase()
  const markerConfig = resolveMarkerConfig(marker)

  return cols.slice(0, Math.min(cols.length, 8)).some((colIndex) => {
    const value = getSanitizedCellValue(preview.worksheet, rowIndex, colIndex)
    if (markerConfig) {
      return markerMatches(value, markerConfig)
    }
    return typeof value === "string" && value.trim().toUpperCase() === target
  })
}

export function findDateColumnsFromTglRow(
  preview: SanitizedSheetPreview,
  rows: number[],
  cols: number[]
) {
  const tglRow = rows.find((rowIndex) => hasMarkerInRow(preview, rowIndex, cols, DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.markers.tgl.primary))

  if (tglRow === undefined) {
    return []
  }

  return cols.filter((colIndex) => {
    const value = getSanitizedCellValue(preview.worksheet, tglRow, colIndex)
    return value instanceof Date
  })
}

export function parseLineNumber(value: string | number | boolean | Date | null) {
  if (typeof value === "number" && Number.isFinite(value)) {
    const rounded = Math.round(value)
    return rounded > 0 ? rounded : null
  }

  if (typeof value !== "string") {
    return null
  }

  const text = value.trim().toUpperCase()
  if (!text) {
    return null
  }

  const numeric = Number(text)
  if (Number.isFinite(numeric) && numeric > 0) {
    return Math.round(numeric)
  }

  return romanToNumber(text)
}

function resolveMarkerConfig(marker: string) {
  const normalizedMarker = marker.trim().toUpperCase()
  const markers = DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.markers
  const entries = [markers.tgl, markers.hari, markers.item, markers.grand, markers.total]
  return entries.find((entry) => entry.primary === normalizedMarker) ?? null
}

export function romanToNumber(value: string) {
  const romanValues: Record<string, number> = {
    I: 1,
    V: 5,
    X: 10,
    L: 50,
    C: 100,
    D: 500,
    M: 1000,
  }

  let total = 0
  let previous = 0

  for (let index = value.length - 1; index >= 0; index -= 1) {
    const symbol = value[index]
    const current = romanValues[symbol]
    if (!current) {
      return null
    }

    if (current < previous) {
      total -= current
    } else {
      total += current
      previous = current
    }
  }

  return total > 0 ? total : null
}

export function sumRoundedDateValues(
  preview: SanitizedSheetPreview,
  rowIndex: number,
  dateColIndexes: number[]
) {
  let total = 0

  for (const colIndex of dateColIndexes) {
    const value = getSanitizedCellValue(preview.worksheet, rowIndex, colIndex)
    const numeric = toRoundedNumber(value)
    if (numeric !== null) {
      total += numeric
    }
  }

  return total
}

export function toRoundedNumber(value: string | number | boolean | Date | null) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Number.isInteger(value) ? value : Math.round(value)
  }

  if (typeof value === "string") {
    const normalized = value.trim().replaceAll(",", "")
    if (!normalized) {
      return null
    }

    const parsed = Number(normalized)
    if (Number.isFinite(parsed)) {
      return Number.isInteger(parsed) ? parsed : Math.round(parsed)
    }
  }

  return null
}

export function readString(worksheet: XLSX.WorkSheet, address: string) {
  const raw = worksheet[address]?.v
  if (raw === null || raw === undefined) {
    return ""
  }
  return String(raw).trim().toUpperCase()
}

export function getDatePartsInJakarta(value: Date) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })

  const parts = formatter.formatToParts(value)
  const year = Number(parts.find((part) => part.type === "year")?.value ?? "0")
  const monthOneBased = Number(parts.find((part) => part.type === "month")?.value ?? "1")
  const day = Number(parts.find((part) => part.type === "day")?.value ?? "1")

  return {
    year,
    month: monthOneBased - 1,
    day,
  }
}

export function formatDateToMonthKey(value: Date) {
  const parts = getDatePartsInJakarta(value)
  return `${parts.year}-${String(parts.month + 1).padStart(2, "0")}`
}

export function parseMonthKey(monthKey?: string) {
  if (!monthKey) {
    return null
  }

  const match = monthKey.match(/^(\d{4})-(\d{2})$/)
  if (!match) {
    return null
  }

  const year = Number(match[1])
  const monthOneBased = Number(match[2])
  if (!Number.isFinite(year) || !Number.isFinite(monthOneBased) || monthOneBased < 1 || monthOneBased > 12) {
    return null
  }

  return {
    year,
    month: monthOneBased - 1,
  }
}
