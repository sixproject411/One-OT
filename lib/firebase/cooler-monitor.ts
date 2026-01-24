import { onValue, ref, serverTimestamp, set } from "firebase/database"

import { rtdb } from "@/lib/firebase/rtdb"

export interface CoolerMonitorStatus {
  ledState: "on" | "off" | "blink"
  timestamp: number
}

export interface CoolerMonitorInfo {
  name: string
  location: string
  firmware: string
}

export interface CoolerMonitorDeviceSnapshot {
  id: string
  info: CoolerMonitorInfo | null
  status: CoolerMonitorStatus | null
}

export interface CoolerMonitorControlCommand {
  action?: string
  requestId?: string
  requestedAt?: number
  processedAt?: number
  status?: string
}

function getDeviceStatusPath(deviceId: string) {
  return `/projects/UPACoolerMonitor/devices/${deviceId}/status`
}

function getDeviceInfoPath(deviceId: string) {
  return `/projects/UPACoolerMonitor/devices/${deviceId}/info`
}

function getDeviceControlPath(deviceId: string) {
  return `/projects/UPACoolerMonitor/devices/${deviceId}/control`
}

export function subscribeCoolerMonitorStatus(
  deviceId: string,
  onData: (status: CoolerMonitorStatus | null) => void,
  onError?: (error: Error) => void
) {
  const statusRef = ref(rtdb, getDeviceStatusPath(deviceId))
  return onValue(
    statusRef,
    (snapshot) => {
      onData(snapshot.val() as CoolerMonitorStatus | null)
    },
    (error) => {
      onError?.(error)
    }
  )
}

export function subscribeCoolerMonitorInfo(
  deviceId: string,
  onData: (info: CoolerMonitorInfo | null) => void,
  onError?: (error: Error) => void
) {
  const infoRef = ref(rtdb, getDeviceInfoPath(deviceId))
  return onValue(
    infoRef,
    (snapshot) => {
      onData(snapshot.val() as CoolerMonitorInfo | null)
    },
    (error) => {
      onError?.(error)
    }
  )
}

export function subscribeCoolerMonitorDevices(
  onData: (devices: CoolerMonitorDeviceSnapshot[]) => void,
  onError?: (error: Error) => void
) {
  const devicesRef = ref(rtdb, "/projects/UPACoolerMonitor/devices")
  return onValue(
    devicesRef,
    (snapshot) => {
      const rawData = snapshot.val() as
        | Record<string, { info?: CoolerMonitorInfo; status?: CoolerMonitorStatus }>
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

export function subscribeCoolerMonitorControl(
  deviceId: string,
  onData: (control: CoolerMonitorControlCommand | null) => void,
  onError?: (error: Error) => void
) {
  const controlRef = ref(rtdb, getDeviceControlPath(deviceId))
  return onValue(
    controlRef,
    (snapshot) => {
      onData(snapshot.val() as CoolerMonitorControlCommand | null)
    },
    (error) => {
      onError?.(error)
    }
  )
}

function createRequestId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export async function sendCoolerMonitorPowerPulse(deviceId: string) {
  const controlRef = ref(rtdb, getDeviceControlPath(deviceId))
  const requestId = createRequestId()

  await set(controlRef, {
    action: "pulse",
    requestId,
    requestedAt: serverTimestamp(),
    status: "pending",
  })

  return requestId
}
