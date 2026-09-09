import { APAR_DUE_SOON_DAYS } from "@/features/apar-management/model/constants"
import type {
  AparAssetStatus,
  AparComplianceStatus,
} from "@/features/apar-management/model/types"

export function deriveComplianceStatus(input: {
  assetStatus: AparAssetStatus
  nextDueAt: Date | null
  now: Date
}): AparComplianceStatus {
  if (input.assetStatus !== "active" || !input.nextDueAt) return "unknown"

  // Compare raw milliseconds first: Math.ceil on a negative fraction
  // yields -0, and -0 < 0 is false, hiding sub-24h overdue as due_soon.
  const diffMs = input.nextDueAt.getTime() - input.now.getTime()
  if (diffMs < 0) return "overdue"
  const days = Math.ceil(diffMs / 86_400_000)
  return days <= APAR_DUE_SOON_DAYS ? "due_soon" : "on_time"
}

export function getNextDueAt(lastInspectionAt: Date | null, intervalDays: number): Date | null {
  if (!lastInspectionAt) return null

  const nextDueAt = new Date(lastInspectionAt)
  nextDueAt.setDate(nextDueAt.getDate() + intervalDays)
  return nextDueAt
}
