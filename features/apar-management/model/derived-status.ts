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

  const days = Math.ceil((input.nextDueAt.getTime() - input.now.getTime()) / 86_400_000)
  if (days < 0) return "overdue"
  return days <= APAR_DUE_SOON_DAYS ? "due_soon" : "on_time"
}

export function getNextDueAt(lastInspectionAt: Date | null, intervalDays: number): Date | null {
  if (!lastInspectionAt) return null

  const nextDueAt = new Date(lastInspectionAt)
  nextDueAt.setDate(nextDueAt.getDate() + intervalDays)
  return nextDueAt
}
