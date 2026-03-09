import * as XLSX from "xlsx-js-style"

import {
  getSanitizedCellValue,
  type SanitizedSheetPreview,
} from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG, markerMatches } from "@/features/production-flow/input/config"

import {
  findDateColumnsFromTglRow,
  findVisibleRowIndexByMarker,
  getDatePartsInJakarta,
  getWorksheetCell,
  hasMarkerInRow,
  isItemRow,
  mapDayCode,
  normalizeRpWaferHeaderDate,
  parseLineNumber,
  parseMonthKey,
  pickDominantMonthYear,
  sumRoundedDateValues,
} from "./rp-wafer-utils"

const PRESET_MARKERS = DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.markers
const MARKER_TGL = PRESET_MARKERS.tgl.primary
const MARKER_HARI = PRESET_MARKERS.hari.primary
const MARKER_ITEM = PRESET_MARKERS.item.primary

/**
 * Apply RP Wafer filtering to a sanitized sheet preview.
 * @param allowedLines - Active line numbers to keep. `undefined` = skip LINE filtering (keep all rows).
 */
export function applyRpWaferFilter(preview: SanitizedSheetPreview, monthKey?: string, allowedLines?: Set<number>): SanitizedSheetPreview {
  const tglIndex = findVisibleRowIndexByMarker(preview, MARKER_TGL)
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
      return markerMatches(value, PRESET_MARKERS.hari)
    })
  )

  const itemRow = filteredRows.find((rowIndex) =>
    preview.visibleCols.slice(0, Math.min(preview.visibleCols.length, 8)).some((colIndex) => {
      const value = getSanitizedCellValue(preview.worksheet, rowIndex, colIndex)
      return markerMatches(value, PRESET_MARKERS.item)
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

  if (monthTarget && dateColsInMonth.length === 0) {
    const headerRows = filteredRows.filter((rowIndex) => {
      return (
        hasMarkerInRow(preview, rowIndex, preview.visibleCols, MARKER_TGL) ||
        hasMarkerInRow(preview, rowIndex, preview.visibleCols, MARKER_HARI) ||
        hasMarkerInRow(preview, rowIndex, preview.visibleCols, MARKER_ITEM)
      )
    })

    return {
      ...preview,
      visibleRows: headerRows.length > 0 ? headerRows : filteredRows.slice(0, DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.pivotSchemas["rp-wafer"].headerRowCount),
      report: {
        ...preview.report,
        rowsWritten:
          headerRows.length > 0
            ? headerRows.length
            : Math.min(DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.pivotSchemas["rp-wafer"].headerRowCount, filteredRows.length),
      },
    }
  }

  const firstDateVisibleIndex = colInfo.findIndex((col) => selectedDateCols.includes(col.colIndex))
  const itemMarkerCol = colInfo.find((col) => {
    return markerMatches(col.itemValue, PRESET_MARKERS.item)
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
      return markerMatches(tglText, PRESET_MARKERS.grand) || markerMatches(hariText, PRESET_MARKERS.total)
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

  const lineFilteredRows = allowedLines
    ? filterRowsByAllowedRpWaferLines(
        previewAfterLineNormalization,
        cleanedRows,
        filteredCols,
        allowedLines
      )
    : cleanedRows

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
      hasMarkerInRow(preview, rowIndex, cols, MARKER_TGL) ||
      hasMarkerInRow(preview, rowIndex, cols, MARKER_HARI) ||
      hasMarkerInRow(preview, rowIndex, cols, MARKER_ITEM)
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

function removeZeroOrEmptyItemRows(
  preview: SanitizedSheetPreview,
  rows: number[],
  cols: number[]
) {
  const tglRow = rows.find((rowIndex) => hasMarkerInRow(preview, rowIndex, cols, MARKER_TGL))
  const hariRow = rows.find((rowIndex) => hasMarkerInRow(preview, rowIndex, cols, MARKER_HARI))
  const itemRow = rows.find((rowIndex) => hasMarkerInRow(preview, rowIndex, cols, MARKER_ITEM))

  if (itemRow === undefined) {
    return rows
  }

  const itemNameCol = cols.find((colIndex) => {
    const value = getSanitizedCellValue(preview.worksheet, itemRow, colIndex)
    return markerMatches(value, PRESET_MARKERS.item)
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

function normalizeItemHeaderRow(
  preview: SanitizedSheetPreview,
  rows: number[],
  cols: number[]
) {
  const itemRow = rows.find((rowIndex) => hasMarkerInRow(preview, rowIndex, cols, MARKER_ITEM))
  if (itemRow === undefined || cols.length === 0) {
    return preview.worksheet
  }

  const itemCol = cols.find((colIndex) => {
    const value = getSanitizedCellValue(preview.worksheet, itemRow, colIndex)
    return markerMatches(value, PRESET_MARKERS.item)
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
      worksheetCopy[address] = { t: "s", v: MARKER_ITEM }
      continue
    }

    delete worksheetCopy[address]
  }

  return worksheetCopy
}

function removeRowsWithZeroOrEmptyDateSum(
  preview: SanitizedSheetPreview,
  rows: number[],
  cols: number[],
  dateColIndexes: number[]
) {
  return rows.filter((rowIndex) => {
    if (
      hasMarkerInRow(preview, rowIndex, cols, MARKER_TGL) ||
      hasMarkerInRow(preview, rowIndex, cols, MARKER_HARI) ||
      hasMarkerInRow(preview, rowIndex, cols, MARKER_ITEM)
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
  cols: number[],
  allowedLines: Set<number>
) {
  if (cols.length === 0) {
    return rows
  }

  const lineCol = cols[0]

  return rows.filter((rowIndex) => {
    if (
      hasMarkerInRow(preview, rowIndex, cols, MARKER_TGL) ||
      hasMarkerInRow(preview, rowIndex, cols, MARKER_HARI) ||
      hasMarkerInRow(preview, rowIndex, cols, MARKER_ITEM)
    ) {
      return true
    }

    const lineValue = getSanitizedCellValue(preview.worksheet, rowIndex, lineCol)
    const lineNumber = parseLineNumber(lineValue)
    if (lineNumber === null) {
      return false
    }

    return allowedLines.has(lineNumber)
  })
}
