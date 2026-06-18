import {
  normalizeMasterEmployeeRows,
  normalizeAttendanceSystemStatusRows,
  type AttendanceBaselineSystemRow,
} from "@/features/production-flow/ui/lib/attendance/attendance-comparison"

export interface SystemNotInMasterRow {
  employeeId: string
  employeeName: string
  workGroupName: string
  employmentStatus: string
  shiftName: string
  totalDates: number
  presentDates: number
  earliestDate: string
  latestDate: string
  dateKeys: string[]
}

export function buildSystemNotInMasterSummary(
  employeeDbAoa: (string | number | null)[][] | null,
  attendanceAoa: (string | number | null)[][] | null,
): SystemNotInMasterRow[] {
  const masterRows = employeeDbAoa ? normalizeMasterEmployeeRows(employeeDbAoa) : []
  const systemRows = attendanceAoa ? normalizeAttendanceSystemStatusRows(attendanceAoa) : []

  if (masterRows.length === 0 || systemRows.length === 0) return []

  const masterIds = new Set(masterRows.map((row) => row.employeeId))

  const unknownRows = systemRows.filter((row) => !masterIds.has(row.employeeId))
  if (unknownRows.length === 0) return []

  const byEmployee = new Map<string, { rows: AttendanceBaselineSystemRow[] }>()

  for (const row of unknownRows) {
    const existing = byEmployee.get(row.employeeId) ?? { rows: [] }
    existing.rows.push(row)
    byEmployee.set(row.employeeId, existing)
  }

  const result: SystemNotInMasterRow[] = []

  for (const [employeeId, { rows }] of byEmployee) {
    rows.sort((a, b) => a.dateKey.localeCompare(b.dateKey))
    const sorted = rows
    const dates = sorted.map((row) => row.dateKey)
    const lastRow = sorted.at(-1) as AttendanceBaselineSystemRow

    result.push({
      employeeId,
      employeeName: lastRow.employeeName,
      workGroupName: lastRow.workGroupName,
      employmentStatus: lastRow.employmentStatus,
      shiftName: lastRow.shiftName,
      totalDates: sorted.length,
      presentDates: sorted.filter((row) => row.statusClass === "present").length,
      earliestDate: dates[0] ?? "",
      latestDate: dates.at(-1) ?? "",
      dateKeys: dates,
    })
  }

  return result.sort((a, b) => b.totalDates - a.totalDates || a.employeeName.localeCompare(b.employeeName, "id-ID"))
}

export function buildSystemNotInMasterDetailRows(
  employeeDbAoa: (string | number | null)[][] | null,
  attendanceAoa: (string | number | null)[][] | null,
  employeeId: string,
): AttendanceBaselineSystemRow[] {
  const masterRows = employeeDbAoa ? normalizeMasterEmployeeRows(employeeDbAoa) : []
  const systemRows = attendanceAoa ? normalizeAttendanceSystemStatusRows(attendanceAoa) : []

  if (masterRows.length === 0 || systemRows.length === 0) return []

  const masterIds = new Set(masterRows.map((row) => row.employeeId))

  return systemRows
    .filter((row) => row.employeeId === employeeId && !masterIds.has(row.employeeId))
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
}
