"use client"

import { useEffect, useState } from "react"
import { AlertTriangle, Copy, MoreHorizontal, Pencil, Trash2 } from "lucide-react"
import { toast } from "sonner"
import type { DocumentSnapshot } from "firebase/firestore"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useRole } from "@/lib/hooks/use-role"
import {
  deleteTrayWatcherCrashLogEvent,
  formatCrashAddress,
  getCrashDecodeCommand,
  getCrashLogPage,
  updateTrayWatcherCrashLogEvent,
  type TrayWatcherCrashLogEvent,
} from "@/features/tray-watcher/data/crash-log"
import { formatTimer, getResetReasonLabel } from "@/features/tray-watcher/ui/tray-watcher-dashboard-utils"

interface TrayWatcherCrashLogTabProps {
  projectId: string
  nodeId: string
}

const PAGE_SIZE = 25

function formatEventTimestamp(eventAt?: TrayWatcherCrashLogEvent["eventAt"]) {
  return eventAt ? eventAt.toDate().toLocaleString() : "-"
}

function formatBytes(value?: number) {
  return value === undefined ? "-" : `${value.toLocaleString()} B`
}

export function TrayWatcherCrashLogTab({ projectId, nodeId }: TrayWatcherCrashLogTabProps) {
  const [events, setEvents] = useState<TrayWatcherCrashLogEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [cursor, setCursor] = useState<DocumentSnapshot | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [editingEvent, setEditingEvent] = useState<TrayWatcherCrashLogEvent | null>(null)
  const [editNotes, setEditNotes] = useState("")
  const [deletingEvent, setDeletingEvent] = useState<TrayWatcherCrashLogEvent | null>(null)
  const { isAdmin } = useRole()

  useEffect(() => {
    let active = true

    async function loadInitialPage() {
      setLoading(true)
      setError(null)

      try {
        const page = await getCrashLogPage(projectId, nodeId, PAGE_SIZE)
        if (!active) return
        setEvents(page.events)
        setCursor(page.lastDoc)
        setHasMore(page.events.length === PAGE_SIZE && page.lastDoc !== null)
      } catch (err) {
        if (!active) return
        setError(err instanceof Error ? err.message : "Gagal memuat crash log")
      } finally {
        if (active) setLoading(false)
      }
    }

    loadInitialPage()
    return () => {
      active = false
    }
  }, [nodeId, projectId])

  async function handleLoadMore() {
    if (!cursor) return
    setLoadingMore(true)
    try {
      const page = await getCrashLogPage(projectId, nodeId, PAGE_SIZE, cursor)
      setEvents((current) => [...current, ...page.events])
      setCursor(page.lastDoc)
      setHasMore(page.events.length === PAGE_SIZE && page.lastDoc !== null)
    } catch (err) {
      toast.error("Gagal memuat halaman berikutnya")
      console.error(err)
    } finally {
      setLoadingMore(false)
    }
  }

  async function handleCopyCommand(event: TrayWatcherCrashLogEvent) {
    await navigator.clipboard.writeText(getCrashDecodeCommand(event))
    toast.success("Command addr2line disalin")
  }

  async function handleUpdateEvent() {
    if (!editingEvent) return
    try {
      await updateTrayWatcherCrashLogEvent(projectId, editingEvent.id, { notes: editNotes })
      setEvents((current) => current.map((event) => event.id === editingEvent.id ? { ...event, notes: editNotes } : event))
      setEditingEvent(null)
      setEditNotes("")
      toast.success("Crash log diperbarui")
    } catch (err) {
      toast.error("Gagal memperbarui crash log")
      console.error(err)
    }
  }

  async function handleDeleteEvent() {
    if (!deletingEvent) return
    try {
      await deleteTrayWatcherCrashLogEvent(projectId, deletingEvent.id)
      setEvents((current) => current.filter((event) => event.id !== deletingEvent.id))
      setDeletingEvent(null)
      toast.success("Crash log dihapus")
    } catch (err) {
      toast.error("Gagal menghapus crash log")
      console.error(err)
    }
  }

  return (
    <>
      <Card className="border-border/60">
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-semibold">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              Crash Log
            </CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              Panic/WDT snapshot dari node. Pakai command addr2line dengan ELF firmware yang sama.
            </p>
          </div>
          <Badge variant="outline">{events.length} loaded</Badge>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">Memuat crash log...</div>
          ) : error ? (
            <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
              Error: {error}
            </div>
          ) : events.length === 0 ? (
            <div className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
              Belum ada crash log untuk node ini.
            </div>
          ) : (
            <div className="space-y-4">
              {events.map((event) => (
                <div key={event.id} className="rounded-xl border bg-card p-4 shadow-sm">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary">{getResetReasonLabel(event.rr)}</Badge>
                        <Badge variant="outline">Boot #{event.b ?? "-"}</Badge>
                        <Badge variant="outline">Prev #{event.prevB ?? "-"}</Badge>
                        {event.backtraceCorrupt && <Badge variant="destructive">Corrupt BT</Badge>}
                        {event.backtraceContinues && <Badge variant="outline">BT continues</Badge>}
                      </div>
                      <p className="text-sm font-medium text-foreground">{event.reason || "panic context"}</p>
                      <p className="text-xs text-muted-foreground">{formatEventTimestamp(event.eventAt)}</p>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8 self-start">
                          <MoreHorizontal className="h-4 w-4" />
                          <span className="sr-only">Actions</span>
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => handleCopyCommand(event)}>
                          <Copy className="mr-2 h-4 w-4" /> Copy addr2line
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => { setEditingEvent(event); setEditNotes(event.notes ?? "") }}>
                          <Pencil className="mr-2 h-4 w-4" /> Edit notes
                        </DropdownMenuItem>
                        <DropdownMenuItem disabled={!isAdmin} className="text-destructive" onClick={() => setDeletingEvent(event)}>
                          <Trash2 className="mr-2 h-4 w-4" /> Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>

                  <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-lg bg-muted/50 p-3">
                      <p className="text-xs text-muted-foreground">PC</p>
                      <p className="font-mono text-xs text-foreground">{formatCrashAddress(event.programCounter)}</p>
                    </div>
                    <div className="rounded-lg bg-muted/50 p-3">
                      <p className="text-xs text-muted-foreground">Core / Uptime</p>
                      <p className="text-foreground">Core {event.core ?? "-"} / {event.uptimeMs === undefined ? "-" : formatTimer(event.uptimeMs / 1000)}</p>
                    </div>
                    <div className="rounded-lg bg-muted/50 p-3">
                      <p className="text-xs text-muted-foreground">Free Heap</p>
                      <p className="text-foreground">{formatBytes(event.freeHeap)}</p>
                    </div>
                    <div className="rounded-lg bg-muted/50 p-3">
                      <p className="text-xs text-muted-foreground">Min Free Heap</p>
                      <p className="text-foreground">{formatBytes(event.minFreeHeap)}</p>
                    </div>
                  </div>

                  <div className="mt-3 rounded-lg bg-muted/40 p-3">
                    <p className="mb-1 text-xs font-medium text-muted-foreground">Backtrace</p>
                    <code className="block break-all font-mono text-xs text-foreground">{event.backtrace || "-"}</code>
                  </div>

                  {event.notes && <p className="mt-3 text-sm text-muted-foreground">Notes: {event.notes}</p>}
                </div>
              ))}

              {hasMore && (
                <Button variant="outline" className="w-full" onClick={handleLoadMore} disabled={loadingMore}>
                  {loadingMore ? "Loading..." : "Load More"}
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={editingEvent !== null} onOpenChange={(open) => !open && setEditingEvent(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Crash Notes</DialogTitle>
            <DialogDescription>Tambahkan konteks hasil pengecekan lapangan atau hasil decode addr2line.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="crash-notes">Notes</Label>
            <Textarea id="crash-notes" value={editNotes} onChange={(event) => setEditNotes(event.target.value)} className="min-h-28" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingEvent(null)}>Cancel</Button>
            <Button onClick={handleUpdateEvent}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deletingEvent !== null} onOpenChange={(open) => !open && setDeletingEvent(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus crash log?</AlertDialogTitle>
            <AlertDialogDescription>Event ini akan dihapus permanen dari Firestore.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(event) => { event.preventDefault(); handleDeleteEvent() }} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
