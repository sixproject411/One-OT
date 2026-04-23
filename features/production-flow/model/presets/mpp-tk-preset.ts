import * as XLSX from "xlsx-js-style"

const DAILY_SHEET_PATTERN = /^\d{1,2}\s+(jan|feb|mar|apr|mei|jun|jul|agu|agt|sep|okt|nov|des)$/i
const INLINE_SUMMARY_START_COL = 14
const DEFAULT_LINE_NUMBERS = [9, 18, 19, 20, 21, 22, 23, 24] as const
const METRIC_KEYS = ["HT", "HK", "HL"] as const
const DAY_CODES = ["MIN", "SEN", "SEL", "RAB", "KAM", "JUM", "SAB"] as const

type MppTkMetricKey = (typeof METRIC_KEYS)[number]

export interface MppTkExtractRow {
  sheetName: string
  monthKey: string
  dateKey: string
  lineNumber: number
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

interface InlineTotals {
  HT: number
  HK: number
  HL: number
}

interface LineSection {
  lineNumber: number
  headerRowIndex: number
  nextSectionRowIndex: number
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

function readCellText(worksheet: XLSX.WorkSheet, rowIndex: number, colIndex: number): string {
  const value = readCellValue(worksheet, rowIndex, colIndex)
  return typeof value === "string" ? value.trim() : ""
}

function getWorksheetRowCount(worksheet: XLSX.WorkSheet): number {
  if (!worksheet["!ref"]) return 0
  return XLSX.utils.decode_range(worksheet["!ref"]).e.r + 1
}

function parseLineNumber(label: string): number | null {
  const match = label.match(/^line\s*(\d{1,2})$/i)
  if (!match) return null
  const parsed = Number(match[1])
  return Number.isInteger(parsed) ? parsed : null
}

function isMetricHeaderRow(worksheet: XLSX.WorkSheet, rowIndex: number): boolean {
  return METRIC_KEYS.every((metricKey, metricIndex) => normalizeText(readCellValue(worksheet, rowIndex, INLINE_SUMMARY_START_COL + metricIndex)) === metricKey)
}

function findLineSections(worksheet: XLSX.WorkSheet): LineSection[] {
  const rowCount = getWorksheetRowCount(worksheet)
  const lineStartRows: Array<{ lineNumber: number; rowIndex: number }> = []

  for (let rowIndex = 0; rowIndex < rowCount; rowIndex += 1) {
    const lineNumber = parseLineNumber(readCellText(worksheet, rowIndex, INLINE_SUMMARY_START_COL))
    if (lineNumber !== null) {
      lineStartRows.push({ lineNumber, rowIndex })
    }
  }

  return lineStartRows
    .map(({ lineNumber, rowIndex }, index) => {
      let headerRowIndex = -1
      const nextSectionRowIndex = lineStartRows[index + 1]?.rowIndex ?? rowCount

      for (let cursor = rowIndex + 1; cursor < nextSectionRowIndex; cursor += 1) {
        if (isMetricHeaderRow(worksheet, cursor)) {
          headerRowIndex = cursor
          break
        }
      }

      if (headerRowIndex < 0) {
        return null
      }

      return {
        lineNumber,
        headerRowIndex,
        nextSectionRowIndex,
      }
    })
    .filter((section): section is LineSection => section !== null)
}

function extractLineTotals(worksheet: XLSX.WorkSheet, section: LineSection): InlineTotals {
  const totals: InlineTotals = { HT: 0, HK: 0, HL: 0 }

  for (let rowIndex = section.headerRowIndex + 1; rowIndex < section.nextSectionRowIndex; rowIndex += 1) {
    const leadingLabel = normalizeText(readCellValue(worksheet, rowIndex, INLINE_SUMMARY_START_COL))
    if (leadingLabel === "TOTAL") {
      break
    }

    let hasAnyNumeric = false
    METRIC_KEYS.forEach((metricKey, metricIndex) => {
      const numericValue = toNumericValue(readCellValue(worksheet, rowIndex, INLINE_SUMMARY_START_COL + metricIndex))
      if (numericValue === null) return
      totals[metricKey] += numericValue
      hasAnyNumeric = true
    })

    if (!hasAnyNumeric && leadingLabel === "") {
      continue
    }
  }

  return totals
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
  return `LINE ${String(lineNumber).padStart(2, "0")}`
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
  const expectedLineNumbers = new Set<number>(DEFAULT_LINE_NUMBERS)

  for (const sheetName of dailySheetNames) {
    const worksheet = workbook.Sheets[sheetName]
    if (!worksheet) continue

    const day = parseDayFromSheetName(sheetName)
    if (!day) continue

    const dateKey = `${monthKey}-${String(day).padStart(2, "0")}`
    const sections = findLineSections(worksheet)
    const totalsByLine = new Map<number, InlineTotals>()

    sections.forEach((section) => {
      totalsByLine.set(section.lineNumber, extractLineTotals(worksheet, section))
      expectedLineNumbers.add(section.lineNumber)
    })

    Array.from(expectedLineNumbers)
      .sort((left, right) => left - right)
      .forEach((lineNumber) => {
        const totals = totalsByLine.get(lineNumber) ?? { HT: 0, HK: 0, HL: 0 }
        METRIC_KEYS.forEach((metricKey) => {
          rows.push({
            sheetName,
            monthKey,
            dateKey,
            lineNumber,
            metricKey,
            value: totals[metricKey],
          })
        })
      })
  }

  if (rows.length === 0) {
    throw new Error(`Tidak ada data inline MPP TK yang valid untuk bulan ${monthKey}`)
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

  extracted.rows.forEach((row) => {
    const key = `${row.lineNumber}||${row.metricKey}`
    const rowValues = grouped.get(key) ?? new Map<string, number>()
    rowValues.set(row.dateKey, (rowValues.get(row.dateKey) ?? 0) + row.value)
    grouped.set(key, rowValues)
    lineNumbers.add(row.lineNumber)
  })

  const headerRow: Array<string | number | Date | null> = ["TGL", null]
  const dayRow: Array<string | number | Date | null> = ["HARI", null]
  const labelRow: Array<string | number | Date | null> = ["LINE", "ITEM"]

  for (let day = 1; day <= dayCount; day += 1) {
    const date = new Date(Date.UTC(year, monthIndex, day))
    headerRow.push(date)
    dayRow.push(DAY_CODES[date.getUTCDay()])
    labelRow.push(null)
  }

  const dataRows: Array<Array<string | number | Date | null>> = []

  Array.from(lineNumbers)
    .sort((left, right) => left - right)
    .forEach((lineNumber) => {
      METRIC_KEYS.forEach((metricKey) => {
        const key = `${lineNumber}||${metricKey}`
        const values = grouped.get(key) ?? new Map<string, number>()
        dataRows.push([
          formatLineLabel(lineNumber),
          metricKey,
          ...dateKeys.map((dateKey) => values.get(dateKey) ?? 0),
        ])
      })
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
