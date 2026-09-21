import { onValue, ref, set } from "firebase/database"

import type { PowerDeviceControl, PowerDeviceControlStatus } from "@/features/power-monitoring/model/types"
import { normalizePowerDeviceControl, normalizePowerDeviceControlStatus } from "@/features/power-monitoring/lib/realtime-normalizers"
import { rtdb } from "@/lib/firebase/rtdb"

const DEVICES_PATH = "/projects/power-monitoring/devices"

export async function writePowerDeviceControl(deviceId: string, control: PowerDeviceControl): Promise<void> {
  if (!normalizePowerDeviceControl(control)) throw new Error("Invalid runtime power control")
  await set(ref(rtdb, `${DEVICES_PATH}/${deviceId}/control`), control)
}

export function subscribePowerDeviceControlStatus(
  deviceId: string,
  onData: (status: PowerDeviceControlStatus | null) => void,
  onError?: (error: Error) => void
) {
  return onValue(
    ref(rtdb, `${DEVICES_PATH}/${deviceId}/controlStatus`),
    (snapshot) => onData(normalizePowerDeviceControlStatus(snapshot.val())),
    (error) => onError?.(error)
  )
}
