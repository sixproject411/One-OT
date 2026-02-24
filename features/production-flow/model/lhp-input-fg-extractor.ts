import * as XLSX from "xlsx"

import { type SanitizedSheetPreview, type SanitizedSheetReport } from "@/features/production-flow/model/monthly-plan-sanitizer"

const INPUT_FG_SHEET_NAME = "Input FG"
const DEFAULT_ALLOWED_LINES = new Set([9, 17, 18, 19, 20, 21, 22, 23, 24])

export interface LhpInputFgRow {
  dateKey: string
  lineLabel: string
  lineNumber: number
  itemNo: string
  description: string
  actualQty: number | null
}

interface ExtractRowsOptions {
  allowedLines?: Set<number>
}

export async function extractInputFgRows(
  workbook: XLSX.WorkBook,
  options: ExtractRowsOptions = {}
): Promise<LhpInputFgRow[]> {
  const worksheet = workbook.Sheets[INPUT_FG_SHEET_NAME]
  if (!worksheet) {
    return []
  }

  const allowedLines = options.allowedLines ?? DEFAULT_ALLOWED_LINES
  const range = XLSX.utils.decode_range(worksheet["!ref"] ?? "A1:A1")
  const result: LhpInputFgRow[] = []

  for (let rowIndex = 3; rowIndex <= range.e.r; rowIndex += 1) {
    const dateCell = getCell(worksheet, rowIndex, 0)
    const lineCell = getCell(worksheet, rowIndex, 1)
    const itemNoCell = getCell(worksheet, rowIndex, 3)
    const descriptionCell = getCell(worksheet, rowIndex, 4)
    const actualQtyCell = getCell(worksheet, rowIndex, 6)

    const dateKey = parseDateKey(dateCell)
    const lineInfo = parseLine(lineCell)
    const itemNo = normalizeText(itemNoCell)
    const description = normalizeText(descriptionCell)

    if (!dateKey || !lineInfo || !allowedLines.has(lineInfo.lineNumber) || !itemNo || !description) {
      continue
    }

    result.push({
      dateKey,
      lineLabel: lineInfo.lineLabel,
      lineNumber: lineInfo.lineNumber,
      itemNo,
      description,
      actualQty: parseActualQty(actualQtyCell),
    })

    if ((rowIndex + 1) % 5000 === 0) {
      await waitForYield()
    }
  }

  return result
}

export function pickDominantMonth(rows: LhpInputFgRow[]) {
  if (rows.length === 0) {
    return ""
  }

  const counts = new Map<string, number>()
  for (const row of rows) {
    const month = row.dateKey.slice(0, 7)
    counts.set(month, (counts.get(month) ?? 0) + 1)
  }

  let bestMonth = ""
  let bestCount = -1
  for (const [month, count] of counts) {
    if (count > bestCount) {
      bestMonth = month
      bestCount = count
    }
  }

  return bestMonth
}

export function listMonthOptions(rows: LhpInputFgRow[]) {
  const months = new Set(rows.map((row) => row.dateKey.slice(0, 7)))
  return Array.from(months).sort()
}

export function buildPreviewFromInputFgRows(rows: LhpInputFgRow[]): SanitizedSheetPreview {
  const header = ["Tgl", "Line", "Item No", "Description", "Actual Qty"]
  const aoa = [
    header,
    ...rows.map((row) => [
      row.dateKey,
      row.lineLabel,
      row.itemNo,
      row.description,
      row.actualQty,
    ]),
  ]

  const worksheet = XLSX.utils.aoa_to_sheet(aoa)
  const visibleRows = Array.from({ length: aoa.length }, (_, index) => index)
  const visibleCols = Array.from({ length: header.length }, (_, index) => index)

  const report: SanitizedSheetReport = {
    sheetName: INPUT_FG_SHEET_NAME,
    sourceMaxRow: aoa.length,
    sourceMaxCol: header.length,
    effectiveMaxRow: aoa.length,
    hiddenRowsSkipped: 0,
    hiddenColsSkipped: 0,
    rowsWritten: aoa.length,
    colsWritten: header.length,
    emptyRowsDropped: 0,
    errorCellsBlanked: 0,
    cellsWrittenNonEmpty: rows.length * header.length,
    formulaCellsWithoutCachedValue: 0,
  }

  return {
    sheetName: INPUT_FG_SHEET_NAME,
    worksheet,
    visibleRows,
    visibleCols,
    report,
  }
}

function getCell(worksheet: XLSX.WorkSheet, row: number, col: number) {
  return worksheet[XLSX.utils.encode_cell({ r: row, c: col })]
}

function parseDateKey(cell: XLSX.CellObject | undefined) {
  if (!cell) {
    return ""
  }

  if (typeof cell.w === "string") {
    const fromDisplay = parseDisplayDate(cell.w)
    if (fromDisplay) {
      return fromDisplay
    }
  }

  if (cell.v instanceof Date) {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
    return formatter.format(cell.v)
  }

  return ""
}

function parseDisplayDate(display: string) {
  const normalized = display.trim().replace(/\s+/g, "")
  const match = normalized.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{2,4})$/)
  if (!match) {
    return ""
  }

  const day = Number(match[1])
  const monthText = match[2].toUpperCase()
  const yearRaw = Number(match[3])
  const monthMap: Record<string, number> = {
    JAN: 1,
    FEB: 2,
    MAR: 3,
    APR: 4,
    MAY: 5,
    JUN: 6,
    JUL: 7,
    AUG: 8,
    SEP: 9,
    OCT: 10,
    NOV: 11,
    DEC: 12,
  }

  const month = monthMap[monthText]
  if (!month || !Number.isFinite(day) || day < 1 || day > 31) {
    return ""
  }

  const year = yearRaw < 100 ? 2000 + yearRaw : yearRaw
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

function parseLine(cell: XLSX.CellObject | undefined) {
  const text = normalizeText(cell)
  if (!text) {
    return null
  }

  const match = text.toUpperCase().match(/LINE\s*0*(\d{1,2})/)
  if (!match) {
    return null
  }

  const lineNumber = Number(match[1])
  if (!Number.isFinite(lineNumber)) {
    return null
  }

  return {
    lineNumber,
    lineLabel: `LINE${String(lineNumber).padStart(2, "0")}`,
  }
}

function parseActualQty(cell: XLSX.CellObject | undefined) {
  if (!cell) {
    return null
  }

  if (typeof cell.v === "number" && Number.isFinite(cell.v)) {
    return Number.isInteger(cell.v) ? cell.v : Math.round(cell.v)
  }

  const text = normalizeText(cell)
  if (!text || text === "-") {
    return null
  }

  const numeric = Number(text.replaceAll(",", ""))
  if (!Number.isFinite(numeric)) {
    return null
  }

  return Number.isInteger(numeric) ? numeric : Math.round(numeric)
}

function normalizeText(cell: XLSX.CellObject | undefined) {
  if (!cell) {
    return ""
  }

  const raw = cell.w ?? cell.v
  if (raw === null || raw === undefined) {
    return ""
  }

  return String(raw).trim()
}

async function waitForYield() {
  await new Promise<void>((resolve) => {
    window.setTimeout(resolve, 0)
  })
}
