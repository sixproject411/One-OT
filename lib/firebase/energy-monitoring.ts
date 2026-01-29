import { onValue, ref } from "firebase/database"

import { rtdb } from "@/lib/firebase/rtdb"

export interface EnergyMonitoringStatus {
  voltage: number
  current: number
  power: number
  energy: number
  frequency: number
  powerFactor: number
  cost: number
  timestamp: number
}

export interface EnergyMonitoringInfo {
  name: string
  location: string
  firmware?: string
  model?: string
}

export interface EnergyMonitoringDeviceSnapshot {
  id: string
  info: EnergyMonitoringInfo | null
  status: EnergyMonitoringStatus | null
}

function getDeviceStatusPath(deviceId: string) {
  return `/projects/UPAEnergyMonitoring/devices/${deviceId}/status`
}

function getDeviceInfoPath(deviceId: string) {
  return `/projects/UPAEnergyMonitoring/devices/${deviceId}/info`
}

export function subscribeEnergyMonitoringStatus(
  deviceId: string,
  onData: (status: EnergyMonitoringStatus | null) => void,
  onError?: (error: Error) => void
) {
  const statusRef = ref(rtdb, getDeviceStatusPath(deviceId))
  return onValue(
    statusRef,
    (snapshot) => {
      onData(snapshot.val() as EnergyMonitoringStatus | null)
    },
    (error) => {
      onError?.(error)
    }
  )
}

export function subscribeEnergyMonitoringInfo(
  deviceId: string,
  onData: (info: EnergyMonitoringInfo | null) => void,
  onError?: (error: Error) => void
) {
  const infoRef = ref(rtdb, getDeviceInfoPath(deviceId))
  return onValue(
    infoRef,
    (snapshot) => {
      onData(snapshot.val() as EnergyMonitoringInfo | null)
    },
    (error) => {
      onError?.(error)
    }
  )
}

export function subscribeEnergyMonitoringDevices(
  onData: (devices: EnergyMonitoringDeviceSnapshot[]) => void,
  onError?: (error: Error) => void
) {
  const devicesRef = ref(rtdb, "/projects/UPAEnergyMonitoring/devices")
  return onValue(
    devicesRef,
    (snapshot) => {
      const rawData = snapshot.val() as
        | Record<string, { info?: EnergyMonitoringInfo; status?: EnergyMonitoringStatus }>
        | null

      if (!rawData) {
        onData([])
        return
      }

      const devices = Object.entries(rawData)
        .map(([id, data]) => ({
          id,
          info: data.info ?? null,
          status: data.status ?? null,
        }))
        .sort((a, b) => a.id.localeCompare(b.id))

      onData(devices)
    },
    (error) => {
      onError?.(error)
    }
  )
}
