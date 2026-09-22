"use client"

import { useEffect, useRef, useState } from "react"
import type { DocumentSnapshot } from "firebase/firestore"
import { AlertTriangle, RotateCcw } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { getPowerCrashLogPage, getPowerResetHistoryPage } from "@/features/power-monitoring/data/diagnostics-firestore"
import type { PowerCrashLogEvent, PowerResetHistoryEvent } from "@/features/power-monitoring/model/diagnostics-types"
import { formatPowerDiagnosticAddress, formatPowerDiagnosticBytes, formatPowerDiagnosticTimestamp, getPowerResetReasonLabel } from "@/features/power-monitoring/lib/diagnostics"

const PAGE_SIZE = 25

function formatTimestamp(eventAt?: PowerResetHistoryEvent["eventAt"] | PowerCrashLogEvent["eventAt"]): string {
  return formatPowerDiagnosticTimestamp(eventAt)
}

export function PowerResetHistoryTab({ deviceId }: { deviceId: string }) {
  const [events, setEvents] = useState<PowerResetHistoryEvent[]>([])
  const [cursor, setCursor] = useState<DocumentSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const requestGeneration = useRef(0)

  useEffect(() => {
    let active = true
    requestGeneration.current += 1
    setLoading(true)
    setLoadingMore(false)
    setError(null)
    getPowerResetHistoryPage(deviceId, PAGE_SIZE)
      .then((page) => {
        if (!active) return
        setEvents(page.events)
        setCursor(page.lastDoc)
      })
      .catch((nextError) => active && setError(nextError instanceof Error ? nextError.message : "Gagal memuat reset history"))
      .finally(() => active && setLoading(false))
    return () => { active = false }
  }, [deviceId])

  async function loadMore() {
    if (!cursor) return
    const generation = requestGeneration.current
    setLoadingMore(true)
    try {
      const page = await getPowerResetHistoryPage(deviceId, PAGE_SIZE, cursor)
      if (generation !== requestGeneration.current) return
      setEvents((current) => [...current, ...page.events])
      setCursor(page.lastDoc)
    } catch (nextError) {
      if (generation !== requestGeneration.current) return
      setError(nextError instanceof Error ? nextError.message : "Gagal memuat reset history")
    } finally {
      if (generation === requestGeneration.current) setLoadingMore(false)
    }
  }

  return (
    <DiagnosticCard title="Reset History" description="Riwayat boot dan reset perangkat." icon={<RotateCcw className="h-4 w-4 text-amber-500" />} loading={loading} error={error} count={events.length}>
      {events.map((event) => (
        <div key={event.id} className="rounded-xl border bg-card p-4">
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary">{getPowerResetReasonLabel(event.rr)}</Badge>
          <Badge variant="outline">Boot #{event.b ?? "-"}</Badge>
            {event.raw0 !== undefined && <Badge variant="outline">Raw {event.raw0}</Badge>}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{formatTimestamp(event.eventAt)}</p>
          <p className="mt-2 text-sm text-muted-foreground">Checkpoint: {event.checkpoint ?? "-"}</p>
          <p className="mt-1 text-sm text-muted-foreground">Heap: {formatPowerDiagnosticBytes(event.freeHeap)} / min {formatPowerDiagnosticBytes(event.minFreeHeap)}</p>
        </div>
      ))}
      {cursor && events.length > 0 && <Button variant="outline" className="w-full" onClick={loadMore} disabled={loadingMore}>{loadingMore ? "Memuat..." : "Muat lebih banyak"}</Button>}
    </DiagnosticCard>
  )
}

export function PowerCrashLogTab({ deviceId }: { deviceId: string }) {
  const [events, setEvents] = useState<PowerCrashLogEvent[]>([])
  const [cursor, setCursor] = useState<DocumentSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const requestGeneration = useRef(0)

  useEffect(() => {
    let active = true
    requestGeneration.current += 1
    setLoading(true)
    setLoadingMore(false)
    setError(null)
    getPowerCrashLogPage(deviceId, PAGE_SIZE)
      .then((page) => {
        if (!active) return
        setEvents(page.events)
        setCursor(page.lastDoc)
      })
      .catch((nextError) => active && setError(nextError instanceof Error ? nextError.message : "Gagal memuat crash log"))
      .finally(() => active && setLoading(false))
    return () => { active = false }
  }, [deviceId])

  async function loadMore() {
    if (!cursor) return
    const generation = requestGeneration.current
    setLoadingMore(true)
    try {
      const page = await getPowerCrashLogPage(deviceId, PAGE_SIZE, cursor)
      if (generation !== requestGeneration.current) return
      setEvents((current) => [...current, ...page.events])
      setCursor(page.lastDoc)
    } catch (nextError) {
      if (generation !== requestGeneration.current) return
      setError(nextError instanceof Error ? nextError.message : "Gagal memuat crash log")
    } finally {
      if (generation === requestGeneration.current) setLoadingMore(false)
    }
  }

  return (
    <DiagnosticCard title="Crash Log" description="Panic context perangkat. Watchdog reset tetap tercatat di Reset History." icon={<AlertTriangle className="h-4 w-4 text-amber-500" />} loading={loading} error={error} count={events.length}>
      {events.map((event) => (
        <div key={event.id} className="rounded-xl border bg-card p-4">
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary">{getPowerResetReasonLabel(event.rr)}</Badge>
            <Badge variant="outline">Boot #{event.b ?? "-"}</Badge>
            {event.core !== undefined && <Badge variant="outline">Core {event.core}</Badge>}
          </div>
          <p className="mt-2 text-sm font-medium">{event.reason ?? "Panic context"}</p>
          <p className="mt-1 text-xs text-muted-foreground">{formatTimestamp(event.eventAt)}</p>
          <p className="mt-2 font-mono text-xs">PC: {formatPowerDiagnosticAddress(event.programCounter)}</p>
          <p className="mt-1 text-sm text-muted-foreground">Heap: {formatPowerDiagnosticBytes(event.freeHeap)} / min {formatPowerDiagnosticBytes(event.minFreeHeap)}</p>
          {event.checkpoint && <p className="mt-1 text-sm text-muted-foreground">Checkpoint: {event.checkpoint}</p>}
          {event.backtrace && <code className="mt-3 block break-all rounded-lg bg-muted/50 p-3 text-xs">{event.backtrace}</code>}
        </div>
      ))}
      {cursor && events.length > 0 && <Button variant="outline" className="w-full" onClick={loadMore} disabled={loadingMore}>{loadingMore ? "Memuat..." : "Muat lebih banyak"}</Button>}
    </DiagnosticCard>
  )
}

function DiagnosticCard({ title, description, icon, loading, error, count, children }: { title: string; description: string; icon: React.ReactNode; loading: boolean; error: string | null; count: number; children: React.ReactNode }) {
  return (
    <Card className="border-border/60">
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-base font-semibold">{icon}{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
        <Badge variant="outline">{count} loaded</Badge>
      </CardHeader>
      <CardContent className="space-y-3">
        {loading ? <p className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">Memuat...</p> : error ? <p className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">Error: {error}</p> : count === 0 ? <p className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">Belum ada event.</p> : children}
      </CardContent>
    </Card>
  )
}
