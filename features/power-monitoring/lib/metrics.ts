import type { PowerDevice } from "@/features/power-monitoring/model/types"

export function averagePowerFactor(devices: PowerDevice[]): number | null {
  const values = devices
    .map((device) => device.latest?.powerFactor)
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value))

  if (values.length === 0) return null
  return values.reduce((total, value) => total + value, 0) / values.length
}
