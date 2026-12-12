import type { PowerReading } from "@/features/power-monitoring/model/types"

const READING_KEYS = [
  "voltage",
  "voltageRN",
  "voltageSN",
  "voltageTN",
  "voltageRS",
  "voltageST",
  "voltageTR",
  "voltageLLAvg",
  "current",
  "currentR",
  "currentS",
  "currentT",
  "power",
  "powerR",
  "powerS",
  "powerT",
  "powerAvg",
  "energy",
  "energyLwbp",
  "energyWbp",
  "activeTariffRate",
  "frequency",
  "powerFactor",
  "timestamp",
  "quality",
  "error",
] as const

export function normalizePowerReading(raw: unknown): PowerReading | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null

  const reading: PowerReading = {}
  const source = raw as Record<string, unknown>

  for (const key of READING_KEYS) {
    const value = source[key]
    if ((key === "quality" || key === "error") && typeof value === "string") reading[key] = value
    else if (key === "timestamp") {
      if (typeof value === "number" && Number.isFinite(value) && value >= 946_684_800_000 && value <= 4_102_444_800_000) {
        reading[key] = value
      }
    } else if (key !== "quality" && key !== "error" && typeof value === "number" && Number.isFinite(value)) reading[key] = value
  }

  return Object.keys(reading).length > 0 ? reading : null
}
