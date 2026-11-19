import type { PowerReading } from "@/features/power-monitoring/model/types"

const READING_KEYS = [
  "voltage",
  "current",
  "power",
  "energy",
  "frequency",
  "powerFactor",
  "timestamp",
<<<<<<< HEAD
  "quality",
  "error",
=======
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
] as const

export function normalizePowerReading(raw: unknown): PowerReading | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null

  const reading: PowerReading = {}
  const source = raw as Record<string, unknown>

  for (const key of READING_KEYS) {
    const value = source[key]
<<<<<<< HEAD
    if ((key === "quality" || key === "error") && typeof value === "string") reading[key] = value
    else if (key !== "quality" && key !== "error" && typeof value === "number" && Number.isFinite(value)) reading[key] = value
=======
    if (typeof value === "number" && Number.isFinite(value)) reading[key] = value
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
  }

  return Object.keys(reading).length > 0 ? reading : null
}
