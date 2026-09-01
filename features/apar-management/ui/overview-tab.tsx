"use client"

import * as React from "react"

import { subscribeAparAssets } from "@/features/apar-management/data/assets-firestore"
import { subscribeAparEvents } from "@/features/apar-management/data/events-firestore"
import { subscribeAparFindings } from "@/features/apar-management/data/findings-firestore"
import { deriveAparOverview } from "@/features/apar-management/model/overview"
import type { AparAsset, AparEvent, AparFinding } from "@/features/apar-management/model/types"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

function formatDate(value: AparAsset["nextDueAt"] | AparEvent["createdAt"]) {
  return value ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" }).format(value.toDate()) : "-"
}

export function OverviewTab({ projectId }: { projectId: string }) {
  const [assets, setAssets] = React.useState<AparAsset[]>([])
  const [findings, setFindings] = React.useState<AparFinding[]>([])
  const [events, setEvents] = React.useState<AparEvent[]>([])

  React.useEffect(() => {
    const reportError = (error: Error) => console.error("APAR overview subscription error:", error)
    const unsubscribeAssets = subscribeAparAssets(projectId, setAssets, reportError)
    const unsubscribeFindings = subscribeAparFindings(projectId, "all", setFindings, reportError)
    const unsubscribeEvents = subscribeAparEvents(projectId, {}, setEvents, reportError)
    return () => { unsubscribeAssets(); unsubscribeFindings(); unsubscribeEvents() }
  }, [projectId])

  const overview = deriveAparOverview({ assets, findings, events })
  const metrics = [["Total Active", overview.counts.totalActive], ["On Time", overview.counts.onTime], ["Due Soon", overview.counts.dueSoon], ["Overdue", overview.counts.overdue], ["Open Findings", overview.counts.openFindings], ["Current N.OK", overview.counts.currentNotOk]]

  return <div className="space-y-4"><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{metrics.map(([label, value]) => <Card key={label as string}><CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle></CardHeader><CardContent><p className="text-3xl font-bold">{value}</p></CardContent></Card>)}</div><div className="grid gap-4 xl:grid-cols-2"><Card><CardHeader><CardTitle>APAR terlambat</CardTitle></CardHeader><CardContent className="space-y-3">{overview.overdueAssets.length ? overview.overdueAssets.map((asset) => <div key={asset.aparId} className="flex items-center justify-between gap-3 border-b pb-3 last:border-0 last:pb-0"><div><p className="font-mono font-medium">{asset.aparId}</p><p className="text-sm text-muted-foreground">{asset.currentArea} · {asset.currentLocation}</p></div><p className="shrink-0 text-sm text-destructive">{formatDate(asset.nextDueAt)}</p></div>) : <p className="text-sm text-muted-foreground">Tidak ada APAR terlambat.</p>}</CardContent></Card><Card><CardHeader><CardTitle>Temuan N.OK terbaru</CardTitle></CardHeader><CardContent className="space-y-3">{overview.recentNotOkEvents.length ? overview.recentNotOkEvents.map((event, index) => <div key={`${event.aparId}-${event.createdAt?.toMillis() ?? index}`} className="border-b pb-3 last:border-0 last:pb-0"><p className="font-mono font-medium">{event.aparId}</p><p className="text-sm text-muted-foreground">{event.area} · {event.location}</p><p className="text-sm text-destructive">{formatDate(event.createdAt)}</p></div>) : <p className="text-sm text-muted-foreground">Belum ada event N.OK.</p>}</CardContent></Card></div></div>
}
