import { onValue, ref, set } from "firebase/database"

import type { PowerDevice, PowerDeviceControl, PowerDeviceControlStatus } from "@/features/power-monitoring/model/types"
import { normalizePowerDeviceControl, normalizePowerDeviceControlStatus } from "@/features/power-monitoring/lib/realtime-normalizers"
import { rtdb } from "@/lib/firebase/rtdb"

const DEVICES_PATH = "/projects/power-monitoring/devices"

export async function writePowerDeviceControl(deviceId: string, control: PowerDeviceControl): Promise<void> {
  if (!normalizePowerDeviceControl(control)) throw new Error("Invalid runtime power control")
  await set(ref(rtdb, `${DEVICES_PATH}/${deviceId}/control`), control)
}

export async function requestPowerDeviceReboot(device: PowerDevice): Promise<string> {
  const requestId = crypto.randomUUID()
  const baseControl = device.control
  const meterProfile = baseControl?.meterProfile ?? (device.reported?.meterModel === "PM5330" || device.config?.meterModel === "PM5330" ? "PM5330" : "PM5500")
  const payload: PowerDeviceControl = {
    requestId,
    requestedAt: Date.now(),
    meterProfile,
    modbusSlaveId: baseControl?.modbusSlaveId ?? 1,
    baudRate: baseControl?.baudRate ?? 19200,
    serialConfig: baseControl?.serialConfig ?? "8E1",
    pollIntervalMs: baseControl?.pollIntervalMs ?? 10000,
    rebootRequestId: requestId,
  }
  await writePowerDeviceControl(device.deviceId, payload)
  return requestId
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
