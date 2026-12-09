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

export type DeviceHistorySeries = {
  deviceId: string
  name: string
  readings: PowerHistoryReading[]
}

export type ConsumptionByDevicePoint = {
  deviceId: string
  name: string
  energyKwh: number
}

export type HistoryChartMetric =
  | "activePowerKw"
  | "energyKwhDelivered"
  | "energyLwbpKwh"
  | "energyWbpKwh"

export type HistoryChartPoint = {
  timestamp: number
  value: number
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
        powerKw: power,
      }]
    })
    .sort((left, right) => right.powerKw - left.powerKw)
}

export function buildConsumptionByDeviceData(series: DeviceHistorySeries[]): ConsumptionByDevicePoint[] {
  return series
    .flatMap(({ deviceId, name, readings }) => {
      const sorted = [...readings].sort((left, right) => left.timestamp.toMillis() - right.timestamp.toMillis())
      if (sorted.length < 2) return []

      const energyKwh = sumCumulativeEnergyConsumption(sorted)
      if (energyKwh <= 0) return []

      return [{ deviceId, name, energyKwh }]
    })
    .sort((left, right) => right.energyKwh - left.energyKwh || left.name.localeCompare(right.name))
}

export function sumCumulativeEnergyConsumption(readings: PowerHistoryReading[]): number {
  const sorted = [...readings].sort((left, right) => left.timestamp.toMillis() - right.timestamp.toMillis())
  let total = 0
  let previous: number | null = null

  for (const reading of sorted) {
    const current = reading.energyKwhDelivered
    if (previous !== null && current > previous) total += current - previous
    previous = current
  }

  return Math.max(0, total)
}

export function buildHistoryChartData(
  readings: PowerHistoryReading[],
  metric: HistoryChartMetric,
): HistoryChartPoint[] {
  return [...readings]
    .sort((left, right) => left.timestamp.toMillis() - right.timestamp.toMillis())
    .flatMap((reading) => {
      const value = reading[metric]
      return typeof value === "number" && Number.isFinite(value)
        ? [{ timestamp: reading.timestamp.toMillis(), value }]
        : []
    })
}
