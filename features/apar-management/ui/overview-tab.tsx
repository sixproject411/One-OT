"use client"

import * as React from "react"
import { Download } from "lucide-react"
import { toast } from "sonner"

import { fetchAllAparAssets } from "@/features/apar-management/data/assets-firestore"
import { fetchAllAparEvents } from "@/features/apar-management/data/events-firestore"
import { fetchAllAparFindings } from "@/features/apar-management/data/findings-firestore"
import { downloadAparMonthlyRecap } from "@/features/apar-management/data/rekap-excel"
import { useAparAreaConfigs } from "@/features/apar-management/hooks/use-apar-area-configs"
import { deriveAparOverview, getAparAsyncState } from "@/features/apar-management/model/overview"
import type { AparAsset, AparEvent, AparFinding } from "@/features/apar-management/model/types"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { AparMonthPicker } from "@/features/apar-management/ui/apar-month-picker"
import { useRole } from "@/lib/hooks/use-role"
import { AdminButton } from "@/features/apar-management/ui/admin-button"

function formatDate(value: AparAsset["nextDueAt"] | AparEvent["createdAt"]) {
  return value ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" }).format(value.toDate()) : "-"
}

function OverviewSkeleton() {
  return <div className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 6 }, (_, index) => <Card key={index}><CardHeader className="pb-2"><Skeleton className="h-4 w-24 motion-reduce:animate-none" /></CardHeader><CardContent><Skeleton className="h-9 w-12 motion-reduce:animate-none" /></CardContent></Card>)}
    </div>
    <div className="grid gap-4 xl:grid-cols-2">
      {Array.from({ length: 2 }, (_, index) => <Card key={index}><CardHeader><Skeleton className="h-6 w-40 motion-reduce:animate-none" /></CardHeader><CardContent className="space-y-3">{Array.from({ length: 3 }, (_, rowIndex) => <div key={rowIndex} className="border-b pb-3 last:border-0"><Skeleton className="h-4 w-20 motion-reduce:animate-none" /><Skeleton className="mt-2 h-4 w-48 motion-reduce:animate-none" /><Skeleton className="mt-2 h-4 w-24 motion-reduce:animate-none" /></div>)}</CardContent></Card>)}
    </div>
  </div>
}

function currentMonthKey(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
}

export function OverviewTab({ projectId }: { projectId: string }) {
  const { isAdmin } = useRole()
  const { activeAreas } = useAparAreaConfigs(projectId)
  const [assets, setAssets] = React.useState<AparAsset[]>([])
  const [findings, setFindings] = React.useState<AparFinding[]>([])
  const [events, setEvents] = React.useState<AparEvent[]>([])
  const [completed, setCompleted] = React.useState({ assets: false, findings: false, events: false })
  const [error, setError] = React.useState<string | null>(null)
  const [retry, setRetry] = React.useState(0)
  const [monthKey, setMonthKey] = React.useState(currentMonthKey)
  const [downloading, setDownloading] = React.useState(false)

  React.useEffect(() => {
    // Overview needs full collections for correct KPIs, so it fetches once
    // instead of a capped realtime subscription. Lists refresh via retry.
    let cancelled = false
    setAssets([])
    setFindings([])
    setEvents([])
    setCompleted({ assets: false, findings: false, events: false })
    setError(null)
    const fail = (fetchError: unknown) => {
      if (cancelled) return
      console.error("APAR overview fetch error:", fetchError)
      setError("Ringkasan APAR tidak dapat dimuat. Periksa koneksi lalu coba lagi.")
    }
    fetchAllAparAssets(projectId).then((nextAssets) => {
      if (cancelled) return
      setAssets(nextAssets)
      setCompleted((current) => ({ ...current, assets: true }))
    }).catch(fail)
    fetchAllAparFindings(projectId).then((nextFindings) => {
      if (cancelled) return
      setFindings(nextFindings)
      setCompleted((current) => ({ ...current, findings: true }))
    }).catch(fail)
    fetchAllAparEvents(projectId).then((nextEvents) => {
      if (cancelled) return
      setEvents(nextEvents)
      setCompleted((current) => ({ ...current, events: true }))
    }).catch(fail)
    return () => { cancelled = true }
  }, [projectId, retry])

  const state = getAparAsyncState(!completed.assets || !completed.findings || !completed.events, error)
  if (state === "loading") return <OverviewSkeleton />
  if (state === "error") return <Card><CardContent className="py-10 text-center"><p className="text-sm text-destructive">{error}</p><Button className="mt-4 min-h-11" onClick={() => setRetry((value) => value + 1)}>Coba lagi</Button></CardContent></Card>

  const overview = deriveAparOverview({ assets, findings, events })
  const metrics = [["Total Active", overview.counts.totalActive], ["On Time", overview.counts.onTime], ["Due Soon", overview.counts.dueSoon], ["Overdue", overview.counts.overdue], ["Open Findings", overview.counts.openFindings], ["Current N.OK", overview.counts.currentNotOk]]
  async function handleDownload() {
    if (assets.length === 0) return toast.error("Tidak ada data APAR untuk direkap")
    if (activeAreas.length === 0) return toast.error("Belum ada area aktif untuk direkap")
    setDownloading(true)
    try {
      await downloadAparMonthlyRecap(assets, events, monthKey, activeAreas)
      toast.success("Rekap APAR berhasil diunduh")
    } catch (downloadError) {
      console.error("APAR recap download error:", downloadError)
      toast.error("Gagal membuat rekap APAR")
    } finally {
      setDownloading(false)
    }
  }

  return <div className="space-y-4"><Card><CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between"><div><CardTitle>Download rekap pemeriksaan</CardTitle><p className="mt-1 text-sm text-muted-foreground">Satu sheet untuk setiap area APAR. Kolom inspeksi memakai pemeriksaan terakhir pada bulan dipilih.</p></div><div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row"><AparMonthPicker ariaLabel="Bulan rekap pemeriksaan" value={monthKey} onChange={setMonthKey} /><AdminButton isAdmin={isAdmin} className="min-h-11" onClick={() => void handleDownload()} disabled={downloading || !monthKey}><Download className="mr-2 h-4 w-4" />{downloading ? "Membuat..." : "Download rekap"}</AdminButton></div></CardHeader></Card><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{metrics.map(([label, value]) => <Card key={label as string}><CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle></CardHeader><CardContent><p className="text-3xl font-bold">{value}</p></CardContent></Card>)}</div><div className="grid gap-4 xl:grid-cols-2"><Card><CardHeader><CardTitle>APAR terlambat</CardTitle></CardHeader><CardContent className="space-y-3">{overview.overdueAssets.length ? overview.overdueAssets.map((asset) => <div key={asset.serialNumber} className="flex items-center justify-between gap-3 border-b pb-3 last:border-0 last:pb-0"><div className="min-w-0"><p className="font-mono font-medium break-words">{asset.serialNumber}</p><p className="text-sm text-muted-foreground break-words">{asset.locationId} · {asset.currentArea} · {asset.currentLocation}</p></div><p className="shrink-0 text-sm text-destructive">{formatDate(asset.nextDueAt)}</p></div>) : <p className="text-sm text-muted-foreground">Tidak ada APAR terlambat.</p>}</CardContent></Card><Card><CardHeader><CardTitle>Temuan N.OK terbaru</CardTitle></CardHeader><CardContent className="space-y-3">{overview.recentNotOkEvents.length ? overview.recentNotOkEvents.map((event, index) => <div key={`${event.serialNumber}-${event.createdAt?.toMillis() ?? index}`} className="min-w-0 border-b pb-3 last:border-0 last:pb-0"><p className="font-mono font-medium break-words">{event.serialNumber}</p><p className="text-sm text-muted-foreground break-words">{event.locationId} · {event.area} · {event.location}</p><p className="text-sm text-destructive">{formatDate(event.createdAt)}</p></div>) : <p className="text-sm text-muted-foreground">Belum ada event N.OK.</p>}</CardContent></Card></div></div>
}
