import type { PowerReading } from "@/features/power-monitoring/model/types"

const READING_KEYS = [
  "voltage",
  "current",
  "power",
  "energy",
  "frequency",
  "powerFactor",
  "timestamp",
] as const

export function normalizePowerReading(raw: unknown): PowerReading | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null

  const reading: PowerReading = {}
  const source = raw as Record<string, unknown>

  for (const key of READING_KEYS) {
    const value = source[key]
    if (typeof value === "number" && Number.isFinite(value)) reading[key] = value
  }

  return Object.keys(reading).length > 0 ? reading : null
}
