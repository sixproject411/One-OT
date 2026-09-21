import type { PowerDeviceControlStatus } from "@/features/power-monitoring/model/types"

export function getControlStatusForRequest(status: PowerDeviceControlStatus | null, requestId: string | null): PowerDeviceControlStatus | null {
  return status?.requestId === requestId ? status : null
}
