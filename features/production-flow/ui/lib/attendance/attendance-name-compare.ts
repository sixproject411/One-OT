import {
  normalizeAttendanceManualStatusRows,
  normalizeAttendanceSystemStatusRows,
  normalizePersonName,
  similarityRatio,
} from "@/features/production-flow/ui/lib/attendance/attendance-comparison"
import { isIncludedDirectCompareSystemRow } from "@/features/production-flow/ui/lib/attendance/attendance-raw-compare"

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

export interface DuplicateNikRecord {
  normalizedName: string
  employeeName: string
  records: SystemNameRecord[]
}

export interface FuzzyMatchCandidate {
  id: string
  systemName: string
  systemNormalizedName: string
  systemId: string
  manualName: string
  manualNormalizedName: string
  manualId: string
  similarity: number
  reason: string
  matchType: "same-id" | "fuzzy-name"
}

export interface NameMappingPair {
  systemNormalizedName: string
  manualNormalizedName: string
}

export type AcceptedFuzzyPair = NameMappingPair

export interface CategoryAnomaly {
  employeeId: string
  employeeName: string
  normalizedName: string
  category: string
  section: string
  regu: string
  line: string
  totalRecords: number
}

export interface SelisihAttendanceDailyRow {
  dateKey: string
  systemPresentCount: number
  manualPresentCount: number
  selisihCount: number
  bothPresentCount: number
  systemOnlyCount: number
  manualOnlyCount: number
}

export interface SelisihAttendanceEmployeeRow {
  normalizedName: string
  employeeName: string
  systemEmployeeId: string
  manualEmployeeId: string
  systemWorkGroupName: string
  manualSection: string
  manualRegu: string
  manualLine: string
  systemPresentDays: number
  manualPresentDays: number
  bothPresentDays: number
  systemOnlyDays: number
  manualOnlyDays: number
  totalComparedDays: number
  selisihDays: number
}

export interface SelisihAttendanceDetailRow {
  id: string
  dateKey: string
  normalizedName: string
  employeeName: string
  systemEmployeeId: string
  manualEmployeeId: string
  systemStatusClass: string
  manualStatusClass: string
  systemStatusRaw: string
  manualStatusRaw: string
  systemWorkGroupName: string
  manualSection: string
  manualRegu: string
  manualLine: string
  resultType: "present-both" | "system-only" | "manual-only"
}

export interface SelisihAttendanceResult {
  allDates: string[]
  dailyRows: SelisihAttendanceDailyRow[]
  employeeRows: SelisihAttendanceEmployeeRow[]
  detailsByDate: Record<string, SelisihAttendanceDetailRow[]>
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

function getStatusPriority(statusClass: string): number {
  switch (statusClass) {
    case "present":
      return 4
    case "leave":
      return 3
    case "off":
      return 2
    case "unknown":
      return 1
    default:
      return 0
  }
}

function choosePreferredRow<T extends { statusClass: string }>(rows: T[]): T | null {
  if (rows.length === 0) return null
  return rows.slice().sort((left, right) => getStatusPriority(right.statusClass) - getStatusPriority(left.statusClass))[0] ?? null
}

export function buildUniqueSystemNames(aoa: (string | number | null)[][] | null): SystemNameRecord[] {
  if (!aoa) return []

  const rows = normalizeAttendanceSystemStatusRows(aoa).filter(isIncludedDirectCompareSystemRow)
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

export function buildNameCompareStats(
  systemRows: SystemNameRecord[],
  manualRows: ManualNameRecord[],
  acceptedFuzzyPairs: NameMappingPair[] = [],
): NameCompareStats {
  const systemNames = new Set(systemRows.map((row) => row.normalizedName).filter(Boolean))
  const manualNames = new Set(manualRows.map((row) => row.normalizedName).filter(Boolean))

  const matchedSystemNames = new Set<string>()
  const matchedManualNames = new Set<string>()

  for (const normalizedName of systemNames) {
    if (!manualNames.has(normalizedName)) continue
    matchedSystemNames.add(normalizedName)
    matchedManualNames.add(normalizedName)
  }

  for (const pair of acceptedFuzzyPairs) {
    if (!pair.systemNormalizedName || !pair.manualNormalizedName) continue
    if (!systemNames.has(pair.systemNormalizedName) || !manualNames.has(pair.manualNormalizedName)) continue
    matchedSystemNames.add(pair.systemNormalizedName)
    matchedManualNames.add(pair.manualNormalizedName)
  }

  const systemOnlyRows = buildSystemOnlyNames(systemRows, manualRows, acceptedFuzzyPairs)
  const manualOnlyRows = buildManualOnlyNames(systemRows, manualRows, acceptedFuzzyPairs)

  return {
    totalSystem: systemRows.length,
    totalManual: manualRows.length,
    matchedByNormalizedName: Math.min(matchedSystemNames.size, matchedManualNames.size),
    systemOnly: systemOnlyRows.length,
    manualOnly: manualOnlyRows.length,
  }
}

export function buildSystemOnlyNames(
  systemRows: SystemNameRecord[],
  manualRows: ManualNameRecord[],
  acceptedFuzzyPairs: NameMappingPair[] = [],
): SystemNameRecord[] {
  const manualNames = new Set(manualRows.map((row) => row.normalizedName).filter(Boolean))
  const fuzzyMatchedSystemNames = new Set(acceptedFuzzyPairs.map((pair) => pair.systemNormalizedName).filter(Boolean))

  return systemRows.filter((row) => {
    if (!row.normalizedName) return false
    if (manualNames.has(row.normalizedName)) return false
    if (fuzzyMatchedSystemNames.has(row.normalizedName)) return false
    return true
  })
}

export function mergeSystemNameRowsByNormalizedName(rows: SystemNameRecord[]): SystemNameRecord[] {
  const byNormalizedName = new Map<string, SystemNameRecord[]>()

  for (const row of rows) {
    const normalizedName = row.normalizedName.trim()
    if (!normalizedName) continue
    const list = byNormalizedName.get(normalizedName) ?? []
    list.push(row)
    byNormalizedName.set(normalizedName, list)
  }

  const mergedRows = Array.from(byNormalizedName.entries()).map(([normalizedName, group]) => ({
    employeeId: joinUnique(group.map((row) => row.employeeId)),
    employeeName: group[0]?.employeeName ?? normalizedName,
    normalizedName,
    workGroupName: joinUnique(group.map((row) => row.workGroupName)),
    employmentStatus: joinUnique(group.map((row) => row.employmentStatus)),
    jobTitleName: joinUnique(group.map((row) => row.jobTitleName)),
    presentCount: group.reduce((sum, row) => sum + row.presentCount, 0),
    totalRecords: group.reduce((sum, row) => sum + row.totalRecords, 0),
  }))

  return sortByName(mergedRows)
}

export function buildManualOnlyNames(
  systemRows: SystemNameRecord[],
  manualRows: ManualNameRecord[],
  acceptedFuzzyPairs: NameMappingPair[] = [],
): ManualNameRecord[] {
  const systemNames = new Set(systemRows.map((row) => row.normalizedName).filter(Boolean))
  const fuzzyMatchedManualNames = new Set(acceptedFuzzyPairs.map((pair) => pair.manualNormalizedName).filter(Boolean))

  return manualRows.filter((row) => {
    if (!row.normalizedName) return false
    if (systemNames.has(row.normalizedName)) return false
    if (fuzzyMatchedManualNames.has(row.normalizedName)) return false
    return true
  })
}

export function buildDuplicateNikRecords(aoa: (string | number | null)[][] | null): DuplicateNikRecord[] {
  if (!aoa) return []

  const systemRows = buildUniqueSystemNames(aoa)
  const byNormalizedName = new Map<string, SystemNameRecord[]>()

  for (const row of systemRows) {
    const list = byNormalizedName.get(row.normalizedName) ?? []
    list.push(row)
    byNormalizedName.set(row.normalizedName, list)
  }

  const duplicates: DuplicateNikRecord[] = []
  for (const [normalizedName, rows] of byNormalizedName.entries()) {
    const uniqueIds = new Set(rows.map((row) => row.employeeId.trim()).filter(Boolean))
    if (uniqueIds.size <= 1) continue

    duplicates.push({
      normalizedName,
      employeeName: rows[0]?.employeeName ?? normalizedName,
      records: rows.slice().sort((left, right) => right.presentCount - left.presentCount || right.totalRecords - left.totalRecords || left.employeeId.localeCompare(right.employeeId, "id-ID")),
    })
  }

  return duplicates.sort((left, right) => left.employeeName.localeCompare(right.employeeName, "id-ID"))
}

export function buildCategoryAnomalies(aoa: (string | number | null)[][] | null): CategoryAnomaly[] {
  if (!aoa) return []

  const indexMap = buildHeaderIndexMap(aoa)
  const byName = new Map<string, CategoryAnomaly>()

  for (const row of aoa.slice(1)) {
    const employeeName = getCell(row, indexMap, "Employee Name")
    const normalizedName = normalizePersonName(employeeName)
    if (!normalizedName) continue

    const category = getCell(row, indexMap, "Category")
    if (!category) continue
    const normalizedCategory = category.trim().toUpperCase()
    if (normalizedCategory === "HL" || normalizedCategory === "NS") continue

    const existing = byName.get(normalizedName) ?? {
      employeeId: getCell(row, indexMap, "Employee ID") || "-",
      employeeName,
      normalizedName,
      category,
      section: getCell(row, indexMap, "Section"),
      regu: getCell(row, indexMap, "Regu"),
      line: getCell(row, indexMap, "Line"),
      totalRecords: 0,
    }

    existing.totalRecords += 1
    byName.set(normalizedName, existing)
  }

  return sortByName(Array.from(byName.values()))
}

export function buildFuzzyMatchCandidates(
  systemRows: SystemNameRecord[],
  manualRows: ManualNameRecord[],
  threshold = 0.4,
): FuzzyMatchCandidate[] {
  const systemByNormalizedName = new Map<string, SystemNameRecord[]>()
  for (const row of systemRows) {
    const list = systemByNormalizedName.get(row.normalizedName) ?? []
    list.push(row)
    systemByNormalizedName.set(row.normalizedName, list)
  }

  const mergedSystemRows = Array.from(systemByNormalizedName.entries()).map(([normalizedName, rows]) => ({
    normalizedName,
    employeeName: rows[0]?.employeeName ?? normalizedName,
    employeeId: joinUnique(rows.map((row) => row.employeeId)),
    workGroupName: joinUnique(rows.map((row) => row.workGroupName)),
    employmentStatus: joinUnique(rows.map((row) => row.employmentStatus)),
    jobTitleName: joinUnique(rows.map((row) => row.jobTitleName)),
    presentCount: rows.reduce((sum, row) => sum + row.presentCount, 0),
    totalRecords: rows.reduce((sum, row) => sum + row.totalRecords, 0),
  }))

  const systemNameSet = new Set(mergedSystemRows.map((row) => row.normalizedName))
  const manualNameSet = new Set(manualRows.map((row) => row.normalizedName))

  const systemOnlyRows = mergedSystemRows.filter((row) => !manualNameSet.has(row.normalizedName))
  const manualOnlyRows = manualRows.filter((row) => !systemNameSet.has(row.normalizedName))

  const candidates: FuzzyMatchCandidate[] = []
  for (const systemRow of systemOnlyRows) {
    const systemIds = systemRow.employeeId
      .split("|")
      .map((value) => value.trim())
      .filter(Boolean)

    for (const manualRow of manualOnlyRows) {
      const manualId = manualRow.employeeId || "-"
      const isSameEmployeeId = manualId !== "-" && systemIds.includes(manualId)
      const similarity = similarityRatio(systemRow.normalizedName, manualRow.normalizedName)
      if (similarity < threshold && !isSameEmployeeId) continue

      candidates.push({
        id: `${systemRow.normalizedName}::${manualRow.normalizedName}`,
        systemName: systemRow.employeeName,
        systemNormalizedName: systemRow.normalizedName,
        systemId: systemRow.employeeId,
        manualName: manualRow.employeeName,
        manualNormalizedName: manualRow.normalizedName,
        manualId,
        similarity,
        reason: isSameEmployeeId
          ? "ID System dan Manual identik, kemungkinan hanya beda penulisan nama."
          : `Nama mirip ${(similarity * 100).toFixed(0)}% setelah normalisasi.`,
        matchType: isSameEmployeeId ? "same-id" : "fuzzy-name",
      })
    }
  }

  return candidates.sort((left, right) => {
    if (left.matchType !== right.matchType) {
      return left.matchType === "same-id" ? -1 : 1
    }
    if (right.similarity !== left.similarity) return right.similarity - left.similarity
    const systemNameDiff = left.systemName.localeCompare(right.systemName, "id-ID")
    if (systemNameDiff !== 0) return systemNameDiff
    return left.manualName.localeCompare(right.manualName, "id-ID")
  })
}

export function buildSelisihAttendance(
  attendanceAoa: (string | number | null)[][] | null,
  manualAoa: (string | number | null)[][] | null,
  mappedPairs: NameMappingPair[] = [],
): SelisihAttendanceResult {
  const systemRows = attendanceAoa
    ? normalizeAttendanceSystemStatusRows(attendanceAoa).filter(isIncludedDirectCompareSystemRow)
    : []
  const manualRows = manualAoa ? normalizeAttendanceManualStatusRows(manualAoa) : []

  const resolvedNameMap = new Map<string, string>()
  for (const pair of mappedPairs) {
    const systemNormalizedName = pair.systemNormalizedName.trim()
    const manualNormalizedName = pair.manualNormalizedName.trim()
    if (!systemNormalizedName || !manualNormalizedName) continue
    resolvedNameMap.set(systemNormalizedName, systemNormalizedName)
    resolvedNameMap.set(manualNormalizedName, systemNormalizedName)
  }

  const systemByDateAndName = new Map<string, Map<string, typeof systemRows>>()
  const manualByDateAndName = new Map<string, Map<string, typeof manualRows>>()

  for (const row of systemRows) {
    const normalizedName = normalizePersonName(row.employeeName)
    if (!normalizedName) continue
    const resolvedName = resolvedNameMap.get(normalizedName) ?? normalizedName
    const byName = systemByDateAndName.get(row.dateKey) ?? new Map<string, typeof systemRows>()
    const list = byName.get(resolvedName) ?? []
    list.push(row)
    byName.set(resolvedName, list)
    systemByDateAndName.set(row.dateKey, byName)
  }

  for (const row of manualRows) {
    const normalizedName = normalizePersonName(row.employeeName)
    if (!normalizedName) continue
    const resolvedName = resolvedNameMap.get(normalizedName) ?? normalizedName
    const byName = manualByDateAndName.get(row.dateKey) ?? new Map<string, typeof manualRows>()
    const list = byName.get(resolvedName) ?? []
    list.push(row)
    byName.set(resolvedName, list)
    manualByDateAndName.set(row.dateKey, byName)
  }

  const allDates = Array.from(new Set([...systemByDateAndName.keys(), ...manualByDateAndName.keys()])).sort()
  const dailyRows: SelisihAttendanceDailyRow[] = []
  const employeeMap = new Map<string, SelisihAttendanceEmployeeRow>()
  const detailsByDate: Record<string, SelisihAttendanceDetailRow[]> = {}

  for (const dateKey of allDates) {
    const systemByName = systemByDateAndName.get(dateKey) ?? new Map<string, typeof systemRows>()
    const manualByName = manualByDateAndName.get(dateKey) ?? new Map<string, typeof manualRows>()
    const allNames = Array.from(new Set([...systemByName.keys(), ...manualByName.keys()])).sort()

    let systemPresentCount = 0
    let manualPresentCount = 0
    let bothPresentCount = 0
    let systemOnlyCount = 0
    let manualOnlyCount = 0
    const detailRows: SelisihAttendanceDetailRow[] = []

    for (const normalizedName of allNames) {
      const systemRow = choosePreferredRow(systemByName.get(normalizedName) ?? [])
      const manualRow = choosePreferredRow(manualByName.get(normalizedName) ?? [])
      const systemPresent = systemRow?.statusClass === "present"
      const manualPresent = manualRow?.statusClass === "present"
      let resultType: SelisihAttendanceDetailRow["resultType"] | null = null

      if (systemPresent) systemPresentCount += 1
      if (manualPresent) manualPresentCount += 1
      if (systemPresent && manualPresent) {
        bothPresentCount += 1
        resultType = "present-both"
      } else if (systemPresent) {
        systemOnlyCount += 1
        resultType = "system-only"
      } else if (manualPresent) {
        manualOnlyCount += 1
        resultType = "manual-only"
      }

      const employeeRow = employeeMap.get(normalizedName) ?? {
        normalizedName,
        employeeName: systemRow?.employeeName || manualRow?.employeeName || normalizedName,
        systemEmployeeId: systemRow?.employeeId ?? "",
        manualEmployeeId: manualRow?.employeeId ?? "",
        systemWorkGroupName: systemRow?.workGroupName ?? "",
        manualSection: manualRow?.section ?? "",
        manualRegu: manualRow?.regu ?? "",
        manualLine: manualRow?.line ?? "",
        systemPresentDays: 0,
        manualPresentDays: 0,
        bothPresentDays: 0,
        systemOnlyDays: 0,
        manualOnlyDays: 0,
        totalComparedDays: 0,
        selisihDays: 0,
      }

      if (!employeeRow.employeeName && (systemRow?.employeeName || manualRow?.employeeName)) {
        employeeRow.employeeName = systemRow?.employeeName || manualRow?.employeeName || employeeRow.employeeName
      }
      if (!employeeRow.systemEmployeeId && systemRow?.employeeId) employeeRow.systemEmployeeId = systemRow.employeeId
      if (!employeeRow.manualEmployeeId && manualRow?.employeeId) employeeRow.manualEmployeeId = manualRow.employeeId
      if (!employeeRow.systemWorkGroupName && systemRow?.workGroupName) employeeRow.systemWorkGroupName = systemRow.workGroupName
      if (!employeeRow.manualSection && manualRow?.section) employeeRow.manualSection = manualRow.section
      if (!employeeRow.manualRegu && manualRow?.regu) employeeRow.manualRegu = manualRow.regu
      if (!employeeRow.manualLine && manualRow?.line) employeeRow.manualLine = manualRow.line

      if (systemPresent) employeeRow.systemPresentDays += 1
      if (manualPresent) employeeRow.manualPresentDays += 1
      if (systemPresent && manualPresent) employeeRow.bothPresentDays += 1
      else if (systemPresent) employeeRow.systemOnlyDays += 1
      else if (manualPresent) employeeRow.manualOnlyDays += 1
      if (systemPresent || manualPresent) employeeRow.totalComparedDays += 1
      employeeRow.selisihDays = employeeRow.systemPresentDays - employeeRow.manualPresentDays
      employeeMap.set(normalizedName, employeeRow)

      if (resultType) {
        detailRows.push({
          id: `${dateKey}:${normalizedName}`,
          dateKey,
          normalizedName,
          employeeName: systemRow?.employeeName || manualRow?.employeeName || normalizedName,
          systemEmployeeId: systemRow?.employeeId ?? "",
          manualEmployeeId: manualRow?.employeeId ?? "",
          systemStatusClass: systemRow?.statusClass ?? "none",
          manualStatusClass: manualRow?.statusClass ?? "none",
          systemStatusRaw: systemRow?.attendanceStatus ?? "",
          manualStatusRaw: manualRow?.statusLabel || manualRow?.valueRaw || "",
          systemWorkGroupName: systemRow?.workGroupName ?? "",
          manualSection: manualRow?.section ?? "",
          manualRegu: manualRow?.regu ?? "",
          manualLine: manualRow?.line ?? "",
          resultType,
        })
      }
    }

    dailyRows.push({
      dateKey,
      systemPresentCount,
      manualPresentCount,
      selisihCount: systemPresentCount - manualPresentCount,
      bothPresentCount,
      systemOnlyCount,
      manualOnlyCount,
    })
    detailsByDate[dateKey] = detailRows.sort((left, right) => left.employeeName.localeCompare(right.employeeName, "id-ID"))
  }

  const employeeRows = Array.from(employeeMap.values())
    .filter((row) => row.totalComparedDays > 0)
    .sort((left, right) => {
      if (Math.abs(right.selisihDays) !== Math.abs(left.selisihDays)) return Math.abs(right.selisihDays) - Math.abs(left.selisihDays)
      if (right.systemOnlyDays !== left.systemOnlyDays) return right.systemOnlyDays - left.systemOnlyDays
      if (right.manualOnlyDays !== left.manualOnlyDays) return right.manualOnlyDays - left.manualOnlyDays
      return left.employeeName.localeCompare(right.employeeName, "id-ID")
    })

  return { allDates, dailyRows, employeeRows, detailsByDate }
}
