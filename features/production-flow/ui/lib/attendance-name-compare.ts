import {
  normalizeAttendanceSystemStatusRows,
  normalizePersonName,
} from "@/features/production-flow/ui/lib/attendance-comparison"

export interface SystemNameRecord {
  employeeId: string
  employeeName: string
  normalizedName: string
  workGroupName: string
  employmentStatus: string
  jobTitleName: string
  presentCount: number
  totalRecords: number
}

export interface ManualNameRecord {
  employeeId: string
  employeeName: string
  normalizedName: string
  category: string
  section: string
  regu: string
  line: string
  totalRecords: number
  needsReviewCount: number
}

export interface NameCompareStats {
  totalSystem: number
  totalManual: number
  matchedByNormalizedName: number
  systemOnly: number
  manualOnly: number
}

function sortByName<T extends { employeeName: string }>(rows: T[]): T[] {
  return rows.sort((left, right) => left.employeeName.localeCompare(right.employeeName, "id-ID"))
}

function joinUnique(values: string[]): string {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean))).join(" | ")
}

function buildHeaderIndexMap(aoa: (string | number | null)[][]): Map<string, number> {
  const map = new Map<string, number>()
  const header = aoa[0] ?? []
  header.forEach((value, index) => {
    if (typeof value === "string") map.set(value, index)
  })
  return map
}

function getCell(row: (string | number | null)[], indexMap: Map<string, number>, columnName: string): string {
  const index = indexMap.get(columnName)
  if (index === undefined) return ""
  const value = row[index]
  return value === null || value === undefined ? "" : String(value).trim()
}

export function buildUniqueSystemNames(aoa: (string | number | null)[][] | null): SystemNameRecord[] {
  if (!aoa) return []

  const rows = normalizeAttendanceSystemStatusRows(aoa)
  const byEmployeeId = new Map<string, SystemNameRecord>()

  for (const row of rows) {
    const key = row.employeeId.trim()
    if (!key) continue

    const existing = byEmployeeId.get(key) ?? {
      employeeId: row.employeeId,
      employeeName: row.employeeName,
      normalizedName: normalizePersonName(row.employeeName),
      workGroupName: row.workGroupName,
      employmentStatus: row.employmentStatus,
      jobTitleName: row.jobTitleName,
      presentCount: 0,
      totalRecords: 0,
    }

    existing.totalRecords += 1
    if (row.statusClass === "present") existing.presentCount += 1
    if (!existing.workGroupName && row.workGroupName) existing.workGroupName = row.workGroupName
    if (!existing.employmentStatus && row.employmentStatus) existing.employmentStatus = row.employmentStatus
    if (!existing.jobTitleName && row.jobTitleName) existing.jobTitleName = row.jobTitleName
    byEmployeeId.set(key, existing)
  }

  return sortByName(Array.from(byEmployeeId.values()))
}

export function buildUniqueManualNames(aoa: (string | number | null)[][] | null): ManualNameRecord[] {
  if (!aoa) return []

  const indexMap = buildHeaderIndexMap(aoa)
  const byNormalizedName = new Map<string, ManualNameRecord>()
  const categoryValues = new Map<string, string[]>()
  const sectionValues = new Map<string, string[]>()
  const reguValues = new Map<string, string[]>()
  const lineValues = new Map<string, string[]>()

  for (const row of aoa.slice(1)) {
    const employeeName = getCell(row, indexMap, "Employee Name")
    const normalizedName = normalizePersonName(employeeName)
    if (!normalizedName) continue

    const employeeId = getCell(row, indexMap, "Employee ID")
    const category = getCell(row, indexMap, "Category")
    const section = getCell(row, indexMap, "Section")
    const regu = getCell(row, indexMap, "Regu")
    const line = getCell(row, indexMap, "Line")
    const needsReview = getCell(row, indexMap, "Needs Review")

    const existing = byNormalizedName.get(normalizedName) ?? {
      employeeId,
      employeeName,
      normalizedName,
      category: "",
      section: "",
      regu: "",
      line: "",
      totalRecords: 0,
      needsReviewCount: 0,
    }

    if (!categoryValues.has(normalizedName)) categoryValues.set(normalizedName, [])
    if (!sectionValues.has(normalizedName)) sectionValues.set(normalizedName, [])
    if (!reguValues.has(normalizedName)) reguValues.set(normalizedName, [])
    if (!lineValues.has(normalizedName)) lineValues.set(normalizedName, [])

    categoryValues.get(normalizedName)?.push(category)
    sectionValues.get(normalizedName)?.push(section)
    reguValues.get(normalizedName)?.push(regu)
    lineValues.get(normalizedName)?.push(line)

    existing.totalRecords += 1
    if (needsReview === "Yes") existing.needsReviewCount += 1
    if (!existing.employeeId && employeeId) existing.employeeId = employeeId
    byNormalizedName.set(normalizedName, existing)
  }

  const result = Array.from(byNormalizedName.values()).map((row) => ({
    ...row,
    category: joinUnique(categoryValues.get(row.normalizedName) ?? []),
    section: joinUnique(sectionValues.get(row.normalizedName) ?? []),
    regu: joinUnique(reguValues.get(row.normalizedName) ?? []),
    line: joinUnique(lineValues.get(row.normalizedName) ?? []),
  }))

  return sortByName(result)
}

export function buildNameCompareStats(systemRows: SystemNameRecord[], manualRows: ManualNameRecord[]): NameCompareStats {
  const systemNames = new Set(systemRows.map((row) => row.normalizedName).filter(Boolean))
  const manualNames = new Set(manualRows.map((row) => row.normalizedName).filter(Boolean))

  let matchedByNormalizedName = 0
  for (const normalizedName of systemNames) {
    if (manualNames.has(normalizedName)) matchedByNormalizedName += 1
  }

  return {
    totalSystem: systemRows.length,
    totalManual: manualRows.length,
    matchedByNormalizedName,
    systemOnly: systemRows.length - matchedByNormalizedName,
    manualOnly: manualRows.length - matchedByNormalizedName,
  }
}
