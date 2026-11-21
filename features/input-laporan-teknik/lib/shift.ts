import type { LaporanTeknik } from "../model/types"

export const SHIFT_OPTIONS = ["Shift 1", "Shift 2", "Shift 3"] as const

export function getShiftFromTime(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return "Shift 1"

  const hour = date.getHours()
  if (hour >= 6 && hour < 14) return "Shift 1"
  if (hour >= 14 && hour < 22) return "Shift 2"
  return "Shift 3"
}

export function resolveReportShift(report: LaporanTeknik): string {
  const explicit = report.recordData?.shift?.trim()
  if (explicit) return explicit

  const teamShift = report.recordData?.timKerja?.match(/shift\s*([123])/i)
  if (teamShift) return `Shift ${teamShift[1]}`

  if (report.tanggalKejadian) return getShiftFromTime(report.tanggalKejadian.toDate())
  return ""
}

export function isShiftValue(value?: string) {
  return Boolean(value && /^shift\s*[123]$/i.test(value.trim()))
}
