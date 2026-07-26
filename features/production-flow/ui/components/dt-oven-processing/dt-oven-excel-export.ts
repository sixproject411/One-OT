import type { Alignment, Borders, Fill, Font, Workbook } from "exceljs"
import * as XLSX from "xlsx-js-style"

import type { DtOvenStyleConfig } from "@/features/production-flow/data/config/dt-oven-style-firestore"
import {
  DT_OVEN_DATA_START_COL,
  DT_OVEN_HEADER_ROW_COUNT,
  getDtOvenCellTint,
  type DtOvenCellTint,
  type DtOvenRowTint,
} from "@/features/production-flow/ui/lib/dt-oven-processing/dt-oven-processing"
import type { CellValue } from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import { sanitizeFileName, sanitizeSheetNameForExcel } from "@/features/production-flow/ui/lib/shared/dashboard-utils"

interface DtOvenWorkbookSheet {
  aoa: CellValue[][]
  sheetName: string
  sourceAoa?: CellValue[][]
  sourceColumnIndexes?: number[]
}

interface DtOvenExcelExportOptions {
  sourceAoa?: CellValue[][]
  sourceColumnIndexes?: number[]
}

function hexToExcelArgb(hex: string): string {
  return `FF${hex.replace("#", "").toUpperCase()}`
}

function downloadBlobFile(fileName: string, blob: Blob): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = fileName
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

function getRowTint(aoa: CellValue[][], rowIndex: number): DtOvenRowTint {
  if (rowIndex === 0 || rowIndex === 2 || rowIndex === 3) return "header-light"
  if (rowIndex === 1 || rowIndex === 4) return "header-medium"
  if (aoa[rowIndex]?.[0] === "Total") return "total"
  return "none"
}

export function getDtOvenExcelCellValue(aoa: CellValue[][], rowIndex: number, columnIndex: number): CellValue {
  const value = aoa[rowIndex]?.[columnIndex] ?? null
  const isPercentValue = String(aoa[rowIndex]?.[2] ?? "") === "%"
  const isPercentColumn = columnIndex === DT_OVEN_DATA_START_COL - 1 || columnIndex >= DT_OVEN_DATA_START_COL
  if (rowIndex >= DT_OVEN_HEADER_ROW_COUNT && isPercentValue && isPercentColumn && typeof value === "number") return value / 100
  return value
}

export function getDtOvenExcelCellNumberFormat(aoa: CellValue[][], rowIndex: number, columnIndex: number): string | undefined {
  if (rowIndex < DT_OVEN_HEADER_ROW_COUNT) return undefined
  const isPercentValue = String(aoa[rowIndex]?.[2] ?? "") === "%"
  if (columnIndex === DT_OVEN_DATA_START_COL - 1 && isPercentValue) return "[$-en-US]0.00%"
  if (columnIndex >= DT_OVEN_DATA_START_COL) return isPercentValue ? "[$-en-US]0.00%" : "[$-en-US]#,##0"
  return undefined
}

export function getDtOvenExportDataStartColumn(sourceColumnIndexes?: number[]): number {
  if (!sourceColumnIndexes) return DT_OVEN_DATA_START_COL
  const dataStartColumn = sourceColumnIndexes.findIndex((columnIndex) => columnIndex >= DT_OVEN_DATA_START_COL)
  return dataStartColumn === -1 ? sourceColumnIndexes.length : dataStartColumn
}

export function getDtOvenExcelColumnWidth(aoa: CellValue[][], columnIndex: number, dataStartColumn: number): number {
  if (columnIndex >= dataStartColumn) return 12
  return Math.min(40, Math.max(8, ...aoa.map((row) => String(row[columnIndex] ?? "").length + 2)))
}

export function isDtOvenExcelCategoryCell(aoa: CellValue[][], rowIndex: number, columnIndex: number): boolean {
  return columnIndex === 0 && aoa[rowIndex]?.[0] === "Downtime Tidak Terencana"
}

export function getDtOvenExcelCellAlignment(aoa: CellValue[][], rowIndex: number, columnIndex: number): Partial<Alignment> {
  const value = String(aoa[rowIndex]?.[columnIndex] ?? "").trim()
  const isLeftAlignedKpi = columnIndex === 0 && (/^Line\s+\d{1,2}$/i.test(value) || value === "Total")
  return { horizontal: isLeftAlignedKpi ? "left" : "center", vertical: "middle", wrapText: true }
}

function addStyledDtOvenWorksheet(workbook: Workbook, sheet: DtOvenWorkbookSheet, styleConfig: DtOvenStyleConfig): void {
  const rows = sheet.aoa.length
  const cols = sheet.aoa[0]?.length ?? 0
  const sourceAoa = sheet.sourceAoa ?? sheet.aoa
  const dataStartColumn = getDtOvenExportDataStartColumn(sheet.sourceColumnIndexes)
  const topLeftCell = XLSX.utils.encode_cell({ r: DT_OVEN_HEADER_ROW_COUNT, c: dataStartColumn })
  const worksheet = workbook.addWorksheet(sanitizeSheetNameForExcel(sheet.sheetName), {
    views: [{
      state: "frozen",
      xSplit: dataStartColumn,
      ySplit: DT_OVEN_HEADER_ROW_COUNT,
      topLeftCell,
      activeCell: topLeftCell,
    }],
  })

  const border: Partial<Borders> = {
    top: { style: "thin", color: { argb: "FFB0B0B0" } },
    bottom: { style: "thin", color: { argb: "FFB0B0B0" } },
    left: { style: "thin", color: { argb: "FFB0B0B0" } },
    right: { style: "thin", color: { argb: "FFB0B0B0" } },
  }
  const headerFont: Partial<Font> = { name: styleConfig.font, bold: true, size: 10 }
  const fills: Record<Exclude<DtOvenRowTint, "none"> | Exclude<DtOvenCellTint, "none">, Fill> = {
    "header-light": { type: "pattern", pattern: "solid", fgColor: { argb: hexToExcelArgb(styleConfig.row.headerLight.bg) } },
    "header-medium": { type: "pattern", pattern: "solid", fgColor: { argb: hexToExcelArgb(styleConfig.row.headerMedium.bg) } },
    subtotal: { type: "pattern", pattern: "solid", fgColor: { argb: hexToExcelArgb(styleConfig.row.subtotal.bg) } },
    total: { type: "pattern", pattern: "solid", fgColor: { argb: hexToExcelArgb(styleConfig.row.total.bg) } },
    period: { type: "pattern", pattern: "solid", fgColor: { argb: hexToExcelArgb(styleConfig.period.bg) } },
    ytd: { type: "pattern", pattern: "solid", fgColor: { argb: hexToExcelArgb(styleConfig.ytd.bg) } },
    grand: { type: "pattern", pattern: "solid", fgColor: { argb: hexToExcelArgb(styleConfig.grand.bg) } },
    "pct-zero": { type: "pattern", pattern: "solid", fgColor: { argb: hexToExcelArgb(styleConfig.pctZero.bg) } },
    "pct-good": { type: "pattern", pattern: "solid", fgColor: { argb: hexToExcelArgb(styleConfig.pctGood.bg) } },
    "pct-equal": { type: "pattern", pattern: "solid", fgColor: { argb: hexToExcelArgb(styleConfig.pctEqual.bg) } },
    "pct-bad": { type: "pattern", pattern: "solid", fgColor: { argb: hexToExcelArgb(styleConfig.pctBad.bg) } },
  }
  const textColors: Record<Exclude<DtOvenRowTint, "none"> | Exclude<DtOvenCellTint, "none">, string> = {
    "header-light": hexToExcelArgb(styleConfig.row.headerLight.text),
    "header-medium": hexToExcelArgb(styleConfig.row.headerMedium.text),
    subtotal: hexToExcelArgb(styleConfig.row.subtotal.text),
    total: hexToExcelArgb(styleConfig.row.total.text),
    period: hexToExcelArgb(styleConfig.period.text),
    ytd: hexToExcelArgb(styleConfig.ytd.text),
    grand: hexToExcelArgb(styleConfig.grand.text),
    "pct-zero": hexToExcelArgb(styleConfig.pctZero.text),
    "pct-good": hexToExcelArgb(styleConfig.pctGood.text),
    "pct-equal": hexToExcelArgb(styleConfig.pctEqual.text),
    "pct-bad": hexToExcelArgb(styleConfig.pctBad.text),
  }

  for (let rowIndex = 0; rowIndex < rows; rowIndex += 1) {
    const rowTint = getRowTint(sourceAoa, rowIndex)
    for (let columnIndex = 0; columnIndex < cols; columnIndex += 1) {
      const sourceColumnIndex = sheet.sourceColumnIndexes?.[columnIndex] ?? columnIndex
      const cell = worksheet.getCell(rowIndex + 1, columnIndex + 1)
      const value = getDtOvenExcelCellValue(sourceAoa, rowIndex, sourceColumnIndex)
      const cellTint = getDtOvenCellTint(sourceAoa, rowIndex, sourceColumnIndex)
      cell.value = value === null || value === undefined ? null : value as string | number | boolean | Date
      cell.border = border

      if (rowTint !== "none") {
        cell.fill = fills[rowTint]
        cell.font = { ...headerFont, color: { argb: textColors[rowTint] } }
      }
      if (cellTint !== "none") {
        cell.fill = fills[cellTint]
        cell.font = { ...(cell.font ?? {}), color: { argb: textColors[cellTint] } }
      }
      if (isDtOvenExcelCategoryCell(sourceAoa, rowIndex, sourceColumnIndex)) {
        cell.font = { ...(cell.font ?? {}), underline: "single" }
      }
      cell.font = { name: styleConfig.font, ...(cell.font ?? {}) }
      cell.alignment = getDtOvenExcelCellAlignment(sourceAoa, rowIndex, sourceColumnIndex)
      const numberFormat = getDtOvenExcelCellNumberFormat(sourceAoa, rowIndex, sourceColumnIndex)
      if (numberFormat) cell.numFmt = numberFormat
    }
  }

  for (let columnIndex = 0; columnIndex < cols; columnIndex += 1) {
    worksheet.getColumn(columnIndex + 1).width = getDtOvenExcelColumnWidth(sheet.aoa, columnIndex, dataStartColumn)
  }
}

export async function exportStyledDtOvenWorkbook(fileName: string, sheets: DtOvenWorkbookSheet[], styleConfig: DtOvenStyleConfig): Promise<void> {
  const ExcelJS = await import("exceljs")
  const workbook = new ExcelJS.Workbook()
  sheets.forEach((sheet) => addStyledDtOvenWorksheet(workbook, sheet, styleConfig))
  const buffer = await workbook.xlsx.writeBuffer()
  downloadBlobFile(`${sanitizeFileName(fileName)}.xlsx`, new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }))
}

export async function exportStyledDtOvenExcel(
  fileName: string,
  aoa: CellValue[][],
  styleConfig: DtOvenStyleConfig,
  options: DtOvenExcelExportOptions = {},
): Promise<void> {
  await exportStyledDtOvenWorkbook(fileName, [{ aoa, sheetName: "Downtime Oven", ...options }], styleConfig)
}
