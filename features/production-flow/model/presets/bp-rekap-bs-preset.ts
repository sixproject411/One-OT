import * as XLSX from "xlsx"

import { getSanitizedCellValue, type SanitizedSheetPreview } from "@/features/production-flow/model/xlsx-preview-sanitizer"

const REKAP_BS_SHEET = "REKAP_BS"
const BULANAN_SHEET = "Bulanan"
const BULANAN_TITLE = "LAPORAN BULANAN PEMAKAIAN BAHAN PACKING"

export interface BpRekapBsPreviewTableModel {
  aoa: Array<Array<string | number | boolean | Date | null>>
  rowPosByActual: Map<number, number>
  colPosByActual: Map<number, number>
}

interface ApplyBpRekapBsPresetResult {
  previewsBySheet: Record<string, SanitizedSheetPreview>
  defaultSheetName: string
}

export function isBpRekapBsWorkbook(workbook: XLSX.WorkBook) {
  const rekapBsSheetName = findSheetName(workbook, REKAP_BS_SHEET)
  if (!rekapBsSheetName) {
    return false
  }

  const bulananSheetName = findSheetName(workbook, BULANAN_SHEET)
  if (!bulananSheetName) {
    return false
  }

  const bulananSheet = workbook.Sheets[bulananSheetName]
  if (!bulananSheet) {
    return false
  }

  const title = readString(bulananSheet, "A2")
  return title.includes(BULANAN_TITLE)
}

export function applyBpRekapBsPreset(
  workbook: XLSX.WorkBook,
  previewsBySheet: Record<string, SanitizedSheetPreview>,
  defaultSheetName: string
): ApplyBpRekapBsPresetResult {
  const rekapBsSheetName = findSheetName(workbook, REKAP_BS_SHEET)
  if (!rekapBsSheetName) {
    return {
      previewsBySheet,
      defaultSheetName,
    }
  }

  const preview = previewsBySheet[rekapBsSheetName]
  if (!preview) {
    return {
      previewsBySheet,
      defaultSheetName,
    }
  }

  const forcedFullPreview = forceFullVisibleRange(preview)

  return {
    previewsBySheet: { [rekapBsSheetName]: forcedFullPreview },
    defaultSheetName: rekapBsSheetName,
  }
}

export function buildBpRekapBsPreviewTableModel(preview: SanitizedSheetPreview): BpRekapBsPreviewTableModel {
  const rowPosByActual = new Map<number, number>()
  const colPosByActual = new Map<number, number>()

  preview.visibleRows.forEach((actual, pos) => rowPosByActual.set(actual, pos))
  preview.visibleCols.forEach((actual, pos) => colPosByActual.set(actual, pos))

  const aoa = preview.visibleRows.map((actualRow) => {
    return preview.visibleCols.map((actualCol) => getBpRekapBsCellValue(preview, actualRow, actualCol))
  })

  return {
    aoa,
    rowPosByActual,
    colPosByActual,
  }
}

function forceFullVisibleRange(preview: SanitizedSheetPreview): SanitizedSheetPreview {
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

function getBpRekapBsCellValue(preview: SanitizedSheetPreview, actualRow: number, actualCol: number) {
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
