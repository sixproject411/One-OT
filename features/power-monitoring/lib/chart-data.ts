import type { PowerHistoryReading } from "@/features/power-monitoring/model/history-types"
import type { PowerDevice } from "@/features/power-monitoring/model/types"

export type PowerTrendPoint = {
  timestamp: number
  powerKw: number
}

export type DevicePowerPoint = {
  deviceId: string
  name: string
  powerKw: number
}

export function buildPowerTrendData(readings: PowerHistoryReading[]): PowerTrendPoint[] {
  const totals = new Map<number, number>()

  for (const reading of readings) {
    const timestamp = reading.timestamp.toMillis()
    totals.set(timestamp, (totals.get(timestamp) ?? 0) + reading.activePowerKw)
  }

  return [...totals.entries()]
    .sort(([left], [right]) => left - right)
    .map(([timestamp, powerKw]) => ({ timestamp, powerKw }))
}

export function buildDevicePowerChartData(devices: PowerDevice[]): DevicePowerPoint[] {
  return devices
    .filter((device) => device.status === "online" && device.config?.enabled !== false)
    .flatMap((device) => {
      const power = device.latest?.power
      if (typeof power !== "number" || !Number.isFinite(power)) return []

      return [{
        deviceId: device.deviceId,
        name: device.config?.displayName || device.deviceId,
        powerKw: power / 1000,
      }]
    })
    .sort((left, right) => right.powerKw - left.powerKw)
}
