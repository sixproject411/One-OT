export type SicShiftId = "S1" | "S2" | "S3"

export interface SicShiftConfig {
  id: SicShiftId
  label: string
  startHHmm: string
  endHHmm: string
}

export interface SicThresholds {
  greenPct: number
  yellowPct: number
}

export interface SicConfig {
  intervalMinutes: number
  shifts: SicShiftConfig[]
  reasonCodes: string[]
  thresholds: SicThresholds
}

export type SicActionStatus = "open" | "doing" | "done"

export interface SicInterval {
  startHHmm: string
  targetQty: number
  actualQty: number
  downtimeMin: number
  scrapQty: number
  reasonCode: string
  notes: string
}

export interface SicAction {
  id: string
  intervalStartHHmm: string
  title: string
  owner: string
  dueHHmm: string
  status: SicActionStatus
  createdAt: Date | null
  updatedAt: Date | null
}

export interface SicBoard {
  id: string
  dateKey: string
  shiftId: SicShiftId
  lineNumber: number
  intervalMinutes: number
  shiftStartHHmm: string
  shiftEndHHmm: string
  intervals: SicInterval[]
  actions: SicAction[]
  updatedAt: Date | null
  updatedBy: {
    uid: string
    fullName: string
  } | null
}

export const DEFAULT_SIC_CONFIG: SicConfig = {
  intervalMinutes: 60,
  shifts: [
    { id: "S1", label: "Shift 1", startHHmm: "06:00", endHHmm: "14:00" },
    { id: "S2", label: "Shift 2", startHHmm: "14:00", endHHmm: "22:00" },
    { id: "S3", label: "Shift 3", startHHmm: "22:00", endHHmm: "06:00" },
  ],
  reasonCodes: ["Machine", "Material", "Manpower", "Quality", "Planning", "Lainnya"],
  thresholds: {
    greenPct: 100,
    yellowPct: 95,
  },
}
