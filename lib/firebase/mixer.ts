import { onValue, ref, set } from "firebase/database"

import { rtdb } from "@/lib/firebase/rtdb"

export interface MixerStatus {
  state: "IDLE" | "FILLING" | "PAUSED" | "COMPLETED" | "FAULT"
  currentVolume: number // Liters
  targetVolume: number // Liters
  flowRate: number // Liters/minute
  valveOpen: boolean
  lastUpdate: number
}

export interface MixerInfo {
  name: string
  location: string
  model: string
}

export interface MixerDeviceSnapshot {
  id: string
  info: MixerInfo | null
  status: MixerStatus | null
}

export interface MixerCommand {
  action: "START" | "STOP" | "RESET"
  targetVolume?: number
  timestamp: number
}

function getDeviceStatusPath(deviceId: string) {
  // Keeping the path generic or specific? The project ID is "mixer-automation" in the DB based on previous context
  // But previously I used "UPAMixerAutomation". Let's stick to "UPAMixerAutomation" as the root for this project type.
  return `/projects/UPAMixerAutomation/devices/${deviceId}/status`
}

function getDeviceInfoPath(deviceId: string) {
  return `/projects/UPAMixerAutomation/devices/${deviceId}/info`
}

function getDeviceCommandPath(deviceId: string) {
  return `/projects/UPAMixerAutomation/devices/${deviceId}/command`
}

export function subscribeMixerStatus(
  deviceId: string,
  onData: (status: MixerStatus | null) => void,
  onError?: (error: Error) => void
) {
  const statusRef = ref(rtdb, getDeviceStatusPath(deviceId))
  return onValue(
    statusRef,
    (snapshot) => {
      onData(snapshot.val() as MixerStatus | null)
    },
    (error) => {
      onError?.(error)
    }
  )
}

export function subscribeMixerDevices(
  onData: (devices: MixerDeviceSnapshot[]) => void,
  onError?: (error: Error) => void
) {
  const devicesRef = ref(rtdb, "/projects/UPAMixerAutomation/devices")
  return onValue(
    devicesRef,
    (snapshot) => {
      const rawData = snapshot.val() as
        | Record<string, { info?: MixerInfo; status?: MixerStatus }>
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

export async function sendMixerCommand(deviceId: string, command: Omit<MixerCommand, "timestamp">) {
  const commandRef = ref(rtdb, getDeviceCommandPath(deviceId))
  await set(commandRef, {
    ...command,
    timestamp: Date.now(),
  })
}
