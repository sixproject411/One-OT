import { onValue, ref, runTransaction, update } from "firebase/database"

import { rtdb } from "@/lib/firebase/rtdb"

export interface CoolerMonitorStatus {
  ledState: "on" | "off" | "blink"
  timestamp: number
  raw?: number
  adc?: number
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

export interface CoolerMonitorControlState {
  state: number
  lastRequestedAt?: number
  lastAckedAt?: number
  pulseMs?: number | null
  timeoutMs?: number | null
  feedbackMode?: number | null
  feedbackThreshold?: number | null
  feedbackActiveLevel?: number | null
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
  onData: (control: CoolerMonitorControlState) => void,
  onError?: (error: Error) => void
) {
  const controlRef = ref(rtdb, getDeviceControlPath(deviceId))
  return onValue(
    controlRef,
    (snapshot) => {
      const value = snapshot.val() as CoolerMonitorControlState | null
      onData(
        value ?? {
          state: 0,
          pulseMs: null,
          timeoutMs: null,
          feedbackMode: null,
          feedbackThreshold: null,
          feedbackActiveLevel: null,
        }
      )
    },
    (error) => {
      onError?.(error)
    }
  )
}

export async function sendCoolerMonitorPowerPulse(deviceId: string) {
  const controlRef = ref(rtdb, getDeviceControlPath(deviceId))
  await update(controlRef, {
    state: 1,
    lastRequestedAt: Date.now(),
  })
}

export async function resetCoolerMonitorControlState(
  deviceId: string,
  lastRequestedAt: number
) {
  const controlRef = ref(rtdb, getDeviceControlPath(deviceId))
  await runTransaction(controlRef, (current) => {
    if (!current || typeof current !== "object") {
      return
    }

    const control = current as CoolerMonitorControlState

    if (control.state !== 1 || control.lastRequestedAt !== lastRequestedAt) {
      return
    }

    return {
      ...control,
      state: 0,
    }
  })
}

export async function setCoolerMonitorPulseMs(deviceId: string, pulseMs: number | null) {
  const controlRef = ref(rtdb, getDeviceControlPath(deviceId))
  await update(controlRef, {
    pulseMs,
    lastRequestedAt: Date.now(),
  })
}

export async function setCoolerMonitorTimeoutMs(deviceId: string, timeoutMs: number | null) {
  const controlRef = ref(rtdb, getDeviceControlPath(deviceId))
  await update(controlRef, {
    timeoutMs,
  })
}

export async function setCoolerMonitorFeedbackSettings(
  deviceId: string,
  feedbackMode: number,
  feedbackThreshold: number,
  feedbackActiveLevel: number
) {
  const controlRef = ref(rtdb, getDeviceControlPath(deviceId))
  await update(controlRef, {
    feedbackMode,
    feedbackThreshold,
    feedbackActiveLevel,
    lastRequestedAt: Date.now(),
  })
}
