import type { DailyAttendanceHeaderFormData } from "@/features/quick-attendance/data/daily-attendance-header-firestore"
import { buildDailyAttendanceHeaderId } from "@/features/quick-attendance/data/daily-attendance-header-firestore"
import type { DailyAttendanceDetailFormData } from "@/features/quick-attendance/data/daily-attendance-detail-firestore"
import { getActiveAssignmentsByDate } from "@/features/quick-attendance/data/employee-assignment-firestore"
import {
  buildAttendanceRuleMaps,
  calculateAttendanceSummary,
  isExceptionRow,
  recalculateAttendanceDetail,
  type AttendanceSummary,
} from "@/features/quick-attendance/lib/attendance-rules"
import type { AllocationType } from "@/features/quick-attendance/data/allocation-type-firestore"
import type { AttendanceStatus } from "@/features/quick-attendance/data/attendance-status-firestore"

export interface GenerateAttendanceDataParams {
  attendanceDate: string
  shiftCode: string
  teamCode: string
  lineCode: string
  shiftDefaultHours: number
  statuses: AttendanceStatus[]
  allocations: AllocationType[]
}

export interface GeneratedAttendanceData {
  headerId: string
  header: DailyAttendanceHeaderFormData
  details: DailyAttendanceDetailFormData[]
  summary: AttendanceSummary
}

export async function generateDefaultAttendanceData(
  projectId: string,
  params: GenerateAttendanceDataParams,
): Promise<GeneratedAttendanceData> {
  const assignments = await getActiveAssignmentsByDate(projectId, params.attendanceDate)
  const scopedAssignments = assignments.filter(
    (assignment) => assignment.lineCode === params.lineCode && assignment.teamCode === params.teamCode,
  )

  const maps = buildAttendanceRuleMaps(params.statuses, params.allocations)

  const details = scopedAssignments
    .map<DailyAttendanceDetailFormData>((assignment) => {
      const nextDetail = recalculateAttendanceDetail(
        {
          headerKey: buildDailyAttendanceHeaderId(params),
          employeeNo: assignment.employeeNo,
          employeeName: assignment.employeeName,
          employeeType: assignment.employeeType,
          homeLineCode: assignment.lineCode,
          attendanceStatusCode: "HADIR",
          workingHours: params.shiftDefaultHours,
          allocationCode: "IN_LINE",
          targetLineCode: assignment.lineCode,
          note: "",
          isException: false,
        },
        maps,
        params.shiftDefaultHours,
      )

      return {
        ...nextDetail,
        isException: isExceptionRow(nextDetail, params.shiftDefaultHours),
      }
    })
    .sort((first, second) => first.employeeNo.localeCompare(second.employeeNo))

  return {
    headerId: buildDailyAttendanceHeaderId(params),
    header: {
      attendanceDate: params.attendanceDate,
      shiftCode: params.shiftCode,
      teamCode: params.teamCode,
      lineCode: params.lineCode,
      status: "DRAFT",
    },
    details,
    summary: calculateAttendanceSummary(details, maps),
  }
}
