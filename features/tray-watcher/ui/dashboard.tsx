"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { format, subDays } from "date-fns"
import {
  Activity,
  AlertTriangle,
  CalendarIcon,
  Download,
  History,
  Info,
  Loader2,
  MoreHorizontal,
  Pencil,
  Radio,
  Search,
  Settings,
  Signal,
  Timer,
  Trash2,
  Wifi,
  X,
} from "lucide-react"
import { type DateRange } from "react-day-picker"
import { toast } from "sonner"

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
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
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Separator } from "@/components/ui/separator"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ProjectDashboardHeader } from "@/components/dashboard/shared/project-dashboard-header"
import { getAccentClasses } from "@/lib/constants/project-config"
import {
  deleteTrayWatcherHistoryEvent,
  getAllTrayWatcherHistory,
  subscribeTrayWatcherHistory,
  updateTrayWatcherHistoryEvent,
  type TrayWatcherHistoryEvent,
} from "@/features/tray-watcher/data/history"
import {
  deleteTrayWatcherDevice,
  deleteTrayWatcherDeviceHistory,
  subscribeTrayWatcherDevices,
} from "@/features/tray-watcher/data/realtime"
import { useRole } from "@/lib/hooks/use-role"
import { generatePageNumbers } from "@/lib/hooks/use-projects-filter"
import { exportToExcel } from "@/lib/utils/excel"
import { getIconComponent } from "@/lib/utils/icon-mapper"
import { cn } from "@/lib/utils"
import type { AccentColor } from "@/lib/constants/project-config"
import type { TrayWatcherDeviceSnapshot } from "@/features/tray-watcher/data/realtime"

interface TrayWatcherDashboardProps {
  projectName: string
  projectDescription: string
  iconName: string
  accentColor: AccentColor
}

interface DeviceCardProps {
  device: TrayWatcherDeviceSnapshot
  isSelected: boolean
  onSelect: (deviceId: string) => void
  now: number
  updateState: "flash" | null
}

interface TrayWatcherDeviceDetailProps {
  device: TrayWatcherDeviceSnapshot
  isAdmin: boolean
  isDeleting: boolean
  onBack: () => void
  onDelete: (deviceId: string) => void
  now: number
}

const MILESTONE_SECONDS = Array.from({ length: 15 }, (_, index) => (index + 1) * 3)
const ONLINE_THRESHOLD_MS = 120_000
const ITEMS_PER_PAGE = 8
const HISTORY_DAYS_PER_PAGE = 7

function getShiftTimeLabel(shiftNum: 1 | 2 | 3) {
  if (shiftNum === 1) {
    return "06:00 - 14:00"
  }

  if (shiftNum === 2) {
    return "14:00 - 22:00"
  }

  return "22:00 - 06:00"
}

function formatTimestamp(timestamp?: number) {
  if (!timestamp) {
    return "Waiting for sync"
  }
  const timeValue = Number(timestamp)
  if (!Number.isFinite(timeValue)) {
    return "Waiting for sync"
  }
  return new Date(timeValue).toLocaleString()
}

function formatUptime(uptime?: number) {
  if (!uptime) {
    return "0s"
  }
  const totalSeconds = Math.max(0, Math.floor(uptime))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  if (hours > 0) {
    return `${hours}h ${minutes}m ${seconds}s`
  }
  if (minutes > 0) {
    return `${minutes}m ${seconds}s`
  }
  return `${seconds}s`
}

function formatHistoryTimestamp(eventAt?: TrayWatcherHistoryEvent["eventAt"]) {
  if (!eventAt) {
    return "-"
  }
  return eventAt.toDate().toLocaleString()
}

function isDeviceOnline(timestamp?: number, now = Date.now()) {
  if (!timestamp) {
    return false
  }
  const timeValue = Number(timestamp)
  if (!Number.isFinite(timeValue)) {
    return false
  }
  return now - timeValue <= ONLINE_THRESHOLD_MS
}

function getProductionShift(date: Date) {
  const hours = date.getHours()
  // Shift 1: 06:00 - 13:59
  // Shift 2: 14:00 - 21:59
  // Shift 3: 22:00 - 05:59 (next day but counted as today) OR 00:00 - 05:59 (previous day)

  let shift = 0
  const productionDate = new Date(date)

  if (hours >= 6 && hours < 14) {
    shift = 1
  } else if (hours >= 14 && hours < 22) {
    shift = 2
  } else {
    shift = 3
    // If it's between 00:00 and 06:00, it belongs to the previous day's Shift 3
    if (hours < 6) {
      productionDate.setDate(productionDate.getDate() - 1)
    }
  }

  // Set time to 00:00:00 for consistent grouping keys
  productionDate.setHours(0, 0, 0, 0)

  return {
    shift,
    dateKey: productionDate.toISOString().split("T")[0], // YYYY-MM-DD
    displayDate: productionDate.toLocaleDateString("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    }),
  }
}

function DeviceCard({ device, isSelected, onSelect, now, updateState }: DeviceCardProps) {
  const alarmLevel = device.status?.alarmLevel ?? 0
  const isContinuous = alarmLevel >= 15
  const isOnline = isDeviceOnline(device.status?.timestamp, now)
  const name = device.info?.name || device.id
  const lastUpdate = formatTimestamp(device.status?.timestamp)

  return (
    <Card
      className={cn(
        "border-border/60 min-w-0 transition",
        "transition-colors transition-shadow duration-500 ease-out motion-reduce:transition-none",
        "data-[update=flash]:bg-primary/10 data-[update=flash]:ring-2 data-[update=flash]:ring-primary/60",
        isSelected && "border-primary/50 shadow-sm",
        isContinuous && "border-destructive/60 bg-destructive/5"
      )}
      data-update={updateState ?? undefined}
    >
      <CardHeader className="space-y-3 p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <CardTitle className="break-words text-base font-semibold">{name}</CardTitle>
            <p className="break-all text-xs text-muted-foreground">ID: {device.id}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <Badge
              variant={isOnline ? "secondary" : "outline"}
              className={cn(!isOnline && "text-muted-foreground")}
            >
              {isOnline ? "ONLINE" : "OFFLINE"}
            </Badge>
            <Badge variant={isContinuous ? "destructive" : "outline"}>
              {isContinuous ? "OVERDUE" : "FRESH"}
            </Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 p-4 pt-0 text-sm sm:p-6 sm:pt-0">
        <div className="grid gap-1 sm:grid-cols-[100px_1fr] sm:items-start sm:gap-3">
          <span className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground sm:pt-1">
            Location
          </span>
          <span className="break-words font-medium text-foreground sm:text-right">
            {device.info?.location || "-"}
          </span>
        </div>
        <div className="grid gap-1 sm:grid-cols-[100px_1fr] sm:items-start sm:gap-3">
          <span className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground sm:pt-1">
            Firmware
          </span>
          <span className="break-all font-medium text-foreground sm:text-right">
            {device.info?.firmware || "-"}
          </span>
        </div>
        <div className="grid gap-1 sm:grid-cols-[100px_1fr] sm:items-start sm:gap-3">
          <span className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground sm:pt-1">
            Last Update
          </span>
          <span className="break-words font-medium text-foreground sm:text-right">{lastUpdate}</span>
        </div>
        <Button className="mt-2 h-11 w-full" onClick={() => onSelect(device.id)}>
          Open Device
        </Button>
      </CardContent>
    </Card>
  )
}

function HistoryEventCard({
  event,
  isAdmin,
  onEdit,
  onDelete,
}: {
  event: TrayWatcherHistoryEvent
  isAdmin: boolean
  onEdit: (event: TrayWatcherHistoryEvent) => void
  onDelete: (eventId: string) => void
}) {
  const isOverdue = event.alarmLevel >= 15

  return (
    <Card className="border-border/60 md:hidden">
      <CardContent className="space-y-4 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="break-all text-sm font-semibold text-foreground">{event.deviceId}</p>
            <p className="text-xs text-muted-foreground">{formatHistoryTimestamp(event.eventAt)}</p>
          </div>
          <Badge variant={isOverdue ? "destructive" : "secondary"} className="shrink-0">
            {isOverdue ? "OVERDUE" : `Level ${event.alarmLevel}`}
          </Badge>
        </div>

        <div className="grid gap-3 text-sm sm:grid-cols-2">
          <div className="space-y-1">
            <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Location</p>
            <p className="break-words font-medium text-foreground">{event.location || "-"}</p>
          </div>
          <div className="space-y-1">
            <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Firmware</p>
            <p className="break-all font-medium text-foreground">{event.firmware || "-"}</p>
          </div>
          <div className="space-y-1">
            <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Alarm Level</p>
            <p className="font-medium text-foreground">Level {event.alarmLevel}</p>
          </div>
          <div className="space-y-1">
            <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Sensor State</p>
            <p className="font-medium text-foreground">
              {event.sensorPressed ? "Pressed" : "Released"}
            </p>
          </div>
        </div>

        {isAdmin && (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button variant="outline" className="h-11 w-full" onClick={() => onEdit(event)}>
              <Pencil className="mr-2 h-4 w-4" />
              Edit Event
            </Button>
            <Button
              variant="destructive"
              className="h-11 w-full"
              onClick={() => onDelete(event.id)}
            >
              <Trash2 className="mr-2 h-4 w-4" />
              Delete Event
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function TrayWatcherDeviceDetail({
  device,
  isAdmin,
  isDeleting,
  onBack,
  onDelete,
  now,
}: TrayWatcherDeviceDetailProps) {
  const status = device.status
  const info = device.info
  const alarmLevel = status?.alarmLevel ?? 0
  const isContinuousMode = alarmLevel >= 15
  const isOnline = isDeviceOnline(status?.timestamp, now)
  const uptimeLabel = formatUptime(status?.uptime)
  const lastUpdateLabel = formatTimestamp(status?.timestamp)

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-muted-foreground">
            Device Detail
          </p>
          <h2 className="break-words text-2xl font-semibold text-foreground">
            {info?.name || device.id}
          </h2>
          <p className="break-words text-sm text-muted-foreground">
            {info?.location || "Unknown location"} • Firmware {info?.firmware || "-"}
          </p>
        </div>
        <div className="flex w-full flex-col gap-2 lg:w-auto lg:min-w-[260px] lg:items-end">
          <Badge
            variant={isContinuousMode ? "destructive" : "outline"}
            className="w-fit max-w-full self-start whitespace-normal text-left lg:self-end"
          >
            {isContinuousMode ? "CRITICAL: QUALITY RISK" : "QUALITY SECURE"}
          </Badge>
          <div className="grid gap-2 sm:grid-cols-2 lg:w-full">
            <Button className="h-11 w-full" onClick={onBack}>
              Back to Devices
            </Button>
            <Button
              variant={isAdmin ? "destructive" : "outline"}
              className="h-11 w-full"
              disabled={!isAdmin || isDeleting}
              title={
                isAdmin
                  ? undefined
                  : "Admin only - Contact administrator to delete devices"
              }
              onClick={() => onDelete(device.id)}
            >
              <Trash2 className="mr-2 h-4 w-4" />
              {isDeleting ? "Deleting..." : "Delete Device"}
            </Button>
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="border-border/60">
          <CardHeader className="space-y-1">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Alarm Level
            </CardTitle>
            <div className="text-3xl font-semibold text-foreground">
              {alarmLevel}
            </div>
          </CardHeader>
        </Card>
        <Card className="border-border/60">
          <CardHeader className="space-y-1">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Last Update
            </CardTitle>
            <div className="text-base font-semibold text-foreground">
              {lastUpdateLabel}
            </div>
          </CardHeader>
        </Card>
        <Card className="border-border/60">
          <CardHeader className="space-y-1">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Device Uptime
            </CardTitle>
            <div className="text-base font-semibold text-foreground">
              {uptimeLabel}
            </div>
          </CardHeader>
        </Card>
        <Card className="border-border/60">
          <CardHeader className="space-y-1">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Sensor Status
            </CardTitle>
            <div className="text-base font-semibold text-foreground">
              {status?.sensorPressed ? "Pressed" : "Released"}
            </div>
          </CardHeader>
        </Card>
      </div>

      {isContinuousMode && (
        <Card className="border-destructive/50 bg-destructive/10">
          <CardContent className="flex flex-col gap-2 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3 text-destructive">
              <AlertTriangle className="h-4 w-4" />
              <div>
                <p className="font-semibold">Quality Warning</p>
                <p className="text-xs text-destructive/80">
                  Exposure limit exceeded (45s). Risk of product losing crispness.
                </p>
              </div>
            </div>
            <Badge variant="destructive" className="w-fit">
              Level {alarmLevel}
            </Badge>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
        <Card className="border-border/60">
          <CardHeader>
            <CardTitle className="text-base font-semibold">Milestone Ladder</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Risk level increases every 3 seconds of exposure.
              Level 15 indicates high risk of texture loss.
            </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
                {MILESTONE_SECONDS.map((seconds, index) => {
                  const level = index + 1
                  const isActive = alarmLevel >= level
                  const isCriticalStep = level === 15

                  let borderClass = "border-border/60 text-muted-foreground"
                  if (isActive) {
                    if (isCriticalStep) {
                      borderClass = "border-destructive/50 bg-destructive/10 text-destructive"
                    } else {
                      borderClass = "border-emerald-500/40 bg-emerald-500/10 text-emerald-600"
                    }
                  }

                  return (
                    <div
                      key={`level-${level}`}
                      className={cn(
                        "rounded-lg border px-3 py-2 text-xs font-medium transition",
                        borderClass
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span>Lvl {level}</span>
                        <span>{seconds}s</span>
                      </div>
                    </div>
                  )
                })}
              </div>
          </CardContent>
        </Card>

        <Card className="border-border/60">
          <CardHeader>
            <CardTitle className="text-base font-semibold">Device Health</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-muted-foreground">
                <Wifi className="h-4 w-4" />
                WiFi RSSI
              </span>
              <span className="font-semibold text-foreground">
                {status?.wifiRSSI ?? 0} dBm
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-muted-foreground">
                <Signal className="h-4 w-4" />
                Live Signal
              </span>
              <span className="font-semibold text-foreground">
                {isOnline ? "Online" : "Offline"}
              </span>
            </div>
            <Separator />
            <div className="space-y-3">
              <div className="grid gap-1 sm:grid-cols-[120px_1fr] sm:items-start sm:gap-3">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Activity className="h-4 w-4" />
                  Device Name
                </span>
                <span className="break-words font-semibold text-foreground sm:text-right">
                  {info?.name || "-"}
                </span>
              </div>
              <div className="grid gap-1 sm:grid-cols-[120px_1fr] sm:items-start sm:gap-3">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Radio className="h-4 w-4" />
                  Location
                </span>
                <span className="break-words font-semibold text-foreground sm:text-right">
                  {info?.location || "-"}
                </span>
              </div>
              <div className="grid gap-1 sm:grid-cols-[120px_1fr] sm:items-start sm:gap-3">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Timer className="h-4 w-4" />
                  Firmware
                </span>
                <span className="break-all font-semibold text-foreground sm:text-right">
                  {info?.firmware || "-"}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function SettingsPlaceholder() {
  return (
    <Card className="border-border/60">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Settings className="h-4 w-4" />
          Device Settings
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5 text-sm text-muted-foreground">
        <p>
          Configuration tools for device thresholds, alerting rules, and operational preferences
          will be available here.
        </p>
        <div className="grid gap-3 lg:grid-cols-2">
          {[
            "Threshold calibration",
            "Alert recipients",
            "Maintenance windows",
            "Device metadata",
          ].map((item) => (
            <div key={item} className="rounded-xl border p-4">
              <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Planned</p>
              <p className="mt-2 text-sm font-medium text-foreground">{item}</p>
              <p className="text-xs text-muted-foreground">Awaiting configuration</p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

export function TrayWatcherDashboard({
  projectName,
  projectDescription,
  iconName,
  accentColor,
}: TrayWatcherDashboardProps) {
  const [devices, setDevices] = useState<TrayWatcherDeviceSnapshot[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [historyEvents, setHistoryEvents] = useState<TrayWatcherHistoryEvent[]>([])
  const [historyLoading, setHistoryLoading] = useState(true)
  const [historyError, setHistoryError] = useState<string | null>(null)
  const [historySearchQuery, setHistorySearchQuery] = useState("")
  const [historyPage, setHistoryPage] = useState(1)
  const [activeTab, setActiveTab] = useState("devices")
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null)
  const [deviceSearchQuery, setDeviceSearchQuery] = useState("")
  const [devicePage, setDevicePage] = useState(1)
  const [now, setNow] = useState(() => Date.now())
  const [updateStates, setUpdateStates] = useState<Record<string, "flash">>({})
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: subDays(new Date(), 7),
    to: new Date(),
  })
  const [exportLoading, setExportLoading] = useState(false)
  const [editingEvent, setEditingEvent] = useState<TrayWatcherHistoryEvent | null>(null)
  const [deletingEventId, setDeletingEventId] = useState<string | null>(null)
  const [deletingDeviceId, setDeletingDeviceId] = useState<string | null>(null)
  const [deleteDeviceLoading, setDeleteDeviceLoading] = useState(false)

  // Refs for realtime notification logic
  const lastHistoryEventIdRef = useRef<string | null>(null)
  const isFirstHistoryLoadRef = useRef(true)
  const isFirstDeviceLoadRef = useRef(true)
  const lastDeviceFingerprintRef = useRef<Map<string, string>>(new Map())
  const updatePulseTimersRef = useRef<Map<string, number>>(new Map())

  const { isAdmin } = useRole()
  const accent = getAccentClasses(accentColor)
  const Icon = getIconComponent(iconName)

  const triggerUpdatePulse = (id: string) => {
    const existingTimer = updatePulseTimersRef.current.get(id)
    if (existingTimer) {
      window.clearTimeout(existingTimer)
    }

    setUpdateStates((prev) => ({ ...prev, [id]: "flash" }))

    const timer = window.setTimeout(() => {
      setUpdateStates((prev) => {
        if (!(id in prev)) {
          return prev
        }
        const next = { ...prev }
        delete next[id]
        return next
      })
      updatePulseTimersRef.current.delete(id)
    }, 450)

    updatePulseTimersRef.current.set(id, timer)
  }

  const handleExport = async (type: "current" | "all") => {
    try {
      setExportLoading(true)
      let dataToExport: TrayWatcherHistoryEvent[] = []
      let filename = `tray-watcher-export-${format(new Date(), "yyyy-MM-dd")}`

      if (type === "current") {
        dataToExport = historyEvents
        if (dateRange?.from) {
          filename += `-custom-range`
        } else {
          filename += `-current-view`
        }
      } else {
        // Fetch all history
        dataToExport = await getAllTrayWatcherHistory("tray-watcher") // Assuming project ID is fixed or passed. The prop is projectName, but history uses "tray-watcher" hardcoded in useEffect. I should probably use a prop or the hardcoded value.
        // Wait, in useEffect it is hardcoded to "tray-watcher". I should respect that.
        filename += `-all-history`
      }

      if (dataToExport.length === 0) {
        toast.error("No data available to export")
        return
      }

      // Format data for Excel
      const formattedData = dataToExport.map((event) => {
        const date = event.eventAt ? event.eventAt.toDate() : new Date()
        const { shift, displayDate } = getProductionShift(date)
        
        return {
          "Event Time": event.eventAt ? format(event.eventAt.toDate(), "yyyy-MM-dd HH:mm:ss") : "-",
          "Production Date": displayDate,
          "Shift": shift,
          "Device ID": event.deviceId,
          "Device Location": event.location || "-",
          "Firmware": event.firmware || "-",
          "Alarm Level": event.alarmLevel,
          "Status": event.alarmLevel >= 15 ? "OVERDUE" : "FRESH",
          "WiFi RSSI": event.wifiRSSI || 0,
          "Uptime (s)": event.uptimeSeconds || 0,
        }
      })

      exportToExcel(formattedData, filename)
      toast.success(`Successfully exported ${dataToExport.length} records`)
    } catch (error) {
      console.error("Export failed:", error)
      toast.error("Failed to export data")
    } finally {
      setExportLoading(false)
    }
  }

  const handleUpdateEvent = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingEvent) return

    try {
      await updateTrayWatcherHistoryEvent("tray-watcher", editingEvent.id, {
        location: editingEvent.location,
        firmware: editingEvent.firmware,
        alarmLevel: Number(editingEvent.alarmLevel),
      })
      toast.success("Event updated successfully")
      setEditingEvent(null)
    } catch (error) {
      console.error("Update failed:", error)
      toast.error("Failed to update event")
    }
  }

  const handleDeleteEvent = async () => {
    if (!deletingEventId) return

    try {
      await deleteTrayWatcherHistoryEvent("tray-watcher", deletingEventId)
      toast.success("Event deleted successfully")
      setDeletingEventId(null)
    } catch (error) {
      console.error("Delete failed:", error)
      toast.error("Failed to delete event")
    }
  }

  const handleDeleteDevice = async () => {
    if (!deletingDeviceId) return

    try {
      setDeleteDeviceLoading(true)
      await deleteTrayWatcherDeviceHistory("tray-watcher", deletingDeviceId)
      await deleteTrayWatcherDevice(deletingDeviceId)
      toast.success("Device deleted successfully")
      setDeletingDeviceId(null)
      setSelectedDeviceId(null)
      setActiveTab("devices")
    } catch (error) {
      console.error("Delete device failed:", error)
      toast.error("Failed to delete device")
    } finally {
      setDeleteDeviceLoading(false)
    }
  }

  useEffect(() => {
    const unsubscribe = subscribeTrayWatcherDevices(
      (data) => {
        const nextFingerprint = new Map<string, string>()
        const updatedIds: string[] = []

        data.forEach((device) => {
          const fingerprint = String(device.status?.timestamp ?? "")
          nextFingerprint.set(device.id, fingerprint)

          const previousFingerprint = lastDeviceFingerprintRef.current.get(device.id)
          if (!isFirstDeviceLoadRef.current && previousFingerprint && previousFingerprint !== fingerprint) {
            updatedIds.push(device.id)
          }
        })

        lastDeviceFingerprintRef.current = nextFingerprint
        if (isFirstDeviceLoadRef.current) {
          isFirstDeviceLoadRef.current = false
        }

        if (updatedIds.length > 0) {
          updatedIds.forEach((id) => triggerUpdatePulse(id))
        }

        setDevices(data)
        setLoading(false)
      },
      (err) => {
        setError(err.message)
        setLoading(false)
      }
    )

    return () => unsubscribe()
  }, [])

  useEffect(() => {
    const timers = updatePulseTimersRef.current
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer))
      timers.clear()
    }
  }, [])

  useEffect(() => {
    const interval = window.setInterval(() => {
      setNow(Date.now())
    }, 30_000)

    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    // Only subscribe if we have valid dates
    if (!dateRange?.from || !dateRange?.to) {
      return
    }

    const unsubscribe = subscribeTrayWatcherHistory(
      "tray-watcher",
      (events) => {
        setHistoryEvents(events)
        setHistoryLoading(false)
      },
      (err) => {
        setHistoryError(err.message)
        setHistoryLoading(false)
      },
      { from: dateRange.from, to: dateRange.to }
    )

    return () => unsubscribe()
  }, [dateRange])

  // Realtime notification effect
  useEffect(() => {
    if (historyEvents.length === 0) return

    const latestEvent = historyEvents[0]

    // Initial load: just sync the ref, don't alert
    if (isFirstHistoryLoadRef.current) {
      lastHistoryEventIdRef.current = latestEvent.id
      isFirstHistoryLoadRef.current = false
      return
    }

    // Check for new event
    if (latestEvent.id !== lastHistoryEventIdRef.current) {
      lastHistoryEventIdRef.current = latestEvent.id

      // Trigger alert if condition met
      if (latestEvent.alarmLevel >= 15) {
        toast.error("Critical Tray Overdue!", {
          description: `Device ${latestEvent.deviceId} at ${latestEvent.location || "Unknown"} reached Level ${latestEvent.alarmLevel}`,
          action: {
            label: "Check",
            onClick: () => {
              setActiveTab("devices")
              setSelectedDeviceId(latestEvent.deviceId)
            },
          },
          duration: 8000,
        })
      }
    }
  }, [historyEvents])

  const filteredHistoryEvents = useMemo(() => {
    if (!historySearchQuery.trim()) {
      return historyEvents
    }

    const lowered = historySearchQuery.toLowerCase()
    return historyEvents.filter((event) => {
      const eventDate = event.eventAt?.toDate()
      const formattedTimestamp = eventDate
        ? format(eventDate, "yyyy-MM-dd HH:mm:ss")
        : ""
      const formattedDate = eventDate ? format(eventDate, "yyyy-MM-dd") : ""
      const formattedSlashDate = eventDate ? format(eventDate, "MM/dd/yyyy") : ""
      const formattedLocale = eventDate ? format(eventDate, "PPpp") : ""
      const statusLabel = event.alarmLevel >= 15 ? "overdue" : "fresh"
      const shiftLabel = event.eventAt
        ? `shift ${getProductionShift(event.eventAt.toDate()).shift}`
        : ""
      const searchableText = [
        event.deviceId,
        event.location ?? "",
        event.firmware ?? "",
        String(event.alarmLevel),
        statusLabel,
        shiftLabel,
        formattedTimestamp,
        formattedDate,
        formattedSlashDate,
        formattedLocale,
      ]
        .join(" ")
        .toLowerCase()

    return searchableText.includes(lowered)
  })
  }, [historyEvents, historySearchQuery])

  const groupedHistory = useMemo(() => {
    const groups: Record<
      string,
      {
        displayDate: string
        shifts: Record<number, TrayWatcherHistoryEvent[]>
      }
    > = {}

    filteredHistoryEvents.forEach((event) => {
      if (!event.eventAt) return
      const date = event.eventAt.toDate()
      const { shift, dateKey, displayDate } = getProductionShift(date)

      if (!groups[dateKey]) {
        groups[dateKey] = {
          displayDate,
          shifts: { 1: [], 2: [], 3: [] },
        }
      }
      groups[dateKey].shifts[shift].push(event)
    })

    // Sort dates descending
    return Object.entries(groups).sort((a, b) => b[0].localeCompare(a[0]))
  }, [filteredHistoryEvents])

  const historyDays = groupedHistory
  const totalHistoryPages = Math.max(
    1,
    Math.ceil(historyDays.length / HISTORY_DAYS_PER_PAGE)
  )
  const safeHistoryPage = Math.min(historyPage, totalHistoryPages)
  const paginatedHistoryDays = historyDays.slice(
    (safeHistoryPage - 1) * HISTORY_DAYS_PER_PAGE,
    safeHistoryPage * HISTORY_DAYS_PER_PAGE
  )

  const selectedDevice = useMemo(() => {
    if (!selectedDeviceId) {
      return null
    }
    return devices.find((device) => device.id === selectedDeviceId) ?? null
  }, [devices, selectedDeviceId])

  const filteredDevices = useMemo(() => {
    if (!deviceSearchQuery.trim()) {
      return devices
    }

    const lowered = deviceSearchQuery.toLowerCase()
    return devices.filter((device) => {
      const statusLabel = isDeviceOnline(device.status?.timestamp, now)
        ? "online"
        : "offline"
      const searchableText = [
        device.id,
        device.info?.name ?? "",
        device.info?.location ?? "",
        device.info?.firmware ?? "",
        statusLabel,
      ]
        .join(" ")
        .toLowerCase()

      return searchableText.includes(lowered)
    })
  }, [devices, deviceSearchQuery, now])

  const totalDevicePages = Math.max(1, Math.ceil(filteredDevices.length / ITEMS_PER_PAGE))
  const safeDevicePage = Math.min(devicePage, totalDevicePages)

  const paginatedDevices = useMemo(() => {
    const startIndex = (safeDevicePage - 1) * ITEMS_PER_PAGE
    return filteredDevices.slice(startIndex, startIndex + ITEMS_PER_PAGE)
  }, [filteredDevices, safeDevicePage])

  useEffect(() => {
    if (!selectedDeviceId || devices.length === 0) {
      return
    }
    const stillExists = devices.some((device) => device.id === selectedDeviceId)
    if (!stillExists) {
      setSelectedDeviceId(null)
    }
  }, [devices, selectedDeviceId])

  return (
    <div className="px-4 pb-10 pt-6 sm:px-6 lg:px-10">
      <div className="flex flex-col gap-6">
        <ProjectDashboardHeader
          projectName={projectName}
          projectDescription={projectDescription}
          iconElement={<Icon className={cn("h-6 w-6", accent.text)} />}
          iconContainerClassName={accent.bg}
          eyebrow="Tray Watcher Control"
          rightContent={
            <div className="flex w-full flex-wrap items-center gap-2 md:w-auto md:justify-end">
              <Badge variant="outline">Devices: {devices.length}</Badge>
              <Badge variant="outline">Realtime RTDB</Badge>
            </div>
          }
        />

        {error && (
          <Card className="border-destructive/40 bg-destructive/5">
            <CardContent className="flex items-center gap-3 p-4 text-sm text-destructive">
              <AlertTriangle className="h-4 w-4" />
              <span>Realtime sync failed: {error}</span>
            </CardContent>
          </Card>
        )}

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList className="grid h-auto w-full grid-cols-3 gap-1 rounded-xl p-1 sm:inline-flex sm:h-10 sm:w-auto sm:gap-0">
            <TabsTrigger value="devices" className="min-w-0 px-3 py-2 text-xs sm:text-sm">
              Devices
            </TabsTrigger>
            <TabsTrigger value="history" className="min-w-0 px-3 py-2 text-xs sm:text-sm">
              History
            </TabsTrigger>
            <TabsTrigger value="settings" className="min-w-0 px-3 py-2 text-xs sm:text-sm">
              Settings
            </TabsTrigger>
          </TabsList>

          <TabsContent value="devices" className="space-y-6">
            {loading ? (
              <Card className="border-border/60">
                <CardContent className="p-6 text-sm text-muted-foreground">
                  Loading device list...
                </CardContent>
              </Card>
            ) : devices.length === 0 ? (
              <Card className="border-border/60">
                <CardContent className="p-6 text-sm text-muted-foreground">
                  No Tray Watcher devices detected yet.
                </CardContent>
              </Card>
            ) : selectedDevice ? (
              <TrayWatcherDeviceDetail
                device={selectedDevice}
                isAdmin={isAdmin}
                isDeleting={deleteDeviceLoading && deletingDeviceId === selectedDevice.id}
                onBack={() => setSelectedDeviceId(null)}
                onDelete={setDeletingDeviceId}
                now={now}
              />
            ) : (
                <div className="space-y-4">
                 <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                   <div className="relative w-full lg:max-w-md">
                     <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                     <Input
                       placeholder="Search devices by name, ID, location..."
                      value={deviceSearchQuery}
                      onChange={(event) => {
                        setDeviceSearchQuery(event.target.value)
                        setDevicePage(1)
                       }}
                       className="h-11 pl-9 pr-9"
                     />
                    {deviceSearchQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setDeviceSearchQuery("")
                          setDevicePage(1)
                        }}
                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-sm text-muted-foreground transition-colors hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                      >
                        <X className="h-4 w-4" />
                        <span className="sr-only">Clear search</span>
                      </button>
                    )}
                  </div>
                   <p className="text-sm text-muted-foreground lg:text-right">
                     {deviceSearchQuery
                       ? `Showing ${filteredDevices.length} of ${devices.length} devices`
                       : `${devices.length} devices`}
                  </p>
                </div>

                {filteredDevices.length === 0 ? (
                  <Card className="border-border/60">
                    <CardContent className="space-y-2 p-6 text-sm text-muted-foreground">
                      <p>No devices match your search.</p>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setDeviceSearchQuery("")
                          setDevicePage(1)
                        }}
                      >
                        Clear search
                      </Button>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {paginatedDevices.map((device) => (
                      <DeviceCard
                        key={device.id}
                        device={device}
                        isSelected={device.id === selectedDeviceId}
                        onSelect={(deviceId) => {
                          setSelectedDeviceId(deviceId)
                          setActiveTab("devices")
                        }}
                        now={now}
                        updateState={updateStates[device.id] ?? null}
                      />
                    ))}
                  </div>
                )}

                {filteredDevices.length > 0 && totalDevicePages > 1 && (
                  <div className="flex justify-center overflow-x-auto pb-1">
                    <Pagination>
                      <PaginationContent>
                        <PaginationItem>
                          <PaginationPrevious
                            href="#"
                            onClick={(event) => {
                              event.preventDefault()
                              if (safeDevicePage > 1) {
                                setDevicePage(safeDevicePage - 1)
                              }
                            }}
                            className={cn(
                              safeDevicePage <= 1 && "pointer-events-none opacity-50"
                            )}
                            aria-disabled={safeDevicePage <= 1}
                          />
                        </PaginationItem>

                        <div className="hidden sm:contents">
                          {generatePageNumbers(safeDevicePage, totalDevicePages).map(
                            (pageNum, idx) =>
                              pageNum === "..." ? (
                                <PaginationItem key={`ellipsis-${idx}`}>
                                  <PaginationEllipsis />
                                </PaginationItem>
                              ) : (
                                <PaginationItem key={pageNum}>
                                  <PaginationLink
                                    href="#"
                                    onClick={(event) => {
                                      event.preventDefault()
                                      setDevicePage(pageNum as number)
                                    }}
                                    isActive={safeDevicePage === pageNum}
                                  >
                                    {pageNum}
                                  </PaginationLink>
                                </PaginationItem>
                              )
                          )}
                        </div>

                        <div className="flex items-center px-2 text-sm text-muted-foreground sm:hidden">
                          Page {safeDevicePage} of {totalDevicePages}
                        </div>

                        <PaginationItem>
                          <PaginationNext
                            href="#"
                            onClick={(event) => {
                              event.preventDefault()
                              if (safeDevicePage < totalDevicePages) {
                                setDevicePage(safeDevicePage + 1)
                              }
                            }}
                            className={cn(
                              safeDevicePage >= totalDevicePages &&
                                "pointer-events-none opacity-50"
                            )}
                            aria-disabled={safeDevicePage >= totalDevicePages}
                          />
                        </PaginationItem>
                      </PaginationContent>
                    </Pagination>
                  </div>
                )}
              </div>
            )}
          </TabsContent>

          <TabsContent value="history" className="space-y-6">
            <Card className="border-border/60">
              <CardHeader className="space-y-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="flex min-w-0 items-start gap-2">
                    <CardTitle className="flex min-w-0 items-center gap-2 text-base">
                     <History className="h-4 w-4" />
                     History & Loss Events
                    </CardTitle>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="mt-[-2px] h-8 w-8 shrink-0 rounded-full"
                        >
                          <Info className="h-4 w-4 text-muted-foreground" />
                          <span className="sr-only">Shift Info</span>
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent
                        align="start"
                        sideOffset={8}
                        avoidCollisions
                        collisionPadding={16}
                        className="w-[min(22rem,calc(100vw-2rem))] max-w-[calc(100vw-2rem)] p-4"
                      >
                        <div className="space-y-3">
                          <h4 className="font-semibold leading-none">Operational Shifts</h4>
                          <p className="text-sm text-muted-foreground">
                            Events are grouped by production day shifts:
                          </p>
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
                                <span className="text-[10px] text-muted-foreground/80">
                                  *Cross-day shift counts towards the starting day
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      </PopoverContent>
                    </Popover>
                  </div>

                  <div className="flex w-full min-w-0 flex-col gap-2 lg:w-auto lg:flex-row lg:items-center lg:flex-wrap lg:justify-end">
                  <div className="relative w-full lg:w-[260px]">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      placeholder="Search history..."
                      value={historySearchQuery}
                      onChange={(event) => {
                        setHistorySearchQuery(event.target.value)
                        setHistoryPage(1)
                      }}
                      className="h-11 pl-9 pr-9"
                    />
                    {historySearchQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setHistorySearchQuery("")
                          setHistoryPage(1)
                        }}
                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-sm text-muted-foreground transition-colors hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                      >
                        <X className="h-4 w-4" />
                        <span className="sr-only">Clear search</span>
                      </button>
                    )}
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" disabled={exportLoading} className="h-11 w-full lg:w-auto">
                        {exportLoading ? (
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                          <Download className="mr-2 h-4 w-4" />
                        )}
                        Export
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => handleExport("current")}>
                        Export Current View
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handleExport("all")}>
                        Export All History
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        id="date"
                        variant={"outline"}
                        className={cn(
                          "h-11 w-full justify-start text-left font-normal lg:w-[260px]",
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
                    <PopoverContent
                      align="end"
                      sideOffset={8}
                      avoidCollisions
                      collisionPadding={16}
                      className="w-auto max-w-[calc(100vw-2rem)] overflow-auto p-0"
                    >
                      <Calendar
                        initialFocus
                        mode="range"
                        defaultMonth={dateRange?.from}
                        selected={dateRange}
                        onSelect={(range) => {
                          setDateRange(range)
                          setHistoryPage(1)
                        }}
                        numberOfMonths={1}
                      />
                    </PopoverContent>
                  </Popover>
                </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                {historyError ? (
                  <p className="text-sm text-destructive">
                    Failed to load history: {historyError}
                  </p>
                ) : historyLoading ? (
                  <p className="text-sm text-muted-foreground">Loading history...</p>
                ) : historyEvents.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No loss events recorded yet.
                  </p>
                ) : filteredHistoryEvents.length === 0 ? (
                  <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                    <p>No history days match your search.</p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-4"
                      onClick={() => {
                        setHistorySearchQuery("")
                        setHistoryPage(1)
                      }}
                    >
                      Clear search
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-6">
                    <p className="text-xs text-muted-foreground">
                      Showing {paginatedHistoryDays.length} of {historyDays.length} days
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      <Card className="border-border/60">
                        <CardContent className="space-y-1 p-4">
                          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                            Total Events
                          </p>
                          <p className="text-2xl font-semibold text-foreground">
                            {filteredHistoryEvents.length}
                          </p>
                        </CardContent>
                      </Card>
                      <Card className="border-border/60">
                        <CardContent className="space-y-1 p-4">
                          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                            Latest Event
                          </p>
                          <p className="text-sm font-semibold text-foreground">
                            {formatHistoryTimestamp(filteredHistoryEvents[0]?.eventAt)}
                          </p>
                        </CardContent>
                      </Card>
                      <Card className="col-span-2 border-border/60 sm:col-span-1">
                        <CardContent className="space-y-1 p-4">
                          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                            Latest Device
                          </p>
                          <p className="text-sm font-semibold text-foreground">
                            {filteredHistoryEvents[0]?.deviceId}
                          </p>
                        </CardContent>
                      </Card>
                    </div>

                    <Accordion type="multiple" className="w-full">
                      {paginatedHistoryDays.map(([dateKey, group]) => (
                        <AccordionItem key={dateKey} value={dateKey}>
                          <AccordionTrigger className="text-base font-semibold hover:no-underline">
                            {group.displayDate}
                          </AccordionTrigger>
                          <AccordionContent>
                            <div className="flex flex-col gap-8 pt-2">
                              {([1, 2, 3] as const).map((shiftNum) => {
                                const events = group.shifts[shiftNum]
                                if (events.length === 0) return null

                                return (
                                  <div key={shiftNum} className="space-y-3">
                                    <div className="flex flex-col gap-2 border-l-2 border-primary/40 pl-3 sm:flex-row sm:items-center sm:justify-between">
                                      <div>
                                        <h4 className="font-semibold text-foreground">
                                          Shift {shiftNum}
                                        </h4>
                                        <p className="text-xs text-muted-foreground">
                                          {getShiftTimeLabel(shiftNum)}
                                        </p>
                                      </div>
                                      <Badge variant="secondary" className="font-mono tabular-nums">
                                        Total Shift {shiftNum}: {events.length}
                                      </Badge>
                                    </div>

                                    <div className="grid gap-3 md:hidden">
                                      {events.map((event) => (
                                        <HistoryEventCard
                                          key={event.id}
                                          event={event}
                                          isAdmin={isAdmin}
                                          onEdit={setEditingEvent}
                                          onDelete={setDeletingEventId}
                                        />
                                      ))}
                                    </div>

                                    <div className="-mx-3 hidden overflow-x-auto px-3 md:block">
                                    <Table className="min-w-[640px]">
                                      <TableHeader>
                                        <TableRow className="hover:bg-transparent">
                                          <TableHead className="w-[180px]">Time</TableHead>
                                          <TableHead>Device</TableHead>
                                          <TableHead className="hidden lg:table-cell">Location</TableHead>
                                          <TableHead className="hidden lg:table-cell">Firmware</TableHead>
                                          <TableHead>Alarm</TableHead>
                                          {isAdmin && <TableHead className="w-[50px]"></TableHead>}
                                        </TableRow>
                                      </TableHeader>
                                      <TableBody>
                                        {events.map((event) => (
                                          <TableRow key={event.id}>
                                            <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                                              {formatHistoryTimestamp(event.eventAt)}
                                            </TableCell>
                                            <TableCell className="text-sm font-medium text-foreground">
                                              {event.deviceId}
                                            </TableCell>
                                            <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
                                              {event.location || "-"}
                                            </TableCell>
                                            <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
                                              {event.firmware || "-"}
                                            </TableCell>
                                            <TableCell>
                                              <Badge
                                                variant={
                                                  event.alarmLevel >= 15 ? "destructive" : "secondary"
                                                }
                                                className="whitespace-nowrap"
                                              >
                                                {event.alarmLevel >= 15
                                                  ? "OVERDUE"
                                                  : `Level ${event.alarmLevel}`}
                                              </Badge>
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
                                                    <DropdownMenuItem onClick={() => setEditingEvent(event)}>
                                                      <Pencil className="mr-2 h-4 w-4" />
                                                      Edit
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem
                                                      onClick={() => setDeletingEventId(event.id)}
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
                            </div>
                          </AccordionContent>
                        </AccordionItem>
                      ))}
                    </Accordion>

                    {historyDays.length > 0 && totalHistoryPages > 1 && (
                      <div className="flex justify-center overflow-x-auto pb-1">
                        <Pagination>
                          <PaginationContent>
                            <PaginationItem>
                              <PaginationPrevious
                                href="#"
                                onClick={(event) => {
                                  event.preventDefault()
                                  if (safeHistoryPage > 1) {
                                    setHistoryPage(safeHistoryPage - 1)
                                  }
                                }}
                                className={cn(
                                  safeHistoryPage <= 1 && "pointer-events-none opacity-50"
                                )}
                                aria-disabled={safeHistoryPage <= 1}
                              />
                            </PaginationItem>

                            <div className="hidden sm:contents">
                              {generatePageNumbers(safeHistoryPage, totalHistoryPages).map(
                                (pageNum, idx) =>
                                  pageNum === "..." ? (
                                    <PaginationItem key={`ellipsis-${idx}`}>
                                      <PaginationEllipsis />
                                    </PaginationItem>
                                  ) : (
                                    <PaginationItem key={pageNum}>
                                      <PaginationLink
                                        href="#"
                                        onClick={(event) => {
                                          event.preventDefault()
                                          setHistoryPage(pageNum as number)
                                        }}
                                        isActive={safeHistoryPage === pageNum}
                                      >
                                        {pageNum}
                                      </PaginationLink>
                                    </PaginationItem>
                                  )
                              )}
                            </div>

                            <div className="flex items-center px-2 text-sm text-muted-foreground sm:hidden">
                              Page {safeHistoryPage} of {totalHistoryPages}
                            </div>

                            <PaginationItem>
                              <PaginationNext
                                href="#"
                                onClick={(event) => {
                                  event.preventDefault()
                                  if (safeHistoryPage < totalHistoryPages) {
                                    setHistoryPage(safeHistoryPage + 1)
                                  }
                                }}
                                className={cn(
                                  safeHistoryPage >= totalHistoryPages &&
                                    "pointer-events-none opacity-50"
                                )}
                                aria-disabled={safeHistoryPage >= totalHistoryPages}
                              />
                            </PaginationItem>
                          </PaginationContent>
                        </Pagination>
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="settings" className="space-y-6">
            <SettingsPlaceholder />
          </TabsContent>
        </Tabs>
      </div>

      <Dialog open={!!editingEvent} onOpenChange={(open) => !open && setEditingEvent(null)}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Edit Event</DialogTitle>
            <DialogDescription>
              Make changes to the event details here. Click save when you&apos;re done.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUpdateEvent}>
            <div className="grid gap-4 py-4">
              <div className="grid gap-2 sm:grid-cols-[120px_1fr] sm:items-center sm:gap-4">
                <Label htmlFor="location">
                  Location
                </Label>
                <Input
                  id="location"
                  value={editingEvent?.location || ""}
                  onChange={(e) =>
                    setEditingEvent((prev) =>
                      prev ? { ...prev, location: e.target.value } : null
                    )
                  }
                  className="h-11"
                />
              </div>
              <div className="grid gap-2 sm:grid-cols-[120px_1fr] sm:items-center sm:gap-4">
                <Label htmlFor="firmware">
                  Firmware
                </Label>
                <Input
                  id="firmware"
                  value={editingEvent?.firmware || ""}
                  onChange={(e) =>
                    setEditingEvent((prev) =>
                      prev ? { ...prev, firmware: e.target.value } : null
                    )
                  }
                  className="h-11"
                />
              </div>
              <div className="grid gap-2 sm:grid-cols-[120px_1fr] sm:items-center sm:gap-4">
                <Label htmlFor="alarmLevel">
                  Alarm Level
                </Label>
                <Input
                  id="alarmLevel"
                  type="number"
                  value={editingEvent?.alarmLevel || 0}
                  onChange={(e) =>
                    setEditingEvent((prev) =>
                      prev ? { ...prev, alarmLevel: Number(e.target.value) } : null
                    )
                  }
                  className="h-11"
                />
              </div>
            </div>
            <DialogFooter className="[&>button]:w-full sm:[&>button]:w-auto">
              <Button type="submit">Save changes</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!deletingEventId}
        onOpenChange={(open) => !open && setDeletingEventId(null)}
      >
        <AlertDialogContent className="max-h-[calc(100vh-2rem)] overflow-y-auto">
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete this event from the
              history log.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="[&>button]:w-full sm:[&>button]:w-auto">
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteEvent}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!!deletingDeviceId}
        onOpenChange={(open) => {
          if (!open && !deleteDeviceLoading) {
            setDeletingDeviceId(null)
          }
        }}
      >
        <AlertDialogContent className="max-h-[calc(100vh-2rem)] overflow-y-auto">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete device?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the device
              {" "}
              <span className="font-semibold text-foreground">
                {selectedDevice?.info?.name || deletingDeviceId}
              </span>
              {" "}and all of its history events.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
            <div className="grid gap-1 sm:grid-cols-[90px_1fr] sm:items-start sm:gap-3">
              <span className="text-muted-foreground">Device ID</span>
              <span className="break-all font-medium text-foreground sm:text-right">
                {selectedDevice?.id || deletingDeviceId}
              </span>
            </div>
            <div className="grid gap-1 sm:grid-cols-[90px_1fr] sm:items-start sm:gap-3">
              <span className="text-muted-foreground">Location</span>
              <span className="break-words font-medium text-foreground sm:text-right">
                {selectedDevice?.info?.location || "-"}
              </span>
            </div>
            <div className="grid gap-1 sm:grid-cols-[90px_1fr] sm:items-start sm:gap-3">
              <span className="text-muted-foreground">Firmware</span>
              <span className="break-all font-medium text-foreground sm:text-right">
                {selectedDevice?.info?.firmware || "-"}
              </span>
            </div>
          </div>
          <AlertDialogFooter className="[&>button]:w-full sm:[&>button]:w-auto">
            <AlertDialogCancel disabled={deleteDeviceLoading}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteDevice}
              disabled={deleteDeviceLoading}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteDeviceLoading ? "Deleting..." : "Delete Device"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
