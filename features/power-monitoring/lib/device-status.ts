import { ONLINE_THRESHOLD_MS } from "@/features/power-monitoring/model/constants"
import type { PowerDeviceStatus } from "@/features/power-monitoring/model/types"

<<<<<<< HEAD
const MAX_FUTURE_SKEW_MS = 5 * 60 * 1000

export function getPowerDeviceStatus(lastSeenAt: number | null | undefined, now: number = Date.now()): PowerDeviceStatus {
  if (!lastSeenAt || !Number.isFinite(lastSeenAt)) return "unknown"
  if (lastSeenAt - now > MAX_FUTURE_SKEW_MS) return "unknown"
=======
export function getPowerDeviceStatus(lastSeenAt: number | null | undefined, now: number = Date.now()): PowerDeviceStatus {
  if (!lastSeenAt || !Number.isFinite(lastSeenAt)) return "unknown"
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
  return now - lastSeenAt <= ONLINE_THRESHOLD_MS ? "online" : "offline"
}
