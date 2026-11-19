import { onValue, ref, remove } from "firebase/database"

import { normalizePowerReading } from "@/features/power-monitoring/lib/reading-normalizer"
<<<<<<< HEAD
import { normalizePowerDeviceControl, normalizePowerDeviceControlStatus, normalizeReported } from "@/features/power-monitoring/lib/realtime-normalizers"
import type { PowerRealtimeDevice } from "@/features/power-monitoring/model/types"
=======
import { POWER_CAPABILITIES, POWER_METER_FAMILIES } from "@/features/power-monitoring/model/constants"
import type { PowerCapability, PowerDeviceReported, PowerRealtimeDevice } from "@/features/power-monitoring/model/types"
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
import { rtdb } from "@/lib/firebase/rtdb"

const DEVICES_PATH = "/projects/power-monitoring/devices"

<<<<<<< HEAD
export { normalizePowerDeviceControl, normalizePowerDeviceControlStatus, normalizeReported }

export function normalizeRealtimeDevices(raw: unknown): PowerRealtimeDevice[] {
=======
function normalizeReported(raw: unknown): PowerDeviceReported | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null

  const source = raw as Record<string, unknown>
  const meterFamily = POWER_METER_FAMILIES.find((family) => family === source.meterFamily)
  const capabilities = Array.isArray(source.capabilities)
    ? source.capabilities.filter((capability): capability is PowerCapability =>
        POWER_CAPABILITIES.some((knownCapability) => knownCapability === capability)
      )
    : []
  const firmware = typeof source.firmware === "string" ? source.firmware : undefined

  if (!meterFamily && !firmware && capabilities.length === 0) return null
  return { meterFamily, firmware, capabilities }
}

function normalizeRealtimeDevices(raw: unknown): PowerRealtimeDevice[] {
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return []

  return Object.entries(raw as Record<string, unknown>)
    .map(([deviceId, device]) => {
      const source = device && typeof device === "object" ? (device as Record<string, unknown>) : {}
      return {
        deviceId,
        latest: normalizePowerReading(source.latest),
        reported: normalizeReported(source.reported),
<<<<<<< HEAD
        control: normalizePowerDeviceControl(source.control),
        controlStatus: normalizePowerDeviceControlStatus(source.controlStatus),
=======
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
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
