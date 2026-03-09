import * as XLSX from "xlsx-js-style"

import {
  getSanitizedCellValue,
  type SanitizedSheetPreview,
} from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG, markerMatches } from "@/features/production-flow/input/config"

// ─── Constants ───────────────────────────────────────────────────────────────

export const REKAP_BS_SHEET = "REKAP_BS"

export const BP_TOTAL_ITEMS = [
  "Pakai allu",
  "Pakai kotak",
  "Pakai karton",
  "Pakai kaleng",
  "Pakai bucket",
  "Pakai sealware",
  "BS allu",
  "BS kotak",
  "BS karton",
  "BS kaleng",
  "BS bucket",
  "BS sealware",
  "Persentase allu",
  "Persentase kotak",
  "Persentase karton",
  "Persentase kaleng",
  "Persentase bucket",
  "Persentase sealware",
] as const

export const BP_GRAMASI_ITEMS = [
  "Pakai allu 240 g",
  "Pakai allu 200 g",
  "Pakai allu 100 g",
  "Pakai allu 37 g",
  "Pakai allu 35 g",
  "Pakai allu 33 g",
  "Pakai allu 22.5 g",
  "Pakai allu 15 g",
  "Pakai allu 4 g",
  "Pakai kotak",
  "Pakai karton 240 g",
  "Pakai karton 200 g",
  "Pakai karton 100 g",
  "Pakai karton 37 g",
  "Pakai karton 35 g",
  "Pakai karton 33 g",
  "Pakai karton 22.5 g",
  "Pakai karton 15 g",
  "Pakai karton 4 g",
  "Pakai kaleng",
  "Pakai bucket",
  "Pakai sealware",
  "BS allu 240 g",
  "BS allu 200 g",
  "BS allu 100 g",
  "BS allu 37 g",
  "BS allu 35 g",
  "BS allu 33 g",
  "BS allu 22.5 g",
  "BS allu 15 g",
  "BS allu 4 g",
  "BS kotak",
  "BS karton 240 g",
  "BS karton 200 g",
  "BS karton 100 g",
  "BS karton 37 g",
  "BS karton 35 g",
  "BS karton 33 g",
  "BS karton 22.5 g",
  "BS karton 15 g",
  "BS karton 4 g",
  "BS kaleng",
  "BS bucket",
  "BS sealware",
  "Persentase allu 240 g",
  "Persentase allu 200 g",
  "Persentase allu 100 g",
  "Persentase allu 37 g",
  "Persentase allu 35 g",
  "Persentase allu 33 g",
  "Persentase allu 22.5 g",
  "Persentase allu 15 g",
  "Persentase allu 4 g",
  "Persentase kotak",
  "Persentase karton 240 g",
  "Persentase karton 200 g",
  "Persentase karton 100 g",
  "Persentase karton 37 g",
  "Persentase karton 35 g",
  "Persentase karton 33 g",
  "Persentase karton 22.5 g",
  "Persentase karton 15 g",
  "Persentase karton 4 g",
  "Persentase kaleng",
  "Persentase bucket",
  "Persentase sealware",
] as const

export function normalizeItemLabel(itemLabel: string) {
  return itemLabel.trim().replace(/\s+/g, " ").toUpperCase()
}

export const BP_TOTAL_ITEM_LOOKUP = new Map(
  BP_TOTAL_ITEMS.map((label) => [normalizeItemLabel(label), label])
)
export const BP_GRAMASI_ITEM_LOOKUP = new Map(
  BP_GRAMASI_ITEMS.map((label) => [normalizeItemLabel(label), label])
)

export const BULANAN_SHEET = "Bulanan"
export const BULANAN_TITLE = "LAPORAN BULANAN PEMAKAIAN BAHAN PACKING"
export const LABEL_COL = 1
export const UNIT_COL = 2

// ─── Types ───────────────────────────────────────────────────────────────────

export type BpWeekMode = "auto" | "custom"

export interface BpWeeklyOptions {
  mode: BpWeekMode
  customEndDays?: number[]
}

export const DEFAULT_BP_WEEKLY_OPTIONS: BpWeeklyOptions = {
  mode: "auto",
  customEndDays: [],
}

export interface BpRekapBsPreviewTableModel {
  aoa: Array<Array<string | number | boolean | Date | null>>
  rowPosByActual: Map<number, number>
  colPosByActual: Map<number, number>
}

export interface BpLineBlock {
  lineLabel: string
  dayColByNumber: Map<number, number>
  totalCol: number | null
  dataStartRow: number
  dataEndRow: number
}

export interface BpDateGroup {
  periodIndex: number
  dateIndexes: number[]
}

export interface BpBlockRowData {
  rowIndex: number
  itemLabel: string
  sat: string
  isPercentRow: boolean
  metricKey: string | null
  metricKind: "pakai" | "bs" | "persentase" | null
  dayValuesByIndex: Array<string | number | boolean | Date | null>
  periodNumericTotals: Map<number, number>
  ytdNumericTotals: Map<number, number>
  grandNumericTotal: number
  grandRaw: string | number | boolean | Date | null
}

export type BpPivotColDef =
  | { kind: "date"; outCol: number; date: Date; dateIndex: number }
  | { kind: "period"; outCol: number; periodIndex: number }
  | { kind: "ytd"; outCol: number; periodIndex: number }
  | { kind: "grand"; outCol: number }

// ─── Worksheet / Cell Helpers ────────────────────────────────────────────────

export function forceFullVisibleRange(preview: SanitizedSheetPreview): SanitizedSheetPreview {
  const ref = preview.worksheet["!ref"]
  if (!ref) {
    return preview
  }

  const range = XLSX.utils.decode_range(ref)
  const visibleRows = collectVisibleRows(preview.worksheet, range.s.r, range.e.r)
  const visibleCols = collectVisibleCols(preview.worksheet, range.s.c, range.e.c)

  return {
    ...preview,
    visibleRows,
    visibleCols,
    report: {
      ...preview.report,
      rowsWritten: visibleRows.length,
      colsWritten: visibleCols.length,
      effectiveMaxRow: visibleRows.length > 0 ? visibleRows[visibleRows.length - 1] + 1 : 0,
    },
  }
}

function collectVisibleRows(worksheet: XLSX.WorkSheet, startRow: number, endRow: number) {
  const rowMeta = worksheet["!rows"]
  const visibleRows: number[] = []

  for (let row = startRow; row <= endRow; row += 1) {
    if (rowMeta?.[row]?.hidden === true) {
      continue
    }

    visibleRows.push(row)
  }

  return visibleRows
}

function collectVisibleCols(worksheet: XLSX.WorkSheet, startCol: number, endCol: number) {
  const colMeta = worksheet["!cols"]
  const visibleCols: number[] = []

  for (let col = startCol; col <= endCol; col += 1) {
    if (colMeta?.[col]?.hidden === true) {
      continue
    }

    visibleCols.push(col)
  }

  return visibleCols
}

export function getBpRekapBsCellValue(preview: SanitizedSheetPreview, actualRow: number, actualCol: number) {
  return getBpRekapBsCellValueByAddress(preview.worksheet, actualRow, actualCol)
}

export function getBpRekapBsCellValueByAddress(worksheet: XLSX.WorkSheet, row: number, col: number) {
  const address = XLSX.utils.encode_cell({ r: row, c: col })
  const cell = worksheet[address]

  if (!cell) {
    return null
  }

  if (cell.t === "e") {
    return null
  }

  const display = typeof cell.w === "string" ? cell.w.trim() : ""
  if (display.startsWith("#")) {
    return null
  }

  if (display.includes("%")) {
    return display
  }

  const sanitizedValue = getSanitizedCellValue(worksheet, row, col)
  if (sanitizedValue === 0) {
    return null
  }

  if (typeof sanitizedValue === "string" && isZeroLikeNumericString(sanitizedValue)) {
    return null
  }

  return sanitizedValue
}

function isZeroLikeNumericString(value: string) {
  const compact = value.trim().replace(/\s+/g, "")
  if (!/^[+-]?\d+(?:[.,]\d+)?$/.test(compact)) {
    return false
  }

  const numeric = Number(compact.replace(",", "."))
  return Number.isFinite(numeric) && numeric === 0
}

// ─── Line Block Parsing ─────────────────────────────────────────────────────

export function collectLineBlocks(worksheet: XLSX.WorkSheet, maxRow: number, maxCol: number) {
  const blocks: BpLineBlock[] = []

  let row = 0
  while (row <= maxRow) {
    const marker = readCellDisplay(worksheet, row, LABEL_COL).toUpperCase()
    if (marker !== "TANGGAL") {
      row += 1
      continue
    }

    const dayColByNumber = collectDayColumns(worksheet, row, maxCol)
    if (dayColByNumber.size === 0) {
      row += 1
      continue
    }

    const lineLabel = parseLineLabel(readCellDisplay(worksheet, row + 1, LABEL_COL))
    const nextMarkerRow = findNextTanggalRow(worksheet, row + 1, maxRow)
    const dataStartRow = row + 2
    const dataEndRow = nextMarkerRow - 1

    if (dataStartRow <= dataEndRow) {
      const sortedDayCols = Array.from(dayColByNumber.values()).sort((a, b) => a - b)
      const lastDayCol = sortedDayCols[sortedDayCols.length - 1]
      const totalCol = findTotalCol(worksheet, row, lastDayCol + 1, maxCol)

      blocks.push({
        lineLabel,
        dayColByNumber,
        totalCol,
        dataStartRow,
        dataEndRow,
      })
    }

    row = nextMarkerRow
  }

  return blocks
}

export function buildSelectedDayNumbers(blocks: BpLineBlock[], daysInMonth: number) {
  const allDays = new Set<number>()
  for (const block of blocks) {
    for (const day of block.dayColByNumber.keys()) {
      if (day >= 1 && day <= daysInMonth) {
        allDays.add(day)
      }
    }
  }

  return Array.from(allDays).sort((a, b) => a - b)
}

function collectDayColumns(worksheet: XLSX.WorkSheet, tanggalRow: number, maxCol: number) {
  const dayColByNumber = new Map<number, number>()
  let foundStart = false
  let expectedDay = 1

  for (let col = LABEL_COL + 1; col <= maxCol; col += 1) {
    const dayNumber = parseDayHeader(readCellDisplay(worksheet, tanggalRow, col))

    if (!foundStart) {
      if (dayNumber !== 1) {
        continue
      }

      foundStart = true
    }

    if (dayNumber !== expectedDay) {
      break
    }

    dayColByNumber.set(dayNumber, col)
    expectedDay += 1
  }

  return dayColByNumber
}

function parseDayHeader(raw: string) {
  if (!raw) {
    return null
  }

  const parsed = Number(raw)
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 1 || parsed > 31) {
    return null
  }

  return parsed
}

function findTotalCol(worksheet: XLSX.WorkSheet, tanggalRow: number, startCol: number, maxCol: number) {
  const markers = DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.markers
  for (let col = startCol; col <= maxCol; col += 1) {
    const text = readCellDisplay(worksheet, tanggalRow, col).toUpperCase()
    if (markerMatches(text, markers.total)) {
      return col
    }

    if (text === "P1") {
      break
    }
  }

  return null
}

function findNextTanggalRow(worksheet: XLSX.WorkSheet, startRow: number, maxRow: number) {
  for (let row = startRow; row <= maxRow; row += 1) {
    if (readCellDisplay(worksheet, row, LABEL_COL).toUpperCase() === "TANGGAL") {
      return row
    }
  }

  return maxRow + 1
}

function parseLineLabel(raw: string) {
  const normalized = raw.trim().toUpperCase()
  const match = normalized.match(/^LINE\s*0*(\d{1,2})$/)
  if (!match) {
    return normalized
  }

  const parsed = Number(match[1])
  if (!Number.isFinite(parsed)) {
    return normalized
  }

  return String(parsed).padStart(2, "0")
}

// ─── Date Grouping & Column Definitions ─────────────────────────────────────

export function buildBpDateGroups(dateValues: Date[], weeklyOptions: BpWeeklyOptions) {
  if (dateValues.length === 0) {
    return [] as BpDateGroup[]
  }

  if (weeklyOptions.mode === "custom") {
    return buildCustomBpDateGroups(dateValues, weeklyOptions.customEndDays ?? [])
  }

  const groups: BpDateGroup[] = []
  let currentIndexes: number[] = []

  dateValues.forEach((date, index) => {
    currentIndexes.push(index)
    const isSunday = date.getUTCDay() === 0
    const isLast = index === dateValues.length - 1
    if (isSunday || isLast) {
      groups.push({ periodIndex: groups.length + 1, dateIndexes: currentIndexes })
      currentIndexes = []
    }
  })

  return ensureMaxFiveBpPeriods(groups)
}

function buildCustomBpDateGroups(dateValues: Date[], customEndDays: number[]) {
  if (dateValues.length === 0) {
    return [] as BpDateGroup[]
  }

  const maxDay = dateValues[dateValues.length - 1]?.getUTCDate() ?? 1
  const cutoffs = [...customEndDays.filter((day) => day >= 1 && day < maxDay), maxDay]
  const groups: BpDateGroup[] = []
  let startDay = 1

  for (const endDay of cutoffs) {
    if (endDay < startDay) {
      continue
    }

    const dateIndexes = dateValues
      .map((date, index) => ({ day: date.getUTCDate(), index }))
      .filter((entry) => entry.day >= startDay && entry.day <= endDay)
      .map((entry) => entry.index)

    if (dateIndexes.length > 0) {
      groups.push({ periodIndex: groups.length + 1, dateIndexes })
    }

    startDay = endDay + 1
  }

  return ensureMaxFiveBpPeriods(groups)
}

function ensureMaxFiveBpPeriods(groups: BpDateGroup[]) {
  if (groups.length <= 5) {
    return groups
  }

  const compact = groups.slice(0, 4)
  compact.push({ periodIndex: 5, dateIndexes: groups.slice(4).flatMap((group) => group.dateIndexes) })
  return compact
}

export function buildBpColumnDefs(dateValues: Date[], dateGroups: BpDateGroup[]) {
  const defs: BpPivotColDef[] = []
  let outCol = 4

  for (const group of dateGroups) {
    for (const dateIndex of group.dateIndexes) {
      defs.push({
        kind: "date",
        outCol,
        date: dateValues[dateIndex],
        dateIndex,
      })
      outCol += 1
    }

    defs.push({ kind: "period", outCol, periodIndex: group.periodIndex })
    outCol += 1
    defs.push({ kind: "ytd", outCol, periodIndex: group.periodIndex })
    outCol += 1
  }

  defs.push({ kind: "grand", outCol })
  return defs
}

export function normalizeWeeklyOptions(options: BpWeeklyOptions): BpWeeklyOptions {
  if (options.mode !== "custom") {
    return {
      mode: "auto",
      customEndDays: [],
    }
  }

  const normalizedDays = Array.from(
    new Set(
      (options.customEndDays ?? [])
        .filter((value) => Number.isFinite(value) && Number.isInteger(value))
        .map((value) => Math.min(31, Math.max(1, value)))
    )
  ).sort((a, b) => a - b)

  return {
    mode: "custom",
    customEndDays: normalizedDays.slice(0, 4),
  }
}

// ─── Metric / Label / Numeric Helpers ───────────────────────────────────────

export function isPercentMetricRow(itemLabel: string, sat: string) {
  const normalizedSat = sat.trim().toUpperCase()
  const normalizedLabel = itemLabel.trim().toUpperCase()
  return normalizedSat.includes("%") || normalizedLabel.includes("PERSENTASE")
}

export function parseMetricLabel(itemLabel: string) {
  const normalized = itemLabel.trim().replace(/\s+/g, " ").toUpperCase()
  if (!normalized) {
    return null
  }

  const percentMatch = normalized.match(/^PERSENTASE\s+(.+)$/)
  if (percentMatch) {
    return {
      kind: "persentase" as const,
      key: percentMatch[1].trim(),
    }
  }

  const bsMatch = normalized.match(/^BS\s+(.+)$/)
  if (bsMatch) {
    return {
      kind: "bs" as const,
      key: bsMatch[1].trim(),
    }
  }

  const pakaiMatch = normalized.match(/^PAKAI\s+(.+)$/)
  if (pakaiMatch) {
    return {
      kind: "pakai" as const,
      key: pakaiMatch[1].trim(),
    }
  }

  return null
}

function defaultSatForItem(label: string) {
  const normalized = normalizeItemLabel(label)
  if (normalized.startsWith("PERSENTASE")) {
    return "%"
  }

  if (normalized.includes("ALLU")) {
    return "roll"
  }

  return "pcs"
}

export function buildBpPlaceholderRowData(itemLabel: string, dayCount: number): BpBlockRowData {
  const sat = defaultSatForItem(itemLabel)
  const metricMeta = parseMetricLabel(itemLabel) ?? { kind: null, key: null }
  return {
    rowIndex: -1,
    itemLabel,
    sat,
    isPercentRow: isPercentMetricRow(itemLabel, sat),
    metricKey: metricMeta.key,
    metricKind: metricMeta.kind,
    dayValuesByIndex: Array.from({ length: dayCount }, () => null),
    periodNumericTotals: new Map<number, number>(),
    ytdNumericTotals: new Map<number, number>(),
    grandNumericTotal: 0,
    grandRaw: null,
  }
}

export function parseNumericValue(value: string | number | boolean | Date | null) {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null
  }

  if (typeof value !== "string") {
    return null
  }

  const compact = value.trim().replace(/\s+/g, "")
  if (!compact || compact.includes("%")) {
    return null
  }

  const normalized = compact.includes(",") && compact.includes(".")
    ? compact.replace(/,/g, "")
    : compact.replace(",", ".")

  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

export function formatRatioPercent(numerator: number, denominator: number) {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || Math.abs(denominator) < 1e-9) {
    return null
  }

  const ratio = numerator / denominator
  if (!Number.isFinite(ratio)) {
    return null
  }

  return `${(ratio * 100).toFixed(2)}%`
}

export function toNullableNumber(value: number) {
  if (!Number.isFinite(value) || Math.abs(value) < 1e-9) {
    return null
  }

  return Math.round(value * 100) / 100
}

// ─── Cell / Sheet Utilities ─────────────────────────────────────────────────

export function readCellDisplay(worksheet: XLSX.WorkSheet, row: number, col: number) {
  const cell = worksheet[XLSX.utils.encode_cell({ r: row, c: col })]
  if (!cell) {
    return ""
  }

  const raw = cell.w ?? cell.v
  if (raw === null || raw === undefined) {
    return ""
  }

  return String(raw).trim()
}

export function readString(worksheet: XLSX.WorkSheet, address: string) {
  const raw = worksheet[address]?.v
  if (raw === null || raw === undefined) {
    return ""
  }

  return String(raw).trim().toUpperCase()
}

export function parseMonthKey(monthKey: string) {
  const match = monthKey.match(/^(\d{4})-(\d{2})$/)
  if (!match) {
    const now = new Date()
    return {
      year: now.getUTCFullYear(),
      monthOneBased: now.getUTCMonth() + 1,
    }
  }

  const year = Number(match[1])
  const monthOneBased = Number(match[2])
  if (!Number.isFinite(year) || !Number.isFinite(monthOneBased) || monthOneBased < 1 || monthOneBased > 12) {
    const now = new Date()
    return {
      year: now.getUTCFullYear(),
      monthOneBased: now.getUTCMonth() + 1,
    }
  }

  return { year, monthOneBased }
}

export function mapDayCode(date: Date) {
  const day = date.getUTCDay()
  const map = ["MG", "SN", "SL", "RB", "KM", "JM", "SB"]
  return map[day] ?? ""
}

export function findSheetName(workbook: XLSX.WorkBook, expectedName: string) {
  const target = expectedName.trim().toUpperCase()
  return workbook.SheetNames.find((sheetName) => sheetName.trim().toUpperCase() === target) ?? null
}
