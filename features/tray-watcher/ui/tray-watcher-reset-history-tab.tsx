"use client"

import { useEffect, useState } from "react"
import { MoreHorizontal, Pencil, RotateCcw, Trash2 } from "lucide-react"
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
  deleteTrayWatcherResetEvent,
  getResetHistoryPage,
  updateTrayWatcherResetEvent,
  type TrayWatcherResetEvent,
} from "@/features/tray-watcher/data/history"
import { formatTimer, getResetReasonLabel } from "@/features/tray-watcher/ui/tray-watcher-dashboard-utils"

interface TrayWatcherResetHistoryTabProps {
  projectId: string
  nodeId: string
}

const PAGE_SIZE = 25

function formatTimestamp(eventAt: TrayWatcherResetEvent["eventAt"]) {
  return eventAt?.toDate().toLocaleString() ?? "-"
}

export function TrayWatcherResetHistoryTab({ projectId, nodeId }: TrayWatcherResetHistoryTabProps) {
  const [events, setEvents] = useState<TrayWatcherResetEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [cursor, setCursor] = useState<DocumentSnapshot | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [editingEvent, setEditingEvent] = useState<TrayWatcherResetEvent | null>(null)
  const [deletingEvent, setDeletingEvent] = useState<TrayWatcherResetEvent | null>(null)
  const [notes, setNotes] = useState("")
  const { isAdmin } = useRole()

  useEffect(() => {
    let active = true

    async function loadInitialPage() {
      setLoading(true)
      setError(null)
      try {
        const page = await getResetHistoryPage(projectId, nodeId, PAGE_SIZE)
        if (!active) return
        setEvents(page.events)
        setCursor(page.lastDoc)
        setHasMore(page.events.length === PAGE_SIZE && page.lastDoc !== null)
      } catch (nextError) {
        if (active) setError(nextError instanceof Error ? nextError.message : "Gagal memuat reset history")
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
      const page = await getResetHistoryPage(projectId, nodeId, PAGE_SIZE, cursor)
      setEvents((current) => [...current, ...page.events])
      setCursor(page.lastDoc)
      setHasMore(page.events.length === PAGE_SIZE && page.lastDoc !== null)
    } catch (nextError) {
      toast.error("Gagal memuat halaman berikutnya")
      console.error(nextError)
    } finally {
      setLoadingMore(false)
    }
  }

  async function handleSaveNotes() {
    if (!editingEvent) return
    try {
      await updateTrayWatcherResetEvent(projectId, editingEvent.id, { notes })
      setEvents((current) => current.map((event) => event.id === editingEvent.id ? { ...event, notes } : event))
      setEditingEvent(null)
      setNotes("")
      toast.success("Catatan reset diperbarui")
    } catch (nextError) {
      toast.error("Gagal memperbarui catatan reset")
      console.error(nextError)
    }
  }

  async function handleDelete() {
    if (!deletingEvent) return
    try {
      await deleteTrayWatcherResetEvent(projectId, deletingEvent.id)
      setEvents((current) => current.filter((event) => event.id !== deletingEvent.id))
      setDeletingEvent(null)
      toast.success("Reset event dihapus")
    } catch (nextError) {
      toast.error("Gagal menghapus reset event")
      console.error(nextError)
    }
  }

  return (
    <>
      <Card className="border-border/60">
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-semibold">
              <RotateCcw className="h-4 w-4 text-amber-500" />
              Reset History
            </CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">Riwayat reset khusus node ini.</p>
          </div>
          <Badge variant="outline">{events.length} loaded</Badge>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">Memuat reset history...</div>
          ) : error ? (
            <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">Error: {error}</div>
          ) : events.length === 0 ? (
            <div className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">Belum ada reset history untuk node ini.</div>
          ) : (
            <div className="space-y-3">
              {events.map((event) => (
                <div key={event.id} className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-2">
                      <Badge variant="secondary">{getResetReasonLabel(event.rr)}</Badge>
                      <Badge variant="outline">Boot #{event.b}</Badge>
                      <Badge variant="outline">Uptime {formatTimer(event.uptimeSeconds ?? 0)}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">{formatTimestamp(event.eventAt)}</p>
                    {event.notes && <p className="text-sm text-muted-foreground">Notes: {event.notes}</p>}
                  </div>
                  {isAdmin && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8 self-start">
                          <MoreHorizontal className="h-4 w-4" />
                          <span className="sr-only">Actions</span>
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => { setEditingEvent(event); setNotes(event.notes ?? "") }}>
                          <Pencil className="mr-2 h-4 w-4" /> Edit notes
                        </DropdownMenuItem>
                        <DropdownMenuItem className="text-destructive" onClick={() => setDeletingEvent(event)}>
                          <Trash2 className="mr-2 h-4 w-4" /> Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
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
            <DialogTitle>Edit Reset Notes</DialogTitle>
            <DialogDescription>Tambahkan konteks pemeriksaan untuk event reset ini.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="reset-notes">Notes</Label>
            <Textarea id="reset-notes" value={notes} onChange={(event) => setNotes(event.target.value)} className="min-h-28" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingEvent(null)}>Cancel</Button>
            <Button onClick={handleSaveNotes}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deletingEvent !== null} onOpenChange={(open) => !open && setDeletingEvent(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus reset event?</AlertDialogTitle>
            <AlertDialogDescription>Event ini akan dihapus permanen dari Firestore.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(event) => { event.preventDefault(); handleDelete() }} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
