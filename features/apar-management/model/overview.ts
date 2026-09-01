import type { AparAsset, AparEvent, AparFinding } from "@/features/apar-management/model/types"

export function deriveAparOverview(input: {
  assets: AparAsset[]
  findings: AparFinding[]
  events: AparEvent[]
}) {
  const activeAssets = input.assets.filter((asset) => asset.assetStatus === "active")

  return {
    counts: {
      totalActive: activeAssets.length,
      onTime: activeAssets.filter((asset) => asset.complianceStatus === "on_time").length,
      dueSoon: activeAssets.filter((asset) => asset.complianceStatus === "due_soon").length,
      overdue: activeAssets.filter((asset) => asset.complianceStatus === "overdue").length,
      openFindings: input.findings.filter((finding) => finding.status === "open").length,
      currentNotOk: activeAssets.filter((asset) => asset.lastResult === "N.OK").length,
    },
    overdueAssets: activeAssets
      .filter((asset) => asset.complianceStatus === "overdue")
      .sort((left, right) => (left.nextDueAt?.toMillis() ?? Infinity) - (right.nextDueAt?.toMillis() ?? Infinity)),
    recentNotOkEvents: input.events.filter((event) => event.result === "N.OK").slice(0, 8),
  }
}
