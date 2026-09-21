import { onValue, ref, remove } from "firebase/database"

import { normalizePowerReading } from "@/features/power-monitoring/lib/reading-normalizer"
import { normalizePowerDeviceControl, normalizePowerDeviceControlStatus, normalizeReported } from "@/features/power-monitoring/lib/realtime-normalizers"
import type { PowerRealtimeDevice } from "@/features/power-monitoring/model/types"
import { rtdb } from "@/lib/firebase/rtdb"

const DEVICES_PATH = "/projects/power-monitoring/devices"

export { normalizePowerDeviceControl, normalizePowerDeviceControlStatus, normalizeReported }

export function normalizeRealtimeDevices(raw: unknown): PowerRealtimeDevice[] {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return []

  return Object.entries(raw as Record<string, unknown>)
    .map(([deviceId, device]) => {
      const source = device && typeof device === "object" ? (device as Record<string, unknown>) : {}
      return {
        deviceId,
        latest: normalizePowerReading(source.latest),
        reported: normalizeReported(source.reported),
        control: normalizePowerDeviceControl(source.control),
        controlStatus: normalizePowerDeviceControlStatus(source.controlStatus),
      }
    })
    .sort((left, right) => left.deviceId.localeCompare(right.deviceId))
}

export function subscribePowerDevices(
  onData: (devices: PowerRealtimeDevice[]) => void,
  onError?: (error: Error) => void
) {
  return onValue(
    ref(rtdb, DEVICES_PATH),
    (snapshot) => onData(normalizeRealtimeDevices(snapshot.val())),
    (error) => onError?.(error)
  )
}

export async function removePowerDeviceRealtimeNode(deviceId: string): Promise<void> {
  await remove(ref(rtdb, `${DEVICES_PATH}/${deviceId}`))
}
