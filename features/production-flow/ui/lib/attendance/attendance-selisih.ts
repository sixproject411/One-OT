import type { AttendanceBaselineDetailRow } from "@/features/production-flow/ui/lib/attendance/attendance-comparison"

export interface AttendanceEmployeeSelisihRow {
  employeeId: string
  employeeName: string
  sourceType: string
  employmentStatus: string
  workGroup: string
  manualSection: string
  manualRegu: string
  manualLine: string
  systemPresentDays: number
  manualPresentDays: number
  selisihDays: number
}

function isPresentRow(row: AttendanceBaselineDetailRow): boolean {
  return row.systemStatusClass === "present" || row.manualStatusClass === "present"
}

function pickNextValue(currentValue: string, nextValue: string): string {
  return currentValue || nextValue
}

export function buildEmployeeSelisihSummary(
  detailsByDate: Record<string, AttendanceBaselineDetailRow[]>,
): AttendanceEmployeeSelisihRow[] {
  const rowsByEmployeeId = new Map<string, AttendanceEmployeeSelisihRow>()

  for (const details of Object.values(detailsByDate)) {
    for (const row of details) {
      if (!isPresentRow(row)) continue

      const existing = rowsByEmployeeId.get(row.employeeId) ?? {
        employeeId: row.employeeId,
        employeeName: row.employeeName,
        sourceType: row.sourceType,
        employmentStatus: row.employmentStatus,
        workGroup: row.workGroup,
        manualSection: row.manualSection,
        manualRegu: row.manualRegu,
        manualLine: row.manualLine,
        systemPresentDays: 0,
        manualPresentDays: 0,
        selisihDays: 0,
      }

      existing.employeeName = pickNextValue(existing.employeeName, row.employeeName)
      existing.sourceType = pickNextValue(existing.sourceType, row.sourceType)
      existing.employmentStatus = pickNextValue(existing.employmentStatus, row.employmentStatus)
      existing.workGroup = pickNextValue(existing.workGroup, row.workGroup)
      existing.manualSection = pickNextValue(existing.manualSection, row.manualSection)
      existing.manualRegu = pickNextValue(existing.manualRegu, row.manualRegu)
      existing.manualLine = pickNextValue(existing.manualLine, row.manualLine)

      if (row.systemStatusClass === "present") existing.systemPresentDays += 1
      if (row.manualStatusClass === "present") existing.manualPresentDays += 1

      existing.selisihDays = existing.systemPresentDays - existing.manualPresentDays
      rowsByEmployeeId.set(row.employeeId, existing)
    }
  }

  return Array.from(rowsByEmployeeId.values()).sort((left, right) => {
    if (right.selisihDays !== left.selisihDays) return right.selisihDays - left.selisihDays
    if (right.systemPresentDays !== left.systemPresentDays) return right.systemPresentDays - left.systemPresentDays
    return left.employeeName.localeCompare(right.employeeName, "id-ID")
  })
}
