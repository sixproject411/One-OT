import type { Firestore } from "firebase/firestore"
import { doc, serverTimestamp, writeBatch } from "firebase/firestore"

const QUICK_ATTENDANCE_COLLECTIONS = {
  lines: "quickAttendanceProductionLines",
  teams: "quickAttendanceTeams",
  shifts: "quickAttendanceShifts",
  statuses: "quickAttendanceStatuses",
  allocationTypes: "quickAttendanceAllocationTypes",
  employees: "quickAttendanceEmployees",
  assignments: "quickAttendanceEmployeeAssignments",
} as const

const DEFAULT_LINES = [
  { lineCode: "L09", lineName: "Line 09", area: "WAFER" },
  { lineCode: "L17", lineName: "Line 17", area: "WAFER" },
  { lineCode: "L18", lineName: "Line 18", area: "WAFER" },
  { lineCode: "L19", lineName: "Line 19", area: "WAFER" },
  { lineCode: "L20", lineName: "Line 20", area: "WAFER" },
  { lineCode: "L21", lineName: "Line 21", area: "WAFER" },
  { lineCode: "L22", lineName: "Line 22", area: "WAFER" },
  { lineCode: "L23", lineName: "Line 23", area: "WAFER" },
  { lineCode: "L24", lineName: "Line 24", area: "WAFER" },
] as const

const DEFAULT_TEAMS = [
  { teamCode: "RG1", teamName: "Regu 1" },
  { teamCode: "RG2", teamName: "Regu 2" },
  { teamCode: "RG3", teamName: "Regu 3" },
] as const

const DEFAULT_SHIFTS = [
  {
    shiftCode: "SHIFT_1",
    shiftName: "Shift 1",
    startTime: "07:00",
    endTime: "14:00",
    defaultWorkingHours: 7,
  },
  {
    shiftCode: "SHIFT_2",
    shiftName: "Shift 2",
    startTime: "14:00",
    endTime: "21:00",
    defaultWorkingHours: 7,
  },
  {
    shiftCode: "SHIFT_3",
    shiftName: "Shift 3",
    startTime: "21:00",
    endTime: "06:00",
    defaultWorkingHours: 8,
  },
] as const

const DEFAULT_STATUSES = [
  {
    code: "HADIR",
    label: "Hadir",
    category: "PRESENT",
    defaultWorkingHours: 7,
    requiresAttachment: false,
    requiresNote: false,
    countsAsPresent: true,
    sortOrder: 1,
  },
  {
    code: "S",
    label: "Sakit",
    category: "ABSENT",
    defaultWorkingHours: 0,
    requiresAttachment: false,
    requiresNote: false,
    countsAsPresent: false,
    sortOrder: 2,
  },
  {
    code: "IJT",
    label: "Izin Tidak Dibayar",
    category: "ABSENT",
    defaultWorkingHours: 0,
    requiresAttachment: false,
    requiresNote: false,
    countsAsPresent: false,
    sortOrder: 3,
  },
  {
    code: "C",
    label: "Cuti Tahunan",
    category: "LEAVE",
    defaultWorkingHours: 0,
    requiresAttachment: false,
    requiresNote: false,
    countsAsPresent: false,
    sortOrder: 4,
  },
  {
    code: "CH",
    label: "Cuti Haid",
    category: "LEAVE",
    defaultWorkingHours: 0,
    requiresAttachment: false,
    requiresNote: false,
    countsAsPresent: false,
    sortOrder: 5,
  },
  {
    code: "CM",
    label: "Cuti Melahirkan",
    category: "LEAVE",
    defaultWorkingHours: 0,
    requiresAttachment: false,
    requiresNote: false,
    countsAsPresent: false,
    sortOrder: 6,
  },
  {
    code: "OFF",
    label: "Off",
    category: "OFF",
    defaultWorkingHours: 0,
    requiresAttachment: false,
    requiresNote: false,
    countsAsPresent: false,
    sortOrder: 7,
  },
  {
    code: "ALPHA",
    label: "Alpha",
    category: "ABSENT",
    defaultWorkingHours: 0,
    requiresAttachment: false,
    requiresNote: false,
    countsAsPresent: false,
    sortOrder: 8,
  },
  {
    code: "CN",
    label: "Cuti Nasional",
    category: "LEAVE",
    defaultWorkingHours: 0,
    requiresAttachment: false,
    requiresNote: false,
    countsAsPresent: false,
    sortOrder: 9,
  },
  {
    code: "CD",
    label: "Cuti Darurat",
    category: "LEAVE",
    defaultWorkingHours: 0,
    requiresAttachment: false,
    requiresNote: true,
    countsAsPresent: false,
    sortOrder: 10,
  },
  {
    code: "CK",
    label: "Cuti Kawin",
    category: "LEAVE",
    defaultWorkingHours: 0,
    requiresAttachment: false,
    requiresNote: false,
    countsAsPresent: false,
    sortOrder: 11,
  },
] as const

const DEFAULT_ALLOCATION_TYPES = [
  {
    code: "IN_LINE",
    label: "In Line",
    groupName: "NORMAL",
    requiresTargetLine: false,
    requiresNote: false,
    countsAsInline: true,
    countsAsOtherAllocation: false,
    sortOrder: 1,
  },
  {
    code: "CHECKER",
    label: "Checker",
    groupName: "SUPPORT",
    requiresTargetLine: false,
    requiresNote: false,
    countsAsInline: false,
    countsAsOtherAllocation: true,
    sortOrder: 2,
  },
  {
    code: "FORKLIFT",
    label: "Forklift",
    groupName: "SUPPORT",
    requiresTargetLine: false,
    requiresNote: false,
    countsAsInline: false,
    countsAsOtherAllocation: true,
    sortOrder: 3,
  },
  {
    code: "RECODING",
    label: "Recoding",
    groupName: "OTHER",
    requiresTargetLine: false,
    requiresNote: false,
    countsAsInline: false,
    countsAsOtherAllocation: true,
    sortOrder: 4,
  },
  {
    code: "CLEANING_SANITASI",
    label: "Cleaning / Sanitasi",
    groupName: "OTHER",
    requiresTargetLine: false,
    requiresNote: false,
    countsAsInline: false,
    countsAsOtherAllocation: true,
    sortOrder: 5,
  },
  {
    code: "BANTU_LINE_LAIN",
    label: "Bantu Line Lain",
    groupName: "EXTERNAL",
    requiresTargetLine: true,
    requiresNote: false,
    countsAsInline: false,
    countsAsOtherAllocation: true,
    sortOrder: 6,
  },
  {
    code: "KE_ADMIN",
    label: "Ke Admin",
    groupName: "OTHER",
    requiresTargetLine: false,
    requiresNote: false,
    countsAsInline: false,
    countsAsOtherAllocation: true,
    sortOrder: 7,
  },
  {
    code: "KE_HRD_UMUM",
    label: "Ke HRD / Umum",
    groupName: "OTHER",
    requiresTargetLine: false,
    requiresNote: false,
    countsAsInline: false,
    countsAsOtherAllocation: true,
    sortOrder: 8,
  },
  {
    code: "LAIN_LAIN",
    label: "Lain-lain",
    groupName: "OTHER",
    requiresTargetLine: false,
    requiresNote: true,
    countsAsInline: false,
    countsAsOtherAllocation: true,
    sortOrder: 9,
  },
  {
    code: "TEMPEL_STIKER",
    label: "Tempel Stiker",
    groupName: "OTHER",
    requiresTargetLine: false,
    requiresNote: false,
    countsAsInline: false,
    countsAsOtherAllocation: true,
    sortOrder: 10,
  },
  {
    code: "SORTIR_REWORK",
    label: "Sortir Rework",
    groupName: "OTHER",
    requiresTargetLine: false,
    requiresNote: false,
    countsAsInline: false,
    countsAsOtherAllocation: true,
    sortOrder: 11,
  },
  {
    code: "STOCK_CREAM",
    label: "Stock Cream",
    groupName: "OTHER",
    requiresTargetLine: false,
    requiresNote: false,
    countsAsInline: false,
    countsAsOtherAllocation: true,
    sortOrder: 12,
  },
] as const

const DEFAULT_EMPLOYEES = [
  { employeeNo: "TK001", employeeName: "Ahmad Fauzi", employeeType: "HK" },
  { employeeNo: "TK002", employeeName: "Budi Santoso", employeeType: "HK" },
  { employeeNo: "TK003", employeeName: "Citra Lestari", employeeType: "HK" },
  { employeeNo: "TK004", employeeName: "Dewi Anggraini", employeeType: "HT" },
  { employeeNo: "TK005", employeeName: "Eko Prasetyo", employeeType: "HT" },
  { employeeNo: "TK006", employeeName: "Fajar Ramadhan", employeeType: "HK" },
  { employeeNo: "TK007", employeeName: "Gina Maharani", employeeType: "HL" },
  { employeeNo: "TK008", employeeName: "Hadi Saputra", employeeType: "HK" },
  { employeeNo: "TK009", employeeName: "Intan Permata", employeeType: "HT" },
  { employeeNo: "TK010", employeeName: "Joko Susilo", employeeType: "HK" },
  { employeeNo: "TK011", employeeName: "Kartika Sari", employeeType: "HK" },
  { employeeNo: "TK012", employeeName: "Lukman Hakim", employeeType: "HL" },
  { employeeNo: "TK013", employeeName: "Maya Puspita", employeeType: "HT" },
  { employeeNo: "TK014", employeeName: "Nanda Pratama", employeeType: "HK" },
  { employeeNo: "TK015", employeeName: "Oki Setiawan", employeeType: "HK" },
  { employeeNo: "TK016", employeeName: "Putri Amelia", employeeType: "HT" },
  { employeeNo: "TK017", employeeName: "Rama Kurniawan", employeeType: "HK" },
  { employeeNo: "TK018", employeeName: "Siti Nurhaliza", employeeType: "HK" },
  { employeeNo: "TK019", employeeName: "Teguh Wibowo", employeeType: "HL" },
  { employeeNo: "TK020", employeeName: "Vina Oktavia", employeeType: "HT" },
] as const

const DEFAULT_EMPLOYEE_ASSIGNMENTS = DEFAULT_EMPLOYEES.map((employee, index) => {
  const lineCodes = DEFAULT_LINES.map((line) => line.lineCode)
  const teamCodes = DEFAULT_TEAMS.map((team) => team.teamCode)

  return {
    employeeNo: employee.employeeNo,
    employeeName: employee.employeeName,
    employeeType: employee.employeeType,
    lineCode: lineCodes[index % lineCodes.length],
    teamCode: teamCodes[index % teamCodes.length],
    startDate: "2026-01-01",
    endDate: null,
  }
})

export interface SeedQuickAttendanceResult {
  success: boolean
  message: string
  error: string | null
}

export async function seedQuickAttendanceMasterData(
  db: Firestore,
  projectId: string,
  adminEmail: string,
): Promise<SeedQuickAttendanceResult> {
  try {
    const batch = writeBatch(db)

    DEFAULT_LINES.forEach((line) => {
      batch.set(
        doc(
          db,
          "projects",
          projectId,
          QUICK_ATTENDANCE_COLLECTIONS.lines,
          line.lineCode,
        ),
        {
          ...line,
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          createdBy: adminEmail,
          updatedBy: adminEmail,
        },
        { merge: true },
      )
    })

    DEFAULT_TEAMS.forEach((team) => {
      batch.set(
        doc(
          db,
          "projects",
          projectId,
          QUICK_ATTENDANCE_COLLECTIONS.teams,
          team.teamCode,
        ),
        {
          ...team,
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          createdBy: adminEmail,
          updatedBy: adminEmail,
        },
        { merge: true },
      )
    })

    DEFAULT_SHIFTS.forEach((shift) => {
      batch.set(
        doc(
          db,
          "projects",
          projectId,
          QUICK_ATTENDANCE_COLLECTIONS.shifts,
          shift.shiftCode,
        ),
        {
          ...shift,
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          createdBy: adminEmail,
          updatedBy: adminEmail,
        },
        { merge: true },
      )
    })

    DEFAULT_STATUSES.forEach((status) => {
      batch.set(
        doc(
          db,
          "projects",
          projectId,
          QUICK_ATTENDANCE_COLLECTIONS.statuses,
          status.code,
        ),
        {
          ...status,
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          createdBy: adminEmail,
          updatedBy: adminEmail,
        },
        { merge: true },
      )
    })

    DEFAULT_ALLOCATION_TYPES.forEach((allocation) => {
      batch.set(
        doc(
          db,
          "projects",
          projectId,
          QUICK_ATTENDANCE_COLLECTIONS.allocationTypes,
          allocation.code,
        ),
        {
          ...allocation,
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          createdBy: adminEmail,
          updatedBy: adminEmail,
        },
        { merge: true },
      )
    })

    DEFAULT_EMPLOYEES.forEach((employee) => {
      batch.set(
        doc(
          db,
          "projects",
          projectId,
          QUICK_ATTENDANCE_COLLECTIONS.employees,
          employee.employeeNo,
        ),
        {
          ...employee,
          employmentStatus: "ACTIVE",
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          createdBy: adminEmail,
          updatedBy: adminEmail,
        },
        { merge: true },
      )
    })

    DEFAULT_EMPLOYEE_ASSIGNMENTS.forEach((assignment) => {
      const assignmentId = [
        assignment.employeeNo,
        assignment.lineCode,
        assignment.teamCode,
        assignment.startDate,
      ].join("__")

      batch.set(
        doc(
          db,
          "projects",
          projectId,
          QUICK_ATTENDANCE_COLLECTIONS.assignments,
          assignmentId,
        ),
        {
          ...assignment,
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          createdBy: adminEmail,
          updatedBy: adminEmail,
        },
        { merge: true },
      )
    })

    await batch.commit()

    return {
      success: true,
      message: "Quick Attendance master data berhasil di-seed.",
      error: null,
    }
  } catch (error) {
    console.error("seedQuickAttendanceMasterData error:", error)
    return {
      success: false,
      message: "Gagal melakukan seed Quick Attendance master data.",
      error: error instanceof Error ? error.message : "Unknown error",
    }
  }
}
