import type { AllocationType } from "@/features/quick-attendance/data/allocation-type-firestore"
import type { DailyAttendanceDetailFormData } from "@/features/quick-attendance/data/daily-attendance-detail-firestore"
import type { AttendanceStatus } from "@/features/quick-attendance/data/attendance-status-firestore"

export interface AttendanceSummary {
  totalTk: number
  totalHadir: number
  totalTidakHadir: number
  totalHkHadir: number
  totalHlHadir: number
  totalHtHadir: number
  totalInLine: number
  totalAlokasiLain: number
  totalBantuLineLain: number
}

interface AttendanceRuleMaps {
  statusesByCode: Map<string, AttendanceStatus>
  allocationsByCode: Map<string, AllocationType>
}

export function buildAttendanceRuleMaps(
  statuses: AttendanceStatus[],
  allocations: AllocationType[],
): AttendanceRuleMaps {
  return {
    statusesByCode: new Map(statuses.map((item) => [item.code, item])),
    allocationsByCode: new Map(allocations.map((item) => [item.code, item])),
  }
}

export function isPresentStatus(statusCode: string, statusesByCode: Map<string, AttendanceStatus>): boolean {
  return statusesByCode.get(statusCode)?.countsAsPresent ?? false
}

export function recalculateAttendanceDetail(
  detail: DailyAttendanceDetailFormData,
  maps: AttendanceRuleMaps,
  shiftDefaultHours: number,
): DailyAttendanceDetailFormData {
  const statusCode = detail.attendanceStatusCode.trim().toUpperCase() || "HADIR"
  const attendanceStatus = maps.statusesByCode.get(statusCode)
  const isPresent = attendanceStatus?.countsAsPresent ?? statusCode === "HADIR"
  const allocationCode = detail.allocationCode?.trim().toUpperCase() || null

  if (!isPresent) {
    return {
      ...detail,
      attendanceStatusCode: statusCode,
      workingHours: 0,
      allocationCode: null,
      targetLineCode: null,
    }
  }

  const normalizedAllocationCode = allocationCode || "IN_LINE"
  const normalizedAllocation = maps.allocationsByCode.get(normalizedAllocationCode)
  const nextTargetLineCode = normalizedAllocation?.requiresTargetLine
    ? detail.targetLineCode?.trim().toUpperCase() || null
    : detail.targetLineCode?.trim().toUpperCase() || detail.homeLineCode.trim().toUpperCase()

  return {
    ...detail,
    attendanceStatusCode: statusCode,
    workingHours: detail.workingHours > 0 ? detail.workingHours : shiftDefaultHours,
    allocationCode: normalizedAllocationCode,
    targetLineCode: nextTargetLineCode,
  }
}

export function isExceptionRow(
  detail: DailyAttendanceDetailFormData,
  shiftDefaultHours: number,
): boolean {
  const note = detail.note.trim()
  return (
    detail.attendanceStatusCode !== "HADIR" ||
    (detail.allocationCode ?? "IN_LINE") !== "IN_LINE" ||
    (detail.targetLineCode ?? detail.homeLineCode) !== detail.homeLineCode ||
    note.length > 0 ||
    detail.workingHours !== shiftDefaultHours
  )
}

export function validateAttendanceDetail(
  detail: DailyAttendanceDetailFormData,
  maps: AttendanceRuleMaps,
): string[] {
  const errors: string[] = []
  const status = maps.statusesByCode.get(detail.attendanceStatusCode)
  const allocation = detail.allocationCode ? maps.allocationsByCode.get(detail.allocationCode) : null
  const isPresent = status?.countsAsPresent ?? detail.attendanceStatusCode === "HADIR"

  if (isPresent) {
    if (detail.workingHours <= 0) {
      errors.push("Jam kerja wajib lebih dari 0 untuk status hadir.")
    }
    if (!detail.allocationCode) {
      errors.push("Kegiatan wajib diisi untuk status hadir.")
    }
    if (!detail.targetLineCode) {
      errors.push("Line tujuan wajib diisi untuk status hadir.")
    }
  } else {
    if (detail.workingHours !== 0) {
      errors.push("Jam kerja harus 0 untuk status tidak hadir.")
    }
    if (detail.allocationCode) {
      errors.push("Kegiatan harus kosong untuk status tidak hadir.")
    }
    if (detail.targetLineCode) {
      errors.push("Line tujuan harus kosong untuk status tidak hadir.")
    }
  }

  if (allocation?.requiresTargetLine && !detail.targetLineCode) {
    errors.push("Line tujuan wajib diisi untuk kegiatan ini.")
  }

  if (allocation?.requiresNote && !detail.note.trim()) {
    errors.push("Keterangan wajib diisi untuk kegiatan ini.")
  }

  if (status?.requiresNote && !detail.note.trim()) {
    errors.push("Keterangan wajib diisi untuk status ini.")
  }

  return errors
}

export function validateAttendanceSubmit(
  details: DailyAttendanceDetailFormData[],
  maps: AttendanceRuleMaps,
): { valid: boolean; errorsByEmployeeNo: Record<string, string[]> } {
  const errorsByEmployeeNo: Record<string, string[]> = {}
  details.forEach((detail) => {
    const errors = validateAttendanceDetail(detail, maps)
    if (errors.length > 0) {
      errorsByEmployeeNo[detail.employeeNo] = errors
    }
  })
  return {
    valid: Object.keys(errorsByEmployeeNo).length === 0,
    errorsByEmployeeNo,
  }
}

export function calculateAttendanceSummary(
  details: DailyAttendanceDetailFormData[],
  maps: AttendanceRuleMaps,
): AttendanceSummary {
  return details.reduce<AttendanceSummary>(
    (summary, detail) => {
      const isPresent = isPresentStatus(detail.attendanceStatusCode, maps.statusesByCode)
      const allocation = detail.allocationCode ? maps.allocationsByCode.get(detail.allocationCode) : null
      const isInLine = allocation?.countsAsInline ?? false
      const isOtherAllocation = allocation?.countsAsOtherAllocation ?? false
      const isBantuLineLain = detail.allocationCode === "BANTU_LINE_LAIN"

      summary.totalTk += 1
      if (isPresent) {
        summary.totalHadir += 1
        if (detail.employeeType === "HK") summary.totalHkHadir += 1
        if (detail.employeeType === "HL") summary.totalHlHadir += 1
        if (detail.employeeType === "HT") summary.totalHtHadir += 1
        if (isInLine) summary.totalInLine += 1
        if (isOtherAllocation) summary.totalAlokasiLain += 1
        if (isBantuLineLain) summary.totalBantuLineLain += 1
      } else {
        summary.totalTidakHadir += 1
      }

      return summary
    },
    {
      totalTk: 0,
      totalHadir: 0,
      totalTidakHadir: 0,
      totalHkHadir: 0,
      totalHlHadir: 0,
      totalHtHadir: 0,
      totalInLine: 0,
      totalAlokasiLain: 0,
      totalBantuLineLain: 0,
    },
  )
}
