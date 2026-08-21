import * as XLSX from "xlsx-js-style"

import type { SanitizedSheetPreview } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { findSheet } from "@/features/production-flow/model/xlsx-sheet-utils"

export const ATTENDANCE_SHEET_NAME = "Attendance Display"

// 17 core columns extracted from the 77-column HR export
export const ATTENDANCE_COLUMN_HEADERS = [
  "Employee ID",
  "Employee Name",
  "Attendance Date",
  "Day",
  "Shift Code",
  "Shift Name",
  "Clock-in Time",
  "Clock-out Time",
  "Attendance Status",
  "Late",
  "Early",
  "Total Work Hours",
  "Work Group Code",
  "Work Group Name",
  "Position Name",
  "Employment Status",
  "Job Title Name",
] as const

export type AttendanceColumnHeader = (typeof ATTENDANCE_COLUMN_HEADERS)[number]

// Required header tokens for detection (from row 1 or row 2)
const REQUIRED_DETECTION_TOKENS = ["Employee Name", "Employee ID", "Attendance Date", "Shift Code"]

// Map from our canonical header to the actual Excel column header(s).
// Verified from actual file: most headers live in row index 0 (Excel row 1).
// Only Clock-in Time and Clock-out Time are in row index 1 (Excel row 2).
// Col 9: row0="Actual Attendance" row1="Clock-in Time"
// Col 10: row0=undefined         row1="Clock-out Time"
const COLUMN_MAP: Record<
  AttendanceColumnHeader,
  { headerRow: 0 | 1; header: string; parentRow0?: string }
> = {
  "Employee ID":       { headerRow: 0, header: "Employee ID" },
  "Employee Name":     { headerRow: 0, header: "Employee Name" },
  "Attendance Date":   { headerRow: 0, header: "Attendance Date" },
  "Day":               { headerRow: 0, header: "Day(s)" },
  "Shift Code":        { headerRow: 0, header: "Shift Code" },
  "Shift Name":        { headerRow: 0, header: "Shift Name" },
  "Clock-in Time":     { headerRow: 1, header: "Clock-in Time", parentRow0: "Actual Attendance" },
  "Clock-out Time":    { headerRow: 1, header: "Clock-out Time" },
  "Attendance Status": { headerRow: 0, header: "Attendance (In)" },
  "Late":              { headerRow: 0, header: "Late" },
  "Early":             { headerRow: 0, header: "Early" },
  "Total Work Hours":  { headerRow: 0, header: "Total Work Hours" },
  "Work Group Code":   { headerRow: 0, header: "Work Group Code" },
  "Work Group Name":   { headerRow: 0, header: "Work Group Name" },
  "Position Name":     { headerRow: 0, header: "Position Name" },
  "Employment Status": { headerRow: 0, header: "Employment Status" },
  "Job Title Name":    { headerRow: 0, header: "Job Title Name" },
}

function normalizeHeader(value: unknown): string {
  if (typeof value !== "string") return ""
  return value.trim().toLowerCase()
}

function findAttendanceSheetName(workbook: XLSX.WorkBook): string | null {
  const names = workbook.SheetNames
  for (const name of names) {
    if (name.trim().toLowerCase() === ATTENDANCE_SHEET_NAME.toLowerCase()) {
      return name
    }
  }
  return null
}

function hasAttendanceHeaderSignature(worksheet: XLSX.WorkSheet): boolean {
  // Check first 3 rows for required detection tokens
  const range = worksheet["!ref"] ? XLSX.utils.decode_range(worksheet["!ref"]) : null
  if (!range) return false

  const maxRow = Math.min(range.e.r, 5)
  const maxCol = Math.min(range.e.c, 80)

  const foundTokens = new Set<string>()

  for (let r = 0; r <= maxRow; r++) {
    for (let c = 0; c <= maxCol; c++) {
      const cellAddr = XLSX.utils.encode_cell({ r, c })
      const cell = worksheet[cellAddr]
      if (!cell) continue
      const val = normalizeHeader(cell.v)
      for (const token of REQUIRED_DETECTION_TOKENS) {
        if (val === token.toLowerCase()) {
          foundTokens.add(token)
        }
      }
    }
  }

  // Need at least 3 of the 4 detection tokens
  return foundTokens.size >= 3
}

export function isAttendanceWorkbook(workbook: XLSX.WorkBook): boolean {
  const sheetName = findAttendanceSheetName(workbook)
  if (!sheetName) return false
  const worksheet = findSheet(workbook, sheetName)
  if (!worksheet) return false
  return hasAttendanceHeaderSignature(worksheet)
}

export interface AttendanceRecord {
  employeeId: string
  employeeName: string
  attendanceDate: string // ISO date string YYYY-MM-DD
  day: string
  shiftCode: string
  shiftName: string
  clockIn: string
  clockOut: string
  attendanceStatus: string
  late: number
  early: number
  totalWorkHours: string
  workGroupCode: string
  workGroupName: string
  positionName: string
  employmentStatus: string
  jobTitleName: string
}

function formatDateValue(value: unknown): string {
  if (!value) return ""
  if (value instanceof Date) {
    const y = value.getUTCFullYear()
    const m = String(value.getUTCMonth() + 1).padStart(2, "0")
    const d = String(value.getUTCDate()).padStart(2, "0")
    return `${y}-${m}-${d}`
  }
  if (typeof value === "number") {
    // Excel serial date
    const date = XLSX.SSF.parse_date_code(value)
    if (date) {
      const y = date.y
      const m = String(date.m).padStart(2, "0")
      const d = String(date.d).padStart(2, "0")
      return `${y}-${m}-${d}`
    }
  }
  return String(value)
}

function formatAttendanceDateCell(cell: XLSX.CellObject | undefined): string {
  if (!cell) return ""

  if (typeof cell.w === "string") {
    const match = cell.w.trim().match(/^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})$/)
    if (match) {
      const [, dayText, monthText, yearText] = match
      const monthMap: Record<string, string> = {
        Jan: "01",
        Feb: "02",
        Mar: "03",
        Apr: "04",
        May: "05",
        Jun: "06",
        Jul: "07",
        Aug: "08",
        Sep: "09",
        Oct: "10",
        Nov: "11",
        Dec: "12",
      }
      const month = monthMap[monthText]
      if (month) {
        return `${yearText}-${month}-${String(Number(dayText)).padStart(2, "0")}`
      }
    }
  }

  return formatDateValue(cell.v)
}

function cellStr(value: unknown): string {
  if (value === null || value === undefined) return ""
  return String(value).trim()
}

function cellNum(value: unknown): number {
  if (typeof value === "number") return value
  if (typeof value === "string") {
    const n = parseFloat(value)
    return isNaN(n) ? 0 : n
  }
  return 0
}

/**
 * Resolve column indices for the 15 core columns from the 2-row header.
 * Row 1 = group labels, Row 2 = sub-labels. Data starts row 3 (index 2).
 */
function resolveColumnIndices(
  worksheet: XLSX.WorkSheet,
): Partial<Record<AttendanceColumnHeader, number>> {
  const range = worksheet["!ref"] ? XLSX.utils.decode_range(worksheet["!ref"]) : null
  if (!range) return {}

  const maxCol = range.e.c

  // Read first two header rows (row 0 and row 1)
  const row0: string[] = []
  const row1: string[] = []

  for (let c = 0; c <= maxCol; c++) {
    const r0Cell = worksheet[XLSX.utils.encode_cell({ r: 0, c })]
    const r1Cell = worksheet[XLSX.utils.encode_cell({ r: 1, c })]
    row0.push(r0Cell ? normalizeHeader(r0Cell.v) : "")
    row1.push(r1Cell ? normalizeHeader(r1Cell.v) : "")
  }

  const result: Partial<Record<AttendanceColumnHeader, number>> = {}

  // Match each canonical header to its column index
  for (const [canonicalHeader, mapping] of Object.entries(COLUMN_MAP) as unknown as Array<
    [AttendanceColumnHeader, { headerRow: 0 | 1; header: string; parentRow0?: string }]
  >) {
    const targetHeader = mapping.header.toLowerCase()
    const targetParentRow0 = mapping.parentRow0?.toLowerCase()

    for (let c = 0; c <= maxCol; c++) {
      const candidateHeader = mapping.headerRow === 0 ? row0[c] : row1[c]
      if (candidateHeader !== targetHeader) continue
      if (targetParentRow0 && row0[c] !== targetParentRow0) continue
      result[canonicalHeader] = c
      break
    }
  }

  return result
}

export function extractAttendanceRecords(worksheet: XLSX.WorkSheet): AttendanceRecord[] {
  const range = worksheet["!ref"] ? XLSX.utils.decode_range(worksheet["!ref"]) : null
  if (!range) return []

  const colIndices = resolveColumnIndices(worksheet)
  const records: AttendanceRecord[] = []

  // Data starts at row index 2 (row 3 in Excel, 0-indexed)
  for (let r = 2; r <= range.e.r; r++) {
    const getCellObject = (header: AttendanceColumnHeader): XLSX.CellObject | undefined => {
      const colIdx = colIndices[header]
      if (colIdx === undefined) return undefined
      return worksheet[XLSX.utils.encode_cell({ r, c: colIdx })]
    }

    const getCell = (header: AttendanceColumnHeader): unknown => {
      const cell = getCellObject(header)
      return cell ? cell.v : undefined
    }

    // Skip empty rows (no employee ID)
    const employeeId = cellStr(getCell("Employee ID"))
    if (!employeeId) continue

    records.push({
      employeeId,
      employeeName: cellStr(getCell("Employee Name")),
      attendanceDate: formatAttendanceDateCell(getCellObject("Attendance Date")),
      day: cellStr(getCell("Day")),
      shiftCode: cellStr(getCell("Shift Code")),
      shiftName: cellStr(getCell("Shift Name")),
      clockIn: cellStr(getCell("Clock-in Time")),
      clockOut: cellStr(getCell("Clock-out Time")),
      attendanceStatus: cellStr(getCell("Attendance Status")),
      late: cellNum(getCell("Late")),
      early: cellNum(getCell("Early")),
      totalWorkHours: cellStr(getCell("Total Work Hours")),
      workGroupCode: cellStr(getCell("Work Group Code")),
      workGroupName: cellStr(getCell("Work Group Name")),
      positionName: cellStr(getCell("Position Name")),
      employmentStatus: cellStr(getCell("Employment Status")),
      jobTitleName: cellStr(getCell("Job Title Name")),
    })
  }

  return records
}

export function buildAttendanceAoA(
  records: AttendanceRecord[],
): (string | number | null)[][] {
  const header: (string | number | null)[] = [...ATTENDANCE_COLUMN_HEADERS]
  const rows: (string | number | null)[][] = records.map((rec) => [
    rec.employeeId,
    rec.employeeName,
    rec.attendanceDate,
    rec.day,
    rec.shiftCode,
    rec.shiftName,
    rec.clockIn,
    rec.clockOut,
    rec.attendanceStatus,
    rec.late,
    rec.early,
    rec.totalWorkHours,
    rec.workGroupCode,
    rec.workGroupName,
    rec.positionName,
    rec.employmentStatus,
    rec.jobTitleName,
  ])
  return [header, ...rows]
}

/**
 * Build a clean AoA from the raw worksheet for preview / Firestore save.
 * Extracts only the 17 relevant columns with clean headers.
 */
export function buildAttendanceAoAFromWorksheet(
  worksheet: XLSX.WorkSheet,
): (string | number | null)[][] {
  const records = extractAttendanceRecords(worksheet)
  return buildAttendanceAoA(records)
}

export interface ApplyAttendancePresetResult {
  previewsBySheet: Record<string, SanitizedSheetPreview>
  defaultSheetName: string
}

export function applyAttendancePreset(
  workbook: XLSX.WorkBook,
  previewsBySheet: Record<string, SanitizedSheetPreview>,
  defaultSheetName: string,
): ApplyAttendancePresetResult {
  const sheetName = findAttendanceSheetName(workbook)
  if (!sheetName) {
    return { previewsBySheet, defaultSheetName }
  }

  const attendancePreview = previewsBySheet[sheetName]
  if (!attendancePreview) {
    return { previewsBySheet, defaultSheetName }
  }

  return {
    previewsBySheet: { [sheetName]: attendancePreview },
    defaultSheetName: sheetName,
  }
}

/**
 * Derive a month key (YYYY-MM) from the first attendance date found in the AoA.
 * The AoA must have a header row at index 0, data from index 1.
 */
export function deriveMonthKeyFromAttendanceAoA(
  aoa: (string | number | null)[][],
): string | null {
  const dateColIdx = ATTENDANCE_COLUMN_HEADERS.indexOf("Attendance Date")
  if (dateColIdx < 0) return null

  for (let r = 1; r < aoa.length; r++) {
    const row = aoa[r]
    if (!row) continue
    const dateVal = row[dateColIdx]
    if (typeof dateVal === "string") {
      const match = dateVal.match(/^(\d{4}-\d{2})/)
      if (match) {
        return match[1]
      }
    }
  }
  return null
}
