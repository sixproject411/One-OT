import * as XLSX from "xlsx-js-style"

import type { SanitizedSheetPreview } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { findSheet } from "@/features/production-flow/model/xlsx-sheet-utils"

const RG_SHEET_PATTERN = /^RG\s+(\d+)\s+L(.+)$/i
const CHECKER_FORKLIFT_SHEET_NAME = "Checker & Forklift"
const KETERANGAN_SHEET_NAME = "KETERANGAN"
const MANUAL_ATTENDANCE_PREVIEW_SHEET = "ATTENDANCE_MANUAL"

const MONTH_LABELS = [
  "JANUARI",
  "FEBRUARI",
  "MARET",
  "APRIL",
  "MEI",
  "JUNI",
  "JULI",
  "AGUSTUS",
  "SEPTEMBER",
  "OKTOBER",
  "NOVEMBER",
  "DESEMBER",
] as const

const DEFAULT_STATUS_LABELS: Record<string, string> = {
  C: "CUTI TAHUNAN",
  CH: "CUTI HAID",
  S: "SAKIT",
  IJT: "IJIN",
  CN: "CUTI NIKAH",
  CM: "CUTI MELAHIRKAN",
  CD: "CUTI DUKA",
  CK: "CUTI KHITAN",
  OFF: "OFF",
}

export const ATTENDANCE_MANUAL_HEADERS = [
  "Category",
  "Employee ID",
  "Missing Employee ID",
  "Needs Review",
  "Employee Name",
  "Attendance Date",
  "Section",
  "Regu",
  "Line Group",
  "Line",
  "Sheet Name",
  "Value Raw",
  "Work Hours",
  "Status Code",
  "Status Label",
] as const

export interface AttendanceManualRecord {
  category: string
  employeeId: string
  missingEmployeeId: string
  needsReview: string
  employeeName: string
  attendanceDate: string
  section: string
  regu: string
  lineGroup: string
  line: string
  sheetName: string
  valueRaw: string
  workHours: number | null
  statusCode: string
  statusLabel: string
}

interface MonthBlock {
  startCol: number
  endCol: number
}

interface ParsedCellValue {
  valueRaw: string
  workHours: number | null
  statusCode: string
  statusLabel: string
  needsReview: string
}

function normalizeText(value: unknown): string {
  return typeof value === "string" ? value.trim() : ""
}

function normalizeUpper(value: unknown): string {
  return normalizeText(value).toUpperCase()
}

function toCellString(value: unknown): string {
  if (value === null || value === undefined) return ""
  if (typeof value === "number") {
    return Number.isInteger(value) ? String(value) : String(value)
  }
  return String(value).trim()
}

function toEmployeeIdString(value: unknown): string {
  if (value === null || value === undefined || value === "") return ""
  if (typeof value === "number") {
    return Number.isInteger(value) ? String(value) : String(value)
  }
  return String(value).trim()
}

function parseMonthKey(monthKey: string): { year: number; month: number } | null {
  const match = monthKey.match(/^(\d{4})-(\d{2})$/)
  if (!match) return null
  return {
    year: Number(match[1]),
    month: Number(match[2]),
  }
}

function daysInMonth(monthKey: string): number {
  const parsed = parseMonthKey(monthKey)
  if (!parsed) return 31
  return new Date(parsed.year, parsed.month, 0).getDate()
}

function extractMonthKeyFromHeaderCell(cell: XLSX.CellObject | undefined): string | null {
  if (!cell) return null

  if (typeof cell.w === "string") {
    const text = normalizeUpper(cell.w)
    for (let index = 0; index < MONTH_LABELS.length; index += 1) {
      const monthLabel = MONTH_LABELS[index]
      if (!text.startsWith(`${monthLabel} `)) continue
      const yearMatch = text.match(/(\d{4})$/)
      if (!yearMatch) return null
      return `${yearMatch[1]}-${String(index + 1).padStart(2, "0")}`
    }
  }

  const value = cell.v
  if (value instanceof Date) {
    return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, "0")}`
  }

  const text = normalizeUpper(value)
  if (!text) return null

  for (let index = 0; index < MONTH_LABELS.length; index += 1) {
    const monthLabel = MONTH_LABELS[index]
    if (!text.startsWith(`${monthLabel} `)) continue
    const yearMatch = text.match(/(\d{4})$/)
    if (!yearMatch) return null
    return `${yearMatch[1]}-${String(index + 1).padStart(2, "0")}`
  }

  return null
}

function isMonthHeaderLabel(value: unknown): boolean {
  return extractMonthKeyFromHeaderCell(value as XLSX.CellObject | undefined) !== null
}

function findMonthBlock(worksheet: XLSX.WorkSheet, monthKey: string): MonthBlock | null {
  const range = worksheet["!ref"] ? XLSX.utils.decode_range(worksheet["!ref"]) : null
  if (!range) return null

  const headerRowIndex = 1
  const monthStarts: number[] = []

  for (let c = 0; c <= range.e.c; c += 1) {
    const cell = worksheet[XLSX.utils.encode_cell({ r: headerRowIndex, c })]
    if (cell && isMonthHeaderLabel(cell)) {
      monthStarts.push(c)
    }
  }

  const targetStart = monthStarts.find((c) => {
    const cell = worksheet[XLSX.utils.encode_cell({ r: headerRowIndex, c })]
    return extractMonthKeyFromHeaderCell(cell) === monthKey
  })

  if (targetStart === undefined) return null

  const nextStart = monthStarts.find((c) => c > targetStart)
  return {
    startCol: targetStart,
    endCol: nextStart !== undefined ? nextStart - 1 : range.e.c,
  }
}

function getSourceSheetNames(workbook: XLSX.WorkBook): string[] {
  return workbook.SheetNames.filter((sheetName) => RG_SHEET_PATTERN.test(sheetName) || sheetName === CHECKER_FORKLIFT_SHEET_NAME)
}

function parseStatusMap(workbook: XLSX.WorkBook): Record<string, string> {
  const worksheet = findSheet(workbook, KETERANGAN_SHEET_NAME)
  if (!worksheet || !worksheet["!ref"]) {
    return { ...DEFAULT_STATUS_LABELS }
  }

  const statusMap = { ...DEFAULT_STATUS_LABELS }
  const range = XLSX.utils.decode_range(worksheet["!ref"])

  for (let r = 0; r <= range.e.r; r += 1) {
    const codeCell = worksheet[XLSX.utils.encode_cell({ r, c: 1 })]
    const labelCell = worksheet[XLSX.utils.encode_cell({ r, c: 2 })]
    const code = normalizeUpper(codeCell?.v)
    const label = normalizeText(labelCell?.v)
    if (!code || !label) continue
    statusMap[code] = label
  }

  return statusMap
}

function buildAttendanceDate(monthKey: string, dayValue: unknown): string | null {
  const dayNumber = typeof dayValue === "number" ? dayValue : Number(toCellString(dayValue))
  if (!Number.isFinite(dayNumber) || dayNumber <= 0) return null
  const safeDay = Math.trunc(dayNumber)
  if (safeDay > daysInMonth(monthKey)) return null
  return `${monthKey}-${String(safeDay).padStart(2, "0")}`
}

function parseCellValue(rawValue: unknown, statusMap: Record<string, string>): ParsedCellValue {
  if (rawValue === null || rawValue === undefined || rawValue === "") {
    return { valueRaw: "", workHours: null, statusCode: "", statusLabel: "", needsReview: "No" }
  }

  if (typeof rawValue === "number") {
    const hours = Number.isFinite(rawValue) ? rawValue : null
    return {
      valueRaw: toCellString(rawValue),
      workHours: hours,
      statusCode: "",
      statusLabel: hours !== null ? `Masuk ${toCellString(rawValue)} Jam` : "",
      needsReview: "No",
    }
  }

  const text = normalizeText(rawValue)
  if (!text) {
    return { valueRaw: "", workHours: null, statusCode: "", statusLabel: "", needsReview: "No" }
  }

  const numericValue = Number(text)
  if (Number.isFinite(numericValue)) {
    return {
      valueRaw: text,
      workHours: numericValue,
      statusCode: "",
      statusLabel: `Masuk ${text} Jam`,
      needsReview: "No",
    }
  }

  if (text === "-") {
    return {
      valueRaw: text,
      workHours: null,
      statusCode: "OFF",
      statusLabel: statusMap.OFF,
      needsReview: "No",
    }
  }

  const code = normalizeUpper(text)
  const statusLabel = statusMap[code] ?? text
  return {
    valueRaw: text,
    workHours: null,
    statusCode: code,
    statusLabel,
    needsReview: statusMap[code] ? "No" : "Yes",
  }
}

function isEmployeeRow(category: string, employeeId: string, employeeName: string): boolean {
  if (!employeeName) return false
  if (normalizeUpper(employeeName) === "EMPLOYEE NAME") return false
  return Boolean(category || employeeId || employeeName)
}

function extractRgSheetRecords(
  worksheet: XLSX.WorkSheet,
  sheetName: string,
  monthKey: string,
  block: MonthBlock,
  statusMap: Record<string, string>,
): AttendanceManualRecord[] {
  const range = worksheet["!ref"] ? XLSX.utils.decode_range(worksheet["!ref"]) : null
  if (!range) return []

  const match = sheetName.match(RG_SHEET_PATTERN)
  if (!match) return []

  const regu = match[1]
  const lineGroup = match[2]
  let currentLine = ""
  const records: AttendanceManualRecord[] = []

  for (let r = 3; r <= range.e.r; r += 1) {
    const category = normalizeText(worksheet[XLSX.utils.encode_cell({ r, c: 0 })]?.v)
    const employeeId = toEmployeeIdString(worksheet[XLSX.utils.encode_cell({ r, c: 1 })]?.v)
    const employeeName = normalizeText(worksheet[XLSX.utils.encode_cell({ r, c: 2 })]?.v)

    if (normalizeUpper(category).startsWith("LINE ")) {
      currentLine = category.replace(/\s+/g, " ").replace(/^LINE\s+/i, "")
      continue
    }

    if (!isEmployeeRow(category, employeeId, employeeName) || !currentLine) continue

    for (let c = block.startCol; c <= block.endCol; c += 1) {
      const rawValue = worksheet[XLSX.utils.encode_cell({ r, c })]?.v
      if (rawValue === null || rawValue === undefined || rawValue === "") continue

      const attendanceDate = buildAttendanceDate(monthKey, worksheet[XLSX.utils.encode_cell({ r: 2, c })]?.v)
      if (!attendanceDate) continue

      const parsedValue = parseCellValue(rawValue, statusMap)
      records.push({
        category,
        employeeId,
        missingEmployeeId: employeeId ? "No" : "Yes",
        needsReview: parsedValue.needsReview,
        employeeName,
        attendanceDate,
        section: "Production",
        regu,
        lineGroup,
        line: currentLine,
        sheetName,
        valueRaw: parsedValue.valueRaw,
        workHours: parsedValue.workHours,
        statusCode: parsedValue.statusCode,
        statusLabel: parsedValue.statusLabel,
      })
    }
  }

  return records
}

function extractCheckerForkliftRecords(
  worksheet: XLSX.WorkSheet,
  monthKey: string,
  block: MonthBlock,
  statusMap: Record<string, string>,
): AttendanceManualRecord[] {
  const range = worksheet["!ref"] ? XLSX.utils.decode_range(worksheet["!ref"]) : null
  if (!range) return []

  let currentRegu = ""
  const records: AttendanceManualRecord[] = []

  for (let r = 3; r <= range.e.r; r += 1) {
    const category = normalizeText(worksheet[XLSX.utils.encode_cell({ r, c: 0 })]?.v)
    const employeeId = toEmployeeIdString(worksheet[XLSX.utils.encode_cell({ r, c: 1 })]?.v)
    const employeeName = normalizeText(worksheet[XLSX.utils.encode_cell({ r, c: 2 })]?.v)
    const categoryUpper = normalizeUpper(category)

    if (categoryUpper.startsWith("REGU ")) {
      currentRegu = category.replace(/\s+/g, " ").replace(/^REGU\s+/i, "")
      continue
    }

    if (!isEmployeeRow(category, employeeId, employeeName) || !currentRegu) continue

    for (let c = block.startCol; c <= block.endCol; c += 1) {
      const rawValue = worksheet[XLSX.utils.encode_cell({ r, c })]?.v
      if (rawValue === null || rawValue === undefined || rawValue === "") continue

      const attendanceDate = buildAttendanceDate(monthKey, worksheet[XLSX.utils.encode_cell({ r: 2, c })]?.v)
      if (!attendanceDate) continue

      const parsedValue = parseCellValue(rawValue, statusMap)
      records.push({
        category,
        employeeId,
        missingEmployeeId: employeeId ? "No" : "Yes",
        needsReview: parsedValue.needsReview,
        employeeName,
        attendanceDate,
        section: CHECKER_FORKLIFT_SHEET_NAME,
        regu: currentRegu,
        lineGroup: CHECKER_FORKLIFT_SHEET_NAME,
        line: "",
        sheetName: CHECKER_FORKLIFT_SHEET_NAME,
        valueRaw: parsedValue.valueRaw,
        workHours: parsedValue.workHours,
        statusCode: parsedValue.statusCode,
        statusLabel: parsedValue.statusLabel,
      })
    }
  }

  return records
}

export function isAttendanceManualWorkbook(workbook: XLSX.WorkBook): boolean {
  const sourceSheets = getSourceSheetNames(workbook)
  return sourceSheets.length > 0
}

export function extractAttendanceManualRecords(workbook: XLSX.WorkBook, monthKey: string): AttendanceManualRecord[] {
  const statusMap = parseStatusMap(workbook)
  const records: AttendanceManualRecord[] = []

  for (const sheetName of getSourceSheetNames(workbook)) {
    const worksheet = findSheet(workbook, sheetName)
    if (!worksheet) continue
    const block = findMonthBlock(worksheet, monthKey)
    if (!block) continue

    if (sheetName === CHECKER_FORKLIFT_SHEET_NAME) {
      records.push(...extractCheckerForkliftRecords(worksheet, monthKey, block, statusMap))
      continue
    }

    records.push(...extractRgSheetRecords(worksheet, sheetName, monthKey, block, statusMap))
  }

  return records.sort((left, right) => {
    if (left.attendanceDate !== right.attendanceDate) return left.attendanceDate.localeCompare(right.attendanceDate)
    if (left.section !== right.section) return left.section.localeCompare(right.section)
    if (left.regu !== right.regu) return left.regu.localeCompare(right.regu)
    if (left.line !== right.line) return left.line.localeCompare(right.line)
    return left.employeeName.localeCompare(right.employeeName)
  })
}

export function buildAttendanceManualAoA(workbook: XLSX.WorkBook, monthKey: string): (string | number | null)[][] {
  const records = extractAttendanceManualRecords(workbook, monthKey)
  return [
    [...ATTENDANCE_MANUAL_HEADERS],
    ...records.map((record) => [
      record.category,
      record.employeeId,
      record.missingEmployeeId,
      record.needsReview,
      record.employeeName,
      record.attendanceDate,
      record.section,
      record.regu,
      record.lineGroup,
      record.line,
      record.sheetName,
      record.valueRaw,
      record.workHours,
      record.statusCode,
      record.statusLabel,
    ]),
  ]
}

export function buildAttendanceManualPreview(workbook: XLSX.WorkBook, monthKey: string): SanitizedSheetPreview {
  const aoa = buildAttendanceManualAoA(workbook, monthKey)
  const worksheet = XLSX.utils.aoa_to_sheet(aoa)
  const rowCount = aoa.length
  const colCount = aoa[0]?.length ?? 0
  const sheetName = `${MANUAL_ATTENDANCE_PREVIEW_SHEET}_${monthKey}`

  return {
    sheetName,
    worksheet,
    visibleRows: Array.from({ length: rowCount }, (_, index) => index),
    visibleCols: Array.from({ length: colCount }, (_, index) => index),
    report: {
      sheetName,
      sourceMaxRow: rowCount,
      sourceMaxCol: colCount,
      effectiveMaxRow: rowCount,
      hiddenRowsSkipped: 0,
      hiddenColsSkipped: 0,
      rowsWritten: rowCount,
      colsWritten: colCount,
      emptyRowsDropped: 0,
      errorCellsBlanked: 0,
      cellsWrittenNonEmpty: aoa.reduce((sum, row) => sum + row.filter((value) => value !== null && value !== "").length, 0),
      formulaCellsWithoutCachedValue: 0,
    },
  }
}
