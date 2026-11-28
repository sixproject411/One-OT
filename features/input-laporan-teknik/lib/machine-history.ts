import type { LaporanTeknik, TechnicalRecordType } from "../model/types"

export interface MachineHistoryStats {
  total: number
  workOrders: number
  downtimeMenit: number
  rataRataDowntime: number
  selesai: number
  persentaseSelesai: number
}

export interface MachineHistoryDailyPoint {
  day: number
  label: string
  laporan: number
  downtime: number
}

export interface MachineHistoryMonthlyPoint {
  month: string
  label: string
  laporan: number
  downtime: number
}

export interface MachineHistoryLinePoint {
  line: string
  laporan: number
  downtime: number
  rataRata: number
  selesai: number
}

const MONTH_PATTERN = /^(\d{4})-(\d{2})$/
const DAY_MS = 24 * 60 * 60 * 1000

function pad(value: number) {
  return String(value).padStart(2, "0")
}

function parseMonth(month: string) {
  const match = MONTH_PATTERN.exec(month.trim())
  if (!match) throw new Error(`Periode tidak valid: ${month}`)
  const year = Number(match[1])
  const monthNumber = Number(match[2])
  if (monthNumber < 1 || monthNumber > 12) throw new Error(`Periode tidak valid: ${month}`)
  return { year, monthNumber }
}

/** Awal dan akhir bulan dalam UTC. Dipakai sebagai rentang query yang dilebarkan. */
export function monthDateRange(month: string): { start: Date; end: Date } {
  const { year, monthNumber } = parseMonth(month)
  return {
    start: new Date(Date.UTC(year, monthNumber - 1, 1)),
    end: new Date(Date.UTC(year, monthNumber, 1)),
  }
}

export function widenedMonthRange(month: string): { start: Date; end: Date } {
  const { start, end } = monthDateRange(month)
  return {
    start: new Date(start.getTime() - DAY_MS),
    end: new Date(end.getTime() + DAY_MS),
  }
}

export function monthLastDate(month: string): string {
  const { start, end } = monthDateRange(month)
  const lastDay = new Date(end.getTime() - 1).getUTCDate()
  return `${start.getUTCFullYear()}-${pad(start.getUTCMonth() + 1)}-${pad(lastDay)}`
}

export function currentMonthKey(now = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}`
}

export function formatMonthLabel(month: string): string {
  const { start } = monthDateRange(month)
  return new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "UTC" }).format(start)
}

function monthShortLabel(month: string): string {
  const { start } = monthDateRange(month)
  return new Intl.DateTimeFormat("id-ID", { month: "short", year: "2-digit", timeZone: "UTC" }).format(start)
}

function wibParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date)
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0)
  return { year: read("year"), month: read("month"), day: read("day"), hour: read("hour") }
}

/**
 * Tanggal operasional WIB dengan cutoff 06:00, sama seperti penomoran laporan.
 * Ini menghindari laporan pukul 00:00–06:00 bergeser ke hari sebelumnya hanya
 * karena `tanggalKejadian` disimpan sebagai Timestamp UTC.
 */
export function operationalDateIso(date: Date): string {
  const { year, month, day, hour } = wibParts(date)
  const operational = new Date(Date.UTC(year, month - 1, day))
  if (hour < 6) operational.setUTCDate(operational.getUTCDate() - 1)
  return operational.toISOString().slice(0, 10)
}

export function normalizeMachineLabel(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : ""
}

/** Mesin berupa angka tetap bisa dipilih, tetapi tampilannya dirapikan. */
export function displayMachineLabel(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return ""
  return /^\d+$/.test(trimmed) ? `Mesin ${trimmed}` : trimmed
}

export function reportMachineLabel(report: LaporanTeknik): string {
  return report.machineName?.trim() || report.recordData?.nomorMesin?.trim() || ""
}

/** Halaman riwayat mesin sengaja tidak menampilkan pembacaan meteran. */
export function isMeterRecordType(recordType?: TechnicalRecordType): boolean {
  return recordType === "gas-meter" || recordType === "electricity-meter" || recordType === "water-meter"
}

export function isMachineHistoryReport(report: LaporanTeknik): boolean {
  return report.recordType === "lkm" || report.recordType === "pm"
}

/** Parameter efektivitas hanya berlaku untuk LKM dan PM. */
export function isEffectivenessRecordType(recordType?: TechnicalRecordType): boolean {
  return recordType === "lkm" || recordType === "pm"
}

export function reportMachineNumber(report: LaporanTeknik): string {
  const fromData = report.recordData?.nomorMesin?.trim()
  if (fromData) return fromData
  const name = report.machineName?.trim() ?? ""
  return /^\d+$/.test(name) ? name : ""
}

export function reportNumber(report: LaporanTeknik): string {
  return report.recordData?.nomorLkm
    || report.recordData?.nomorPm
    || report.recordData?.nomorLkt
    || report.recordData?.nomorMeter
    || report.nomorLaporan
}

export function isCompletedReport(report: LaporanTeknik): boolean {
  if (!isEffectivenessRecordType(report.recordType)) return false
  return report.status === "resolved"
    || report.status === "closed"
    || Boolean(report.recordData?.waktuSelesai)
    || report.recordData?.maintenanceResult === "completed"
}

/** `machineLabel` kosong berarti semua mesin; `date` kosong berarti seluruh periode. */
export function filterMachineReports(
  reports: LaporanTeknik[],
  machineLabel: string,
  date = ""
): LaporanTeknik[] {
  const machine = normalizeMachineLabel(machineLabel)
  return reports.filter((report) => {
    if (date) {
      const reportDate = report.tanggalKejadian?.toDate()
      if (!reportDate || operationalDateIso(reportDate) !== date) return false
    }
    if (!machine) return true
    return normalizeMachineLabel(reportMachineLabel(report)) === machine
  })
}

export function machineHistoryStats(reports: LaporanTeknik[]): MachineHistoryStats {
  const total = reports.length
  const workOrders = reports.filter((report) => isEffectivenessRecordType(report.recordType))
  const downtimeMenit = workOrders.reduce((sum, report) => sum + (Number(report.downtimeMenit) || 0), 0)
  const selesai = workOrders.filter(isCompletedReport).length

  return {
    total,
    workOrders: workOrders.length,
    downtimeMenit,
    rataRataDowntime: workOrders.length > 0 ? Math.round(downtimeMenit / workOrders.length) : 0,
    selesai,
    persentaseSelesai: workOrders.length > 0 ? Math.round((selesai / workOrders.length) * 100) : 0,
  }
}

export function buildDailySeries(reports: LaporanTeknik[], month: string): MachineHistoryDailyPoint[] {
  const { end } = monthDateRange(month)
  const lastDay = new Date(end.getTime() - 1).getUTCDate()
  const series = Array.from({ length: lastDay }, (_, index) => ({
    day: index + 1,
    label: String(index + 1),
    laporan: 0,
    downtime: 0,
  }))

  for (const report of reports) {
    const reportDate = report.tanggalKejadian?.toDate()
    if (!reportDate) continue
    const dateKey = operationalDateIso(reportDate)
    if (!dateKey.startsWith(month)) continue
    const bucket = series[Number(dateKey.slice(8, 10)) - 1]
    if (!bucket) continue
    bucket.laporan += 1
    bucket.downtime += Number(report.downtimeMenit) || 0
  }

  return series
}

export function buildMonthlySeries(reports: LaporanTeknik[]): MachineHistoryMonthlyPoint[] {
  const byMonth = new Map<string, MachineHistoryMonthlyPoint>()
  for (const report of reports) {
    const reportDate = report.tanggalKejadian?.toDate()
    if (!reportDate) continue
    const month = operationalDateIso(reportDate).slice(0, 7)
    if (!MONTH_PATTERN.test(month)) continue
    const entry = byMonth.get(month) ?? { month, label: monthShortLabel(month), laporan: 0, downtime: 0 }
    entry.laporan += 1
    entry.downtime += Number(report.downtimeMenit) || 0
    byMonth.set(month, entry)
  }

  return [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month))
}

export function buildLineComparison(reports: LaporanTeknik[]): MachineHistoryLinePoint[] {
  const byLine = new Map<string, MachineHistoryLinePoint>()
  for (const report of reports) {
    const line = report.line?.trim() || "Tanpa line"
    const entry = byLine.get(line) ?? { line, laporan: 0, downtime: 0, rataRata: 0, selesai: 0 }
    entry.laporan += 1
    entry.downtime += Number(report.downtimeMenit) || 0
    entry.rataRata = Math.round(entry.downtime / entry.laporan)
    if (isCompletedReport(report)) entry.selesai += 1
    byLine.set(line, entry)
  }

  return [...byLine.values()].sort((a, b) =>
    b.downtime - a.downtime || b.laporan - a.laporan || a.line.localeCompare(b.line)
  )
}
