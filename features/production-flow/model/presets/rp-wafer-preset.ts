import * as XLSX from "xlsx-js-style"

import {
  getSanitizedCellValue,
  type SanitizedSheetPreview,
} from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG, markerMatches } from "@/features/production-flow/input/config"
import { findSheet } from "@/features/production-flow/model/xlsx-sheet-utils"

import { applyRpWaferFilter } from "./rp-wafer-filter"
import {
  findDateColumnsFromTglRow,
  findVisibleRowIndexByMarker,
  formatDateToMonthKey,
  getWorksheetCell,
  normalizeRpWaferHeaderDate,
  pickDominantMonthYear,
  pickRpWaferSheetName,
  readString,
  toRoundedNumber,
} from "./rp-wafer-utils"

export interface RpWaferApplyResult {
  previewsBySheet: Record<string, SanitizedSheetPreview>
  defaultSheetName: string
}

export type RpWaferWeekMode = "auto" | "custom"

export interface RpWaferWeeklyOptions {
  mode: RpWaferWeekMode
  customEndDays?: number[]
  monthKey?: string
  allowedLines?: Set<number>
}

export const DEFAULT_RP_WAFER_WEEKLY_OPTIONS: RpWaferWeeklyOptions = {
  mode: "auto",
  customEndDays: [],
  monthKey: undefined,
}

export interface RpWaferMonthSelection {
  monthOptions: string[]
  dominantMonth: string | null
}

export function isRpWaferWorkbook(workbook: XLSX.WorkBook) {
  const sheetName = pickRpWaferSheetName(workbook)
  if (!sheetName) {
    return false
  }

  const worksheet = findSheet(workbook, sheetName)
  if (!worksheet) {
    return false
  }

  const a1 = readString(worksheet, "A1")
  return a1.includes("RENCANA PRODUKSI HARIAN")
}

export function applyRpWaferPreset(
  workbook: XLSX.WorkBook,
  previewsBySheet: Record<string, SanitizedSheetPreview>,
  defaultSheetName: string,
  weeklyOptions: RpWaferWeeklyOptions = DEFAULT_RP_WAFER_WEEKLY_OPTIONS
): RpWaferApplyResult {
  const targetSheet = pickRpWaferSheetName(workbook) ?? defaultSheetName
  const targetPreview = previewsBySheet[targetSheet]

  if (!targetPreview) {
    return {
      previewsBySheet,
      defaultSheetName,
    }
  }

  const filtered = applyRpWaferFilter(targetPreview, weeklyOptions.monthKey, weeklyOptions.allowedLines)
  const weeklyPivoted = buildRpWaferWeeklyPeriodPreview(filtered, weeklyOptions)

  return {
    previewsBySheet: {
      ...previewsBySheet,
      [targetSheet]: weeklyPivoted,
    },
    defaultSheetName: targetSheet,
  }
}

export function getRpWaferMonthSelection(
  workbook: XLSX.WorkBook,
  previewsBySheet: Record<string, SanitizedSheetPreview>,
  defaultSheetName: string
): RpWaferMonthSelection {
  const targetSheet = pickRpWaferSheetName(workbook) ?? defaultSheetName
  const preview = previewsBySheet[targetSheet]
  if (!preview) {
    return { monthOptions: [], dominantMonth: null }
  }

  const markers = DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.markers
  const tglIndex = findVisibleRowIndexByMarker(preview, markers.tgl.primary)
  if (tglIndex < 0) {
    return { monthOptions: [], dominantMonth: null }
  }

  const tglRow = preview.visibleRows[tglIndex]
  const colInfo = preview.visibleCols.map((colIndex) => {
    const corrected = normalizeRpWaferHeaderDate(getWorksheetCell(preview.worksheet, tglRow, colIndex))
    const value = corrected ?? getSanitizedCellValue(preview.worksheet, tglRow, colIndex)
    return { colIndex, tglValue: value }
  })

  const dateValues = colInfo
    .map((col) => col.tglValue)
    .filter((value): value is Date => value instanceof Date)

  if (dateValues.length === 0) {
    return { monthOptions: [], dominantMonth: null }
  }

  const monthOptions = Array.from(
    new Set(dateValues.map((date) => formatDateToMonthKey(date)))
  ).sort()

  const dominant = pickDominantMonthYear(dateValues)
  const dominantMonth = dominant
    ? `${dominant.year}-${String(dominant.month + 1).padStart(2, "0")}`
    : monthOptions[0] ?? null

  return {
    monthOptions,
    dominantMonth,
  }
}

type RpWeeklyColDef =
  | { kind: "meta"; sourceCol: number }
  | { kind: "date"; sourceCol: number; periodIndex: number }
  | { kind: "period"; periodIndex: number }
  | { kind: "ytd"; periodIndex: number }
  | { kind: "grand"; sourceCol: number }

function buildRpWaferWeeklyPeriodPreview(
  preview: SanitizedSheetPreview,
  weeklyOptions: RpWaferWeeklyOptions
): SanitizedSheetPreview {
  const markerRows = findRpMarkerRows(preview)
  if (markerRows.tglRow === null || markerRows.hariRow === null || markerRows.itemRow === null) {
    return preview
  }

  const tglRow = markerRows.tglRow
  const hariRow = markerRows.hariRow
  const itemRow = markerRows.itemRow

  const dateCols = findDateColumnsFromTglRow(preview, preview.visibleRows, preview.visibleCols)
  if (dateCols.length === 0) {
    return preview
  }

  const itemCol = preview.visibleCols.find((colIndex) => {
    const value = getSanitizedCellValue(preview.worksheet, itemRow, colIndex)
    return markerMatches(value, DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.markers.item)
  })

  if (itemCol === undefined) {
    return preview
  }

  const metaCols = preview.visibleCols.filter((colIndex) => colIndex <= itemCol)
  const dateGroups = buildWeeklyDateGroups(preview, tglRow, hariRow, dateCols, weeklyOptions)
  if (dateGroups.length === 0) {
    return preview
  }

  const groupedDateCols = dateGroups.flat()
  const grandCol = findGrandColumn(
    preview,
    { tglRow, hariRow, itemRow },
    preview.visibleCols,
    groupedDateCols
  )

  const colDefs: RpWeeklyColDef[] = []
  for (const sourceCol of metaCols) {
    colDefs.push({ kind: "meta", sourceCol })
  }

  dateGroups.forEach((group, index) => {
    const periodIndex = index + 1
    group.forEach((sourceCol) => {
      colDefs.push({ kind: "date", sourceCol, periodIndex })
    })
    colDefs.push({ kind: "period", periodIndex })
    colDefs.push({ kind: "ytd", periodIndex })
  })

  if (grandCol !== null) {
    colDefs.push({ kind: "grand", sourceCol: grandCol })
  }

  const rowPosByActual = new Map<number, number>()
  preview.visibleRows.forEach((rowIndex, rowPos) => rowPosByActual.set(rowIndex, rowPos))
  const tglOutRow = rowPosByActual.get(tglRow)

  const periodColPositions = new Map<number, number>()
  const ytdColPositions = new Map<number, number>()
  const dateColPositions: Array<{ outCol: number; value: Date }> = []

  const aoa = preview.visibleRows.map((rowIndex) => {
    const rowValues: Array<string | number | boolean | Date | null> = []
    const isTglRow = rowIndex === tglRow
    const isHariRow = rowIndex === hariRow
    const isItemRow = rowIndex === itemRow
    const periodSumMap = new Map<number, number>()
    const ytdSumMap = new Map<number, number>()

    let ytdRunning = 0
    dateGroups.forEach((group, index) => {
      const periodIndex = index + 1
      let periodTotal = 0
      for (const sourceCol of group) {
        const value = getRpCellValue(preview.worksheet, rowIndex, sourceCol)
        const numeric = toRoundedNumber(value)
        if (numeric !== null) {
          periodTotal += numeric
        }
      }
      ytdRunning += periodTotal
      periodSumMap.set(periodIndex, periodTotal)
      ytdSumMap.set(periodIndex, ytdRunning)
    })

    colDefs.forEach((colDef, outCol) => {
      let cellValue: string | number | boolean | Date | null = null

      if (colDef.kind === "meta" || colDef.kind === "date" || colDef.kind === "grand") {
        cellValue = getRpCellValue(preview.worksheet, rowIndex, colDef.sourceCol)

        if (colDef.kind === "date" && isTglRow && cellValue instanceof Date) {
          dateColPositions.push({ outCol, value: cellValue })
        }
      } else if (colDef.kind === "period") {
        periodColPositions.set(colDef.periodIndex, outCol)
        if (isTglRow) {
          cellValue = `P${colDef.periodIndex}`
        } else if (!isHariRow && !isItemRow) {
          const total = periodSumMap.get(colDef.periodIndex) ?? 0
          cellValue = Math.abs(total) < 1e-9 ? null : total
        }
      } else if (colDef.kind === "ytd") {
        ytdColPositions.set(colDef.periodIndex, outCol)
        if (isTglRow) {
          cellValue = `YTD P${colDef.periodIndex}`
        } else if (!isHariRow && !isItemRow) {
          const total = ytdSumMap.get(colDef.periodIndex) ?? 0
          cellValue = Math.abs(total) < 1e-9 ? null : total
        }
      }

      rowValues.push(cellValue)
    })

    return rowValues
  })

  const worksheet = XLSX.utils.aoa_to_sheet(aoa)

  if (tglOutRow !== undefined) {
    for (const dateCol of dateColPositions) {
      const address = XLSX.utils.encode_cell({ r: tglOutRow, c: dateCol.outCol })
      worksheet[address] = {
        ...(worksheet[address] ?? {}),
        t: "d",
        v: dateCol.value,
        z: "d/m/yyyy",
      }
    }

    for (const [periodIndex, outCol] of periodColPositions) {
      const address = XLSX.utils.encode_cell({ r: tglOutRow, c: outCol })
      worksheet[address] = { t: "s", v: `P${periodIndex}` }
    }

    for (const [periodIndex, outCol] of ytdColPositions) {
      const address = XLSX.utils.encode_cell({ r: tglOutRow, c: outCol })
      worksheet[address] = { t: "s", v: `YTD P${periodIndex}` }
    }
  }

  const visibleRows = Array.from({ length: aoa.length }, (_, index) => index)
  const visibleCols = Array.from({ length: colDefs.length }, (_, index) => index)

  return {
    ...preview,
    worksheet,
    visibleRows,
    visibleCols,
    report: {
      ...preview.report,
      rowsWritten: visibleRows.length,
      colsWritten: visibleCols.length,
      sourceMaxRow: visibleRows.length,
      sourceMaxCol: visibleCols.length,
      effectiveMaxRow: visibleRows.length,
    },
  }
}

function findRpMarkerRows(preview: SanitizedSheetPreview) {
  const markerCols = preview.visibleCols.slice(0, Math.min(preview.visibleCols.length, 8))
  let tglRow: number | null = null
  let hariRow: number | null = null
  let itemRow: number | null = null

  for (const rowIndex of preview.visibleRows) {
    for (const colIndex of markerCols) {
      const value = getSanitizedCellValue(preview.worksheet, rowIndex, colIndex)
      if (typeof value !== "string") {
        continue
      }

      const marker = value.trim().toUpperCase()
      if (markerMatches(marker, DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.markers.tgl)) {
        tglRow = rowIndex
      } else if (markerMatches(marker, DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.markers.hari)) {
        hariRow = rowIndex
      } else if (markerMatches(marker, DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.markers.item)) {
        itemRow = rowIndex
      }
    }
  }

  return { tglRow, hariRow, itemRow }
}

function buildWeeklyDateGroups(
  preview: SanitizedSheetPreview,
  tglRow: number,
  hariRow: number,
  dateCols: number[],
  weeklyOptions: RpWaferWeeklyOptions
) {
  const normalizedOptions = normalizeWeeklyOptions(weeklyOptions)
  if (normalizedOptions.mode === "custom") {
    return buildCustomDateGroups(preview, tglRow, dateCols, normalizedOptions.customEndDays ?? [])
  }

  const groups: number[][] = []
  let current: number[] = []

  dateCols.forEach((colIndex, idx) => {
    current.push(colIndex)
    const value = getSanitizedCellValue(preview.worksheet, hariRow, colIndex)
    const hariCode = typeof value === "string" ? value.trim().toUpperCase() : ""
    const isLast = idx === dateCols.length - 1
    if (hariCode === "MG" || isLast) {
      groups.push(current)
      current = []
    }
  })

  return ensureMaxFivePeriods(groups)
}

function buildCustomDateGroups(
  preview: SanitizedSheetPreview,
  tglRow: number,
  dateCols: number[],
  customEndDays: number[]
) {
  if (dateCols.length === 0) {
    return []
  }

  const dayColPairs = dateCols
    .map((colIndex) => {
      const value = getSanitizedCellValue(preview.worksheet, tglRow, colIndex)
      if (!(value instanceof Date)) {
        return null
      }

      return {
        day: value.getUTCDate(),
        colIndex,
      }
    })
    .filter((entry): entry is { day: number; colIndex: number } => entry !== null)

  if (dayColPairs.length === 0) {
    return []
  }

  const maxDay = dayColPairs.reduce((acc, entry) => Math.max(acc, entry.day), 1)
  const cutoffs = [...customEndDays.filter((day) => day >= 1 && day < maxDay), maxDay]
  const groups: number[][] = []

  let startDay = 1
  for (const endDay of cutoffs) {
    if (endDay < startDay) {
      continue
    }

    const cols = dayColPairs
      .filter((entry) => entry.day >= startDay && entry.day <= endDay)
      .map((entry) => entry.colIndex)

    if (cols.length > 0) {
      groups.push(cols)
    }

    startDay = endDay + 1
  }

  return ensureMaxFivePeriods(groups)
}

function ensureMaxFivePeriods(groups: number[][]) {
  if (groups.length <= 5) {
    return groups
  }

  const compact = groups.slice(0, 4)
  const mergedLast = groups.slice(4).flat()
  compact.push(mergedLast)
  return compact
}

function normalizeWeeklyOptions(options: RpWaferWeeklyOptions): RpWaferWeeklyOptions {
  if (options.mode !== "custom") {
    return {
      mode: "auto",
      customEndDays: [],
      monthKey: options.monthKey,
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
    monthKey: options.monthKey,
  }
}

function findGrandColumn(
  preview: SanitizedSheetPreview,
  markerRows: { tglRow: number; hariRow: number; itemRow: number },
  cols: number[],
  dateCols: number[]
) {
  for (const colIndex of cols) {
    if (dateCols.includes(colIndex)) {
      continue
    }

    const tglValue = getSanitizedCellValue(preview.worksheet, markerRows.tglRow, colIndex)
    const hariValue = getSanitizedCellValue(preview.worksheet, markerRows.hariRow, colIndex)
    const tglText = typeof tglValue === "string" ? tglValue.trim().toUpperCase() : ""
    const hariText = typeof hariValue === "string" ? hariValue.trim().toUpperCase() : ""
    if (
      markerMatches(tglText, DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.markers.grand) ||
      markerMatches(hariText, DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.markers.total)
    ) {
      return colIndex
    }
  }

  return null
}

function getRpCellValue(worksheet: XLSX.WorkSheet, rowIndex: number, colIndex: number) {
  const cell = getWorksheetCell(worksheet, rowIndex, colIndex)
  if (!cell) {
    return null
  }

  if (cell.t === "e") {
    return null
  }

  if (typeof cell.w === "string" && cell.w.trim().startsWith("#")) {
    return null
  }

  return getSanitizedCellValue(worksheet, rowIndex, colIndex)
}
