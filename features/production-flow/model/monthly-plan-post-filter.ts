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

  return {
    ...preview,
    visibleRows: filteredRows,
    visibleCols: filteredCols,
    report: {
      ...preview.report,
      rowsWritten: filteredRows.length,
      colsWritten: filteredCols.length,
    },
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

function readString(worksheet: XLSX.WorkSheet, address: string) {
  const raw = worksheet[address]?.v
  if (raw === null || raw === undefined) {
    return ""
  }
  return String(raw).trim().toUpperCase()
}
