import * as XLSX from "xlsx-js-style"

import { findSheet } from "@/features/production-flow/model/xlsx-sheet-utils"

const DAILY_SHEET_PATTERN = /^\d{1,2}\s+(jan|feb|mar|apr|mei|jun|jul|agu|agt|sep|okt|nov|des)$/i
const DEFAULT_LINE_NUMBERS = [9, 18, 19, 20, 21, 22, 23, 24] as const
const DEFAULT_SHIFT_NUMBERS = [1, 2, 3] as const
const DAY_CODES = ["MIN", "SEN", "SEL", "RAB", "KAM", "JUM", "SAB"] as const

const COL_LINE = 1
const COL_SHIFT = 2
const OUTLINE_LINE_NUMBER = 0
const OUTLINE_SHIFT_NUMBER = 0

const METRIC_CONFIGS = [
  { key: "IN_LINE_HT", label: "In line HT", colIndex: 5 },
  { key: "IN_LINE_HK", label: "In line HK", colIndex: 6 },
  { key: "IN_LINE_HL", label: "In line HL", colIndex: 7 },
  { key: "ALOKASI_HT", label: "Alokasi HT", colIndex: 8 },
  { key: "ALOKASI_HK", label: "Alokasi HK", colIndex: 9 },
  { key: "ALOKASI_HL", label: "Alokasi HL", colIndex: 10 },
] as const

type MppTkMetricKey = (typeof METRIC_CONFIGS)[number]["key"]

export interface MppTkExtractRow {
  sheetName: string
  monthKey: string
  dateKey: string
  lineNumber: number
  shift: number
  metricKey: MppTkMetricKey
  value: number
}

export interface MppTkExtractResult {
  monthKey: string
  sheetNames: string[]
  rows: MppTkExtractRow[]
}

export interface MppTkPivotBuildResult {
  monthKey: string
  aoa: Array<Array<string | number | Date | null>>
  worksheet: XLSX.WorkSheet
  rowCount: number
  colCount: number
  dateKeys: string[]
}

function normalizeText(value: unknown): string {
  return typeof value === "string" ? value.trim().toUpperCase() : ""
}

function toNumericValue(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null
  }

  if (typeof value !== "string") {
    return null
  }

  const normalized = value.replace(/,/g, "").trim()
  if (!normalized) {
    return null
  }

  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

function readCellValue(worksheet: XLSX.WorkSheet, rowIndex: number, colIndex: number): unknown {
  return worksheet[XLSX.utils.encode_cell({ r: rowIndex, c: colIndex })]?.v
}

function getWorksheetRowCount(worksheet: XLSX.WorkSheet): number {
  if (!worksheet["!ref"]) return 0
  return XLSX.utils.decode_range(worksheet["!ref"]).e.r + 1
}

function getDailySheetNames(workbook: XLSX.WorkBook): string[] {
  return workbook.SheetNames.filter((sheetName) => DAILY_SHEET_PATTERN.test(sheetName.trim()))
}

function parseDayFromSheetName(sheetName: string): number | null {
  const match = sheetName.trim().match(/^(\d{1,2})\s+/)
  if (!match) return null
  const parsed = Number(match[1])
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 31 ? parsed : null
}

function parseMonthKey(monthKey: string): { year: number; monthOneBased: number } {
  const match = monthKey.match(/^(\d{4})-(\d{2})$/)
  if (!match) {
    throw new Error(`Month key MPP TK tidak valid: ${monthKey}`)
  }

  return {
    year: Number(match[1]),
    monthOneBased: Number(match[2]),
  }
}

function formatLineLabel(lineNumber: number): string {
  if (lineNumber === OUTLINE_LINE_NUMBER) return "OUTLINE"
  return `LINE ${String(lineNumber).padStart(2, "0")}`
}

function formatShiftLabel(shift: number): string | number {
  if (shift === OUTLINE_SHIFT_NUMBER) return "-"
  return shift
}

function getMetricLabel(metricKey: MppTkMetricKey): string {
  return METRIC_CONFIGS.find((metric) => metric.key === metricKey)?.label ?? metricKey
}

function isPositiveIntegerCell(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0
}

export function isMppTkWorkbook(workbook: XLSX.WorkBook): boolean {
  return workbook.SheetNames.includes("Harian") && workbook.SheetNames.includes("Borongan") && getDailySheetNames(workbook).length > 0
}

export function extractMppTkMonthlyRows(workbook: XLSX.WorkBook, monthKey: string): MppTkExtractResult {
  const dailySheetNames = getDailySheetNames(workbook)
  if (dailySheetNames.length === 0) {
    throw new Error("Sheet harian MPP TK tidak ditemukan")
  }

  const rows: MppTkExtractRow[] = []

  for (const sheetName of dailySheetNames) {
    const worksheet = findSheet(workbook, sheetName)
    if (!worksheet) continue

    const day = parseDayFromSheetName(sheetName)
    if (!day) continue

    const dateKey = `${monthKey}-${String(day).padStart(2, "0")}`
    const rowCount = getWorksheetRowCount(worksheet)
    const totalsByLineShift = new Map<string, number>()
    let hasSeenLineShiftRow = false

    for (let rowIndex = 0; rowIndex < rowCount; rowIndex += 1) {
      const lineValue = readCellValue(worksheet, rowIndex, COL_LINE)
      if (normalizeText(lineValue) === "TOTAL") {
        break
      }

      const shiftValue = readCellValue(worksheet, rowIndex, COL_SHIFT)
      const hasLineShiftRow = isPositiveIntegerCell(lineValue) && isPositiveIntegerCell(shiftValue)
      if (hasLineShiftRow) {
        hasSeenLineShiftRow = true
      }

      // Skip the sheet header area before the first real Line/Shift row.
      if (!hasSeenLineShiftRow) {
        continue
      }

      const targetLineNumber = hasLineShiftRow ? lineValue : OUTLINE_LINE_NUMBER
      const targetShift = hasLineShiftRow ? shiftValue : OUTLINE_SHIFT_NUMBER

      METRIC_CONFIGS.forEach(({ key, colIndex }) => {
        const numericValue = toNumericValue(readCellValue(worksheet, rowIndex, colIndex))
        if (numericValue === null) return
        const totalsKey = `${targetLineNumber}|${targetShift}|${key}`
        totalsByLineShift.set(totalsKey, (totalsByLineShift.get(totalsKey) ?? 0) + numericValue)
      })
    }

    DEFAULT_LINE_NUMBERS.forEach((lineNumber) => {
      DEFAULT_SHIFT_NUMBERS.forEach((shift) => {
        METRIC_CONFIGS.forEach(({ key }) => {
          const totalsKey = `${lineNumber}|${shift}|${key}`
          rows.push({
            sheetName,
            monthKey,
            dateKey,
            lineNumber,
            shift,
            metricKey: key,
            value: totalsByLineShift.get(totalsKey) ?? 0,
          })
        })
      })
    })

    METRIC_CONFIGS.forEach(({ key }) => {
      const totalsKey = `${OUTLINE_LINE_NUMBER}|${OUTLINE_SHIFT_NUMBER}|${key}`
      rows.push({
        sheetName,
        monthKey,
        dateKey,
        lineNumber: OUTLINE_LINE_NUMBER,
        shift: OUTLINE_SHIFT_NUMBER,
        metricKey: key,
        value: totalsByLineShift.get(totalsKey) ?? 0,
      })
    })
  }

  if (rows.length === 0) {
    throw new Error(`Tidak ada data MPP TK yang valid untuk bulan ${monthKey}`)
  }

  return {
    monthKey,
    sheetNames: dailySheetNames,
    rows,
  }
}

export function buildMppTkMonthlyPivot(extracted: MppTkExtractResult): MppTkPivotBuildResult {
  const { year, monthOneBased } = parseMonthKey(extracted.monthKey)
  const monthIndex = monthOneBased - 1
  const dayCount = new Date(Date.UTC(year, monthOneBased, 0)).getUTCDate()
  const dateKeys = Array.from({ length: dayCount }, (_, index) => `${extracted.monthKey}-${String(index + 1).padStart(2, "0")}`)
  const grouped = new Map<string, Map<string, number>>()
  const lineNumbers = new Set<number>()
  const shifts = new Set<number>()

  extracted.rows.forEach((row) => {
    const key = `${row.lineNumber}||${row.shift}||${row.metricKey}`
    const rowValues = grouped.get(key) ?? new Map<string, number>()
    rowValues.set(row.dateKey, (rowValues.get(row.dateKey) ?? 0) + row.value)
    grouped.set(key, rowValues)
    lineNumbers.add(row.lineNumber)
    shifts.add(row.shift)
  })

  const headerRow: Array<string | number | Date | null> = ["TGL", null, null]
  const dayRow: Array<string | number | Date | null> = ["HARI", null, null]
  const labelRow: Array<string | number | Date | null> = ["LINE", "SHIFT", "ITEM"]

  for (let day = 1; day <= dayCount; day += 1) {
    const date = new Date(Date.UTC(year, monthIndex, day))
    headerRow.push(date)
    dayRow.push(DAY_CODES[date.getUTCDay()])
    labelRow.push(null)
  }

  const dataRows: Array<Array<string | number | Date | null>> = []

  Array.from(lineNumbers)
    .filter((lineNumber) => lineNumber !== OUTLINE_LINE_NUMBER)
    .sort((left, right) => left - right)
    .forEach((lineNumber) => {
      Array.from(shifts)
        .filter((shift) => shift !== OUTLINE_SHIFT_NUMBER)
        .sort((left, right) => left - right)
        .forEach((shift) => {
          METRIC_CONFIGS.forEach(({ key }) => {
            const groupedKey = `${lineNumber}||${shift}||${key}`
            const values = grouped.get(groupedKey) ?? new Map<string, number>()
            dataRows.push([
              formatLineLabel(lineNumber),
              formatShiftLabel(shift),
              getMetricLabel(key),
              ...dateKeys.map((dateKey) => values.get(dateKey) ?? 0),
            ])
          })
        })
    })

  METRIC_CONFIGS.forEach(({ key }) => {
    const groupedKey = `${OUTLINE_LINE_NUMBER}||${OUTLINE_SHIFT_NUMBER}||${key}`
    const values = grouped.get(groupedKey) ?? new Map<string, number>()
    dataRows.push([
      formatLineLabel(OUTLINE_LINE_NUMBER),
      formatShiftLabel(OUTLINE_SHIFT_NUMBER),
      getMetricLabel(key),
      ...dateKeys.map((dateKey) => values.get(dateKey) ?? 0),
    ])
  })

  const aoa = [headerRow, dayRow, labelRow, ...dataRows]
  const worksheet = XLSX.utils.aoa_to_sheet(aoa)

  return {
    monthKey: extracted.monthKey,
    aoa,
    worksheet,
    rowCount: aoa.length,
    colCount: aoa[0]?.length ?? 0,
    dateKeys,
  }
}
