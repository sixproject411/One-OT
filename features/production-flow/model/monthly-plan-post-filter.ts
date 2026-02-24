import * as XLSX from "xlsx"

import {
  getSanitizedCellValue,
  type SanitizedSheetPreview,
} from "@/features/production-flow/model/monthly-plan-sanitizer"

export type MonthlyPlanPresetMode = "auto" | "none" | "rp-wafer"
export type MonthlyPlanPresetId = "none" | "rp-wafer"

interface ApplyPresetParams {
  workbook: XLSX.WorkBook
  previewsBySheet: Record<string, SanitizedSheetPreview>
  defaultSheetName: string
  mode: MonthlyPlanPresetMode
}

interface ApplyPresetResult {
  previewsBySheet: Record<string, SanitizedSheetPreview>
  defaultSheetName: string
  detectedPreset: MonthlyPlanPresetId
}

export function applyPresetPostFilter({
  workbook,
  previewsBySheet,
  defaultSheetName,
  mode,
}: ApplyPresetParams): ApplyPresetResult {
  const detectedPreset: MonthlyPlanPresetId =
    mode === "auto" ? detectPreset(workbook) : mode === "rp-wafer" ? "rp-wafer" : "none"

  if (detectedPreset !== "rp-wafer") {
    return {
      previewsBySheet,
      defaultSheetName,
      detectedPreset,
    }
  }

  const targetSheet = pickRpWaferSheetName(workbook) ?? defaultSheetName
  const targetPreview = previewsBySheet[targetSheet]

  if (!targetPreview) {
    return {
      previewsBySheet,
      defaultSheetName,
      detectedPreset,
    }
  }

  const filtered = applyRpWaferFilter(targetPreview)

  return {
    previewsBySheet: {
      ...previewsBySheet,
      [targetSheet]: filtered,
    },
    defaultSheetName: targetSheet,
    detectedPreset,
  }
}

export function detectPreset(workbook: XLSX.WorkBook): MonthlyPlanPresetId {
  const sheetName = pickRpWaferSheetName(workbook)
  if (!sheetName) {
    return "none"
  }

  const worksheet = workbook.Sheets[sheetName]
  if (!worksheet) {
    return "none"
  }

  const a1 = readString(worksheet, "A1")
  if (!a1.includes("RENCANA PRODUKSI HARIAN")) {
    return "none"
  }

  return "rp-wafer"
}

function pickRpWaferSheetName(workbook: XLSX.WorkBook): string | null {
  const exact = workbook.SheetNames.find((sheet) => sheet.trim().toLowerCase() === "rp feb 26 revisi")
  if (exact) {
    return exact
  }

  return workbook.SheetNames.find((sheet) => /^rp\s+/i.test(sheet)) ?? null
}

function applyRpWaferFilter(preview: SanitizedSheetPreview): SanitizedSheetPreview {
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
    const tglValue = getSanitizedCellValue(preview.worksheet, tglRow, colIndex)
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

  const dateColsInMonth = dominantMonthYear
    ? dateCols
        .filter((col) => {
          const date = col.tglValue as Date
          return date.getFullYear() === dominantMonthYear.year && date.getMonth() === dominantMonthYear.month
        })
        .map((col) => col.colIndex)
    : dateCols.map((col) => col.colIndex)

  const firstDateVisibleIndex = colInfo.findIndex((col) => dateColsInMonth.includes(col.colIndex))

  const leftMetaCols =
    firstDateVisibleIndex > 0
      ? colInfo.slice(0, firstDateVisibleIndex).map((col) => col.colIndex)
      : colInfo.slice(0, Math.min(3, colInfo.length)).map((col) => col.colIndex)

  const aggregateCols = colInfo
    .filter((col) => {
      const tglText = typeof col.tglValue === "string" ? col.tglValue.trim().toUpperCase() : ""
      const hariText = typeof col.hariValue === "string" ? col.hariValue.trim().toUpperCase() : ""
      return tglText === "GRAND" || hariText === "TOTAL"
    })
    .map((col) => col.colIndex)

  const itemLabelCols = colInfo
    .filter((col) => typeof col.itemValue === "string" && col.itemValue.trim() !== "")
    .map((col) => col.colIndex)

  const selectedCols = new Set<number>([
    ...leftMetaCols,
    ...dateColsInMonth,
    ...aggregateCols,
    ...itemLabelCols,
  ])

  const filteredCols = preview.visibleCols.filter((colIndex) => selectedCols.has(colIndex))
  const collapsed = collapseRepeatedItemRows(preview, filteredRows, filteredCols)
  const cleanedRows = removeZeroOrEmptyItemRows(
    {
      ...preview,
      worksheet: collapsed.worksheet,
      visibleRows: collapsed.rows,
      visibleCols: filteredCols,
    },
    collapsed.rows,
    filteredCols
  )

  return {
    ...preview,
    worksheet: collapsed.worksheet,
    visibleRows: cleanedRows,
    visibleCols: filteredCols,
    report: {
      ...preview.report,
      rowsWritten: cleanedRows.length,
      colsWritten: filteredCols.length,
    },
  }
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

  const primaryItemRow = itemRows[0]
  const redundantRows = new Set(itemRows.slice(1))
  const mergedNotesByCol = new Map<number, string[]>()

  for (const rowIndex of itemRows.slice(1)) {
    for (const colIndex of cols) {
      const value = getSanitizedCellValue(preview.worksheet, rowIndex, colIndex)
      if (typeof value !== "string") {
        continue
      }

      const text = value.trim()
      if (!text || text.toUpperCase() === "ITEM") {
        continue
      }

      const existing = mergedNotesByCol.get(colIndex) ?? []
      if (!existing.some((entry) => entry.toLowerCase() === text.toLowerCase())) {
        existing.push(text)
      }
      mergedNotesByCol.set(colIndex, existing)
    }
  }

  if (mergedNotesByCol.size === 0) {
    return {
      rows: rows.filter((rowIndex) => !redundantRows.has(rowIndex)),
      worksheet: preview.worksheet,
    }
  }

  const worksheetCopy: XLSX.WorkSheet = { ...preview.worksheet }

  for (const [colIndex, mergedValues] of mergedNotesByCol) {
    const current = getSanitizedCellValue(preview.worksheet, primaryItemRow, colIndex)
    const merged = mergeStringValues(
      typeof current === "string" && current.trim().toUpperCase() !== "ITEM"
        ? [current.trim(), ...mergedValues]
        : mergedValues
    )

    if (!merged) {
      continue
    }

    const address = XLSX.utils.encode_cell({ r: primaryItemRow, c: colIndex })
    worksheetCopy[address] = {
      t: "s",
      v: merged,
    }
  }

  return {
    rows: rows.filter((rowIndex) => !redundantRows.has(rowIndex)),
    worksheet: worksheetCopy,
  }
}

function pickDominantMonthYear(dates: Date[]) {
  if (dates.length === 0) {
    return null
  }

  const counts = new Map<string, number>()
  for (const date of dates) {
    const key = `${date.getFullYear()}-${date.getMonth()}`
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

function mergeStringValues(values: string[]) {
  const result: string[] = []

  for (const value of values) {
    const trimmed = value.trim()
    if (!trimmed) {
      continue
    }

    if (!result.some((entry) => entry.toLowerCase() === trimmed.toLowerCase())) {
      result.push(trimmed)
    }
  }

  return result.join(" | ")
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

function readString(worksheet: XLSX.WorkSheet, address: string) {
  const raw = worksheet[address]?.v
  if (raw === null || raw === undefined) {
    return ""
  }
  return String(raw).trim().toUpperCase()
}
