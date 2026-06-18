import type { OeeComputedMetrics } from "@/features/production-flow/ui/lib/oee/oee-semantic-metrics"
import type { DowntimeProcessingRow } from "@/features/production-flow/ui/lib/downtime/downtime-processing"

export interface WeeklyReportUser {
  uid: string
  fullName?: string
}

export interface WeeklyReportPeriodInfo {
  periodNumber: number
  label: string
  startDateKey: string
  endDateKey: string
  dayCount: number
}

export interface WeeklyOeeKendalaEntry {
  id: string
  tanggal: string
  stopOven: string
  areaMesin: string
  kendala: string
  lossOutput: string
}

export interface WeeklyOeeLineAnalysis {
  asIs: string
  kendala: WeeklyOeeKendalaEntry[]
  polaMasalah: string
  correctiveAction: string
  preventiveAction: string
}

export interface WeeklyReportValues {
  analisaOee: {
    perLine: Record<string, WeeklyOeeLineAnalysis>
  }
}

export interface WeeklyReportDocument {
  weekKey: string
  monthKey: string
  periodNumber: number
  startDateKey: string
  endDateKey: string
  values: WeeklyReportValues
  updatedAt: Date | null
  updatedBy: WeeklyReportUser | null
}

export interface WeeklyOeeSummaryLine extends OeeComputedMetrics {
  lineNumber: number
  rowCount: number
  calendarTime: number | null
  actualOutputKg: number | null
  goodOutputKg: number | null
  standardOutputKg: number | null
  totalDowntimeMinutes: number | null
}

export interface WeeklyOeeAutoData {
  summaryByLine: WeeklyOeeSummaryLine[]
  downtimeReferenceRows: DowntimeProcessingRow[]
}

export const DEFAULT_WEEKLY_OEE_LINE_ANALYSIS: WeeklyOeeLineAnalysis = {
  asIs: "",
  kendala: [],
  polaMasalah: "",
  correctiveAction: "",
  preventiveAction: "",
}

export const DEFAULT_WEEKLY_REPORT_VALUES: WeeklyReportValues = {
  analisaOee: {
    perLine: {},
  },
}
