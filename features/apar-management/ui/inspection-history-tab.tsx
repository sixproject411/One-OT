"use client"

import * as React from "react"

import { subscribeAparEvents } from "@/features/apar-management/data/events-firestore"
import { APAR_AREAS, APAR_EVENT_TYPES, APAR_RESULTS } from "@/features/apar-management/model/constants"
import type { AparEvent } from "@/features/apar-management/model/types"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

const all = "all"

function formatEvent(event: AparEvent) {
  const details = [event.description, event.temporaryAction, event.relocation ? `Dari ${event.relocation.previousArea} · ${event.relocation.previousLocation}: ${event.relocation.reason}` : "", event.correctiveAction, event.closureNotes].filter(Boolean)
  return details.join(" · ") || "Tidak ada detail tambahan"
}

export function InspectionHistoryTab({ projectId }: { projectId: string }) {
  const [events, setEvents] = React.useState<AparEvent[]>([])
  const [dateFrom, setDateFrom] = React.useState("")
  const [dateTo, setDateTo] = React.useState("")
  const [aparId, setAparId] = React.useState("")
  const [area, setArea] = React.useState(all)
  const [result, setResult] = React.useState(all)
  const [type, setType] = React.useState(all)

  React.useEffect(() => subscribeAparEvents(projectId, {}, setEvents, (error) => console.error("APAR history subscription error:", error)), [projectId])
  const filtered = events.filter((event) => {
    const eventDate = event.createdAt?.toDate()
    return (!dateFrom || (eventDate && eventDate >= new Date(`${dateFrom}T00:00:00`))) && (!dateTo || (eventDate && eventDate <= new Date(`${dateTo}T23:59:59.999`))) && (!aparId || event.aparId.toLowerCase().includes(aparId.toLowerCase())) && (area === all || event.area === area) && (result === all || event.result === result) && (type === all || event.type === type)
  })

  return <Card><CardHeader><CardTitle>Riwayat aktivitas</CardTitle></CardHeader><CardContent className="space-y-4"><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3"><Input type="date" aria-label="Dari tanggal" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} /><Input type="date" aria-label="Sampai tanggal" value={dateTo} onChange={(event) => setDateTo(event.target.value)} /><Input placeholder="Filter ID APAR" value={aparId} onChange={(event) => setAparId(event.target.value)} /><Select value={area} onValueChange={setArea}><SelectTrigger><SelectValue placeholder="Semua area" /></SelectTrigger><SelectContent><SelectItem value={all}>Semua area</SelectItem>{APAR_AREAS.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select><Select value={result} onValueChange={setResult}><SelectTrigger><SelectValue placeholder="Semua hasil" /></SelectTrigger><SelectContent><SelectItem value={all}>Semua hasil</SelectItem>{APAR_RESULTS.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select><Select value={type} onValueChange={setType}><SelectTrigger><SelectValue placeholder="Semua tipe" /></SelectTrigger><SelectContent><SelectItem value={all}>Semua tipe</SelectItem>{APAR_EVENT_TYPES.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></div><div className="space-y-3">{filtered.length ? filtered.map((event, index) => <article key={`${event.aparId}-${event.createdAt?.toMillis() ?? index}`} className="rounded-lg border p-4"><div className="flex flex-wrap justify-between gap-2"><p className="font-mono font-semibold">{event.aparId}</p><p className="text-sm text-muted-foreground">{event.createdAt ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(event.createdAt.toDate()) : "Menunggu waktu"}</p></div><p className="mt-1 text-sm font-medium">{event.type}{event.result ? ` · ${event.result}` : ""}</p><p className="mt-1 text-sm text-muted-foreground">{event.actor.name} · {event.area} · {event.location}</p><p className="mt-2 text-sm break-words">{formatEvent(event)}</p></article>) : <p className="text-sm text-muted-foreground">Tidak ada riwayat sesuai filter.</p>}</div></CardContent></Card>
}
