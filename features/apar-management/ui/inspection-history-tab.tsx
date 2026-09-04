"use client"

import * as React from "react"

import { subscribeAparEvents } from "@/features/apar-management/data/events-firestore"
import { APAR_AREAS, APAR_EVENT_TYPES, APAR_RESULTS } from "@/features/apar-management/model/constants"
import { getAparAsyncState } from "@/features/apar-management/model/overview"
import type { AparEvent } from "@/features/apar-management/model/types"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"

const all = "all"

function formatWeights(event: AparEvent): string | null {
  if (event.type !== "inspection") return null
  const parts: string[] = []
  if (event.emptyWeightKg != null) parts.push(`Kosong ${event.emptyWeightKg.toFixed(2)} kg`)
  if (event.netWeightKg != null) parts.push(`Netto ${event.netWeightKg.toFixed(2)} kg`)
  if (event.grossWeightKg != null) parts.push(`Brutto ${event.grossWeightKg.toFixed(2)} kg`)
  if (event.pressurePsi != null) parts.push(`${event.pressurePsi} PSI`)
  return parts.length ? parts.join(" · ") : null
}

function formatEvent(event: AparEvent) {
  const weights = formatWeights(event)
  const details = [weights, event.description, event.temporaryAction, event.relocation ? `Dari ${event.relocation.previousArea} · ${event.relocation.previousLocation}: ${event.relocation.reason}` : "", event.correctiveAction, event.closureNotes].filter(Boolean)
  return details.join(" · ") || "Tidak ada detail tambahan"
}

function HistorySkeleton() {
  return <div className="space-y-3">{Array.from({ length: 3 }, (_, index) => <article key={index} className="rounded-lg border p-4"><div className="flex justify-between gap-2"><Skeleton className="h-5 w-24 motion-reduce:animate-none" /><Skeleton className="h-4 w-32 motion-reduce:animate-none" /></div><Skeleton className="mt-3 h-4 w-28 motion-reduce:animate-none" /><Skeleton className="mt-3 h-4 w-full motion-reduce:animate-none" /></article>)}</div>
}

export function InspectionHistoryTab({ projectId }: { projectId: string }) {
  const [events, setEvents] = React.useState<AparEvent[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [retry, setRetry] = React.useState(0)
  const [dateFrom, setDateFrom] = React.useState("")
  const [dateTo, setDateTo] = React.useState("")
  const [aparId, setAparId] = React.useState("")
  const [area, setArea] = React.useState(all)
  const [result, setResult] = React.useState(all)
  const [type, setType] = React.useState(all)

  React.useEffect(() => {
    setLoading(true)
    setError(null)
    return subscribeAparEvents(projectId, {}, (nextEvents) => {
      setEvents(nextEvents)
      setLoading(false)
    }, (nextError) => {
      console.error("APAR history subscription error:", nextError)
      setError("Riwayat aktivitas tidak dapat dimuat. Periksa koneksi lalu coba lagi.")
      setLoading(false)
    })
  }, [projectId, retry])

  const filtered = events.filter((event) => {
    const eventDate = event.createdAt?.toDate()
    return (!dateFrom || (eventDate && eventDate >= new Date(`${dateFrom}T00:00:00`))) && (!dateTo || (eventDate && eventDate <= new Date(`${dateTo}T23:59:59.999`))) && (!aparId || event.aparId.toLowerCase().includes(aparId.toLowerCase())) && (area === all || event.area === area) && (result === all || event.result === result) && (type === all || event.type === type)
  })
  const hasFilters = Boolean(dateFrom || dateTo || aparId || area !== all || result !== all || type !== all)
  const state = getAparAsyncState(loading, error)
  const resetFilters = () => {
    setDateFrom("")
    setDateTo("")
    setAparId("")
    setArea(all)
    setResult(all)
    setType(all)
  }

  return <Card><CardHeader><CardTitle>Riwayat aktivitas</CardTitle></CardHeader><CardContent className="space-y-4"><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3"><Input type="date" aria-label="Dari tanggal" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} /><Input type="date" aria-label="Sampai tanggal" value={dateTo} onChange={(event) => setDateTo(event.target.value)} /><Input placeholder="Filter ID APAR" aria-label="Filter ID APAR" value={aparId} onChange={(event) => setAparId(event.target.value)} /><Select value={area} onValueChange={setArea}><SelectTrigger><SelectValue placeholder="Semua area" /></SelectTrigger><SelectContent><SelectItem value={all}>Semua area</SelectItem>{APAR_AREAS.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select><Select value={result} onValueChange={setResult}><SelectTrigger><SelectValue placeholder="Semua hasil" /></SelectTrigger><SelectContent><SelectItem value={all}>Semua hasil</SelectItem>{APAR_RESULTS.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select><Select value={type} onValueChange={setType}><SelectTrigger><SelectValue placeholder="Semua tipe" /></SelectTrigger><SelectContent><SelectItem value={all}>Semua tipe</SelectItem>{APAR_EVENT_TYPES.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></div><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-muted-foreground">{filtered.length} dari {events.length} aktivitas</p>{hasFilters ? <Button className="min-h-11" variant="ghost" size="sm" onClick={resetFilters}>Hapus filter</Button> : null}</div>{state === "error" ? <div className="rounded-lg border border-destructive/30 p-4"><p className="text-sm text-destructive">{error}</p><Button className="mt-3 min-h-11" size="sm" onClick={() => setRetry((value) => value + 1)}>Coba lagi</Button></div> : null}{state === "loading" ? <HistorySkeleton /> : null}{state === "loaded" && filtered.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">Tidak ada aktivitas sesuai filter.</p> : null}{state === "loaded" ? <div className="space-y-3">{filtered.map((event, index) => <article key={`${event.aparId}-${event.createdAt?.toMillis() ?? index}`} className="min-w-0 rounded-lg border p-4"><div className="flex flex-wrap justify-between gap-2"><p className="font-mono font-semibold break-words">{event.aparId}</p><p className="text-sm text-muted-foreground">{event.createdAt ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(event.createdAt.toDate()) : "Menunggu waktu"}</p></div><p className="mt-1 text-sm font-medium break-words">{event.type}{event.result ? ` · ${event.result}` : ""}</p><p className="mt-2 max-w-[320px] text-sm text-muted-foreground break-words">{event.actor.name} · {event.area} · {event.location}</p><p className="mt-2 min-w-0 max-w-[320px] text-sm break-words">{formatEvent(event)}</p></article>)}</div> : null}</CardContent></Card>
}
