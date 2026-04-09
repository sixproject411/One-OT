import * as XLSX from "xlsx-js-style"

import type { SanitizedSheetPreview } from "@/features/production-flow/model/xlsx-preview-sanitizer"

export const EMPLOYEE_DATABASE_HEADERS = [
  "Employee Name",
  "Employee ID",
  "Start Date",
  "End Date",
  "Position Code",
  "Position Name",
  "Job Level Code",
  "Job Level Name",
  "Job Title Code",
  "Job Title Name",
  "Organization Code",
  "Organization Name",
  "Location Code",
  "Location Name",
  "Employment Status",
  "Company Code",
  "Company Name",
  "Work Group",
  "Source Type",
] as const

export interface EmployeeDatabaseRecord {
  employeeName: string
  employeeId: string
  startDate: string
  endDate: string
  positionCode: string
  positionName: string
  jobLevelCode: string
  jobLevelName: string
  jobTitleCode: string
  jobTitleName: string
  organizationCode: string
  organizationName: string
  locationCode: string
  locationName: string
  employmentStatus: string
  companyCode: string
  companyName: string
  workGroup: string
  sourceType: string
}

const HKHT_FILE_PATTERN = /work\s*group\s*members\s*hkht/i
const HL_FILE_PATTERN = /work\s*group\s*members\s*hl/i
const WORK_GROUP_SEPARATOR = "Work Group:"

function normalizeText(value: unknown): string {
  return typeof value === "string" ? value.trim() : ""
}

function toCellString(value: unknown): string {
  if (value === null || value === undefined) return ""
  if (value instanceof Date) {
    return value.toISOString().split("T")[0]
  }
  return String(value).trim()
}

function formatDateValue(value: unknown): string {
  if (value instanceof Date) {
    return value.toISOString().split("T")[0]
  }
  return toCellString(value)
}

function isWorkGroupSeparator(row: Array<unknown>): boolean {
  const firstCell = normalizeText(row[0])
  return firstCell.startsWith(WORK_GROUP_SEPARATOR)
}

function extractWorkGroupName(row: Array<unknown>): string {
  const firstCell = normalizeText(row[0])
  return firstCell.replace(WORK_GROUP_SEPARATOR, "").trim()
}

function isEmployeeRow(row: Array<unknown>): boolean {
  const name = normalizeText(row[0])
  const id = normalizeText(row[1])
  return Boolean(name || id) && !isWorkGroupSeparator(row)
}

export function isEmployeeDatabaseHkhtWorkbook(workbook: XLSX.WorkBook): boolean {
  return workbook.SheetNames.some((name) => HKHT_FILE_PATTERN.test(name))
}

export function isEmployeeDatabaseHlWorkbook(workbook: XLSX.WorkBook): boolean {
  return workbook.SheetNames.some((name) => HL_FILE_PATTERN.test(name))
}

export function isEmployeeDatabaseWorkbook(workbook: XLSX.WorkBook): boolean {
  return isEmployeeDatabaseHkhtWorkbook(workbook) || isEmployeeDatabaseHlWorkbook(workbook)
}

function detectSourceType(workbook: XLSX.WorkBook): "HKHT" | "HL" | null {
  if (isEmployeeDatabaseHkhtWorkbook(workbook)) return "HKHT"
  if (isEmployeeDatabaseHlWorkbook(workbook)) return "HL"
  return null
}

function extractRecordsFromSheet(
  worksheet: XLSX.WorkSheet,
  sourceType: string,
): EmployeeDatabaseRecord[] {
  const range = worksheet["!ref"] ? XLSX.utils.decode_range(worksheet["!ref"]) : null
  if (!range) return []

  const records: EmployeeDatabaseRecord[] = []
  let currentWorkGroup = ""

  for (let r = 1; r <= range.e.r; r += 1) {
    const row: Array<unknown> = []
    for (let c = 0; c <= Math.min(range.e.c, 19); c += 1) {
      const cell = worksheet[XLSX.utils.encode_cell({ r, c })]
      row.push(cell?.v)
    }

    if (isWorkGroupSeparator(row)) {
      currentWorkGroup = extractWorkGroupName(row)
      continue
    }

    if (!isEmployeeRow(row)) continue

    records.push({
      employeeName: normalizeText(row[0]),
      employeeId: normalizeText(row[1]),
      startDate: formatDateValue(row[2]),
      endDate: formatDateValue(row[3]),
      positionCode: normalizeText(row[4]),
      positionName: normalizeText(row[5]),
      jobLevelCode: normalizeText(row[6]),
      jobLevelName: normalizeText(row[7]),
      jobTitleCode: normalizeText(row[8]),
      jobTitleName: normalizeText(row[9]),
      organizationCode: normalizeText(row[10]),
      organizationName: normalizeText(row[11]),
      locationCode: normalizeText(row[13]),
      locationName: normalizeText(row[14]),
      employmentStatus: normalizeText(row[15]),
      companyCode: normalizeText(row[16]),
      companyName: normalizeText(row[17]),
      workGroup: currentWorkGroup,
      sourceType,
    })
  }

  return records
}

export function extractEmployeeDatabaseRecords(
  workbooks: Array<{ workbook: XLSX.WorkBook; fileName: string }>,
): EmployeeDatabaseRecord[] {
  const records: EmployeeDatabaseRecord[] = []

  for (const { workbook, fileName: _fileName } of workbooks) {
    const sourceType = detectSourceType(workbook) ?? "UNKNOWN"
    const sheetName = workbook.SheetNames[0]
    if (!sheetName) continue

    const worksheet = workbook.Sheets[sheetName]
    if (!worksheet) continue

    records.push(...extractRecordsFromSheet(worksheet, sourceType))
  }

  return records.sort((a, b) => {
    if (a.workGroup !== b.workGroup) return a.workGroup.localeCompare(b.workGroup)
    return a.employeeName.localeCompare(b.employeeName)
  })
}

export function buildEmployeeDatabaseAoA(
  workbooks: Array<{ workbook: XLSX.WorkBook; fileName: string }>,
): (string | number | null)[][] {
  const records = extractEmployeeDatabaseRecords(workbooks)
  return [
    [...EMPLOYEE_DATABASE_HEADERS],
    ...records.map((record) => [
      record.employeeName,
      record.employeeId,
      record.startDate,
      record.endDate,
      record.positionCode,
      record.positionName,
      record.jobLevelCode,
      record.jobLevelName,
      record.jobTitleCode,
      record.jobTitleName,
      record.organizationCode,
      record.organizationName,
      record.locationCode,
      record.locationName,
      record.employmentStatus,
      record.companyCode,
      record.companyName,
      record.workGroup,
      record.sourceType,
    ]),
  ]
}

export function buildEmployeeDatabasePreview(
  workbooks: Array<{ workbook: XLSX.WorkBook; fileName: string }>,
): SanitizedSheetPreview {
  const aoa = buildEmployeeDatabaseAoA(workbooks)
  const worksheet = XLSX.utils.aoa_to_sheet(aoa)
  const rowCount = aoa.length
  const colCount = aoa[0]?.length ?? 0
  const sheetName = "EMPLOYEE_DATABASE"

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
      cellsWrittenNonEmpty: aoa.reduce(
        (sum, row) => sum + row.filter((value) => value !== null && value !== "").length,
        0,
      ),
      formulaCellsWithoutCachedValue: 0,
    },
  }
}
