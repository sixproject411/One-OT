import * as XLSX from "xlsx-js-style"

import {
  buildSanitizedSheetAoA,
  getPreviewCellDisplay,
  type SanitizedSheetPreview,
} from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { type MonthlyPlanPresetId } from "@/features/production-flow/model/presets/preset-registry"
import {
  formatDateByMode,
  type DateDisplayMode,
} from "@/features/production-flow/ui/lib/shared/date-display"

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
  headerMode: HeaderMode,
  dateDisplayMode: DateDisplayMode = "full",
  decimalPlaces: number = 2,
  percentDecimalPlaces: number = 2,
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
        const value = getDisplayValue(preview, tableModel, actualRow, actualCol, dateDisplayMode, decimalPlaces, percentDecimalPlaces)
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

  if (preset === "eepe-per-gramasi") {
    return "EEPE Per Gramasi"
  }

  if (preset === "eepe-manual") {
    return "EEPE Manual"
  }

  if (preset === "bp-rekap-bs") {
    return "BP Packing - REKAP_BS"
  }

  if (preset === "oee-entry") {
    return "OEE Entry"
  }

  if (preset === "oee-report") {
    return "OEE Report"
  }

  if (preset === "oee-master-capacity") {
    return "OEE Master Capacity"
  }

  if (preset === "estimasi-bs") {
    return "Estimasi BS"
  }

  if (preset === "attendance") {
    return "Attendance"
  }

  if (preset === "attendance-manual") {
    return "Attendance Manual"
  }

  if (preset === "employee-database") {
    return "Employee Database"
  }

  if (preset === "downtime") {
    return "Downtime"
  }

  if (preset === "mpp") {
    return "MPP"
  }

  if (preset === "mpp-tk") {
    return "MPP TK"
  }

  return "None"
}

export function parseMonthKeyFromFilename(fileName: string) {
  const normalized = fileName.toUpperCase()
  const monthPattern = /(JANUARI|FEBRUARI|MARET|APRIL|MEI|JUNI|JULI|AGUSTUS|SEPTEMBER|OKTOBER|NOVEMBER|DESEMBER|JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\s+(20\d{2})/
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
    JAN: 1,
    FEBRUARI: 2,
    FEB: 2,
    MARET: 3,
    MAR: 3,
    APRIL: 4,
    APR: 4,
    MEI: 5,
    MAY: 5,
    JUNI: 6,
    JUN: 6,
    JULI: 7,
    JUL: 7,
    AGUSTUS: 8,
    AUG: 8,
    SEPTEMBER: 9,
    SEP: 9,
    OKTOBER: 10,
    OCT: 10,
    NOVEMBER: 11,
    NOV: 11,
    DESEMBER: 12,
    DEC: 12,
  }

  return map[monthName] ?? null
}

export function toMonthKey(date: Date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`
}

export function deriveSingleMonthKeyFromOeeReportAoA(aoa: CellValue[][]): {
  monthKey: string | null
  error: string | null
} {
  if (!Array.isArray(aoa) || aoa.length === 0) {
    return { monthKey: null, error: "Preview OEE Report kosong" }
  }

  const headerRowIndex = aoa.findIndex((row) =>
    Array.isArray(row) && row.some((cell) => normalizeHeaderToken(cell) === "TRXTGL"),
  )
  if (headerRowIndex < 0) {
    return { monthKey: null, error: "Kolom TrxTgl tidak ditemukan di OEE Report" }
  }

  const trxTglColIndex = (aoa[headerRowIndex] ?? []).findIndex((cell) => normalizeHeaderToken(cell) === "TRXTGL")
  if (trxTglColIndex < 0) {
    return { monthKey: null, error: "Kolom TrxTgl tidak ditemukan di OEE Report" }
  }

  const monthKeys = new Set<string>()
  for (let rowIndex = headerRowIndex + 1; rowIndex < aoa.length; rowIndex += 1) {
    const row = aoa[rowIndex]
    if (!Array.isArray(row)) continue

    const cellValue = row[trxTglColIndex] ?? null
    const monthKey = parseMonthKeyFromOeeReportCell(cellValue)
    if (monthKey) {
      monthKeys.add(monthKey)
    }
  }

  if (monthKeys.size === 0) {
    return { monthKey: null, error: "Tidak ada tanggal TrxTgl valid pada OEE Report" }
  }

  if (monthKeys.size > 1) {
    return {
      monthKey: null,
      error: `OEE Report berisi lebih dari satu bulan (${Array.from(monthKeys).sort().join(", ")})`,
    }
  }

  return { monthKey: Array.from(monthKeys)[0] ?? null, error: null }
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

export function buildSanitizedCsv(aoa: CellValue[][], dateDisplayMode: DateDisplayMode = "full") {
  return aoa
    .map((row) => {
      return row
        .map((cell) => {
          const value = formatCsvCellValue(cell, dateDisplayMode)
          return `"${value.replaceAll("\"", "\"\"")}"`
        })
        .join(",")
    })
    .join("\n")
}

export function buildDateFormattedAoA(aoa: CellValue[][], dateDisplayMode: DateDisplayMode = "full") {
  return aoa.map((row) =>
    row.map((cell) => {
      if (cell instanceof Date) {
        return formatDateByMode(cell, dateDisplayMode)
      }

      if (typeof cell === "string") {
        const parsedLegacyDate = parseStoredDateString(cell)
        if (parsedLegacyDate) {
          return formatDateByMode(parsedLegacyDate, dateDisplayMode)
        }
      }

      return cell
    })
  )
}

export function roundToNearestIntegerIfDecimal(value: string | number | boolean | Date | null) {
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

export function buildOeeEntryAoAFromPreview(preview: SanitizedSheetPreview): PreviewTableModel {
  const base = buildAoAFromPreview(preview)
  const { aoa } = base

  const headerRowPos = findOeeHeaderRowPosition(aoa)
  if (headerRowPos === null) {
    return base
  }

  const tanggalColPos = findOeeTanggalColumnPosition(aoa, headerRowPos)
  if (tanggalColPos === null) {
    return base
  }

  for (let rowPos = headerRowPos + 1; rowPos < aoa.length; rowPos += 1) {
    const actualRow = preview.visibleRows[rowPos]
    const actualCol = preview.visibleCols[tanggalColPos]
    if (actualRow === undefined || actualCol === undefined) {
      continue
    }

    const cellAddress = XLSX.utils.encode_cell({ r: actualRow, c: actualCol })
    const normalizedIsoDate = normalizeOeeEntryDateCellToIso(preview.worksheet[cellAddress])
    if (!normalizedIsoDate) {
      continue
    }

    aoa[rowPos][tanggalColPos] = normalizedIsoDate
  }

  return base
}

export function buildOeeReportAoAFromPreview(preview: SanitizedSheetPreview): PreviewTableModel {
  const base = buildAoAFromPreview(preview)
  const { aoa } = base

  const headerRowPos = findOeeReportHeaderRowPosition(aoa)
  if (headerRowPos === null) {
    return base
  }

  const trxTglColPos = findOeeReportTrxTglColumnPosition(aoa, headerRowPos)
  if (trxTglColPos === null) {
    return base
  }

  for (let rowPos = headerRowPos + 1; rowPos < aoa.length; rowPos += 1) {
    const actualRow = preview.visibleRows[rowPos]
    const actualCol = preview.visibleCols[trxTglColPos]
    if (actualRow === undefined || actualCol === undefined) {
      continue
    }

    const cellAddress = XLSX.utils.encode_cell({ r: actualRow, c: actualCol })
    const normalizedIsoDate = normalizeOeeReportDateCellToIso(preview.worksheet[cellAddress])
    if (!normalizedIsoDate) {
      continue
    }

    aoa[rowPos][trxTglColPos] = normalizedIsoDate
  }

  return base
}

const CAPACITY_COLUMN_TOKENS: string[] = [
  "MACHINE",
  "ITEM",
  "SPEED",
  "SHEET",
  "BERAT BOOK",
  "GRAMASI",
  "KONSTANTA",
  "KAPASITAS TERPASANG",
]

const CAPACITY_COLUMN_HEADERS: string[] = [
  "Machine",
  "Item",
  "Speed",
  "Sheet/Book",
  "Berat Book (g)",
  "Gramasi (g)",
  "Konstanta",
  "Kapasitas Terpasang (kg/menit)",
]

function normalizeCapacityHeader(value: unknown): string {
  if (typeof value !== "string") return ""
  return value
    .trim()
    .toUpperCase()
    .replace(/[\n\r]+/g, " ")
    .replace(/\s+/g, " ")
}

export function buildOeeCapacityAoAFromPreview(preview: SanitizedSheetPreview): PreviewTableModel {
  const ws = preview.worksheet
  const range = XLSX.utils.decode_range(ws["!ref"] ?? "A1")

  // Find header row (first row with "Machine" or "Item" text)
  let headerRow = -1
  for (let r = 0; r <= Math.min(range.e.r, 10); r += 1) {
    for (let c = 0; c <= Math.min(range.e.c, 15); c += 1) {
      const addr = XLSX.utils.encode_cell({ r, c })
      const val = ws[addr]?.v
      const norm = normalizeCapacityHeader(val)
      if (norm.includes("MACHINE") || norm.includes("ITEM")) {
        headerRow = r
        break
      }
    }
    if (headerRow >= 0) break
  }
  if (headerRow < 0) {
    // Fallback to sanitized AoA if we can't find header
    return buildAoAFromPreview(preview)
  }

  // Find target column positions directly from raw worksheet header row
  const targetColIndices: (number | null)[] = CAPACITY_COLUMN_TOKENS.map((token) => {
    for (let c = 0; c <= Math.min(range.e.c, 15); c += 1) {
      const addr = XLSX.utils.encode_cell({ r: headerRow, c })
      const val = ws[addr]?.v
      if (normalizeCapacityHeader(val).includes(token)) return c
    }
    return null
  })

  const validTokens = targetColIndices.filter((c) => c !== null).length
  if (validTokens < 3) {
    return buildAoAFromPreview(preview)
  }

  // Build filtered AoA: header row with clean names
  const filteredAoa: (string | number | null)[][] = [
    CAPACITY_COLUMN_HEADERS.filter((_, i) => targetColIndices[i] !== null),
  ]

  // Extract data rows from raw worksheet directly
  let emptyStreak = 0
  const maxRow = Math.min(range.e.r, headerRow + 2000)
  for (let r = headerRow + 1; r <= maxRow; r += 1) {
    const firstTargetCol = targetColIndices.find((c) => c !== null) ?? -1
    if (firstTargetCol < 0) continue
    const addr = XLSX.utils.encode_cell({ r, c: firstTargetCol })
    const firstCell = ws[addr]?.v
    if (firstCell === null || firstCell === undefined || String(firstCell).trim() === "") {
      emptyStreak += 1
      if (emptyStreak >= 10) break
      continue
    }
    emptyStreak = 0

    const row: (string | number | null)[] = []
    for (let t = 0; t < CAPACITY_COLUMN_TOKENS.length; t += 1) {
      const colIdx = targetColIndices[t]
      if (colIdx === null) continue
      const cellAddr = XLSX.utils.encode_cell({ r, c: colIdx })
      row.push((ws[cellAddr]?.v ?? null) as string | number | null)
    }
    filteredAoa.push(row)
  }

  // Rebuild PreviewTableModel with new column mapping
  const rowPosByActual = new Map<number, number>()
  const colPosByActual = new Map<number, number>()
  filteredAoa.forEach((_, i) => rowPosByActual.set(i, i))
  filteredAoa[0]?.forEach((_, i) => colPosByActual.set(i, i))

  return {
    aoa: filteredAoa as CellValue[][],
    rowPosByActual,
    colPosByActual,
  }
}

const MASTER_CAP_COLUMN_TOKENS: string[] = [
  "NAMA LINE",
  "NAMA ITEM",
  "SPEED OVEN",
  "JUMLAH SHEET",
  "BERAT BOOK",
  "GRAMASI",
  "KONSTANTA",
  "KAPASITAS TERPASANG",
]

const MASTER_CAP_COLUMN_HEADERS: string[] = [
  "Nama Line",
  "Nama Item",
  "Speed Oven",
  "Sheet/Book",
  "Berat Book (g)",
  "Gramasi (g)",
  "Konstanta",
  "Kapasitas Terpasang (kg/menit)",
]

function normalizeMasterCapHeader(value: unknown): string {
  if (typeof value !== "string") return ""
  return value
    .trim()
    .toUpperCase()
    .replace(/[\n\r]+/g, " ")
    .replace(/\s+/g, " ")
}

export function buildOeeMasterCapacityAoAFromPreview(preview: SanitizedSheetPreview): PreviewTableModel {
  const ws = preview.worksheet
  const range = XLSX.utils.decode_range(ws["!ref"] ?? "A1")

  // Find header row (first row with "Nama Line" or "Nama Item" text)
  let headerRow = -1
  for (let r = 0; r <= Math.min(range.e.r, 10); r += 1) {
    for (let c = 0; c <= Math.min(range.e.c, 20); c += 1) {
      const addr = XLSX.utils.encode_cell({ r, c })
      const val = ws[addr]?.v
      const norm = normalizeMasterCapHeader(val)
      if (norm.includes("NAMA LINE") || norm.includes("NAMA ITEM")) {
        headerRow = r
        break
      }
    }
    if (headerRow >= 0) break
  }
  if (headerRow < 0) {
    return buildAoAFromPreview(preview)
  }

  // Find target column positions directly from raw worksheet header row
  const targetColIndices: (number | null)[] = MASTER_CAP_COLUMN_TOKENS.map((token) => {
    for (let c = 0; c <= Math.min(range.e.c, 20); c += 1) {
      const addr = XLSX.utils.encode_cell({ r: headerRow, c })
      const val = ws[addr]?.v
      if (normalizeMasterCapHeader(val).includes(token)) return c
    }
    return null
  })

  const validTokens = targetColIndices.filter((c) => c !== null).length
  if (validTokens < 3) {
    return buildAoAFromPreview(preview)
  }

  // Build filtered AoA: header row with clean names
  const filteredAoa: (string | number | null)[][] = [
    MASTER_CAP_COLUMN_HEADERS.filter((_, i) => targetColIndices[i] !== null),
  ]

  // Extract data rows from raw worksheet directly
  let emptyStreak = 0
  const maxRow = Math.min(range.e.r, headerRow + 2000)
  for (let r = headerRow + 1; r <= maxRow; r += 1) {
    const firstTargetCol = targetColIndices.find((c) => c !== null) ?? -1
    if (firstTargetCol < 0) continue
    const addr = XLSX.utils.encode_cell({ r, c: firstTargetCol })
    const firstCell = ws[addr]?.v
    if (firstCell === null || firstCell === undefined || String(firstCell).trim() === "") {
      emptyStreak += 1
      if (emptyStreak >= 10) break
      continue
    }
    emptyStreak = 0

    const row: (string | number | null)[] = []
    for (let t = 0; t < MASTER_CAP_COLUMN_TOKENS.length; t += 1) {
      const colIdx = targetColIndices[t]
      if (colIdx === null) continue
      const cellAddr = XLSX.utils.encode_cell({ r, c: colIdx })
      row.push((ws[cellAddr]?.v ?? null) as string | number | null)
    }
    filteredAoa.push(row)
  }

  const rowPosByActual = new Map<number, number>()
  const colPosByActual = new Map<number, number>()
  filteredAoa.forEach((_, i) => rowPosByActual.set(i, i))
  filteredAoa[0]?.forEach((_, i) => colPosByActual.set(i, i))

  return {
    aoa: filteredAoa as CellValue[][],
    rowPosByActual,
    colPosByActual,
  }
}

export function getDisplayValue(
  preview: SanitizedSheetPreview,
  tableModel: PreviewTableModel | null,
  actualRow: number,
  actualCol: number,
  dateDisplayMode: DateDisplayMode = "full",
  decimalPlaces: number = 2,
  percentDecimalPlaces: number = 2,
  percentValuesAreAlreadyScaled: boolean = false,
) {
  const cellAddress = XLSX.utils.encode_cell({ r: actualRow, c: actualCol })
  const cell = preview.worksheet[cellAddress]

  if (!tableModel) {
    const fallbackValue = getPreviewCellDisplay(preview.worksheet, actualRow, actualCol)
    return formatPreviewDisplayValue(fallbackValue, null, null, cell, dateDisplayMode, decimalPlaces, percentDecimalPlaces, percentValuesAreAlreadyScaled)
  }

  const rowPos = tableModel.rowPosByActual.get(actualRow)
  const colPos = tableModel.colPosByActual.get(actualCol)
  if (rowPos === undefined || colPos === undefined) {
    const fallbackValue = getPreviewCellDisplay(preview.worksheet, actualRow, actualCol)
    return formatPreviewDisplayValue(fallbackValue, null, null, cell, dateDisplayMode, decimalPlaces, percentDecimalPlaces, percentValuesAreAlreadyScaled)
  }

  const value = tableModel.aoa[rowPos]?.[colPos] ?? null
  return formatPreviewDisplayValue(value, tableModel, { rowPos, colPos }, cell, dateDisplayMode, decimalPlaces, percentDecimalPlaces, percentValuesAreAlreadyScaled)
}

function formatPreviewDisplayValue(
  value: string | number | boolean | Date | null,
  tableModel: PreviewTableModel | null,
  position: { rowPos: number; colPos: number } | null,
  cell: XLSX.CellObject | undefined,
  dateDisplayMode: DateDisplayMode,
  decimalPlaces: number = 2,
  percentDecimalPlaces: number = 2,
  percentValuesAreAlreadyScaled: boolean = false,
) {
  if (typeof value === "string") {
    const normalizedPercent = normalizePercentString(value)
    if (normalizedPercent !== null) {
      return formatPercentDisplay(normalizedPercent, percentDecimalPlaces)
    }

    const parsedLegacyDate = parseStoredDateString(value)
    if (parsedLegacyDate) {
      return formatDateByMode(parsedLegacyDate, dateDisplayMode)
    }

    return value
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    const fromCellDisplay = normalizePercentString(typeof cell?.w === "string" ? cell.w : "")
    if (fromCellDisplay !== null) {
      return formatPercentDisplay(fromCellDisplay, percentDecimalPlaces)
    }

    if (cellHasPercentFormat(cell)) {
      return formatPercentDisplay(value * 100, percentDecimalPlaces)
    }

    if (isPercentContext(tableModel, position)) {
      const asPercent = percentValuesAreAlreadyScaled || Math.abs(value) > 1.5 ? value : value * 100
      return formatPercentDisplay(asPercent, percentDecimalPlaces)
    }
  }

  return formatDisplayCellValue(value, dateDisplayMode, decimalPlaces)
}

function formatPercentDisplay(value: number, decimalPlaces: number = 2) {
  return `${value.toFixed(decimalPlaces)}%`
}

function normalizePercentString(raw: string) {
  const trimmed = raw.trim()
  if (!trimmed.includes("%")) {
    return null
  }

  const compact = trimmed.replace(/\s+/g, "")
  const withoutPercent = compact.replaceAll("%", "")
  if (!withoutPercent) {
    return null
  }

  let normalized = withoutPercent
  const hasDot = normalized.includes(".")
  const hasComma = normalized.includes(",")

  if (hasDot && hasComma) {
    normalized = normalized.replace(/\./g, "").replace(/,/g, ".")
  } else if (hasComma) {
    normalized = normalized.replace(/,/g, ".")
  }

  const parsed = Number.parseFloat(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

function parseStoredDateString(raw: string): Date | null {
  const trimmed = raw.trim()
  if (!trimmed) {
    return null
  }

  const legacyUsMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (legacyUsMatch) {
    const month = Number(legacyUsMatch[1])
    const day = Number(legacyUsMatch[2])
    const year = Number(legacyUsMatch[3])
    return buildUtcDate(year, month, day)
  }

  const isoDateMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (isoDateMatch) {
    const year = Number(isoDateMatch[1])
    const month = Number(isoDateMatch[2])
    const day = Number(isoDateMatch[3])
    return buildUtcDate(year, month, day)
  }

  return null
}

function parseMonthKeyFromOeeReportCell(value: CellValue): string | null {
  if (value instanceof Date) {
    const jakartaIso = toJakartaIsoDateString(value)
    if (jakartaIso) {
      return jakartaIso.slice(0, 7)
    }

    return toMonthKey(value)
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    const parsedSerial = XLSX.SSF.parse_date_code(value)
    if (!parsedSerial) {
      return null
    }

    const serialDate = buildUtcDate(parsedSerial.y, parsedSerial.m, parsedSerial.d)
    if (!serialDate) {
      return null
    }

    return toMonthKey(serialDate)
  }

  if (typeof value === "string") {
    const trimmed = value.trim()
    if (!trimmed) return null

    const isoMonthMatch = trimmed.match(/^(\d{4})-(\d{2})(?:-\d{2})?$/)
    if (isoMonthMatch) {
      return `${isoMonthMatch[1]}-${isoMonthMatch[2]}`
    }

    const parsedExcelDate = parseExcelDisplayDateToIso(trimmed)
    if (parsedExcelDate) {
      return parsedExcelDate.slice(0, 7)
    }

    const parsedStoredDate = parseStoredDateString(trimmed)
    if (parsedStoredDate) {
      return toMonthKey(parsedStoredDate)
    }

    const parsedNativeDate = new Date(trimmed)
    if (!Number.isNaN(parsedNativeDate.getTime())) {
      return toMonthKey(parsedNativeDate)
    }
  }

  return null
}

function parseExcelDisplayDateToIso(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) {
    return null
  }

  const dashMonthMatch = trimmed.match(/^(\d{1,2})[-\s]([A-Za-z]+)[-\s](\d{2,4})$/)
  if (dashMonthMatch) {
    const day = Number(dashMonthMatch[1])
    const month = mapMonthTextToNumber(dashMonthMatch[2])
    const year = toFourDigitYear(Number(dashMonthMatch[3]))
    if (month && Number.isFinite(year)) {
      return toIsoDateString(year, month, day)
    }
  }

  const slashMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/)
  if (slashMatch) {
    const first = Number(slashMatch[1])
    const second = Number(slashMatch[2])
    const year = toFourDigitYear(Number(slashMatch[3]))
    if (!Number.isFinite(year)) {
      return null
    }

    if (first > 12) {
      return toIsoDateString(year, second, first)
    }

    if (second > 12) {
      return toIsoDateString(year, first, second)
    }

    return toIsoDateString(year, second, first)
  }

  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (isoMatch) {
    return trimmed
  }

  return null
}

function normalizeOeeEntryDateCellToIso(cell: XLSX.CellObject | undefined): string | null {
  if (!cell) {
    return null
  }

  if (typeof cell.w === "string" && cell.w.trim()) {
    const parsedFromDisplay = parseExcelDisplayDateToIso(cell.w)
    if (parsedFromDisplay) {
      return parsedFromDisplay
    }
  }

  if (typeof cell.v === "number" && Number.isFinite(cell.v)) {
    const parsedSerial = XLSX.SSF.parse_date_code(cell.v)
    if (parsedSerial) {
      return toIsoDateString(parsedSerial.y, parsedSerial.m, parsedSerial.d)
    }
  }

  if (typeof cell.v === "string" && cell.v.trim()) {
    const parsedFromRaw = parseExcelDisplayDateToIso(cell.v)
    if (parsedFromRaw) {
      return parsedFromRaw
    }
  }

  if (cell.v instanceof Date) {
    return toJakartaIsoDateString(cell.v)
  }

  return null
}

function normalizeOeeReportDateCellToIso(cell: XLSX.CellObject | undefined): string | null {
  if (!cell) {
    return null
  }

  if (cell.v instanceof Date) {
    return toJakartaIsoDateString(cell.v)
  }

  if (typeof cell.w === "string" && cell.w.trim()) {
    const parsedFromDisplay = parseExcelDisplayDateToIso(cell.w)
    if (parsedFromDisplay) {
      return parsedFromDisplay
    }
  }

  if (typeof cell.v === "number" && Number.isFinite(cell.v)) {
    const parsedSerial = XLSX.SSF.parse_date_code(cell.v)
    if (parsedSerial) {
      return toIsoDateString(parsedSerial.y, parsedSerial.m, parsedSerial.d)
    }
  }

  if (typeof cell.v === "string" && cell.v.trim()) {
    const parsedFromRaw = parseExcelDisplayDateToIso(cell.v)
    if (parsedFromRaw) {
      return parsedFromRaw
    }
  }

  return null
}

function toJakartaIsoDateString(value: Date): string | null {
  if (Number.isNaN(value.getTime())) {
    return null
  }

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
  const parts = formatter.formatToParts(value)
  const year = parts.find((part) => part.type === "year")?.value
  const month = parts.find((part) => part.type === "month")?.value
  const day = parts.find((part) => part.type === "day")?.value

  if (!year || !month || !day) {
    return null
  }

  return `${year}-${month}-${day}`
}

function findOeeHeaderRowPosition(aoa: CellValue[][]): number | null {
  const maxScanRows = Math.min(aoa.length, 25)

  for (let rowPos = 0; rowPos < maxScanRows; rowPos += 1) {
    const row = aoa[rowPos] ?? []
    const hasTanggal = row.some((value) => normalizeHeaderToken(value) === "TANGGAL")
    const hasLine = row.some((value) => normalizeHeaderToken(value) === "LINE")
    if (hasTanggal && hasLine) {
      return rowPos
    }
  }

  return null
}

function findOeeReportHeaderRowPosition(aoa: CellValue[][]): number | null {
  const maxScanRows = Math.min(aoa.length, 25)

  for (let rowPos = 0; rowPos < maxScanRows; rowPos += 1) {
    const row = aoa[rowPos] ?? []
    const hasTrxTgl = row.some((value) => normalizeHeaderToken(value) === "TRXTGL")
    if (hasTrxTgl) {
      return rowPos
    }
  }

  return null
}

function findOeeTanggalColumnPosition(aoa: CellValue[][], headerRowPos: number): number | null {
  const headerRow = aoa[headerRowPos] ?? []

  for (let colPos = 0; colPos < headerRow.length; colPos += 1) {
    if (normalizeHeaderToken(headerRow[colPos]) === "TANGGAL") {
      return colPos
    }
  }

  return null
}

function findOeeReportTrxTglColumnPosition(aoa: CellValue[][], headerRowPos: number): number | null {
  const headerRow = aoa[headerRowPos] ?? []

  for (let colPos = 0; colPos < headerRow.length; colPos += 1) {
    if (normalizeHeaderToken(headerRow[colPos]) === "TRXTGL") {
      return colPos
    }
  }

  return null
}

function normalizeHeaderToken(value: CellValue): string {
  if (typeof value !== "string") {
    return ""
  }

  return value
    .trim()
    .toUpperCase()
    .replace(/[._:/\\-]+/g, " ")
    .replace(/\s+/g, " ")
}

function mapMonthTextToNumber(rawMonth: string): number | null {
  const normalized = rawMonth.trim().toUpperCase()
  const map: Record<string, number> = {
    JAN: 1,
    JANUARI: 1,
    FEB: 2,
    FEBRUARI: 2,
    MAR: 3,
    MARET: 3,
    APR: 4,
    APRIL: 4,
    MAY: 5,
    MEI: 5,
    JUN: 6,
    JUNI: 6,
    JUL: 7,
    JULI: 7,
    AUG: 8,
    AGU: 8,
    AGUSTUS: 8,
    SEP: 9,
    SEPT: 9,
    SEPTEMBER: 9,
    OCT: 10,
    OKT: 10,
    OKTOBER: 10,
    NOV: 11,
    NOVEMBER: 11,
    DEC: 12,
    DES: 12,
    DESEMBER: 12,
  }

  return map[normalized] ?? null
}

function toFourDigitYear(year: number): number {
  if (!Number.isInteger(year)) {
    return Number.NaN
  }

  if (year >= 100) {
    return year
  }

  return year >= 70 ? 1900 + year : 2000 + year
}

function toIsoDateString(year: number, month: number, day: number): string | null {
  const parsedDate = buildUtcDate(year, month, day)
  if (!parsedDate) {
    return null
  }

  const yyyy = parsedDate.getUTCFullYear()
  const mm = String(parsedDate.getUTCMonth() + 1).padStart(2, "0")
  const dd = String(parsedDate.getUTCDate()).padStart(2, "0")
  return `${yyyy}-${mm}-${dd}`
}

function buildUtcDate(year: number, month: number, day: number): Date | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null
  }

  const parsed = new Date(Date.UTC(year, month - 1, day))
  const isValidDate =
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() + 1 === month &&
    parsed.getUTCDate() === day

  return isValidDate ? parsed : null
}

function cellHasPercentFormat(cell: XLSX.CellObject | undefined) {
  if (!cell) {
    return false
  }

  if (typeof cell.w === "string" && cell.w.includes("%")) {
    return true
  }

  return typeof cell.z === "string" && cell.z.includes("%")
}

function isPercentContext(
  tableModel: PreviewTableModel | null,
  position: { rowPos: number; colPos: number } | null,
) {
  if (!tableModel || !position) {
    return false
  }

  const row = tableModel.aoa[position.rowPos] ?? []
  const sampleCells = row.slice(0, Math.min(8, row.length))
  const rowHint = sampleCells.some((cellValue) => {
    if (typeof cellValue !== "string") {
      return false
    }
    const normalized = cellValue.trim().toUpperCase()
    return normalized === "%" || normalized.includes("PERSENTASE") || normalized.includes("PERCENT") || normalized.endsWith("(%)")
  })
  if (rowHint) {
    return true
  }

  const columnHintRows = Math.min(3, tableModel.aoa.length)
  for (let rowIndex = 0; rowIndex < columnHintRows; rowIndex += 1) {
    const headerValue = tableModel.aoa[rowIndex]?.[position.colPos]
    if (typeof headerValue !== "string") {
      continue
    }

    const normalized = headerValue.trim().toUpperCase()
    if (normalized.includes("%") || normalized.includes("PERSENTASE") || normalized.includes("PERCENT")) {
      return true
    }
  }

  return false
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
    return value
  }

  if (typeof value === "string") {
    const normalized = value.trim().replaceAll(",", "")
    if (!normalized) {
      return null
    }
    const parsed = Number(normalized)
    if (Number.isFinite(parsed)) {
      return parsed
    }
  }

  return null
}

export function formatCsvCellValue(
  value: string | number | boolean | Date | null,
  dateDisplayMode: DateDisplayMode = "full"
) {
  if (value === null || value === undefined) {
    return ""
  }

  if (value instanceof Date) {
    return formatDateByMode(value, dateDisplayMode)
  }

  if (typeof value === "string") {
    const parsedLegacyDate = parseStoredDateString(value)
    if (parsedLegacyDate) {
      return formatDateByMode(parsedLegacyDate, dateDisplayMode)
    }
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    return value.toString()
  }

  return String(value)
}

export function formatDisplayCellValue(
  value: string | number | boolean | Date | null,
  dateDisplayMode: DateDisplayMode = "full",
  decimalPlaces: number = 2
) {
  if (value === null || value === undefined) {
    return ""
  }

  if (value instanceof Date) {
    return formatDateByMode(value, dateDisplayMode)
  }

  if (typeof value === "string") {
    const parsedLegacyDate = parseStoredDateString(value)
    if (parsedLegacyDate) {
      return formatDateByMode(parsedLegacyDate, dateDisplayMode)
    }
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    return new Intl.NumberFormat("en-US", {
      minimumFractionDigits: decimalPlaces,
      maximumFractionDigits: decimalPlaces,
    }).format(value)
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
