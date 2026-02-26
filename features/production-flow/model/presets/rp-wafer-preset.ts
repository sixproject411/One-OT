import * as XLSX from "xlsx-js-style"

import {
  getSanitizedCellValue,
  type SanitizedSheetPreview,
} from "@/features/production-flow/model/xlsx-preview-sanitizer"

const RP_WAFER_ALLOWED_LINES = new Set([9, 17, 18, 19, 20, 21, 22, 23, 24])

export interface RpWaferApplyResult {
  previewsBySheet: Record<string, SanitizedSheetPreview>
  defaultSheetName: string
}

export type RpWaferWeekMode = "auto" | "custom"

export interface RpWaferWeeklyOptions {
  mode: RpWaferWeekMode
  customEndDays?: number[]
  monthKey?: string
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

  const worksheet = workbook.Sheets[sheetName]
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

  const filtered = applyRpWaferFilter(targetPreview, weeklyOptions.monthKey)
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

  const tglIndex = findVisibleRowIndexByMarker(preview, "TGL")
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
    return typeof value === "string" && value.trim().toUpperCase() === "ITEM"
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
      if (marker === "TGL") {
        tglRow = rowIndex
      } else if (marker === "HARI") {
        hariRow = rowIndex
      } else if (marker === "ITEM") {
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
    if (tglText === "GRAND" || hariText === "TOTAL") {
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

function pickRpWaferSheetName(workbook: XLSX.WorkBook): string | null {
  const exact = workbook.SheetNames.find((sheet) => sheet.trim().toLowerCase() === "rp feb 26 revisi")
  if (exact) {
    return exact
  }

  return workbook.SheetNames.find((sheet) => /^rp\s+/i.test(sheet)) ?? null
}

function applyRpWaferFilter(preview: SanitizedSheetPreview, monthKey?: string): SanitizedSheetPreview {
  const tglIndex = findVisibleRowIndexByMarker(preview, "TGL")
  if (tglIndex < 0) {
    return preview
  }

  const filteredRows = preview.visibleRows.slice(tglIndex)
  if (filteredRows.length === 0) {
    return preview
  }

  const tglRow = filteredRows[0]
  const hariRow = filteredRows.find((rowIndex) =>
    preview.visibleCols.slice(0, Math.min(preview.visibleCols.length, 8)).some((colIndex) => {
      const value = getSanitizedCellValue(preview.worksheet, rowIndex, colIndex)
      return typeof value === "string" && value.trim().toUpperCase() === "HARI"
    })
  )

  const itemRow = filteredRows.find((rowIndex) =>
    preview.visibleCols.slice(0, Math.min(preview.visibleCols.length, 8)).some((colIndex) => {
      const value = getSanitizedCellValue(preview.worksheet, rowIndex, colIndex)
      return typeof value === "string" && value.trim().toUpperCase() === "ITEM"
    })
  )

  const colInfo = preview.visibleCols.map((colIndex, visibleIndex) => {
    const tglRawCell = getWorksheetCell(preview.worksheet, tglRow, colIndex)
    const correctedTglDate = normalizeRpWaferHeaderDate(tglRawCell)
    const tglValue = correctedTglDate ?? getSanitizedCellValue(preview.worksheet, tglRow, colIndex)
    const hariValue = hariRow !== undefined ? getSanitizedCellValue(preview.worksheet, hariRow, colIndex) : null
    const itemValue = itemRow !== undefined ? getSanitizedCellValue(preview.worksheet, itemRow, colIndex) : null
    return {
      colIndex,
      visibleIndex,
      tglValue,
      hariValue,
      itemValue,
    }
  })

  const dateCols = colInfo.filter((col) => col.tglValue instanceof Date)
  const dominantMonthYear = pickDominantMonthYear(dateCols.map((col) => col.tglValue as Date))
  const overrideMonthYear = parseMonthKey(monthKey)

  const monthTarget = overrideMonthYear ?? dominantMonthYear

  const dateColsInMonth = monthTarget
    ? dateCols
        .filter((col) => {
          const date = col.tglValue as Date
          const parts = getDatePartsInJakarta(date)
          return parts.year === monthTarget.year && parts.month === monthTarget.month
        })
        .map((col) => col.colIndex)
    : dateCols.map((col) => col.colIndex)

  const selectedDateCols = dateColsInMonth.length > 0 ? dateColsInMonth : dateCols.map((col) => col.colIndex)

  const firstDateVisibleIndex = colInfo.findIndex((col) => selectedDateCols.includes(col.colIndex))
  const itemMarkerCol = colInfo.find((col) => {
    return typeof col.itemValue === "string" && col.itemValue.trim().toUpperCase() === "ITEM"
  })

  const leftMetaCols = itemMarkerCol
    ? colInfo
        .filter((col) => col.visibleIndex <= itemMarkerCol.visibleIndex)
        .map((col) => col.colIndex)
    : firstDateVisibleIndex > 0
      ? colInfo.slice(0, firstDateVisibleIndex).map((col) => col.colIndex)
      : colInfo.slice(0, Math.min(2, colInfo.length)).map((col) => col.colIndex)

  const aggregateCols = colInfo
    .filter((col) => {
      const tglText = typeof col.tglValue === "string" ? col.tglValue.trim().toUpperCase() : ""
      const hariText = typeof col.hariValue === "string" ? col.hariValue.trim().toUpperCase() : ""
      return tglText === "GRAND" || hariText === "TOTAL"
    })
    .map((col) => col.colIndex)

  const selectedCols = new Set<number>([
    ...leftMetaCols,
    ...selectedDateCols,
    ...aggregateCols,
  ])

  const filteredCols = preview.visibleCols.filter((colIndex) => selectedCols.has(colIndex))
  const normalizedHeaderWorksheet = normalizeTglAndHariRows(
    preview.worksheet,
    tglRow,
    hariRow,
    selectedDateCols
  )

  const previewWithNormalizedHeader: SanitizedSheetPreview = {
    ...preview,
    worksheet: normalizedHeaderWorksheet,
  }

  const collapsed = collapseRepeatedItemRows(previewWithNormalizedHeader, filteredRows, filteredCols)
  const cleanedRows = removeZeroOrEmptyItemRows(
    {
      ...previewWithNormalizedHeader,
      worksheet: collapsed.worksheet,
      visibleRows: collapsed.rows,
      visibleCols: filteredCols,
    },
    collapsed.rows,
    filteredCols
  )
  const normalizedHeader = normalizeItemHeaderRow(
    {
      ...previewWithNormalizedHeader,
      worksheet: collapsed.worksheet,
      visibleRows: cleanedRows,
      visibleCols: filteredCols,
    },
    cleanedRows,
    filteredCols
  )

  const previewAfterHeader: SanitizedSheetPreview = {
    ...previewWithNormalizedHeader,
    worksheet: normalizedHeader,
    visibleRows: cleanedRows,
    visibleCols: filteredCols,
  }

  const lineNormalizedWorksheet = normalizeLineValuesToTwoDigits(
    previewAfterHeader,
    cleanedRows,
    filteredCols
  )

  const previewAfterLineNormalization: SanitizedSheetPreview = {
    ...previewAfterHeader,
    worksheet: lineNormalizedWorksheet,
  }

  const lineFilteredRows = filterRowsByAllowedRpWaferLines(
    previewAfterLineNormalization,
    cleanedRows,
    filteredCols
  )

  const dateColIndexes = findDateColumnsFromTglRow(previewAfterLineNormalization, lineFilteredRows, filteredCols)
  const finalRows =
    dateColIndexes.length > 0
      ? removeRowsWithZeroOrEmptyDateSum(
          previewAfterLineNormalization,
          lineFilteredRows,
          filteredCols,
          dateColIndexes
        )
      : lineFilteredRows

  return {
    ...preview,
    worksheet: lineNormalizedWorksheet,
    visibleRows: finalRows,
    visibleCols: filteredCols,
    report: {
      ...preview.report,
      rowsWritten: finalRows.length,
      colsWritten: filteredCols.length,
    },
  }
}

function normalizeLineValuesToTwoDigits(
  preview: SanitizedSheetPreview,
  rows: number[],
  cols: number[]
) {
  if (cols.length === 0) {
    return preview.worksheet
  }

  const lineCol = cols[0]
  const worksheetCopy: XLSX.WorkSheet = { ...preview.worksheet }

  for (const rowIndex of rows) {
    if (
      hasMarkerInRow(preview, rowIndex, cols, "TGL") ||
      hasMarkerInRow(preview, rowIndex, cols, "HARI") ||
      hasMarkerInRow(preview, rowIndex, cols, "ITEM")
    ) {
      continue
    }

    const lineValue = getSanitizedCellValue(preview.worksheet, rowIndex, lineCol)
    const lineNumber = parseLineNumber(lineValue)
    if (lineNumber === null) {
      continue
    }

    const address = XLSX.utils.encode_cell({ r: rowIndex, c: lineCol })
    worksheetCopy[address] = {
      ...(worksheetCopy[address] ?? {}),
      t: "s",
      v: String(lineNumber).padStart(2, "0"),
    }
  }

  return worksheetCopy
}

function normalizeTglAndHariRows(
  worksheet: XLSX.WorkSheet,
  tglRow: number,
  hariRow: number | undefined,
  dateColsInMonth: number[]
) {
  if (dateColsInMonth.length === 0) {
    return worksheet
  }

  const worksheetCopy: XLSX.WorkSheet = { ...worksheet }

  for (const colIndex of dateColsInMonth) {
    const address = XLSX.utils.encode_cell({ r: tglRow, c: colIndex })
    const correctedDate = normalizeRpWaferHeaderDate(worksheet[address])
    if (!correctedDate) {
      continue
    }

    worksheetCopy[address] = {
      ...worksheetCopy[address],
      t: "d",
      v: correctedDate,
    }

    if (hariRow !== undefined) {
      const hariAddress = XLSX.utils.encode_cell({ r: hariRow, c: colIndex })
      worksheetCopy[hariAddress] = {
        t: "s",
        v: mapDayCode(correctedDate),
      }
    }
  }

  return worksheetCopy
}

function normalizeRpWaferHeaderDate(cell: XLSX.CellObject | undefined) {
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

function extractDayFromCellText(text: string | undefined) {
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

function mapDayCode(dateValue: Date) {
  const dayOfWeek = dateValue.getUTCDay()
  const codes = ["MG", "SN", "SL", "RB", "KM", "JM", "SB"]
  return codes[dayOfWeek] ?? ""
}

function getWorksheetCell(
  worksheet: XLSX.WorkSheet,
  rowIndex: number,
  colIndex: number
) {
  const address = XLSX.utils.encode_cell({ r: rowIndex, c: colIndex })
  return worksheet[address]
}

function collapseRepeatedItemRows(
  preview: SanitizedSheetPreview,
  rows: number[],
  cols: number[]
) {
  const itemRows = rows.filter((rowIndex) => isItemRow(preview, rowIndex, cols))

  if (itemRows.length <= 1) {
    return {
      rows,
      worksheet: preview.worksheet,
    }
  }

  const redundantRows = new Set(itemRows.slice(1))

  return {
    rows: rows.filter((rowIndex) => !redundantRows.has(rowIndex)),
    worksheet: preview.worksheet,
  }
}

function pickDominantMonthYear(dates: Date[]) {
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

function findVisibleRowIndexByMarker(preview: SanitizedSheetPreview, marker: string) {
  const target = marker.trim().toUpperCase()

  for (let index = 0; index < preview.visibleRows.length; index += 1) {
    const rowIndex = preview.visibleRows[index]
    const hasMarker = preview.visibleCols.slice(0, Math.min(preview.visibleCols.length, 8)).some((colIndex) => {
      const value = getSanitizedCellValue(preview.worksheet, rowIndex, colIndex)
      return typeof value === "string" && value.trim().toUpperCase() === target
    })

    if (hasMarker) {
      return index
    }
  }

  return -1
}

function isItemRow(preview: SanitizedSheetPreview, rowIndex: number, cols: number[]) {
  return cols.slice(0, Math.min(cols.length, 8)).some((colIndex) => {
    const value = getSanitizedCellValue(preview.worksheet, rowIndex, colIndex)
    return typeof value === "string" && value.trim().toUpperCase() === "ITEM"
  })
}

function removeZeroOrEmptyItemRows(
  preview: SanitizedSheetPreview,
  rows: number[],
  cols: number[]
) {
  const tglRow = rows.find((rowIndex) => hasMarkerInRow(preview, rowIndex, cols, "TGL"))
  const hariRow = rows.find((rowIndex) => hasMarkerInRow(preview, rowIndex, cols, "HARI"))
  const itemRow = rows.find((rowIndex) => hasMarkerInRow(preview, rowIndex, cols, "ITEM"))

  if (itemRow === undefined) {
    return rows
  }

  const itemNameCol = cols.find((colIndex) => {
    const value = getSanitizedCellValue(preview.worksheet, itemRow, colIndex)
    return typeof value === "string" && value.trim().toUpperCase() === "ITEM"
  })

  if (itemNameCol === undefined) {
    return rows
  }

  return rows.filter((rowIndex) => {
    if (rowIndex === tglRow || rowIndex === hariRow || rowIndex === itemRow) {
      return true
    }

    const value = getSanitizedCellValue(preview.worksheet, rowIndex, itemNameCol)
    if (value === null || value === undefined) {
      return false
    }

    const itemText = String(value).trim()
    return itemText !== "" && itemText !== "0"
  })
}

function hasMarkerInRow(
  preview: SanitizedSheetPreview,
  rowIndex: number,
  cols: number[],
  marker: string
) {
  const target = marker.trim().toUpperCase()

  return cols.slice(0, Math.min(cols.length, 8)).some((colIndex) => {
    const value = getSanitizedCellValue(preview.worksheet, rowIndex, colIndex)
    return typeof value === "string" && value.trim().toUpperCase() === target
  })
}

function normalizeItemHeaderRow(
  preview: SanitizedSheetPreview,
  rows: number[],
  cols: number[]
) {
  const itemRow = rows.find((rowIndex) => hasMarkerInRow(preview, rowIndex, cols, "ITEM"))
  if (itemRow === undefined || cols.length === 0) {
    return preview.worksheet
  }

  const itemCol = cols.find((colIndex) => {
    const value = getSanitizedCellValue(preview.worksheet, itemRow, colIndex)
    return typeof value === "string" && value.trim().toUpperCase() === "ITEM"
  })

  if (itemCol === undefined) {
    return preview.worksheet
  }

  const worksheetCopy: XLSX.WorkSheet = { ...preview.worksheet }
  const lineCol = cols[0]
  const metaCols = cols.filter((colIndex) => colIndex <= itemCol)
  const itemNoCol = metaCols.length >= 2 ? metaCols[1] : undefined

  for (const colIndex of cols) {
    const address = XLSX.utils.encode_cell({ r: itemRow, c: colIndex })
    if (colIndex === lineCol) {
      worksheetCopy[address] = { t: "s", v: "LINE" }
      continue
    }

    if (itemNoCol !== undefined && colIndex === itemNoCol) {
      worksheetCopy[address] = { t: "s", v: "ITEM NO" }
      continue
    }

    if (colIndex === itemCol) {
      worksheetCopy[address] = { t: "s", v: "ITEM" }
      continue
    }

    delete worksheetCopy[address]
  }

  return worksheetCopy
}

function findDateColumnsFromTglRow(
  preview: SanitizedSheetPreview,
  rows: number[],
  cols: number[]
) {
  const tglRow = rows.find((rowIndex) => hasMarkerInRow(preview, rowIndex, cols, "TGL"))

  if (tglRow === undefined) {
    return []
  }

  return cols.filter((colIndex) => {
    const value = getSanitizedCellValue(preview.worksheet, tglRow, colIndex)
    return value instanceof Date
  })
}

function removeRowsWithZeroOrEmptyDateSum(
  preview: SanitizedSheetPreview,
  rows: number[],
  cols: number[],
  dateColIndexes: number[]
) {
  return rows.filter((rowIndex) => {
    if (
      hasMarkerInRow(preview, rowIndex, cols, "TGL") ||
      hasMarkerInRow(preview, rowIndex, cols, "HARI") ||
      hasMarkerInRow(preview, rowIndex, cols, "ITEM")
    ) {
      return true
    }

    const dateSum = sumRoundedDateValues(preview, rowIndex, dateColIndexes)
    return Math.abs(dateSum) >= 1e-9
  })
}

function filterRowsByAllowedRpWaferLines(
  preview: SanitizedSheetPreview,
  rows: number[],
  cols: number[]
) {
  if (cols.length === 0) {
    return rows
  }

  const lineCol = cols[0]

  return rows.filter((rowIndex) => {
    if (
      hasMarkerInRow(preview, rowIndex, cols, "TGL") ||
      hasMarkerInRow(preview, rowIndex, cols, "HARI") ||
      hasMarkerInRow(preview, rowIndex, cols, "ITEM")
    ) {
      return true
    }

    const lineValue = getSanitizedCellValue(preview.worksheet, rowIndex, lineCol)
    const lineNumber = parseLineNumber(lineValue)
    if (lineNumber === null) {
      return false
    }

    return RP_WAFER_ALLOWED_LINES.has(lineNumber)
  })
}

function parseLineNumber(value: string | number | boolean | Date | null) {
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

function romanToNumber(value: string) {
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

function sumRoundedDateValues(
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

function toRoundedNumber(value: string | number | boolean | Date | null) {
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

function readString(worksheet: XLSX.WorkSheet, address: string) {
  const raw = worksheet[address]?.v
  if (raw === null || raw === undefined) {
    return ""
  }
  return String(raw).trim().toUpperCase()
}

function getDatePartsInJakarta(value: Date) {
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

function formatDateToMonthKey(value: Date) {
  const parts = getDatePartsInJakarta(value)
  return `${parts.year}-${String(parts.month + 1).padStart(2, "0")}`
}

function parseMonthKey(monthKey?: string) {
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
