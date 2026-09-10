"use client"

import * as React from "react"
import { toast } from "sonner"

import { deleteAparEvent, fetchAllAparEvents, subscribeAparEvents } from "@/features/apar-management/data/events-firestore"
import { APAR_PAGE_SIZE, APAR_PAGE_STEP } from "@/features/apar-management/model/constants"
import { APAR_EVENT_TYPES, APAR_RESULTS } from "@/features/apar-management/model/constants"
import { getAparAsyncState } from "@/features/apar-management/model/overview"
import { parseDateInputValue, toDateInputValue } from "@/features/apar-management/lib/date-input"
import type { AparActor, AparEvent } from "@/features/apar-management/model/types"
import { useAparAreaConfigs } from "@/features/apar-management/hooks/use-apar-area-configs"
import { EventEditDialog } from "@/features/apar-management/ui/event-edit-dialog"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { AparDatePicker } from "@/features/apar-management/ui/apar-date-picker"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { useRole } from "@/lib/hooks/use-role"
import { AdminButton } from "@/features/apar-management/ui/admin-button"

type InspectionHistoryTabProps = { projectId: string; actor: AparActor | null }
const all = "all"
const dateFormatter = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" })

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
  return [formatWeights(event), event.description, event.temporaryAction, event.relocation ? `Dari ${event.relocation.previousArea} · ${event.relocation.previousLocation}: ${event.relocation.reason}` : "", event.correctiveAction, event.closureNotes].filter(Boolean).join(" · ") || "Tidak ada detail tambahan"
}

function HistorySkeleton() {
  return <div className="space-y-3">{Array.from({ length: 3 }, (_, index) => <article key={index} className="rounded-lg border p-4"><div className="flex justify-between gap-2"><Skeleton className="h-5 w-24 motion-reduce:animate-none" /><Skeleton className="h-4 w-32 motion-reduce:animate-none" /></div><Skeleton className="mt-3 h-4 w-28 motion-reduce:animate-none" /><Skeleton className="mt-3 h-4 w-full motion-reduce:animate-none" /></article>)}</div>
}

function errorMessage(error: unknown): string { return error instanceof Error ? error.message : "Gagal menghapus aktivitas" }

export function InspectionHistoryTab({ projectId, actor }: InspectionHistoryTabProps) {
  const { isAdmin } = useRole()
  const { configs } = useAparAreaConfigs(projectId)
  const [events, setEvents] = React.useState<AparEvent[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [retry, setRetry] = React.useState(0)
  const [dateFrom, setDateFrom] = React.useState("")
  const [dateTo, setDateTo] = React.useState("")
  const [serialQuery, setSerialQuery] = React.useState("")
  const [area, setArea] = React.useState(all)
  const [result, setResult] = React.useState(all)
  const [type, setType] = React.useState(all)
  const [editingEvent, setEditingEvent] = React.useState<AparEvent | null>(null)
  const [deletingEvent, setDeletingEvent] = React.useState<AparEvent | null>(null)
  const [deletingId, setDeletingId] = React.useState<string | null>(null)
  const [limitCount, setLimitCount] = React.useState(APAR_PAGE_SIZE)
  const [filterLoading, setFilterLoading] = React.useState(false)
  const APAR_AREAS = [...new Set([...configs.map((config) => config.area), ...events.map((event) => event.area)])].sort((a, b) => a.localeCompare(b, "id"))

  const filtered = events.filter((event) => {
    const eventDate = event.createdAt?.toDate()
    return (!dateFrom || (eventDate && eventDate >= new Date(`${dateFrom}T00:00:00`))) && (!dateTo || (eventDate && eventDate <= new Date(`${dateTo}T23:59:59.999`))) && (!serialQuery || event.serialNumber.toLowerCase().includes(serialQuery.toLowerCase())) && (area === all || event.area === area) && (result === all || event.result === result) && (type === all || event.type === type)
  })
  const hasFilters = Boolean(dateFrom || dateTo || serialQuery || area !== all || result !== all || type !== all)

  React.useEffect(() => {
    if (!hasFilters) return
    let cancelled = false
    setFilterLoading(true)
    fetchAllAparEvents(projectId).then((nextEvents) => {
      if (cancelled) return
      setEvents(nextEvents)
      setFilterLoading(false)
    }).catch((fetchError) => {
      if (cancelled) return
      console.error("APAR history filter fetch error:", fetchError)
      setError("Riwayat aktivitas tidak dapat dimuat. Periksa koneksi lalu coba lagi.")
      setFilterLoading(false)
    })
    return () => { cancelled = true }
  }, [dateFrom, dateTo, serialQuery, area, result, type, hasFilters, projectId, retry])

  React.useEffect(() => {
    if (hasFilters) return
    setLoading(true)
    setError(null)
    return subscribeAparEvents(projectId, {}, (nextEvents) => { setEvents(nextEvents); setLoading(false) }, (nextError) => {
      console.error("APAR history subscription error:", nextError)
      setError("Riwayat aktivitas tidak dapat dimuat. Periksa koneksi lalu coba lagi.")
      setLoading(false)
    }, limitCount)
  }, [hasFilters, limitCount, projectId, retry])
  const state = getAparAsyncState(loading || filterLoading, error)
  const resetFilters = () => { setDateFrom(""); setDateTo(""); setSerialQuery(""); setArea(all); setResult(all); setType(all) }
  const canEdit = (event: AparEvent) => event.type === "inspection" || event.type === "report"

  async function handleDelete() {
    if (!actor || !deletingEvent?.id) return toast.error("Sesi pengguna belum siap")
    if (!isAdmin) return toast.error("Khusus admin")
    setDeletingId(deletingEvent.id)
    try {
      await deleteAparEvent({ projectId, eventId: deletingEvent.id, actor })
      toast.success("Aktivitas dihapus")
      setDeletingEvent(null)
    } catch (deleteError) {
      toast.error(errorMessage(deleteError))
    } finally {
      setDeletingId(null)
    }
  }

  return <><Card><CardHeader><CardTitle>Riwayat aktivitas</CardTitle></CardHeader><CardContent className="space-y-4"><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3"><AparDatePicker ariaLabel="Dari tanggal" placeholder="Dari tanggal" value={parseDateInputValue(dateFrom)} onChange={(date) => setDateFrom(date ? toDateInputValue(date) : "")} /><AparDatePicker ariaLabel="Sampai tanggal" placeholder="Sampai tanggal" value={parseDateInputValue(dateTo)} onChange={(date) => setDateTo(date ? toDateInputValue(date) : "")} /><Input placeholder="Filter no. seri" aria-label="Filter no. seri" value={serialQuery} onChange={(event) => setSerialQuery(event.target.value)} /><Select value={area} onValueChange={setArea}><SelectTrigger><SelectValue placeholder="Semua area" /></SelectTrigger><SelectContent><SelectItem value={all}>Semua area</SelectItem>{APAR_AREAS.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select><Select value={result} onValueChange={setResult}><SelectTrigger><SelectValue placeholder="Semua hasil" /></SelectTrigger><SelectContent><SelectItem value={all}>Semua hasil</SelectItem>{APAR_RESULTS.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select><Select value={type} onValueChange={setType}><SelectTrigger><SelectValue placeholder="Semua tipe" /></SelectTrigger><SelectContent><SelectItem value={all}>Semua tipe</SelectItem>{APAR_EVENT_TYPES.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></div><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-muted-foreground">{filtered.length} dari {events.length} aktivitas{hasFilters ? " (semua data)" : ""}</p>{!hasFilters && events.length >= limitCount ? <Button className="min-h-11" variant="outline" size="sm" onClick={() => setLimitCount((value) => value + APAR_PAGE_STEP)}>Muat lagi</Button> : null}{hasFilters ? <Button className="min-h-11" variant="ghost" size="sm" onClick={resetFilters}>Hapus filter</Button> : null}</div>{state === "error" ? <div className="rounded-lg border border-destructive/30 p-4"><p className="text-sm text-destructive">{error}</p><Button className="mt-3 min-h-11" size="sm" onClick={() => setRetry((value) => value + 1)}>Coba lagi</Button></div> : null}{state === "loading" ? <HistorySkeleton /> : null}{state === "loaded" && filtered.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">Tidak ada aktivitas sesuai filter.</p> : null}{state === "loaded" ? <div className="space-y-3">{filtered.map((event) => <article key={event.id} className="rounded-lg border p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-medium">{event.serialNumber} · {event.type}</p><p className="mt-1 text-sm text-muted-foreground">{event.locationId} · {event.area} · {event.location}{event.createdAt ? ` · ${dateFormatter.format(event.createdAt.toDate())}` : ""}</p></div><div className="flex flex-wrap gap-2">{canEdit(event) ? <><Button className="min-h-11" size="sm" variant="outline" onClick={() => setEditingEvent(event)} disabled={!actor || deletingId === event.id || (!isAdmin && actor?.uid !== event.actor.uid)} title={!isAdmin && actor?.uid !== event.actor.uid ? "Hanya pemilik atau admin" : undefined}>Edit</Button><AdminButton isAdmin={isAdmin} className="min-h-11" size="sm" variant="destructive" onClick={() => setDeletingEvent(event)} disabled={!actor || deletingId === event.id}>Hapus</AdminButton></> : null}</div></div><p className="mt-3 text-sm">{formatEvent(event)}</p><p className="mt-2 text-xs text-muted-foreground">Pelaksana: {event.actor.name}{event.result ? ` · Hasil: ${event.result}` : ""}</p></article>)}</div> : null}</CardContent></Card><EventEditDialog projectId={projectId} actor={actor} event={editingEvent} open={Boolean(editingEvent)} onOpenChange={(open) => { if (!open) setEditingEvent(null) }} /><AlertDialog open={Boolean(deletingEvent)} onOpenChange={(open) => { if (!open && !deletingId) setDeletingEvent(null) }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Hapus aktivitas?</AlertDialogTitle><AlertDialogDescription>Aktivitas {deletingEvent?.serialNumber} akan dihapus permanen. Ringkasan APAR dan temuan terkait akan diperbarui.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel className="min-h-11" disabled={Boolean(deletingId)}>Tidak</AlertDialogCancel><AlertDialogAction className="min-h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={!actor || Boolean(deletingId)} onClick={() => void handleDelete()}>{deletingId ? "Menghapus..." : "Ya"}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></>
}
