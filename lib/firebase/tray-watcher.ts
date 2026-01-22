import { onValue, ref } from "firebase/database"

import { rtdb } from "@/lib/firebase/rtdb"

export interface TrayWatcherStatus {
  alarmLevel: number
  sensorPressed: boolean
  wifiRSSI: number
  uptime: number
  timestamp: number
}

export interface TrayWatcherInfo {
  name: string
  location: string
  firmware: string
}

export interface TrayWatcherDeviceSnapshot {
  id: string
  info: TrayWatcherInfo | null
  status: TrayWatcherStatus | null
}

function getDeviceStatusPath(deviceId: string) {
  return `/projects/UPATrayWatcher/devices/${deviceId}/status`
}

function getDeviceInfoPath(deviceId: string) {
  return `/projects/UPATrayWatcher/devices/${deviceId}/info`
}

export function subscribeTrayWatcherStatus(
  deviceId: string,
  onData: (status: TrayWatcherStatus | null) => void,
  onError?: (error: Error) => void
) {
  const statusRef = ref(rtdb, getDeviceStatusPath(deviceId))
  return onValue(
    statusRef,
    (snapshot) => {
      onData(snapshot.val() as TrayWatcherStatus | null)
    },
    (error) => {
      onError?.(error)
    }
  )
}

export function subscribeTrayWatcherInfo(
  deviceId: string,
  onData: (info: TrayWatcherInfo | null) => void,
  onError?: (error: Error) => void
) {
  const infoRef = ref(rtdb, getDeviceInfoPath(deviceId))
  return onValue(
    infoRef,
    (snapshot) => {
      onData(snapshot.val() as TrayWatcherInfo | null)
    },
    (error) => {
      onError?.(error)
    }
  )
}

export function subscribeTrayWatcherDevices(
  onData: (devices: TrayWatcherDeviceSnapshot[]) => void,
  onError?: (error: Error) => void
) {
  const devicesRef = ref(rtdb, "/projects/UPATrayWatcher/devices")
  return onValue(
    devicesRef,
    (snapshot) => {
      const rawData = snapshot.val() as
        | Record<string, { info?: TrayWatcherInfo; status?: TrayWatcherStatus }>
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
