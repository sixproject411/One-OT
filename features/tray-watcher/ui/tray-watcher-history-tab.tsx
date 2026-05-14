"use client"

import { useEffect, useMemo, useState } from "react"
import { format, subDays } from "date-fns"
import { CalendarIcon, Info, MoreHorizontal, Pencil, Trash2 } from "lucide-react"
import { type DateRange } from "react-day-picker"
import { toast } from "sonner"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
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
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useRole } from "@/lib/hooks/use-role"
import {
  deleteAllTrayWatcherAlarmHistory,
  deleteTrayWatcherAlarmEvent,
  subscribeTrayWatcherAlarmHistory,
  updateTrayWatcherAlarmEvent,
  type TrayWatcherAlarmEvent,
} from "@/features/tray-watcher/data/history"
import {
  formatMetric,
  formatTimer,
  getAlarmPatternLabel,
} from "@/features/tray-watcher/ui/tray-watcher-dashboard-utils"
import { cn } from "@/lib/utils"

interface TrayWatcherHistoryTabProps {
  projectId: string
  nodeId: string
}

function getProductionShift(date: Date) {
  const hours = date.getHours()
  let shift = 0
  const productionDate = new Date(date)

  if (hours >= 6 && hours < 14) {
    shift = 1
  } else if (hours >= 14 && hours < 22) {
    shift = 2
  } else {
    shift = 3
    if (hours < 6) {
      productionDate.setDate(productionDate.getDate() - 1)
    }
  }

  productionDate.setHours(0, 0, 0, 0)

  return {
    shift,
    dateKey: productionDate.toISOString().split("T")[0],
    displayDate: productionDate.toLocaleDateString("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    }),
  }
}

function formatEventTimestamp(eventAt?: TrayWatcherAlarmEvent["eventAt"]) {
  if (!eventAt) {
    return "-"
  }

  return eventAt.toDate().toLocaleString()
}

function getPrimarySlot(event: TrayWatcherAlarmEvent): string {
  if (event.s1t > 0 && event.s2t > 0) {
    return event.s2t >= event.s1t ? "Slot 2" : "Slot 1"
  }

  if (event.s2t > 0) {
    return "Slot 2"
  }

  if (event.s1t > 0) {
    return "Slot 1"
  }

  return "Unknown"
}

export function TrayWatcherHistoryTab({ projectId, nodeId }: TrayWatcherHistoryTabProps) {
  const [events, setEvents] = useState<TrayWatcherAlarmEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: subDays(new Date(), 7),
    to: new Date(),
  })
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [editingEvent, setEditingEvent] = useState<TrayWatcherAlarmEvent | null>(null)
  const [editNotes, setEditNotes] = useState("")
  const [deletingEvent, setDeletingEvent] = useState<TrayWatcherAlarmEvent | null>(null)
  const { isAdmin } = useRole()

  useEffect(() => {
    const from = dateRange?.from
    const to = dateRange?.to
    if (!from || !to) {
      return
    }

    const unsubscribe = subscribeTrayWatcherAlarmHistory(
      projectId,
      nodeId,
      (nextEvents) => {
        setEvents(nextEvents)
        setLoading(false)
      },
      (nextError) => {
        setError(nextError.message)
        setLoading(false)
      },
      { from, to }
    )

    return () => unsubscribe()
  }, [dateRange?.from, dateRange?.to, nodeId, projectId])

  const filteredEvents = useMemo(() => {
    const queryValue = searchQuery.trim().toLowerCase()
    if (!queryValue) {
      return events
    }

    return events.filter((event) => {
      const shiftLabel = event.eventAt
        ? `shift ${getProductionShift(event.eventAt.toDate()).shift}`
        : ""

      return [
        event.deviceId,
        getAlarmPatternLabel(event.al),
        getPrimarySlot(event),
        shiftLabel,
        formatEventTimestamp(event.eventAt),
      ]
        .join(" ")
        .toLowerCase()
        .includes(queryValue)
    })
  }, [events, searchQuery])

  const groupedHistory = useMemo(() => {
    const groups: Record<
      string,
      {
        displayDate: string
        shifts: Record<number, TrayWatcherAlarmEvent[]>
      }
    > = {}

    filteredEvents.forEach((event) => {
      const eventDate = event.eventAt?.toDate()
      if (!eventDate) {
        return
      }

      const { shift, dateKey, displayDate } = getProductionShift(eventDate)
      if (!groups[dateKey]) {
        groups[dateKey] = {
          displayDate,
          shifts: { 1: [], 2: [], 3: [] },
        }
      }

      groups[dateKey].shifts[shift].push(event)
    })

    return Object.entries(groups).sort((left, right) => right[0].localeCompare(left[0]))
  }, [filteredEvents])

  const latestEvent = filteredEvents[0]

  async function handleDeleteAll() {
    setDeleting(true)
    try {
      await deleteAllTrayWatcherAlarmHistory(projectId, nodeId)
      toast.success("Semua history alarm berhasil dihapus")
    } catch (err) {
      toast.error("Gagal menghapus history")
      console.error(err)
    } finally {
      setDeleting(false)
      setShowDeleteConfirm(false)
    }
  }

  async function handleUpdateEvent() {
    if (!editingEvent) return
    try {
      await updateTrayWatcherAlarmEvent(projectId, editingEvent.id, { notes: editNotes })
      toast.success("Event berhasil diperbarui")
      setEditingEvent(null)
      setEditNotes("")
    } catch (err) {
      toast.error("Gagal memperbarui event")
      console.error(err)
    }
  }

  async function handleDeleteEvent() {
    if (!deletingEvent) return
    try {
      await deleteTrayWatcherAlarmEvent(projectId, deletingEvent.id)
      toast.success("Event berhasil dihapus")
      setDeletingEvent(null)
    } catch (err) {
      toast.error("Gagal menghapus event")
      console.error(err)
    }
  }

  return (
    <>
    <Card className="border-border/60">
      <CardHeader className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <CardTitle className="text-base font-semibold">History & Alarm Events</CardTitle>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="ghost" size="icon" className="h-6 w-6 rounded-full">
                  <Info className="h-4 w-4 text-muted-foreground" />
                  <span className="sr-only">Shift Info</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-80 p-4" align="start">
                <div className="space-y-3">
                  <h4 className="font-semibold leading-none">Operational Shifts</h4>
                  <p className="text-sm text-muted-foreground">Events are grouped by production day shifts.</p>
                  <div className="grid gap-2 text-sm">
                    <div className="grid grid-cols-[60px_1fr] items-center gap-2 rounded-md border p-2">
                      <span className="font-medium text-foreground">Shift 1</span>
                      <span className="text-muted-foreground">06:00 - 14:00</span>
                    </div>
                    <div className="grid grid-cols-[60px_1fr] items-center gap-2 rounded-md border p-2">
                      <span className="font-medium text-foreground">Shift 2</span>
                      <span className="text-muted-foreground">14:00 - 22:00</span>
                    </div>
                    <div className="grid grid-cols-[60px_1fr] items-center gap-2 rounded-md border border-primary/20 bg-primary/5 p-2">
                      <span className="font-medium text-foreground">Shift 3</span>
                      <div className="flex flex-col">
                        <span className="text-muted-foreground">22:00 - 06:00</span>
                        <span className="text-[10px] text-muted-foreground/80">Cross-day shift counts toward the starting day.</span>
                      </div>
                    </div>
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          </div>

          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
            <Input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search shift, alarm, or slot"
              className="sm:w-[260px]"
            />
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={cn(
                    "w-full justify-start text-left font-normal sm:w-[260px]",
                    !dateRange && "text-muted-foreground"
                  )}
                >
                  <CalendarIcon className="mr-2 h-4 w-4 shrink-0" />
                  {dateRange?.from ? (
                    dateRange.to ? (
                      <span className="block truncate">
                        {format(dateRange.from, "LLL dd, y")} - {format(dateRange.to, "LLL dd, y")}
                      </span>
                    ) : (
                      <span className="block truncate">{format(dateRange.from, "LLL dd, y")}</span>
                    )
                  ) : (
                    <span>Pick a date</span>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="end">
                <Calendar
                  initialFocus
                  mode="range"
                  defaultMonth={dateRange?.from}
                  selected={dateRange}
                  onSelect={setDateRange}
                  numberOfMonths={2}
                />
              </PopoverContent>
            </Popover>
            {isAdmin && events.length > 0 && (
              <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
                <AlertDialogTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full text-destructive sm:w-auto"
                  >
                    <Trash2 className="mr-1.5 h-4 w-4" />
                    Delete All
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Hapus semua history alarm?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Seluruh history alarm untuk node <code className="rounded bg-muted px-1.5 py-0.5 text-xs font-semibold text-foreground">{nodeId}</code> akan dihapus permanen. Tindakan ini tidak bisa dibatalkan.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel disabled={deleting}>Batal</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={(e) => {
                        e.preventDefault()
                        handleDeleteAll()
                      }}
                      disabled={deleting}
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                      {deleting ? "Menghapus..." : "Ya, Hapus Semua"}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {error && <p className="text-sm text-destructive">Error: {error}</p>}
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading history...</p>
        ) : filteredEvents.length === 0 ? (
          <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
            Belum ada history alarm untuk node ini pada rentang tanggal yang dipilih.
          </div>
        ) : (
          <div className="grid gap-6 xl:grid-cols-[260px_minmax(0,1fr)]">
            <div className="min-w-0 space-y-4">
              <SummaryCard label="Total Events" value={String(filteredEvents.length)} />
              <SummaryCard label="Latest Event" value={formatEventTimestamp(latestEvent?.eventAt)} />
              <SummaryCard label="Primary Slot" value={latestEvent ? getPrimarySlot(latestEvent) : "-"} />
              <SummaryCard label="Last Alarm" value={latestEvent ? getAlarmPatternLabel(latestEvent.al) : "-"} />
            </div>

            <div className="min-w-0 space-y-4">
              {groupedHistory.map(([dateKey, group]) => (
                <Card key={dateKey} className="border-border/60">
                  <CardHeader className="space-y-1">
                    <CardTitle className="text-base font-semibold">{group.displayDate}</CardTitle>
                    <p className="text-xs text-muted-foreground">Grouped by production shifts</p>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    {([1, 2, 3] as const).map((shiftNum) => {
                      const shiftEvents = group.shifts[shiftNum]
                      if (shiftEvents.length === 0) {
                        return null
                      }

                      return (
                        <div key={shiftNum} className="space-y-3">
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                              <h4 className="text-sm font-semibold text-foreground">Shift {shiftNum}</h4>
                              <p className="text-xs text-muted-foreground">
                                {shiftNum === 1 ? "06:00 - 14:00" : shiftNum === 2 ? "14:00 - 22:00" : "22:00 - 06:00"}
                              </p>
                            </div>
                            <Badge variant="secondary" className="font-mono tabular-nums">
                              Total Shift {shiftNum}: {shiftEvents.length}
                            </Badge>
                          </div>

                          <div className="-mx-3 overflow-x-auto px-3 sm:mx-0 sm:px-0">
                              <Table className="min-w-[760px]">
                              <TableHeader>
                                <TableRow className="hover:bg-transparent">
                                  <TableHead className="w-[180px]">Time</TableHead>
                                  <TableHead>Alarm</TableHead>
                                  <TableHead>Slot</TableHead>
                                  <TableHead>Slot 1 Timer</TableHead>
                                  <TableHead>Slot 2 Timer</TableHead>
                                  <TableHead>Temp</TableHead>
                                  <TableHead>Humidity</TableHead>
                                  {isAdmin && <TableHead className="w-[50px]"></TableHead>}
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {shiftEvents.map((event) => (
                                  <TableRow key={event.id}>
                                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                                      {formatEventTimestamp(event.eventAt)}
                                    </TableCell>
                                    <TableCell>
                                      <Badge variant={event.al === 4 ? "outline" : "secondary"}>
                                        {getAlarmPatternLabel(event.al)}
                                      </Badge>
                                    </TableCell>
                                    <TableCell className="text-sm font-medium text-foreground">
                                      {getPrimarySlot(event)}
                                    </TableCell>
                                    <TableCell className="text-sm text-muted-foreground">
                                      {formatTimer(event.s1t)}
                                    </TableCell>
                                    <TableCell className="text-sm text-muted-foreground">
                                      {formatTimer(event.s2t)}
                                    </TableCell>
                                    <TableCell className="text-sm text-muted-foreground">
                                      {formatMetric(event.t ?? null, "°C", 1)}
                                    </TableCell>
                                    <TableCell className="text-sm text-muted-foreground">
                                      {formatMetric(event.h ?? null, "%", 1)}
                                    </TableCell>
                                    {isAdmin && (
                                      <TableCell>
                                        <DropdownMenu>
                                          <DropdownMenuTrigger asChild>
                                            <Button variant="ghost" className="h-8 w-8 p-0">
                                              <span className="sr-only">Open menu</span>
                                              <MoreHorizontal className="h-4 w-4" />
                                            </Button>
                                          </DropdownMenuTrigger>
                                          <DropdownMenuContent align="end">
                                            <DropdownMenuItem
                                              onClick={() => {
                                                setEditingEvent(event)
                                                setEditNotes(event.notes ?? "")
                                              }}
                                            >
                                              <Pencil className="mr-2 h-4 w-4" />
                                              Edit
                                            </DropdownMenuItem>
                                            <DropdownMenuItem
                                              onClick={() => setDeletingEvent(event)}
                                              className="text-destructive focus:text-destructive"
                                            >
                                              <Trash2 className="mr-2 h-4 w-4" />
                                              Delete
                                            </DropdownMenuItem>
                                          </DropdownMenuContent>
                                        </DropdownMenu>
                                      </TableCell>
                                    )}
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                        </div>
                      )
                    })}
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>

      <Dialog open={!!editingEvent} onOpenChange={(open) => { if (!open) { setEditingEvent(null); setEditNotes("") } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Event</DialogTitle>
            <DialogDescription>Tambahkan catatan untuk event alarm ini.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="notes">Catatan</Label>
              <Input
                id="notes"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="Misal: tray macet di S2, dicek manual"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setEditingEvent(null); setEditNotes("") }}>
              Batal
            </Button>
            <Button onClick={handleUpdateEvent}>Simpan</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deletingEvent} onOpenChange={(open) => { if (!open) setDeletingEvent(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus event ini?</AlertDialogTitle>
            <AlertDialogDescription>Tindakan ini tidak bisa dibatalkan. Event akan dihapus permanen.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); handleDeleteEvent() }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Ya, Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <Card className="border-border/60">
      <CardContent className="space-y-1 p-4">
        <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">{label}</p>
        <p className="text-sm font-semibold text-foreground">{value}</p>
      </CardContent>
    </Card>
  )
}
