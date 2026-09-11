import { getPowerDeviceStatus } from "@/features/power-monitoring/lib/device-status"
import type { PowerDevice, PowerDeviceConfig, PowerRealtimeDevice } from "@/features/power-monitoring/model/types"

export function mergePowerDevices(
  realtimeDevices: PowerRealtimeDevice[],
  configs: PowerDeviceConfig[],
  now: number = Date.now()
): PowerDevice[] {
  const realtimeById = new Map(realtimeDevices.map((device) => [device.deviceId, device]))
  const configById = new Map(configs.map((config) => [config.deviceId, config]))
  const deviceIds = new Set([...realtimeById.keys(), ...configById.keys()])

  return Array.from(deviceIds)
    .map((deviceId) => {
      const realtime = realtimeById.get(deviceId) ?? { deviceId, latest: null, reported: null }
      return {
        ...realtime,
        config: configById.get(deviceId) ?? null,
        status: getPowerDeviceStatus(realtime.latest?.timestamp, now),
      }
    })
    .sort((left, right) => left.deviceId.localeCompare(right.deviceId))
}
