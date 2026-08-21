import * as XLSX from "xlsx-js-style"

import { getSanitizedCellValue, type SanitizedSheetPreview } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { findSheet } from "@/features/production-flow/model/xlsx-sheet-utils"

type EepeWorkbookKind = "daily" | "weekly"

export interface NormalizeEepeWorkbookResult {
  workbook: XLSX.WorkBook
  kind: EepeWorkbookKind
}

export interface EepePreviewTableModel {
  aoa: Array<Array<string | number | boolean | Date | null>>
  rowPosByActual: Map<number, number>
  colPosByActual: Map<number, number>
}

const PERIODICALLY = "PERIODICALLY"
const PERSHIFT = "PERSHIFT"
const SHEET1 = "Sheet1"

export function isEepeWorkbook(workbook: XLSX.WorkBook) {
  const hasPershift = Boolean(findSheetName(workbook, PERSHIFT))

  const periodicallySheetName = findSheetName(workbook, PERIODICALLY)
  if (hasPershift && periodicallySheetName) {
    return true
  }

  if (periodicallySheetName) {
    const periodicallySheet = findSheet(workbook, periodicallySheetName)
    if (periodicallySheet && hasEepePeriodicHeader(periodicallySheet)) {
      return true
    }
  }

  const sheet1Name = findSheetName(workbook, SHEET1)
  if (!sheet1Name) {
    return false
  }

  const sheet1 = findSheet(workbook, sheet1Name)
  return Boolean(sheet1 && hasEepePeriodicHeader(sheet1))
}

export function normalizeEepeWorkbookStrict(workbook: XLSX.WorkBook): NormalizeEepeWorkbookResult | null {
  const periodicName = findSheetName(workbook, PERIODICALLY)
  const pershiftName = findSheetName(workbook, PERSHIFT)

  if (pershiftName) {
    if (!periodicName) {
      return null
    }

    return {
      workbook: buildWorkbook(workbook, periodicName, pershiftName),
      kind: "daily",
    }
  }

  const fallbackSheet1 = findSheetName(workbook, SHEET1)
  const weeklyPeriodicName = periodicName ?? fallbackSheet1

  if (!weeklyPeriodicName) {
    return null
  }

  return {
    workbook: buildWorkbook(workbook, weeklyPeriodicName, null),
    kind: "weekly",
  }
}

export function buildEepePreviewTableModel(preview: SanitizedSheetPreview): EepePreviewTableModel {
  const rowPosByActual = new Map<number, number>()
  const colPosByActual = new Map<number, number>()

  preview.visibleRows.forEach((actual, pos) => rowPosByActual.set(actual, pos))
  preview.visibleCols.forEach((actual, pos) => colPosByActual.set(actual, pos))

  const aoa = preview.visibleRows.map((actualRow) => {
    return preview.visibleCols.map((actualCol) => getEepeCellValue(preview, actualRow, actualCol))
  })

  return {
    aoa,
    rowPosByActual,
    colPosByActual,
  }
}

function buildWorkbook(
  sourceWorkbook: XLSX.WorkBook,
  periodicSheetName: string,
  pershiftSheetName: string | null
) {
  const nextWorkbook = XLSX.utils.book_new()

  const periodicSheet = findSheet(sourceWorkbook, periodicSheetName)
  if (!periodicSheet) {
    throw new Error("Sheet PERIODICALLY tidak ditemukan")
  }
  XLSX.utils.book_append_sheet(nextWorkbook, periodicSheet, PERIODICALLY)

  if (pershiftSheetName) {
    const pershiftSheet = findSheet(sourceWorkbook, pershiftSheetName)
    if (pershiftSheet) {
      XLSX.utils.book_append_sheet(nextWorkbook, pershiftSheet, PERSHIFT)
    }
  }

  return nextWorkbook
}

function hasEepePeriodicHeader(worksheet: XLSX.WorkSheet) {
  const rangeRef = worksheet["!ref"]
  if (!rangeRef) {
    return false
  }

  const range = XLSX.utils.decode_range(rangeRef)
  const maxRow = Math.min(range.e.r, 40)

  for (let row = range.s.r; row <= maxRow; row += 1) {
    const no = readString(worksheet, XLSX.utils.encode_cell({ r: row, c: 0 }))
    const sat = readString(worksheet, XLSX.utils.encode_cell({ r: row, c: 1 }))
    if (no === "NO" && sat.includes("SAT")) {
      return true
    }
  }

  return false
}

function getEepeCellValue(preview: SanitizedSheetPreview, actualRow: number, actualCol: number) {
  const address = XLSX.utils.encode_cell({ r: actualRow, c: actualCol })
  const cell = preview.worksheet[address]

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

  if (typeof cell.v === "string" && cell.v.trim().startsWith("#")) {
    return null
  }

  return getSanitizedCellValue(preview.worksheet, actualRow, actualCol)
}

function readString(worksheet: XLSX.WorkSheet, address: string) {
  const raw = worksheet[address]?.v
  if (raw === null || raw === undefined) {
    return ""
  }
  return String(raw).trim().toUpperCase()
}

function findSheetName(workbook: XLSX.WorkBook, expectedName: string) {
  const target = expectedName.trim().toUpperCase()
  return workbook.SheetNames.find((sheetName) => sheetName.trim().toUpperCase() === target) ?? null
}
