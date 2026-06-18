import {
  normalizeAttendanceManualStatusRows,
  normalizeAttendanceSystemStatusRows,
  type AttendanceBaselineManualRow,
  type AttendanceBaselineStatusClass,
  type AttendanceBaselineSystemRow,
} from "@/features/production-flow/ui/lib/attendance/attendance-comparison"
import type { AttendanceHlIdMappingRecord } from "@/features/production-flow/data/attendance/attendance-hl-id-mapping-firestore"
import {
  resolveAttendanceJoinKey,
} from "@/features/production-flow/ui/lib/attendance/attendance-hl-id-mapping"

export type RawCompareResultType =
  | "present-both"
  | "present-system-only"
  | "present-manual-only"
  | "system-non-present"

export interface RawCompareSummaryRow {
  dateKey: string
  systemPresentCount: number
  manualPresentCount: number
  systemNonPresentCount: number
  presentBothCount: number
  presentSystemOnlyCount: number
  presentManualOnlyCount: number
}

export interface RawCompareDetailRow {
  id: string
  rowKey: string
  dateKey: string
  employeeId: string
  employeeName: string
  systemStatusClass: AttendanceBaselineStatusClass
  systemStatusRaw: string
  systemShiftName: string
  systemWorkGroupName: string
  systemWorkHours: string
  systemEmploymentStatus: string
  manualStatusClass: AttendanceBaselineStatusClass
  manualStatusRaw: string
  manualWorkHours: string
  manualSection: string
  manualRegu: string
  manualLine: string
  manualNeedsReview: string
  resultType: RawCompareResultType
}

export interface RawCompareEmployeeRow {
  rowKey: string
  employeeId: string
  employeeName: string
  systemWorkGroupName: string
  systemEmploymentStatus: string
  manualSection: string
  manualRegu: string
  manualLine: string
  systemPresentDays: number
  manualPresentDays: number
  systemNonPresentDays: number
  totalDays: number
  selisihDays: number
}

export interface ExcludedDirectCompareEmployeeRow {
  employeeId: string
  employeeName: string
  jobTitleName: string
  workGroupName: string
  employmentStatus: string
  totalRecords: number
  presentRecords: number
}

export interface RawCompareResult {
  allDates: string[]
  summaryRows: RawCompareSummaryRow[]
  detailsByDate: Record<string, RawCompareDetailRow[]>
}

export const EXCLUDED_JOB_TITLE_NAMES = new Set([
  "Supervisor of Production",
  "Factory Administration Staff (NS)",
  "Factory Administration Staff of Production",
  "Shift Leader of Production",
])

export function isIncludedDirectCompareSystemRow(row: AttendanceBaselineSystemRow): boolean {
  return !EXCLUDED_JOB_TITLE_NAMES.has(row.jobTitleName)
}

function isExcludedDirectCompareSystemRow(row: AttendanceBaselineSystemRow): boolean {
  return !isIncludedDirectCompareSystemRow(row)
}

function getStatusPriority(statusClass: AttendanceBaselineStatusClass): number {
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

function chooseSystemRow(rows: AttendanceBaselineSystemRow[]): AttendanceBaselineSystemRow | null {
  if (rows.length === 0) return null
  return rows.slice().sort((left, right) => getStatusPriority(right.statusClass) - getStatusPriority(left.statusClass))[0] ?? null
}

function chooseManualRow(rows: AttendanceBaselineManualRow[]): AttendanceBaselineManualRow | null {
  if (rows.length === 0) return null
  return rows.slice().sort((left, right) => getStatusPriority(right.statusClass) - getStatusPriority(left.statusClass))[0] ?? null
}

function determineRawResultType(
  systemStatusClass: AttendanceBaselineStatusClass,
  manualStatusClass: AttendanceBaselineStatusClass,
): RawCompareResultType | null {
  if (systemStatusClass === "present" && manualStatusClass === "present") return "present-both"
  if (systemStatusClass === "present" && manualStatusClass !== "present") return "present-system-only"
  if (systemStatusClass !== "present" && manualStatusClass === "present") return "present-manual-only"
  if (systemStatusClass !== "none") return "system-non-present"
  return null
}

export function buildAttendanceRawComparison(
  attendanceAoa: (string | number | null)[][] | null,
  manualAoa: (string | number | null)[][] | null,
  hlIdMappings: AttendanceHlIdMappingRecord[] = [],
): RawCompareResult {
  const systemRows = attendanceAoa
    ? normalizeAttendanceSystemStatusRows(attendanceAoa).filter(isIncludedDirectCompareSystemRow)
    : []
  const manualRows = manualAoa ? normalizeAttendanceManualStatusRows(manualAoa) : []
  const allDates = Array.from(new Set([...systemRows.map((row) => row.dateKey), ...manualRows.map((row) => row.dateKey)])).sort()

  const systemByDateAndKey = new Map<string, Map<string, AttendanceBaselineSystemRow[]>>()
  const manualByDateAndKey = new Map<string, Map<string, AttendanceBaselineManualRow[]>>()

  for (const row of systemRows) {
    const dateMap = systemByDateAndKey.get(row.dateKey) ?? new Map<string, AttendanceBaselineSystemRow[]>()
    const key = resolveAttendanceJoinKey(row.employeeId, row.employeeName, hlIdMappings)
    const list = dateMap.get(key) ?? []
    list.push(row)
    dateMap.set(key, list)
    systemByDateAndKey.set(row.dateKey, dateMap)
  }

  for (const row of manualRows) {
    const dateMap = manualByDateAndKey.get(row.dateKey) ?? new Map<string, AttendanceBaselineManualRow[]>()
    const key = resolveAttendanceJoinKey(row.employeeId, row.employeeName, hlIdMappings)
    const list = dateMap.get(key) ?? []
    list.push(row)
    dateMap.set(key, list)
    manualByDateAndKey.set(row.dateKey, dateMap)
  }

  const summaryRows: RawCompareSummaryRow[] = []
  const detailsByDate: Record<string, RawCompareDetailRow[]> = {}

  for (const dateKey of allDates) {
    const systemByKey = systemByDateAndKey.get(dateKey) ?? new Map<string, AttendanceBaselineSystemRow[]>()
    const manualByKey = manualByDateAndKey.get(dateKey) ?? new Map<string, AttendanceBaselineManualRow[]>()
    const allKeys = Array.from(new Set([...systemByKey.keys(), ...manualByKey.keys()])).sort()

    let systemPresentCount = 0
    let manualPresentCount = 0
    let systemNonPresentCount = 0
    let presentBothCount = 0
    let presentSystemOnlyCount = 0
    let presentManualOnlyCount = 0

    const details: RawCompareDetailRow[] = []

    for (const rowKey of allKeys) {
      const systemRow = chooseSystemRow(systemByKey.get(rowKey) ?? [])
      const manualRow = chooseManualRow(manualByKey.get(rowKey) ?? [])
      const systemStatusClass = systemRow?.statusClass ?? "none"
      const manualStatusClass = manualRow?.statusClass ?? "none"
      const resultType = determineRawResultType(systemStatusClass, manualStatusClass)

      if (!resultType) continue

      if (systemStatusClass === "present") systemPresentCount += 1
      if (manualStatusClass === "present") manualPresentCount += 1
      if (systemStatusClass !== "present" && systemStatusClass !== "none") systemNonPresentCount += 1

      switch (resultType) {
        case "present-both":
          presentBothCount += 1
          break
        case "present-system-only":
          presentSystemOnlyCount += 1
          break
        case "present-manual-only":
          presentManualOnlyCount += 1
          break
        case "system-non-present":
          break
      }

      details.push({
        id: `${dateKey}:${rowKey}`,
        rowKey,
        dateKey,
        employeeId: systemRow?.employeeId || manualRow?.employeeId || "",
        employeeName: systemRow?.employeeName || manualRow?.employeeName || "-",
        systemStatusClass,
        systemStatusRaw: systemRow?.attendanceStatus ?? "",
        systemShiftName: systemRow?.shiftName ?? "",
        systemWorkGroupName: systemRow?.workGroupName ?? "",
        systemWorkHours: systemRow?.totalWorkHours ?? "",
        systemEmploymentStatus: systemRow?.employmentStatus ?? "",
        manualStatusClass,
        manualStatusRaw: manualRow?.statusLabel || manualRow?.valueRaw || "",
        manualWorkHours: manualRow?.workHours ?? "",
        manualSection: manualRow?.section ?? "",
        manualRegu: manualRow?.regu ?? "",
        manualLine: manualRow?.line ?? "",
        manualNeedsReview: manualRow?.needsReview ?? "No",
        resultType,
      })
    }

    summaryRows.push({
      dateKey,
      systemPresentCount,
      manualPresentCount,
      systemNonPresentCount,
      presentBothCount,
      presentSystemOnlyCount,
      presentManualOnlyCount,
    })
    detailsByDate[dateKey] = details.sort((left, right) => left.employeeName.localeCompare(right.employeeName, "id-ID"))
  }

  return { allDates, summaryRows, detailsByDate }
}

export function buildRawCompareEmployeeSummary(
  detailsByDate: Record<string, RawCompareDetailRow[]>,
): RawCompareEmployeeRow[] {
  const rowsByKey = new Map<string, RawCompareEmployeeRow>()

  for (const details of Object.values(detailsByDate)) {
    for (const row of details) {
      const existing = rowsByKey.get(row.rowKey) ?? {
        rowKey: row.rowKey,
        employeeId: row.employeeId,
        employeeName: row.employeeName,
        systemWorkGroupName: row.systemWorkGroupName,
        systemEmploymentStatus: row.systemEmploymentStatus,
        manualSection: row.manualSection,
        manualRegu: row.manualRegu,
        manualLine: row.manualLine,
        systemPresentDays: 0,
        manualPresentDays: 0,
        systemNonPresentDays: 0,
        totalDays: 0,
        selisihDays: 0,
      }

      if (!existing.employeeId && row.employeeId) existing.employeeId = row.employeeId
      if ((!existing.employeeName || existing.employeeName === "-") && row.employeeName) existing.employeeName = row.employeeName
      if (!existing.systemWorkGroupName && row.systemWorkGroupName) existing.systemWorkGroupName = row.systemWorkGroupName
      if (!existing.systemEmploymentStatus && row.systemEmploymentStatus) existing.systemEmploymentStatus = row.systemEmploymentStatus
      if (!existing.manualSection && row.manualSection) existing.manualSection = row.manualSection
      if (!existing.manualRegu && row.manualRegu) existing.manualRegu = row.manualRegu
      if (!existing.manualLine && row.manualLine) existing.manualLine = row.manualLine

      if (row.systemStatusClass === "present") existing.systemPresentDays += 1
      if (row.manualStatusClass === "present") existing.manualPresentDays += 1
      if (row.resultType === "system-non-present") existing.systemNonPresentDays += 1
      existing.totalDays += 1
      existing.selisihDays = existing.systemPresentDays - existing.manualPresentDays
      rowsByKey.set(row.rowKey, existing)
    }
  }

  return Array.from(rowsByKey.values()).sort((left, right) => {
    if (right.selisihDays !== left.selisihDays) return right.selisihDays - left.selisihDays
    if (right.systemPresentDays !== left.systemPresentDays) return right.systemPresentDays - left.systemPresentDays
    return left.employeeName.localeCompare(right.employeeName, "id-ID")
  })
}

export function buildExcludedDirectCompareEmployeeSummary(
  attendanceAoa: (string | number | null)[][] | null,
): ExcludedDirectCompareEmployeeRow[] {
  const systemRows = attendanceAoa
    ? normalizeAttendanceSystemStatusRows(attendanceAoa).filter(isExcludedDirectCompareSystemRow)
    : []

  const rowsByKey = new Map<string, ExcludedDirectCompareEmployeeRow>()

  for (const row of systemRows) {
    const employeeKey = `${row.employeeId.trim()}::${row.employeeName.trim().toUpperCase()}`
    const existing = rowsByKey.get(employeeKey) ?? {
      employeeId: row.employeeId,
      employeeName: row.employeeName,
      jobTitleName: row.jobTitleName,
      workGroupName: row.workGroupName,
      employmentStatus: row.employmentStatus,
      totalRecords: 0,
      presentRecords: 0,
    }

    if (!existing.employeeId && row.employeeId) existing.employeeId = row.employeeId
    if ((!existing.employeeName || existing.employeeName === "-") && row.employeeName) existing.employeeName = row.employeeName
    if (!existing.jobTitleName && row.jobTitleName) existing.jobTitleName = row.jobTitleName
    if (!existing.workGroupName && row.workGroupName) existing.workGroupName = row.workGroupName
    if (!existing.employmentStatus && row.employmentStatus) existing.employmentStatus = row.employmentStatus

    existing.totalRecords += 1
    if (row.statusClass === "present") existing.presentRecords += 1
    rowsByKey.set(employeeKey, existing)
  }

  return Array.from(rowsByKey.values()).sort((left, right) => {
    if (right.presentRecords !== left.presentRecords) return right.presentRecords - left.presentRecords
    if (right.totalRecords !== left.totalRecords) return right.totalRecords - left.totalRecords
    return left.employeeName.localeCompare(right.employeeName, "id-ID")
  })
}
