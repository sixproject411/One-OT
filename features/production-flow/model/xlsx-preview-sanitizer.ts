import * as XLSX from "xlsx-js-style"

import { findSheet } from "@/features/production-flow/model/xlsx-sheet-utils"

const EMPTY_TOKENS = new Set(["", "-", "KOSONG"])

export interface SanitizerOptions {
  rowScanCol: number
  rowEmptyStreakStop: number
  rowBuffer: number
  maxSourceRows: number
  maxSourceCols: number
  trimTrailingEmptyCols: boolean
  colSampleRowsMax: number
  colBuffer: number
  colMinNonEmptyCells: number
}

export interface SanitizedSheetReport {
  sheetName: string
  sourceMaxRow: number
  sourceMaxCol: number
  effectiveMaxRow: number
  hiddenRowsSkipped: number
  hiddenColsSkipped: number
  rowsWritten: number
  colsWritten: number
  emptyRowsDropped: number
  errorCellsBlanked: number
  cellsWrittenNonEmpty: number
  formulaCellsWithoutCachedValue: number
}

export interface SanitizedSheetPreview {
  sheetName: string
  worksheet: XLSX.WorkSheet
  visibleRows: number[]
  visibleCols: number[]
  report: SanitizedSheetReport
}

export interface WorkbookSanitizationResult {
  workbook: XLSX.WorkBook
  previewsBySheet: Record<string, SanitizedSheetPreview>
  sheetReports: SanitizedSheetReport[]
  defaultSheetName: string
}

interface NormalizedValueResult {
  value: string | number | boolean | Date | null
  reason: "error" | "empty_token" | null
}

interface SheetScore {
  sheetName: string
  score: number
}

export const DEFAULT_SANITIZER_OPTIONS: SanitizerOptions = {
  rowScanCol: 0,
  rowEmptyStreakStop: 200,
  rowBuffer: 50,
  maxSourceRows: 0,
  maxSourceCols: 0,
  trimTrailingEmptyCols: true,
  colSampleRowsMax: 200,
  colBuffer: 1,
  colMinNonEmptyCells: 2,
}

export function sanitizeWorkbookForPreview(
  workbook: XLSX.WorkBook,
  options: SanitizerOptions = DEFAULT_SANITIZER_OPTIONS
): WorkbookSanitizationResult {
  const previewsBySheet: Record<string, SanitizedSheetPreview> = {}
  const sheetReports: SanitizedSheetReport[] = []

  for (const sheetName of workbook.SheetNames) {
    const worksheet = findSheet(workbook, sheetName)
    if (!worksheet) {
      continue
    }

    const preview = sanitizeSheetForPreview(sheetName, worksheet, options)
    previewsBySheet[sheetName] = preview
    sheetReports.push(preview.report)
  }

  const defaultSheetName = pickBestSheetName(sheetReports)

  return {
    workbook,
    previewsBySheet,
    sheetReports,
    defaultSheetName,
  }
}

export function sanitizeSheetForPreview(
  sheetName: string,
  worksheet: XLSX.WorkSheet,
  options: SanitizerOptions
): SanitizedSheetPreview {
  const range = getRange(worksheet)
  const sourceMaxRow = range.e.r + 1
  const sourceMaxCol = range.e.c + 1
  const upperRowLimit =
    options.maxSourceRows > 0
      ? Math.min(range.e.r, options.maxSourceRows - 1)
      : range.e.r
  const upperColLimit =
    options.maxSourceCols > 0
      ? Math.min(range.e.c, options.maxSourceCols - 1)
      : range.e.c

  const { visibleRows, hiddenRowsSkipped } = collectVisibleRows(
    worksheet,
    range.s.r,
    upperRowLimit
  )
  const { visibleCols, hiddenColsSkipped } = collectVisibleCols(
    worksheet,
    range.s.c,
    upperColLimit
  )

  if (visibleRows.length === 0 || visibleCols.length === 0) {
    return {
      sheetName,
      worksheet,
      visibleRows: [],
      visibleCols: [],
      report: {
        sheetName,
        sourceMaxRow,
        sourceMaxCol,
        effectiveMaxRow: 0,
        hiddenRowsSkipped,
        hiddenColsSkipped,
        rowsWritten: 0,
        colsWritten: visibleCols.length,
        emptyRowsDropped: 0,
        errorCellsBlanked: 0,
        cellsWrittenNonEmpty: 0,
        formulaCellsWithoutCachedValue: 0,
      },
    }
  }

  const probeCols = buildProbeCols(visibleCols, options.rowScanCol)
  const effectiveRows = computeEffectiveRows(
    worksheet,
    visibleRows,
    probeCols,
    options.rowEmptyStreakStop,
    options.rowBuffer
  )
  const effectiveCols = options.trimTrailingEmptyCols
    ? computeEffectiveCols(
        worksheet,
        visibleCols,
        effectiveRows,
        options.colSampleRowsMax,
        options.colBuffer,
        options.colMinNonEmptyCells
      )
    : visibleCols

  if (effectiveCols.length === 0) {
    return {
      sheetName,
      worksheet,
      visibleRows: [],
      visibleCols: [],
      report: {
        sheetName,
        sourceMaxRow,
        sourceMaxCol,
        effectiveMaxRow: 0,
        hiddenRowsSkipped,
        hiddenColsSkipped,
        rowsWritten: 0,
        colsWritten: 0,
        emptyRowsDropped: 0,
        errorCellsBlanked: 0,
        cellsWrittenNonEmpty: 0,
        formulaCellsWithoutCachedValue: 0,
      },
    }
  }

  let errorCellsBlanked = 0
  let emptyRowsDropped = 0
  let cellsWrittenNonEmpty = 0
  let formulaCellsWithoutCachedValue = 0

  const sanitizedRows: number[] = []
  for (const rowIndex of effectiveRows) {
    let rowHasValue = false

    for (const colIndex of effectiveCols) {
      const cell = getCell(worksheet, rowIndex, colIndex)
      const normalized = normalizeCellValue(cell?.v, cell?.t)

      if (normalized.reason === "error") {
        errorCellsBlanked += 1
      }

      if (cell?.f && normalized.value === null) {
        formulaCellsWithoutCachedValue += 1
      }

      if (normalized.value !== null) {
        rowHasValue = true
        cellsWrittenNonEmpty += 1
      }
    }

    if (rowHasValue) {
      sanitizedRows.push(rowIndex)
    } else {
      emptyRowsDropped += 1
    }
  }

  const effectiveMaxRow = sanitizedRows.length > 0 ? sanitizedRows[sanitizedRows.length - 1] + 1 : 0

  return {
    sheetName,
    worksheet,
    visibleRows: sanitizedRows,
    visibleCols: effectiveCols,
    report: {
      sheetName,
      sourceMaxRow,
      sourceMaxCol,
      effectiveMaxRow,
      hiddenRowsSkipped,
      hiddenColsSkipped,
      rowsWritten: sanitizedRows.length,
      colsWritten: effectiveCols.length,
      emptyRowsDropped,
      errorCellsBlanked,
      cellsWrittenNonEmpty,
      formulaCellsWithoutCachedValue,
    },
  }
}

function pickBestSheetName(sheetReports: SanitizedSheetReport[]): string {
  if (sheetReports.length === 0) {
    return ""
  }

  const scores: SheetScore[] = sheetReports.map((report) => {
    const dataDensity = report.rowsWritten * report.colsWritten
    const structureScore = report.rowsWritten * 10 + report.colsWritten
    const penalty = report.formulaCellsWithoutCachedValue > 0 ? 5 : 0

    return {
      sheetName: report.sheetName,
      score: structureScore + Math.min(dataDensity, 5000) - penalty,
    }
  })

  scores.sort((a, b) => b.score - a.score)
  return scores[0]?.sheetName ?? sheetReports[0].sheetName
}

function collectVisibleRows(
  worksheet: XLSX.WorkSheet,
  startRow: number,
  endRow: number
) {
  const rowMeta = worksheet["!rows"]
  const visibleRows: number[] = []
  let hiddenRowsSkipped = 0

  for (let row = startRow; row <= endRow; row += 1) {
    if (rowMeta?.[row]?.hidden === true) {
      hiddenRowsSkipped += 1
      continue
    }

    visibleRows.push(row)
  }

  return {
    visibleRows,
    hiddenRowsSkipped,
  }
}

function collectVisibleCols(
  worksheet: XLSX.WorkSheet,
  startCol: number,
  endCol: number
) {
  const colMeta = worksheet["!cols"]
  const visibleCols: number[] = []
  let hiddenColsSkipped = 0

  for (let col = startCol; col <= endCol; col += 1) {
    if (colMeta?.[col]?.hidden === true) {
      hiddenColsSkipped += 1
      continue
    }

    visibleCols.push(col)
  }

  return {
    visibleCols,
    hiddenColsSkipped,
  }
}

function buildProbeCols(visibleCols: number[], rowScanCol: number): number[] {
  const probeCols = visibleCols.slice(0, 10)

  if (probeCols.length === 0) {
    return probeCols
  }

  if (visibleCols.includes(rowScanCol) && !probeCols.includes(rowScanCol)) {
    probeCols.push(rowScanCol)
  }

  return probeCols
}

function computeEffectiveRows(
  worksheet: XLSX.WorkSheet,
  visibleRows: number[],
  probeCols: number[],
  rowEmptyStreakStop: number,
  rowBuffer: number
): number[] {
  if (visibleRows.length === 0 || probeCols.length === 0) {
    return []
  }

  let dataStarted = false
  let emptyStreak = 0
  let lastNonEmptyIndex = -1

  for (let index = 0; index < visibleRows.length; index += 1) {
    const rowIndex = visibleRows[index]

    const hasData = probeCols.some((colIndex) => {
      const cell = getCell(worksheet, rowIndex, colIndex)
      return normalizeCellValue(cell?.v, cell?.t).value !== null
    })

    if (hasData) {
      dataStarted = true
      emptyStreak = 0
      lastNonEmptyIndex = index
      continue
    }

    if (!dataStarted) {
      continue
    }

    emptyStreak += 1
    if (emptyStreak >= rowEmptyStreakStop) {
      break
    }
  }

  if (lastNonEmptyIndex < 0) {
    return visibleRows.slice(0, Math.min(visibleRows.length, rowBuffer))
  }

  const endIndex = Math.min(visibleRows.length - 1, lastNonEmptyIndex + Math.max(0, rowBuffer))
  return visibleRows.slice(0, endIndex + 1)
}

function computeEffectiveCols(
  worksheet: XLSX.WorkSheet,
  visibleCols: number[],
  effectiveRows: number[],
  colSampleRowsMax: number,
  colBuffer: number,
  colMinNonEmptyCells: number
): number[] {
  if (visibleCols.length === 0) {
    return []
  }

  if (effectiveRows.length === 0) {
    return visibleCols.slice(0, Math.min(visibleCols.length, 10))
  }

  const sampleLimit = Math.max(1, colSampleRowsMax)
  const sampleRows = buildColumnSampleRows(effectiveRows, sampleLimit)
  const minNonEmpty = Math.max(1, colMinNonEmptyCells)
  let lastNonEmptyPos = -1

  for (let colPos = visibleCols.length - 1; colPos >= 0; colPos -= 1) {
    const colIndex = visibleCols[colPos]
    let nonEmptyCount = 0
    for (const rowIndex of sampleRows) {
      if (!hasMeaningfulCell(worksheet, rowIndex, colIndex)) {
        continue
      }

      nonEmptyCount += 1
      if (nonEmptyCount >= minNonEmpty) {
        break
      }
    }

    const hasData = nonEmptyCount >= minNonEmpty
    if (hasData) {
      lastNonEmptyPos = colPos
      break
    }
  }

  if (lastNonEmptyPos < 0) {
    return visibleCols.slice(0, Math.min(visibleCols.length, 10))
  }

  const bufferedEnd = Math.min(
    visibleCols.length - 1,
    lastNonEmptyPos + Math.max(0, colBuffer)
  )
  return visibleCols.slice(0, bufferedEnd + 1)
}

function buildColumnSampleRows(effectiveRows: number[], sampleLimit: number): number[] {
  const sampled = new Set<number>()

  const headerRows = Math.min(20, sampleLimit)
  for (let index = 0; index < headerRows; index += 1) {
    sampled.add(index)
  }

  const fromEffectiveRows = effectiveRows.slice(0, Math.min(effectiveRows.length, sampleLimit))
  for (const rowIndex of fromEffectiveRows) {
    sampled.add(rowIndex)
    if (sampled.size >= sampleLimit) {
      break
    }
  }

  return Array.from(sampled)
}

function hasMeaningfulCell(worksheet: XLSX.WorkSheet, row: number, col: number): boolean {
  const cell = getCell(worksheet, row, col)
  if (!cell) {
    return false
  }

  if (cell.t === "e") {
    return false
  }

  const display = typeof cell.w === "string" ? cell.w.trim() : ""
  if (display.startsWith("#")) {
    return false
  }
  if (display !== "") {
    return true
  }

  return normalizeCellValue(cell.v).value !== null
}

function getCell(worksheet: XLSX.WorkSheet, row: number, col: number) {
  const address = XLSX.utils.encode_cell({ r: row, c: col })
  return worksheet[address]
}

function normalizeCellValue(value: unknown, cellType?: string): NormalizedValueResult {
  if (value === null || value === undefined) {
    return { value: null, reason: null }
  }

  if (cellType === "e") {
    return { value: null, reason: "error" }
  }

  if (value instanceof Date) {
    return { value, reason: null }
  }

  if (typeof value === "string") {
    const trimmed = value.trim()
    if (trimmed.startsWith("#")) {
      return { value: null, reason: "error" }
    }

    if (EMPTY_TOKENS.has(trimmed.toUpperCase())) {
      return { value: null, reason: "empty_token" }
    }

    return { value: trimmed, reason: null }
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return { value, reason: null }
  }

  return { value: String(value), reason: null }
}

function getRange(worksheet: XLSX.WorkSheet) {
  const ref = worksheet["!ref"]
  if (!ref) {
    return XLSX.utils.decode_range("A1:A1")
  }

  return XLSX.utils.decode_range(ref)
}

export function getPreviewCellDisplay(
  worksheet: XLSX.WorkSheet,
  row: number,
  col: number
): string {
  const normalized = getSanitizedCellValue(worksheet, row, col)

  if (normalized === null) {
    return ""
  }

  if (normalized instanceof Date) {
    return formatDateJakarta(normalized)
  }

  return String(normalized)
}

export function getSanitizedCellValue(
  worksheet: XLSX.WorkSheet,
  row: number,
  col: number
): string | number | boolean | Date | null {
  const cell = getCell(worksheet, row, col)
  return normalizeCellValue(cell?.v, cell?.t).value
}

export function buildSanitizedSheetAoA(
  preview: SanitizedSheetPreview
): Array<Array<string | number | boolean | Date | null>> {
  return preview.visibleRows.map((rowIndex) => {
    return preview.visibleCols.map((colIndex) => {
      const cell = getCell(preview.worksheet, rowIndex, colIndex)
      return normalizeCellValue(cell?.v, cell?.t).value
    })
  })
}

export function formatDateJakarta(value: Date) {
  return value.toLocaleDateString("en-US", { timeZone: "Asia/Jakarta" })
}
