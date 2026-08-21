import * as XLSX from "xlsx-js-style"

import type { SanitizedSheetPreview } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { findSheet } from "@/features/production-flow/model/xlsx-sheet-utils"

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
const HKHT_STATUS_PATTERN = /ktrk hrn|tetap hrn|tetap harian|tetap bulanan/i
const HL_STATUS_PATTERN = /harian lepas/i
const WORK_GROUP_SEPARATOR = "Work Group:"

function normalizeText(value: unknown): string {
  return typeof value === "string" ? value.trim() : ""
}

function toCellString(value: unknown): string {
  if (value === null || value === undefined) return ""
  if (value instanceof Date) {
    const year = value.getFullYear()
    const month = String(value.getMonth() + 1).padStart(2, "0")
    const day = String(value.getDate()).padStart(2, "0")
    return `${year}-${month}-${day}`
  }
  return String(value).trim()
}

function formatDateValue(value: unknown): string {
  if (value instanceof Date) {
    const year = value.getFullYear()
    const month = String(value.getMonth() + 1).padStart(2, "0")
    const day = String(value.getDate()).padStart(2, "0")
    return `${year}-${month}-${day}`
  }
  if (typeof value === "number") {
    const epoch = new Date((value - 25569) * 86400 * 1000)
    const year = epoch.getUTCFullYear()
    const month = String(epoch.getUTCMonth() + 1).padStart(2, "0")
    const day = String(epoch.getUTCDate()).padStart(2, "0")
    return `${year}-${month}-${day}`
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

function detectSourceTypeFromContent(workbook: XLSX.WorkBook): "HKHT" | "HL" | null {
  const sheetName = workbook.SheetNames[0]
  if (!sheetName) return null
  const sheet = findSheet(workbook, sheetName)
  if (!sheet || !sheet["!ref"]) return null

  const range = XLSX.utils.decode_range(sheet["!ref"])
  for (let r = 1; r <= Math.min(range.e.r, 20); r += 1) {
    const statusCell = sheet[XLSX.utils.encode_cell({ r, c: 15 })]
    if (!statusCell) continue
    const status = String(statusCell.v).trim()
    if (HKHT_STATUS_PATTERN.test(status)) return "HKHT"
    if (HL_STATUS_PATTERN.test(status)) return "HL"
  }
  return null
}

function detectSourceTypeFromFile(fileName: string): "HKHT" | "HL" | null {
  if (HKHT_FILE_PATTERN.test(fileName)) return "HKHT"
  if (HL_FILE_PATTERN.test(fileName)) return "HL"
  return null
}

export function isEmployeeDatabaseHkhtWorkbook(workbook: XLSX.WorkBook): boolean {
  return detectSourceTypeFromContent(workbook) === "HKHT"
}

export function isEmployeeDatabaseHlWorkbook(workbook: XLSX.WorkBook): boolean {
  return detectSourceTypeFromContent(workbook) === "HL"
}

export function isEmployeeDatabaseWorkbook(workbook: XLSX.WorkBook): boolean {
  return isEmployeeDatabaseHkhtWorkbook(workbook) || isEmployeeDatabaseHlWorkbook(workbook)
}

function detectSourceType(workbook: XLSX.WorkBook, fileName: string): "HKHT" | "HL" {
  const fromContent = detectSourceTypeFromContent(workbook)
  if (fromContent) return fromContent
  const fromFile = detectSourceTypeFromFile(fileName)
  if (fromFile) return fromFile
  return "HKHT"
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

  for (const { workbook, fileName } of workbooks) {
    const sourceType = detectSourceType(workbook, fileName)
    const sheetName = workbook.SheetNames[0]
    if (!sheetName) continue

    const worksheet = findSheet(workbook, sheetName)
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
