import type { AparAsset, AparEvent, AparFinding } from "@/features/apar-management/model/types"
import { deriveComplianceStatus } from "@/features/apar-management/model/derived-status"

export function getAparAsyncState(isLoading: boolean, error: string | null) {
  if (error) return "error"
  if (isLoading) return "loading"
  return "loaded"
}

export function deriveAparOverview(input: {
  assets: AparAsset[]
  findings: AparFinding[]
  events: AparEvent[]
  now?: Date
}) {
  const now = input.now ?? new Date()
  const activeAssets = input.assets
    .filter((asset) => asset.assetStatus === "active")
    .map((asset) => ({
      asset,
      complianceStatus: deriveComplianceStatus({
        assetStatus: asset.assetStatus,
        nextDueAt: asset.nextDueAt?.toDate() ?? null,
        now,
      }),
    }))

  return {
    counts: {
      totalActive: activeAssets.length,
      onTime: activeAssets.filter((value) => value.complianceStatus === "on_time").length,
      dueSoon: activeAssets.filter((value) => value.complianceStatus === "due_soon").length,
      overdue: activeAssets.filter((value) => value.complianceStatus === "overdue").length,
      openFindings: input.findings.filter((finding) => finding.status === "open").length,
      currentNotOk: activeAssets.filter((value) => value.asset.lastResult === "N.OK").length,
    },
    overdueAssets: activeAssets
      .filter((value) => value.complianceStatus === "overdue")
      .map((value) => value.asset)
      .sort((left, right) => (left.nextDueAt?.toMillis() ?? Infinity) - (right.nextDueAt?.toMillis() ?? Infinity)),
    recentNotOkEvents: input.events
      .filter((event) => event.result === "N.OK")
      .sort((left, right) => (right.createdAt?.toMillis() ?? 0) - (left.createdAt?.toMillis() ?? 0))
      .slice(0, 8),
  }
}
