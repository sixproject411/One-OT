import {
  buildSanitizedSheetAoA,
  formatDateJakarta,
  getPreviewCellDisplay,
  type SanitizedSheetPreview,
} from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { type MonthlyPlanPresetId } from "@/features/production-flow/model/presets/preset-registry"

export type Density = "compact" | "comfortable"
export type HeaderMode = "excel" | "sequential"
export type CellValue = string | number | boolean | Date | null

export interface PreviewTableModel {
  aoa: CellValue[][]
  rowPosByActual: Map<number, number>
  colPosByActual: Map<number, number>
}

export const DIM = {
  compact: { row: 30, col: 128, header: 30, rowHeader: 56 },
  comfortable: { row: 36, col: 160, header: 36, rowHeader: 64 },
} as const

export function toSafeNumber(raw: string, fallback: number) {
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? parsed : fallback
}

export function toExcelColumn(index: number) {
  let current = index + 1
  let label = ""
  while (current > 0) {
    const remainder = (current - 1) % 26
    label = String.fromCharCode(65 + remainder) + label
    current = Math.floor((current - 1) / 26)
  }
  return label
}

export async function computeAutoFitColumnWidths(
  preview: SanitizedSheetPreview,
  tableModel: PreviewTableModel | null,
  density: Density,
  onProgress: (processed: number, total: number) => void,
  headerMode: HeaderMode
) {
  const dims = DIM[density]
  const canvas = document.createElement("canvas")
  const context = canvas.getContext("2d")

  if (!context) {
    return preview.visibleCols.map(() => dims.col)
  }

  context.font = density === "compact" ? "500 12px ui-sans-serif" : "500 14px ui-sans-serif"

  const widths = preview.visibleCols.map((actualCol, visibleColIndex) => {
    const header = formatColumnHeader(visibleColIndex, actualCol, headerMode)
    return Math.max(dims.col, Math.ceil(context.measureText(header).width) + 24)
  })

  const totalRows = preview.visibleRows.length
  const chunkSize = 80

  for (let rowCursor = 0; rowCursor < totalRows; rowCursor += chunkSize) {
    const rowEnd = Math.min(totalRows, rowCursor + chunkSize)

    for (let rowIndex = rowCursor; rowIndex < rowEnd; rowIndex += 1) {
      const actualRow = preview.visibleRows[rowIndex]

      for (let colIndex = 0; colIndex < preview.visibleCols.length; colIndex += 1) {
        const actualCol = preview.visibleCols[colIndex]
        const value = getDisplayValue(preview, tableModel, actualRow, actualCol)
        if (!value) {
          continue
        }

        const width = Math.ceil(context.measureText(value).width) + 24
        if (width > widths[colIndex]) {
          widths[colIndex] = width
        }
      }
    }

    onProgress(rowEnd, totalRows)
    await new Promise<void>((resolve) => {
      window.setTimeout(resolve, 0)
    })
  }

  return widths
}

export function formatColumnHeader(visibleColIndex: number, actualColIndex: number, mode: HeaderMode) {
  if (mode === "sequential") {
    return `${toExcelColumn(visibleColIndex)} (${visibleColIndex + 1})`
  }

  return `${toExcelColumn(actualColIndex)} (${actualColIndex + 1})`
}

export function formatRowHeader(visibleRowIndex: number, actualRowIndex: number, mode: HeaderMode) {
  if (mode === "sequential") {
    return visibleRowIndex + 1
  }

  return actualRowIndex + 1
}

export function buildSheetWidthKey(sheetName: string, headerMode: HeaderMode) {
  return `${sheetName}::${headerMode}`
}

export function getPresetLabel(preset: MonthlyPlanPresetId) {
  if (preset === "rp-wafer") {
    return "RP Wafer"
  }

  if (preset === "lhp-input-fg") {
    return "LHP Oracle - Input FG"
  }

  if (preset === "eepe") {
    return "EEPE"
  }

  if (preset === "eepe-manual") {
    return "EEPE Manual"
  }

  if (preset === "bp-rekap-bs") {
    return "BP Packing - REKAP_BS"
  }

  return "None"
}

export function parseMonthKeyFromFilename(fileName: string) {
  const normalized = fileName.toUpperCase()
  const monthPattern = /(JANUARI|FEBRUARI|MARET|APRIL|MEI|JUNI|JULI|AGUSTUS|SEPTEMBER|OKTOBER|NOVEMBER|DESEMBER)\s+(20\d{2})/
  const match = normalized.match(monthPattern)
  if (!match) {
    return null
  }

  const month = mapIndonesianMonthToNumber(match[1])
  const year = Number(match[2])
  if (!month || !Number.isFinite(year)) {
    return null
  }

  return `${year}-${String(month).padStart(2, "0")}`
}

export function mapIndonesianMonthToNumber(monthName: string) {
  const map: Record<string, number> = {
    JANUARI: 1,
    FEBRUARI: 2,
    MARET: 3,
    APRIL: 4,
    MEI: 5,
    JUNI: 6,
    JULI: 7,
    AGUSTUS: 8,
    SEPTEMBER: 9,
    OKTOBER: 10,
    NOVEMBER: 11,
    DESEMBER: 12,
  }

  return map[monthName] ?? null
}

export function toMonthKey(date: Date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`
}

export function buildYearMonthOptionsFromMonthKey(monthKey: string) {
  const match = monthKey.match(/^(\d{4})-(\d{2})$/)
  const year = match ? Number(match[1]) : new Date().getUTCFullYear()

  return Array.from({ length: 12 }, (_, index) => {
    return `${year}-${String(index + 1).padStart(2, "0")}`
  })
}

export function parseCustomEndDaysInput(raw: string) {
  const values = raw
    .split(",")
    .map((part) => Number(part.trim()))
    .filter((value) => Number.isFinite(value) && Number.isInteger(value))
    .map((value) => Math.min(31, Math.max(1, value)))

  const unique = Array.from(new Set(values)).sort((a, b) => a - b)
  return unique.slice(0, 4)
}

export function buildSanitizedCsv(aoa: CellValue[][]) {
  return aoa
    .map((row) => {
      return row
        .map((cell) => {
          const value = formatCsvCellValue(cell)
          return `"${value.replaceAll("\"", "\"\"")}"`
        })
        .join(",")
    })
    .join("\n")
}

export function roundToNearestIntegerIfDecimal(value: string | number | boolean | Date | null) {
  if (typeof value === "number" && Number.isFinite(value) && !Number.isInteger(value)) {
    return Math.round(value)
  }

  if (typeof value === "string") {
    const normalized = value.trim().replaceAll(",", "")
    if (normalized === "") {
      return value
    }

    const parsed = Number(normalized)
    if (Number.isFinite(parsed) && !Number.isInteger(parsed)) {
      return Math.round(parsed)
    }
  }

  return value
}

export function buildRoundedAoAWithDateSum(preview: SanitizedSheetPreview): PreviewTableModel {
  const aoa = buildSanitizedSheetAoA(preview).map((row) =>
    row.map((cell) => roundToNearestIntegerIfDecimal(cell) as CellValue)
  )

  const rowPosByActual = new Map<number, number>()
  const colPosByActual = new Map<number, number>()

  preview.visibleRows.forEach((actual, pos) => rowPosByActual.set(actual, pos))
  preview.visibleCols.forEach((actual, pos) => colPosByActual.set(actual, pos))

  const tglRowPos = findMarkerRowPosition(aoa, "TGL")
  const hariRowPos = findMarkerRowPosition(aoa, "HARI")
  const itemRowPos = findMarkerRowPosition(aoa, "ITEM")

  if (tglRowPos !== null) {
    const dateColPositions = aoa[tglRowPos]
      .map((value, index) => ({ value, index }))
      .filter((entry) => entry.value instanceof Date)
      .map((entry) => entry.index)

    const grandColPos = findAggregateColumnPosition(aoa, tglRowPos, hariRowPos)

    if (grandColPos !== null && dateColPositions.length > 0) {
      for (let rowPos = 0; rowPos < aoa.length; rowPos += 1) {
        if (rowPos === tglRowPos || rowPos === hariRowPos || rowPos === itemRowPos) {
          continue
        }

        const sum = dateColPositions.reduce((acc, colPos) => {
          const numeric = toRoundedNumeric(aoa[rowPos]?.[colPos] ?? null)
          return acc + (numeric ?? 0)
        }, 0)

        aoa[rowPos][grandColPos] = sum
      }
    }
  }

  return {
    aoa,
    rowPosByActual,
    colPosByActual,
  }
}

export function buildAoAFromPreview(preview: SanitizedSheetPreview): PreviewTableModel {
  const aoa = buildSanitizedSheetAoA(preview)

  const rowPosByActual = new Map<number, number>()
  const colPosByActual = new Map<number, number>()

  preview.visibleRows.forEach((actual, pos) => rowPosByActual.set(actual, pos))
  preview.visibleCols.forEach((actual, pos) => colPosByActual.set(actual, pos))

  return {
    aoa,
    rowPosByActual,
    colPosByActual,
  }
}

export function getDisplayValue(
  preview: SanitizedSheetPreview,
  tableModel: PreviewTableModel | null,
  actualRow: number,
  actualCol: number
) {
  if (!tableModel) {
    return getPreviewCellDisplay(preview.worksheet, actualRow, actualCol)
  }

  const rowPos = tableModel.rowPosByActual.get(actualRow)
  const colPos = tableModel.colPosByActual.get(actualCol)
  if (rowPos === undefined || colPos === undefined) {
    return getPreviewCellDisplay(preview.worksheet, actualRow, actualCol)
  }

  const value = tableModel.aoa[rowPos]?.[colPos] ?? null
  return formatCsvCellValue(value)
}

export function findMarkerRowPosition(aoa: CellValue[][], marker: string) {
  const target = marker.trim().toUpperCase()
  for (let rowPos = 0; rowPos < aoa.length; rowPos += 1) {
    const row = aoa[rowPos] ?? []
    const found = row.slice(0, Math.min(8, row.length)).some((value) => {
      return typeof value === "string" && value.trim().toUpperCase() === target
    })
    if (found) {
      return rowPos
    }
  }
  return null
}

export function findAggregateColumnPosition(
  aoa: CellValue[][],
  tglRowPos: number,
  hariRowPos: number | null
) {
  const tglRow = aoa[tglRowPos] ?? []
  const grandPos = tglRow.findIndex(
    (value) => typeof value === "string" && value.trim().toUpperCase() === "GRAND"
  )
  if (grandPos >= 0) {
    return grandPos
  }

  if (hariRowPos !== null) {
    const hariRow = aoa[hariRowPos] ?? []
    const totalPos = hariRow.findIndex(
      (value) => typeof value === "string" && value.trim().toUpperCase() === "TOTAL"
    )
    if (totalPos >= 0) {
      return totalPos
    }
  }

  return null
}

export function toRoundedNumeric(value: CellValue) {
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

export function formatCsvCellValue(value: string | number | boolean | Date | null) {
  if (value === null || value === undefined) {
    return ""
  }

  if (value instanceof Date) {
    return formatDateJakarta(value)
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    return value.toLocaleString('en-US')
  }

  return String(value)
}

export function downloadTextFile(filename: string, payload: string, mimeType: string) {
  const blob = new Blob([payload], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")

  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  URL.revokeObjectURL(url)
}

export function buildExportBaseFilename(originalFileName: string, sheetName: string) {
  const sourceName = originalFileName.replace(/\.xlsx$/i, "") || "rencana-produksi"
  return sanitizeFileName(`${sourceName}__${sheetName}__sanitized`)
}

export function sanitizeFileName(value: string) {
  return value.replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").trim()
}

export function sanitizeSheetNameForExcel(sheetName: string) {
  const safe = sheetName.replace(/[\[\]:*?/\\]/g, "-").trim() || "Sheet1"
  return safe.length <= 31 ? safe : safe.slice(0, 31)
}

export function pxToWch(px: number) {
  return Math.max(6, Math.ceil(px / 7))
}
