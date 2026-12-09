import { Timestamp } from "firebase/firestore"

import type { PowerDailyHistoryReading, PowerHistoryInput, PowerHistoryRange, PowerHistoryReading } from "@/features/power-monitoring/model/history-types"

const REQUIRED_FIELDS = [
  "energyKwhDelivered",
  "activePowerKw",
  "voltageAvg",
  "currentAvg",
  "powerFactor",
  "frequencyHz",
] as const

const OPTIONAL_FIELDS = [
  "energyLwbpKwh",
  "energyWbpKwh",
  "voltageThd",
  "currentThd",
  "voltageUnbalance",
  "currentUnbalance",
] as const

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value)
}

function toTimestamp(value: unknown): Timestamp | null {
  if (value instanceof Timestamp) return value
  return isFiniteNumber(value) ? Timestamp.fromMillis(value) : null
}

function isFactoryDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split("-").map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

export function getHistoryIntervalKey(date: Date): string {
  const iso = date.toISOString()
  return `${iso.slice(0, 10).replaceAll("-", "")}-${iso.slice(11, 16).replace(":", "")}`
}

export function normalizePowerHistory(raw: unknown): Omit<PowerHistoryReading, "id"> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null
  const source = raw as Record<string, unknown>
  const timestamp = toTimestamp(source.timestamp)
  if (!timestamp || REQUIRED_FIELDS.some((field) => !isFiniteNumber(source[field]))) return null

  const reading: Omit<PowerHistoryReading, "id"> = {
    timestamp,
    energyKwhDelivered: source.energyKwhDelivered as number,
    activePowerKw: source.activePowerKw as number,
    voltageAvg: source.voltageAvg as number,
    currentAvg: source.currentAvg as number,
    powerFactor: source.powerFactor as number,
    frequencyHz: source.frequencyHz as number,
  }

  for (const field of OPTIONAL_FIELDS) {
    if (isFiniteNumber(source[field])) reading[field] = source[field]
  }

  return reading
}

export function getUtcDayRange(date: Date): PowerHistoryRange {
  const from = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
  const to = new Date(from)
  to.setUTCDate(to.getUTCDate() + 1)
  return { from, to }
}

function getFactoryDateParts(date: Date): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date)
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return { year: Number(values.year), month: Number(values.month), day: Number(values.day) }
}

const FACTORY_OFFSET_MS = 7 * 60 * 60 * 1000

export function getFactoryDayRange(date: Date): PowerHistoryRange {
  const { year, month, day } = getFactoryDateParts(date)
  const from = new Date(Date.UTC(year, month - 1, day) - FACTORY_OFFSET_MS)
  return { from, to: new Date(from.getTime() + 24 * 60 * 60 * 1000) }
}

export function getFactoryMonthRange(date: Date): PowerHistoryRange {
  const { year, month } = getFactoryDateParts(date)
  const from = new Date(Date.UTC(year, month - 1, 1) - FACTORY_OFFSET_MS)
  return { from, to: new Date(Date.UTC(year, month, 1) - FACTORY_OFFSET_MS) }
}

export function getFactoryDateKey(date: Date): string {
  const { year, month, day } = getFactoryDateParts(date)
  return `${year.toString().padStart(4, "0")}-${month.toString().padStart(2, "0")}-${day.toString().padStart(2, "0")}`
}

export function filterHistoryToRange(readings: PowerHistoryReading[], range: PowerHistoryRange): PowerHistoryReading[] {
  return readings.filter((reading) => {
    const timestamp = reading.timestamp.toMillis()
    return timestamp >= range.from.getTime() && timestamp < range.to.getTime()
  })
}

export function getHistoryKpiValue(loading: boolean, error: Error | null, value: string): string {
  if (loading) return "-"
  if (error) return "Tidak tersedia"
  return value
}

export function mapPowerHistoryDocument(id: string, raw: unknown): PowerHistoryReading | null {
  const reading = normalizePowerHistory(raw)
  return reading ? { id, ...reading } : null
}

export function normalizePowerDailyHistory(raw: unknown): Omit<PowerDailyHistoryReading, "id"> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null
  const source = raw as Record<string, unknown>
  if (!isFactoryDate(source.factoryDate)) return null
  const reading = normalizePowerHistory(raw)
  return reading ? { ...reading, factoryDate: source.factoryDate } : null
}

export function mapPowerDailyHistoryDocument(id: string, raw: unknown): PowerDailyHistoryReading | null {
  const reading = normalizePowerDailyHistory(raw)
  return reading ? { id, ...reading } : null
}

export function selectNewestValidDailyBaseline(readings: PowerDailyHistoryReading[]): PowerDailyHistoryReading | null {
  return [...readings].sort(
    (left, right) => right.factoryDate.localeCompare(left.factoryDate) || right.timestamp.toMillis() - left.timestamp.toMillis(),
  )[0] ?? null
}

export function filterDailyHistoryToRange(readings: PowerDailyHistoryReading[], range: PowerHistoryRange): PowerDailyHistoryReading[] {
  if (!Number.isFinite(range.from.getTime()) || !Number.isFinite(range.to.getTime()) || range.from >= range.to) return []
  const fromFactoryDate = getFactoryDateKey(range.from)
  const toFactoryDate = getFactoryDateKey(range.to)
  return readings
    .filter((reading) => reading.factoryDate >= fromFactoryDate && reading.factoryDate < toFactoryDate)
    .sort((left, right) => left.factoryDate.localeCompare(right.factoryDate) || left.timestamp.toMillis() - right.timestamp.toMillis())
}

export function mergeDailyHistoryWithBaseline(
  baseline: PowerDailyHistoryReading[],
  readings: PowerDailyHistoryReading[],
): PowerDailyHistoryReading[] {
  return [...baseline, ...readings].sort(
    (left, right) => left.factoryDate.localeCompare(right.factoryDate) || left.timestamp.toMillis() - right.timestamp.toMillis(),
  )
}

export function toPowerHistoryInput(reading: Omit<PowerHistoryReading, "id">): PowerHistoryInput {
  return reading
}
