"use client"

import { createElement, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { format, subDays } from "date-fns"
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CalendarIcon,
  Download,
  Fan,
  History,
  Info,
  Loader2,
  MapPin,
  MoreHorizontal,
  Pencil,
  Power,
  Search,
  Settings,
  Signal,
  Thermometer,
  Trash2,
  Wifi,
  X,
} from "lucide-react"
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
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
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
import { Progress } from "@/components/ui/progress"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  getAccentClasses,
  type AccentColor,
} from "@/lib/constants/project-config"
import {
  createActivityLog,
  type ActivityLogPayload,
} from "@/lib/firebase/activity"
import {
  deleteCoolerMonitorHistoryEvent,
  getAllCoolerMonitorHistory,
  subscribeCoolerMonitorHistory,
  updateCoolerMonitorHistoryEvent,
  type CoolerMonitorHistoryEvent,
} from "@/lib/firebase/cooler-monitor-history"
import {
  CoolerMonitorControlState,
  CoolerMonitorDeviceSnapshot,
  resetCoolerMonitorControlState,
  sendCoolerMonitorPowerPulse,
  setCoolerMonitorFeedbackSettings,
  setCoolerMonitorPulseMs,
  setCoolerMonitorTimeoutMs,
  subscribeCoolerMonitorControl,
  subscribeCoolerMonitorDevices,
} from "@/lib/firebase/cooler-monitor"
import { useAuth } from "@/lib/firebase/auth-context"
import { useRole } from "@/lib/hooks/use-role"
import { generatePageNumbers } from "@/lib/hooks/use-projects-filter"
import { exportToExcel } from "@/lib/utils/excel"
import { cn } from "@/lib/utils"
import { getIconComponent } from "@/lib/utils/icon-mapper"

interface CoolerMonitorDashboardProps {
  projectName: string
  projectDescription: string
  iconName: string
  accentColor: AccentColor
}

const ONLINE_THRESHOLD_MS = 120_000
const CONTROL_TIMEOUT_DEFAULT_MS = 15_000
const CONTROL_TIMEOUT_MAX_MS = 120_000
const ITEMS_PER_PAGE = 8
const HISTORY_DAYS_PER_PAGE = 7
const RELAY_PULSE_DEFAULT_MS = 200
const RELAY_PULSE_MAX_MS = 5000
const FEEDBACK_THRESHOLD_DEFAULT = 2000
const FEEDBACK_THRESHOLD_MAX = 4095
const FEEDBACK_ADC_MAX = 4096
const FEEDBACK_VOLTAGE_MAX = 3.3
const FEEDBACK_MODE_DIGITAL = 0
const FEEDBACK_MODE_ANALOG = 1
const FEEDBACK_ACTIVE_HIGH = 1
const FEEDBACK_ACTIVE_LOW = 0
const COOLER_MONITOR_PROJECT_ID = "cooler-monitor"

type ActivityLogEntry = Omit<
  ActivityLogPayload,
  "projectId" | "projectName" | "userId" | "userName" | "userEmail" | "role"
>

function formatTimestamp(timestamp?: number) {
  if (!timestamp) return "Waiting for signal"
  return new Date(timestamp).toLocaleString()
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

function formatHistoryTimestamp(eventAt?: CoolerMonitorHistoryEvent["eventAt"]) {
  if (!eventAt) {
    return "-"
  }
  return eventAt.toDate().toLocaleString()
}

function formatControlTimestamp(timestamp?: number) {
  if (!timestamp) {
    return "-"
  }
  const timeValue = Number(timestamp)
  if (!Number.isFinite(timeValue)) {
    return "-"
  }
  return new Date(timeValue).toLocaleString()
}

function formatFeedbackVoltage(adc: number) {
  const safeAdc = Math.max(0, Math.min(FEEDBACK_ADC_MAX, Math.floor(adc)))
  const voltage = (safeAdc / FEEDBACK_ADC_MAX) * FEEDBACK_VOLTAGE_MAX
  return `${voltage.toFixed(2)} V`
}

function formatFeedbackPercent(adc: number) {
  const safeAdc = Math.max(0, Math.min(FEEDBACK_ADC_MAX, Math.floor(adc)))
  return Math.round((safeAdc / FEEDBACK_ADC_MAX) * 100)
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

// LED Indicator Component
function LedIndicator({ state }: { state: "on" | "off" | "blink" }) {
  const isBlinking = state === "blink"
  const isOn = state === "on"
  const isOff = state === "off"

  return (
    <div className="flex flex-col items-center justify-center gap-4">
      <div className="relative flex h-32 w-32 items-center justify-center rounded-full bg-slate-900 shadow-inner ring-4 ring-slate-800">
        {/* Glow effect */}
        <div
          className={cn(
            "absolute inset-0 rounded-full opacity-50 blur-xl transition-all duration-300",
            isOn && "bg-emerald-500 opacity-60",
            isBlinking && "animate-pulse bg-red-500 opacity-80",
            isOff && "opacity-0"
          )}
        />
        
        {/* Actual LED Light */}
        <div
          className={cn(
            "h-24 w-24 rounded-full border-4 border-slate-700 shadow-lg transition-all duration-300",
            isOn && "bg-emerald-500 shadow-[0_0_50px_rgba(16,185,129,0.6)]",
            isBlinking && "animate-pulse bg-red-500 shadow-[0_0_50px_rgba(239,68,68,0.8)]",
            isOff && "bg-slate-800"
          )}
        >
          {/* Reflection/Shine */}
          <div className="absolute left-6 top-6 h-8 w-12 -rotate-45 rounded-full bg-white/20 blur-sm" />
        </div>
      </div>
      
      <Badge
        className={cn(
          "h-8 px-4 text-base font-semibold uppercase tracking-wider",
          isOn && "bg-emerald-500 hover:bg-emerald-600",
          isBlinking && "bg-red-500 hover:bg-red-600",
          isOff && "bg-slate-500 hover:bg-slate-600"
        )}
      >
        {isBlinking ? "ALARM / ERROR" : isOn ? "AC RUNNING" : "AC STOPPED"}
      </Badge>
    </div>
  )
}

function DeviceCard({
  device,
  isSelected,
  onSelect,
  now,
  updateState,
}: {
  device: CoolerMonitorDeviceSnapshot
  isSelected: boolean
  onSelect: (id: string) => void
  now: number
  updateState: "flash" | null
}) {
  const ledState = device.status?.ledState || "off"
  const isBlinking = ledState === "blink"
  const isOn = ledState === "on"
  const isOnline = isDeviceOnline(device.status?.timestamp, now)
  const safeUpdateState = isBlinking ? null : updateState

  return (
    <Card
      onClick={() => onSelect(device.id)}
      data-update={safeUpdateState ?? undefined}
      className={cn(
        "cursor-pointer border-border/60 transition-all hover:border-primary/40 hover:shadow-md",
        "transition-colors transition-shadow duration-500 ease-out motion-reduce:transition-none",
        "data-[update=flash]:bg-primary/10 data-[update=flash]:ring-2 data-[update=flash]:ring-primary/60",
        isSelected && "border-primary ring-1 ring-primary",
        isBlinking && "animate-pulse border-red-500/50 bg-red-500/5"
      )}
    >
      <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
        <div className="space-y-1">
          <CardTitle className="text-base font-medium">
            {device.info?.name || device.id}
          </CardTitle>
          <div className="flex items-center text-xs text-muted-foreground">
            <MapPin className="mr-1 h-3 w-3" />
            {device.info?.location || "Unknown Location"}
          </div>
        </div>
        <div
          className={cn(
            "h-3 w-3 rounded-full shadow-sm",
            isOn && "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]",
            isBlinking && "bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.8)]",
            ledState === "off" && "bg-slate-300 dark:bg-slate-700"
          )}
        />
      </CardHeader>
      <CardContent>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>Firmware: {device.info?.firmware || "-"}</span>
          <Badge
            variant={isOnline ? "secondary" : "outline"}
            className={cn("h-6 px-2 text-[10px] uppercase", !isOnline && "text-muted-foreground")}
          >
            {isOnline ? "Online" : "Offline"}
          </Badge>
        </div>
      </CardContent>
    </Card>
  )
}

function DeviceDetail({
  device,
  onBack,
  now,
  onLogActivity,
}: {
  device: CoolerMonitorDeviceSnapshot
  onBack: () => void
  now: number
  onLogActivity: (payload: ActivityLogEntry) => void
}) {
  const ledState = device.status?.ledState || "off"
  const lastUpdate = formatTimestamp(device.status?.timestamp)
  const isAlarm = ledState === "blink"
  const isOnline = isDeviceOnline(device.status?.timestamp, now)
  const [powerLoading, setPowerLoading] = useState(false)
  const [controlCommand, setControlCommand] = useState<CoolerMonitorControlState>({ state: 0 })
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null)
  const [cooldownNow, setCooldownNow] = useState(() => Date.now())
  const lastResetRequestAtRef = useRef<number | null>(null)
  const controlTimeoutMs = useMemo(() => {
    const timeoutMs = controlCommand.timeoutMs
    return timeoutMs && timeoutMs > 0 ? timeoutMs : CONTROL_TIMEOUT_DEFAULT_MS
  }, [controlCommand.timeoutMs])

  const handlePowerPulse = async () => {
    if (powerLoading) {
      return
    }
    if (!isOnline) {
      return
    }

    try {
      setPowerLoading(true)
      await sendCoolerMonitorPowerPulse(device.id)
      setCooldownUntil(Date.now() + controlTimeoutMs)
      toast.success("Power button sent")
      onLogActivity({
        action: "power_pulse",
        entityType: "device",
        entityId: device.id,
        metadata: {
          isOnline,
        },
      })
    } catch (error) {
      console.error("Failed to send power pulse", error)
      toast.error("Failed to send power command")
    } finally {
      setPowerLoading(false)
    }
  }

  useEffect(() => {
    const unsubscribe = subscribeCoolerMonitorControl(
      device.id,
      (control) => {
        setControlCommand(control)
      },
      (error) => {
        console.error("Failed to read control status", error)
      }
    )

    return () => unsubscribe()
  }, [device.id])

  useEffect(() => {
    if (!cooldownUntil) {
      return
    }

    setCooldownNow(Date.now())
    const interval = window.setInterval(() => {
      const nowValue = Date.now()
      setCooldownNow(nowValue)
      if (nowValue >= cooldownUntil) {
        setCooldownUntil(null)
      }
    }, 1000)

    return () => window.clearInterval(interval)
  }, [cooldownUntil])

  const controlStatus = useMemo(() => {
    const requestedAt = controlCommand.lastRequestedAt
    if (controlCommand.state === 1) {
      const ackedAt = controlCommand.lastAckedAt
      if (ackedAt && requestedAt && ackedAt >= requestedAt) {
        return "completed"
      }
      if (requestedAt && now - requestedAt > controlTimeoutMs) {
        return "timeout"
      }
      return "pending"
    }

    return "idle"
  }, [controlCommand, controlTimeoutMs, now])

  useEffect(() => {
    if ((controlStatus === "completed" || controlStatus === "idle") && cooldownUntil) {
      setCooldownUntil(null)
    }
  }, [controlStatus, cooldownUntil])

  useEffect(() => {
    if (controlStatus !== "timeout") {
      return
    }
    if (controlCommand.state !== 1) {
      return
    }

    const requestedAt = controlCommand.lastRequestedAt
    if (!requestedAt) {
      return
    }
    if (lastResetRequestAtRef.current === requestedAt) {
      return
    }

    lastResetRequestAtRef.current = requestedAt
    resetCoolerMonitorControlState(device.id, requestedAt).catch((error) => {
      console.error("Failed to reset control state", error)
      toast.error("Failed to reset control timeout")
    })
  }, [controlCommand.lastRequestedAt, controlCommand.state, controlStatus, device.id])

  useEffect(() => {
    if (controlStatus !== "completed") {
      return
    }
    const requestedAt = controlCommand.lastRequestedAt
    if (!requestedAt) {
      return
    }
    if (lastResetRequestAtRef.current === requestedAt) {
      return
    }
    lastResetRequestAtRef.current = requestedAt
    resetCoolerMonitorControlState(device.id, requestedAt).catch((error) => {
      console.error("Failed to cleanup control state", error)
    })
  }, [controlCommand.lastRequestedAt, controlStatus, device.id])

  const isCooldown = cooldownUntil !== null && cooldownNow < cooldownUntil
  const remainingCooldown = isCooldown
    ? Math.max(1, Math.ceil((cooldownUntil - cooldownNow) / 1000))
    : 0
  const showStatus = isOnline
  const showAlarm = showStatus && isAlarm

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Button
            variant="ghost"
            size="sm"
            onClick={onBack}
            className="-ml-2 h-8 text-muted-foreground lg:hidden"
          >
             <ArrowLeft className="mr-2 h-4 w-4" /> Back to List
          </Button>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight">
            {device.info?.name || device.id}
          </h2>
          <p className="text-sm text-muted-foreground">
            {device.info?.location} • ID: {device.id}
          </p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
          {showAlarm && (
            <Badge variant="destructive" className="h-8 animate-pulse px-3">
              <AlertTriangle className="mr-2 h-4 w-4" />
              Check Controller
            </Badge>
          )}
          <Badge variant={isOnline ? "secondary" : "outline"} className="h-8">
            <Wifi className="mr-2 h-3 w-3" />
            {isOnline ? "Online" : "Offline"}
          </Badge>
        </div>
      </div>

      {showStatus ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card
            className={cn(
              "flex flex-col items-center justify-center py-10 transition-colors",
              showAlarm && "border-red-500/30 bg-red-500/5"
            )}
          >
            <LedIndicator state={ledState} />

            <div className="mt-8 text-center text-sm text-muted-foreground">
              <p className="mb-1 font-medium text-foreground">Status Interpretation</p>
              <p>Solid Green = Normal Operation</p>
              <p>Blinking Red = Controller Alarm / Fault</p>
              <p>Off = Unit Powered Down</p>
            </div>
          </Card>

          <div className="flex flex-col gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Activity className="h-4 w-4" /> Signal Telemetry
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between border-b pb-3 last:border-0 last:pb-0">
                  <span className="text-sm text-muted-foreground">Signal State</span>
                  <code className="rounded bg-muted px-2 py-0.5 text-sm font-semibold uppercase">
                    {ledState}
                  </code>
                </div>
                <div className="flex items-center justify-between border-b pb-3 last:border-0 last:pb-0">
                  <span className="text-sm text-muted-foreground">Last Received</span>
                  <span className="text-sm font-medium">{lastUpdate}</span>
                </div>
                <div className="flex items-center justify-between border-b pb-3 last:border-0 last:pb-0">
                  <span className="text-sm text-muted-foreground">Firmware Version</span>
                  <span className="text-sm font-medium">
                    {device.info?.firmware || "Unknown"}
                  </span>
                </div>
                <div className="flex items-center justify-between border-b pb-3 last:border-0 last:pb-0">
                  <span className="text-sm text-muted-foreground">Controller Type</span>
                  <span className="text-sm font-medium">LED Optocoupler Interface</span>
                </div>
              </CardContent>
            </Card>

            {showAlarm && (
              <Card className="border-red-200 bg-red-50 dark:border-red-900/30 dark:bg-red-900/10">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-red-600 dark:text-red-400">
                    <AlertTriangle className="h-5 w-5" />
                    Active Alarm Detected
                  </CardTitle>
                  <CardDescription className="text-red-600/80 dark:text-red-400/80">
                    The controller LED is blinking, indicating a fault condition on the AC unit.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  <p className="text-sm font-medium">Recommended Actions:</p>
                  <ul className="list-inside list-disc text-sm text-muted-foreground">
                    <li>Check AC unit power supply</li>
                    <li>Inspect physical controller display for error codes</li>
                    <li>Verify cooler room temperature manually</li>
                  </ul>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      ) : (
        <Card className="border-dashed bg-muted/30">
          <CardContent className="flex flex-col items-center justify-center gap-2 py-10 text-center sm:py-12">
            <div className="rounded-full bg-muted p-3">
              <Wifi className="h-5 w-5 text-muted-foreground" />
            </div>
            <p className="text-sm font-semibold text-foreground">Device offline</p>
            <p className="max-w-md text-sm text-muted-foreground">
              Status information is hidden while the device is offline to prevent confusion.
            </p>
            <p className="text-xs text-muted-foreground">Last received: {lastUpdate}</p>
          </CardContent>
        </Card>
      )}

      <Card className="border-border/60">
        <CardHeader className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-base">
            <Power className="h-4 w-4" />
            Remote Control
          </CardTitle>
          <CardDescription>
            Virtual momentary power button. Use to trigger a short relay pulse.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {controlStatus === "pending" && (
                <Badge variant="secondary">Pending</Badge>
              )}
              {isCooldown && (
                <Badge variant="secondary">Cooldown {remainingCooldown}s</Badge>
              )}
              {controlStatus === "completed" && (
                <Badge variant="secondary" className="bg-emerald-500/10 text-emerald-600">Completed</Badge>
              )}
              {controlStatus === "timeout" && (
                <Badge variant="destructive">Timed out</Badge>
              )}
              {controlStatus === "idle" && (
                <Badge variant="outline" className="text-muted-foreground">
                  No command yet
                </Badge>
              )}
            </div>
            <div className="text-sm text-muted-foreground">
              {controlStatus === "pending" && (
                <>Requested at {formatControlTimestamp(controlCommand.lastRequestedAt)}</>
              )}
              {controlStatus === "completed" && "Command acknowledged by device."}
              {controlStatus === "timeout" && "Timed out"}
              {controlStatus === "idle" &&
                (isOnline
                  ? "Device ready for remote control."
                  : "Device offline. Remote control disabled.")}
            </div>
          </div>
          <Button
            onClick={handlePowerPulse}
            disabled={powerLoading || isCooldown || !isOnline}
            className="w-full sm:w-auto"
          >
            <Power className="mr-2 h-4 w-4" />
            {powerLoading
              ? "Sending..."
              : isCooldown
                ? `Waiting ${remainingCooldown}s`
                : "Power Button"}
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}

export function CoolerMonitorDashboard({
  projectName,
  projectDescription,
  iconName,
  accentColor,
}: CoolerMonitorDashboardProps) {
  const { user, userProfile } = useAuth()
  const [devices, setDevices] = useState<CoolerMonitorDeviceSnapshot[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null)
  const [deviceSearchQuery, setDeviceSearchQuery] = useState("")
  const [devicePage, setDevicePage] = useState(1)
  const [historyEvents, setHistoryEvents] = useState<CoolerMonitorHistoryEvent[]>([])
  const [historyLoading, setHistoryLoading] = useState(true)
  const [historyError, setHistoryError] = useState<string | null>(null)
  const [historySearchQuery, setHistorySearchQuery] = useState("")
  const [historyPage, setHistoryPage] = useState(1)
  const [activeTab, setActiveTab] = useState("devices")
  const [now, setNow] = useState(() => Date.now())
  const [updateStates, setUpdateStates] = useState<Record<string, "flash">>({})
  const [settingsDeviceId, setSettingsDeviceId] = useState<string | null>(null)
  const [settingsControl, setSettingsControl] = useState<CoolerMonitorControlState>({
    state: 0,
    pulseMs: null,
    timeoutMs: null,
    feedbackMode: null,
    feedbackThreshold: null,
    feedbackActiveLevel: null,
  })
  const [pulseInput, setPulseInput] = useState("")
  const [pulseDirty, setPulseDirty] = useState(false)
  const [pulseSaving, setPulseSaving] = useState(false)
  const [timeoutInput, setTimeoutInput] = useState("")
  const [timeoutDirty, setTimeoutDirty] = useState(false)
  const [timeoutSaving, setTimeoutSaving] = useState(false)
  const [feedbackModeInput, setFeedbackModeInput] = useState<"digital" | "analog">("digital")
  const [feedbackThresholdInput, setFeedbackThresholdInput] = useState("")
  const [feedbackActiveLevelInput, setFeedbackActiveLevelInput] = useState<"high" | "low">("high")
  const [feedbackDirty, setFeedbackDirty] = useState(false)
  const [feedbackSaving, setFeedbackSaving] = useState(false)
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: subDays(new Date(), 7),
    to: new Date(),
  })
  const [exportLoading, setExportLoading] = useState(false)
  const [editingEvent, setEditingEvent] = useState<CoolerMonitorHistoryEvent | null>(null)
  const [editingEventSnapshot, setEditingEventSnapshot] = useState<CoolerMonitorHistoryEvent | null>(null)
  const [deletingEvent, setDeletingEvent] = useState<CoolerMonitorHistoryEvent | null>(null)
  const [showAccessDenied, setShowAccessDenied] = useState(false)

  // Refs for realtime notification logic
  const lastHistoryEventIdRef = useRef<string | null>(null)
  const isFirstHistoryLoadRef = useRef(true)
  const isFirstDeviceLoadRef = useRef(true)
  const lastDeviceFingerprintRef = useRef<Map<string, string>>(new Map())
  const updatePulseTimersRef = useRef<Map<string, number>>(new Map())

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

  const { isAdmin } = useRole()
  const accent = getAccentClasses(accentColor)
  const iconElement = useMemo(
    () => createElement(getIconComponent(iconName), { className: cn("h-6 w-6", accent.text) }),
    [accent.text, iconName]
  )

  const logActivity = async (payload: ActivityLogEntry) => {
    if (!user) {
      return
    }

    const activityPayload: ActivityLogPayload = {
      projectId: COOLER_MONITOR_PROJECT_ID,
      projectName,
      userId: user.uid,
      userName: userProfile?.fullName || user.displayName || "Unknown User",
      userEmail: userProfile?.email || user.email || undefined,
      role: userProfile?.role,
      ...payload,
    }

    try {
      await createActivityLog(COOLER_MONITOR_PROJECT_ID, activityPayload)
    } catch (error) {
      console.error("Failed to write activity log", error)
    }
  }

  useEffect(() => {
    const unsubscribe = subscribeCoolerMonitorDevices(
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
        
        // Auto-select first device if none selected and devices exist
        if (!selectedDeviceId && data.length > 0 && window.innerWidth >= 1024) {
           setSelectedDeviceId(data[0].id)
        }

        if (!settingsDeviceId && data.length > 0) {
          setSettingsDeviceId(selectedDeviceId ?? data[0].id)
        }
      },
      (err) => {
        setError(err.message)
        setLoading(false)
      }
    )
    return () => unsubscribe()
  }, [selectedDeviceId, settingsDeviceId])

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
    if (!dateRange?.from || !dateRange?.to) {
      return
    }

    const unsubscribe = subscribeCoolerMonitorHistory(
      "cooler-monitor",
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
      if (latestEvent.ledState === "blink") {
        toast.error("AC Controller Fault Detected!", {
          description: `Device ${latestEvent.deviceId} at ${latestEvent.location || "Unknown"} is reporting an alarm state.`,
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

  useEffect(() => {
    if (!settingsDeviceId) {
      return
    }

    const unsubscribe = subscribeCoolerMonitorControl(
      settingsDeviceId,
      (control) => {
        setSettingsControl(control)
      },
      (error) => {
        console.error("Failed to read control status", error)
      }
    )

    return () => unsubscribe()
  }, [settingsDeviceId])

  useEffect(() => {
    if (!settingsDeviceId) {
      return
    }
    setPulseDirty(false)
    setPulseInput("")
    setTimeoutDirty(false)
    setTimeoutInput("")
    setFeedbackDirty(false)
    setFeedbackModeInput("digital")
    setFeedbackThresholdInput("")
    setFeedbackActiveLevelInput("high")
    setSettingsControl({
      state: 0,
      pulseMs: null,
      timeoutMs: null,
      feedbackMode: null,
      feedbackThreshold: null,
      feedbackActiveLevel: null,
    })
  }, [settingsDeviceId])

  useEffect(() => {
    if (!settingsDeviceId || pulseDirty) {
      return
    }
    if (settingsControl.pulseMs) {
      setPulseInput(String(settingsControl.pulseMs))
    } else {
      setPulseInput("")
    }
  }, [settingsControl.pulseMs, settingsDeviceId, pulseDirty])

  useEffect(() => {
    if (!settingsDeviceId || timeoutDirty) {
      return
    }
    if (settingsControl.timeoutMs) {
      setTimeoutInput(String(settingsControl.timeoutMs))
    } else {
      setTimeoutInput("")
    }
  }, [settingsControl.timeoutMs, settingsDeviceId, timeoutDirty])

  useEffect(() => {
    if (!settingsDeviceId || feedbackDirty) {
      return
    }

    const modeValue =
      settingsControl.feedbackMode === FEEDBACK_MODE_ANALOG ? "analog" : "digital"
    setFeedbackModeInput(modeValue)

    const levelValue =
      settingsControl.feedbackActiveLevel === FEEDBACK_ACTIVE_LOW ? "low" : "high"
    setFeedbackActiveLevelInput(levelValue)

    if (settingsControl.feedbackThreshold) {
      setFeedbackThresholdInput(String(settingsControl.feedbackThreshold))
    } else {
      setFeedbackThresholdInput("")
    }
  }, [
    settingsControl.feedbackMode,
    settingsControl.feedbackThreshold,
    settingsControl.feedbackActiveLevel,
    settingsDeviceId,
    feedbackDirty,
  ])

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
      const shiftLabel = event.eventAt
        ? `shift ${getProductionShift(event.eventAt.toDate()).shift}`
        : ""
      const searchableText = [
        event.deviceId,
        event.location ?? "",
        event.firmware ?? "",
        event.ledState,
        String(event.wifiRSSI ?? ""),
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
        shifts: Record<number, CoolerMonitorHistoryEvent[]>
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
        device.status?.ledState ?? "",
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

  const settingsDevice = useMemo(() => {
    if (!settingsDeviceId) {
      return null
    }
    return devices.find((device) => device.id === settingsDeviceId) ?? null
  }, [devices, settingsDeviceId])

  const activePulseMs =
    settingsControl.pulseMs && settingsControl.pulseMs > 0
      ? settingsControl.pulseMs
      : RELAY_PULSE_DEFAULT_MS

  const activeTimeoutMs =
    settingsControl.timeoutMs && settingsControl.timeoutMs > 0
      ? settingsControl.timeoutMs
      : CONTROL_TIMEOUT_DEFAULT_MS

  const activeFeedbackMode =
    settingsControl.feedbackMode === FEEDBACK_MODE_ANALOG ? "analog" : "digital"
  const activeFeedbackThreshold =
    settingsControl.feedbackThreshold && settingsControl.feedbackThreshold > 0
      ? settingsControl.feedbackThreshold
      : FEEDBACK_THRESHOLD_DEFAULT
  const activeFeedbackLevel =
    settingsControl.feedbackActiveLevel === FEEDBACK_ACTIVE_LOW ? "Active Low" : "Active High"

  useEffect(() => {
    if (!selectedDeviceId || devices.length === 0) {
      return
    }
    const stillExists = devices.some((device) => device.id === selectedDeviceId)
    if (!stillExists) {
      setSelectedDeviceId(null)
    }
  }, [devices, selectedDeviceId])

  useEffect(() => {
    if (!settingsDeviceId || devices.length === 0) {
      return
    }
    const stillExists = devices.some((device) => device.id === settingsDeviceId)
    if (!stillExists) {
      setSettingsDeviceId(devices[0]?.id ?? null)
    }
  }, [devices, settingsDeviceId])

  const handleExport = async (type: "current" | "all") => {
    try {
      setExportLoading(true)
      let dataToExport: CoolerMonitorHistoryEvent[] = []
      let filename = `cooler-monitor-export-${format(new Date(), "yyyy-MM-dd")}`

      if (type === "current") {
        dataToExport = historyEvents
        if (dateRange?.from) {
          filename += `-custom-range`
        } else {
          filename += `-current-view`
        }
      } else {
        dataToExport = await getAllCoolerMonitorHistory("cooler-monitor")
        filename += `-all-history`
      }

      if (dataToExport.length === 0) {
        toast.error("No data available to export")
        return
      }

      const formattedData = dataToExport.map((event) => {
        const date = event.eventAt ? event.eventAt.toDate() : new Date()
        const { shift, displayDate } = getProductionShift(date)

        return {
          "Event Time": event.eventAt ? format(event.eventAt.toDate(), "yyyy-MM-dd HH:mm:ss") : "-",
          "Production Date": displayDate,
          Shift: shift,
          "Device ID": event.deviceId,
          "Device Location": event.location || "-",
          Firmware: event.firmware || "-",
          "LED State": event.ledState,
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

  const handleUpdateEvent = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!editingEvent) return

    try {
      await updateCoolerMonitorHistoryEvent("cooler-monitor", editingEvent.id, {
        location: editingEvent.location,
        firmware: editingEvent.firmware,
        ledState: editingEvent.ledState,
      })
      if (editingEventSnapshot) {
        void logActivity({
          action: "history_edit",
          entityType: "history_event",
          entityId: editingEvent.id,
          metadata: {
            before: {
              location: editingEventSnapshot.location ?? "",
              firmware: editingEventSnapshot.firmware ?? "",
              ledState: editingEventSnapshot.ledState,
            },
            after: {
              location: editingEvent.location ?? "",
              firmware: editingEvent.firmware ?? "",
              ledState: editingEvent.ledState,
            },
          },
        })
      }
      toast.success("Event updated successfully")
      setEditingEvent(null)
      setEditingEventSnapshot(null)
    } catch (error) {
      console.error("Update failed:", error)
      toast.error("Failed to update event")
    }
  }

  const handleDeleteEvent = async () => {
    if (!deletingEvent) return
    const eventToDelete = deletingEvent

    try {
      await deleteCoolerMonitorHistoryEvent("cooler-monitor", eventToDelete.id)
      void logActivity({
        action: "history_delete",
        entityType: "history_event",
        entityId: eventToDelete.id,
        metadata: {
          location: eventToDelete.location ?? "",
          firmware: eventToDelete.firmware ?? "",
          ledState: eventToDelete.ledState,
          deviceId: eventToDelete.deviceId,
          eventAt: eventToDelete.eventAt?.toDate().toISOString(),
        },
      })
      toast.success("Event deleted successfully")
      setDeletingEvent(null)
    } catch (error) {
      console.error("Delete failed:", error)
      toast.error("Failed to delete event")
    }
  }

  const handlePulseSave = async () => {
    if (!settingsDeviceId) {
      return
    }

    const rawValue = pulseInput.trim()
    let nextPulseMs: number | null = null

    if (rawValue.length > 0) {
      const parsed = Number(rawValue)
      if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) {
        toast.error("Pulse duration must be a whole number")
        return
      }
      if (parsed <= 0) {
        toast.error("Pulse duration must be greater than 0")
        return
      }
      if (parsed > RELAY_PULSE_MAX_MS) {
        toast.error(`Pulse duration must be ${RELAY_PULSE_MAX_MS} ms or less`)
        return
      }
      nextPulseMs = parsed
    } else {
      nextPulseMs = RELAY_PULSE_DEFAULT_MS
    }

    const previousPulseMs = settingsControl.pulseMs ?? RELAY_PULSE_DEFAULT_MS

    try {
      setPulseSaving(true)
      await setCoolerMonitorPulseMs(settingsDeviceId, nextPulseMs)
      setPulseDirty(false)
      void logActivity({
        action: "settings_update",
        entityType: "device",
        entityId: settingsDeviceId,
        metadata: {
          field: "pulseMs",
          before: previousPulseMs,
          after: nextPulseMs,
          usedDefault: nextPulseMs === RELAY_PULSE_DEFAULT_MS,
        },
      })
      toast.success(
        nextPulseMs === RELAY_PULSE_DEFAULT_MS
          ? "Pulse duration reset to default"
          : "Pulse duration updated"
      )
    } catch (error) {
      console.error("Failed to update pulse duration", error)
      toast.error("Failed to update pulse duration")
    } finally {
      setPulseSaving(false)
    }
  }

  const handleTimeoutSave = async () => {
    if (!settingsDeviceId) {
      return
    }

    const rawValue = timeoutInput.trim()
    let nextTimeoutMs: number | null = null

    if (rawValue.length > 0) {
      const parsed = Number(rawValue)
      if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) {
        toast.error("Timeout duration must be a whole number")
        return
      }
      if (parsed <= 0) {
        toast.error("Timeout duration must be greater than 0")
        return
      }
      if (parsed > CONTROL_TIMEOUT_MAX_MS) {
        toast.error(`Timeout duration must be ${CONTROL_TIMEOUT_MAX_MS} ms or less`)
        return
      }
      nextTimeoutMs = parsed
    } else {
      nextTimeoutMs = CONTROL_TIMEOUT_DEFAULT_MS
    }

    const previousTimeoutMs = settingsControl.timeoutMs ?? CONTROL_TIMEOUT_DEFAULT_MS

    try {
      setTimeoutSaving(true)
      await setCoolerMonitorTimeoutMs(settingsDeviceId, nextTimeoutMs)
      setTimeoutDirty(false)
      void logActivity({
        action: "settings_update",
        entityType: "device",
        entityId: settingsDeviceId,
        metadata: {
          field: "timeoutMs",
          before: previousTimeoutMs,
          after: nextTimeoutMs,
          usedDefault: nextTimeoutMs === CONTROL_TIMEOUT_DEFAULT_MS,
        },
      })
      toast.success(
        nextTimeoutMs === CONTROL_TIMEOUT_DEFAULT_MS
          ? "Timeout duration reset to default"
          : "Timeout duration updated"
      )
    } catch (error) {
      console.error("Failed to update timeout duration", error)
      toast.error("Failed to update timeout duration")
    } finally {
      setTimeoutSaving(false)
    }
  }

  const handleFeedbackSave = async () => {
    if (!settingsDeviceId) {
      return
    }

    const nextMode = feedbackModeInput === "analog" ? FEEDBACK_MODE_ANALOG : FEEDBACK_MODE_DIGITAL
    const nextActiveLevel =
      feedbackActiveLevelInput === "low" ? FEEDBACK_ACTIVE_LOW : FEEDBACK_ACTIVE_HIGH
    const rawThreshold = feedbackThresholdInput.trim()
    let nextThreshold = FEEDBACK_THRESHOLD_DEFAULT

    if (rawThreshold.length > 0) {
      const parsed = Number(rawThreshold)
      if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) {
        toast.error("Threshold must be a whole number")
        return
      }
      if (parsed <= 0) {
        toast.error("Threshold must be greater than 0")
        return
      }
      if (parsed > FEEDBACK_THRESHOLD_MAX) {
        toast.error(`Threshold must be ${FEEDBACK_THRESHOLD_MAX} or less`)
        return
      }
      nextThreshold = parsed
    }

    const previousFeedback = {
      mode: activeFeedbackMode,
      threshold: activeFeedbackThreshold,
      activeLevel: activeFeedbackLevel,
    }

    try {
      setFeedbackSaving(true)
      await setCoolerMonitorFeedbackSettings(
        settingsDeviceId,
        nextMode,
        nextThreshold,
        nextActiveLevel
      )
      setFeedbackDirty(false)
      void logActivity({
        action: "settings_update",
        entityType: "device",
        entityId: settingsDeviceId,
        metadata: {
          field: "feedback",
          before: previousFeedback,
          after: {
            mode: feedbackModeInput,
            threshold: nextThreshold,
            activeLevel: feedbackActiveLevelInput,
          },
        },
      })
      toast.success("Feedback settings updated")
    } catch (error) {
      console.error("Failed to update feedback settings", error)
      toast.error("Failed to update feedback settings")
    } finally {
      setFeedbackSaving(false)
    }
  }

  // Responsive: On mobile/tablet, detailed view might be separate or below. 
  // For simplicity, we toggle views on small screens, split on large.
  return (
    <div className="px-4 pb-10 pt-6 sm:px-6 lg:px-10">
      <Button variant="ghost" asChild className="mb-6">
        <Link href="/projects">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Projects
        </Link>
      </Button>

      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div
              className={cn(
                "flex h-12 w-12 items-center justify-center rounded-2xl",
                accent.bg
              )}
            >
              {iconElement}
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-muted-foreground">
                HVAC Monitoring
              </p>
              <h1 className="text-2xl font-semibold text-foreground sm:text-3xl">
                {projectName}
              </h1>
              <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">
                {projectDescription}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="h-7 gap-1">
              <Signal className="h-3 w-3 text-emerald-500" /> Realtime
            </Badge>
            <Badge variant="secondary" className="h-7">
              {devices.length} Units
            </Badge>
          </div>
        </div>

        <Tabs
          value={activeTab}
          onValueChange={(value) => {
            if (value === "settings" && !isAdmin) {
              setShowAccessDenied(true)
              return
            }
            setActiveTab(value)
          }}
          className="space-y-4"
        >
          <TabsList className="w-full justify-start sm:w-auto">
            <TabsTrigger value="devices">Devices</TabsTrigger>
            <TabsTrigger value="history">History</TabsTrigger>
            <TabsTrigger value="settings">Settings</TabsTrigger>
          </TabsList>

          <TabsContent value="devices" className="space-y-6">
            {error && (
              <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive">
                Sync Error: {error}
              </div>
            )}

            {loading ? (
              <div className="flex h-[400px] flex-col items-center justify-center text-muted-foreground">
                <Loader2 className="mb-4 h-8 w-8 animate-spin text-primary" />
                <p>Scanning for AC controllers...</p>
              </div>
            ) : devices.length === 0 ? (
              <Card className="border-border/60">
                <CardContent className="flex flex-col items-center justify-center p-12 text-center">
                  <div className="rounded-full bg-muted p-4">
                    <Fan className="h-8 w-8 text-muted-foreground" />
                  </div>
                  <h3 className="mt-4 text-lg font-semibold">No Units Found</h3>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Please ensure the LED controllers are powered and connected to the network.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
                <div className={cn("space-y-4", selectedDeviceId ? "hidden lg:block" : "block")}> 
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-medium text-muted-foreground">Detected Units</h3>
                  </div>
                  <div className="space-y-3">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        placeholder="Search units by name, ID, location..."
                        value={deviceSearchQuery}
                        onChange={(event) => {
                          setDeviceSearchQuery(event.target.value)
                          setDevicePage(1)
                        }}
                        className="pl-9 pr-9"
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
                    <p className="text-xs text-muted-foreground">
                      {deviceSearchQuery
                        ? `Showing ${filteredDevices.length} of ${devices.length} units`
                        : `${devices.length} units total`}
                    </p>
                  </div>

                  {filteredDevices.length === 0 ? (
                    <Card className="border-border/60">
                      <CardContent className="space-y-2 p-4 text-sm text-muted-foreground">
                        <p>No units match your search.</p>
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
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                      {paginatedDevices.map((device) => (
                        <DeviceCard
                          key={device.id}
                          device={device}
                          isSelected={device.id === selectedDeviceId}
                          onSelect={(id) => setSelectedDeviceId(id)}
                          now={now}
                          updateState={updateStates[device.id] ?? null}
                        />
                      ))}
                    </div>
                  )}

                  {filteredDevices.length > 0 && totalDevicePages > 1 && (
                    <div className="flex justify-center">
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

                <div className={cn("lg:block", !selectedDeviceId ? "hidden lg:block" : "block")}>
                      {selectedDevice ? (
                    <DeviceDetail
                      device={selectedDevice}
                      onBack={() => setSelectedDeviceId(null)}
                      now={now}
                      onLogActivity={logActivity}
                    />
                  ) : (
                    <Card className="flex h-full min-h-[280px] flex-col items-center justify-center border-dashed bg-muted/30 text-center md:min-h-[400px]">
                      <div className="rounded-full bg-muted p-4">
                        <Thermometer className="h-8 w-8 text-muted-foreground" />
                      </div>
                      <h3 className="mt-4 text-lg font-semibold">Select a Unit</h3>
                      <p className="max-w-xs text-sm text-muted-foreground">
                        Select an AC controller from the list to view its realtime status and diagnostics.
                      </p>
                    </Card>
                  )}
                </div>
              </div>
            )}
          </TabsContent>

          <TabsContent value="history" className="space-y-6">
            <Card className="border-border/60">
              <CardHeader className="flex flex-col gap-4 space-y-0 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <History className="h-4 w-4" />
                    History & Fault Events
                  </CardTitle>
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
                <div className="flex w-full min-w-0 flex-col gap-2 sm:w-auto sm:flex-row sm:items-center sm:flex-wrap">
                  <div className="relative w-full sm:w-[240px]">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      placeholder="Search history..."
                      value={historySearchQuery}
                      onChange={(event) => {
                        setHistorySearchQuery(event.target.value)
                        setHistoryPage(1)
                      }}
                      className="pl-9 pr-9"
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
                      <Button variant="outline" disabled={exportLoading} className="w-full sm:w-auto">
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
                        onSelect={(range) => {
                          setDateRange(range)
                          setHistoryPage(1)
                        }}
                        numberOfMonths={2}
                      />
                    </PopoverContent>
                  </Popover>
                </div>
              </CardHeader>
              <CardContent className="space-y-6 text-sm">
                {historyError ? (
                  <p className="text-sm text-destructive">Failed to load history: {historyError}</p>
                ) : historyLoading ? (
                  <p className="text-sm text-muted-foreground">Loading history...</p>
                ) : historyEvents.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No fault events recorded yet.</p>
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
                  <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
                    <div className="min-w-0 space-y-4">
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
                      <Card className="border-border/60">
                        <CardContent className="space-y-1 p-4">
                          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                            Latest Device
                          </p>
                          <p className="text-sm font-semibold text-foreground">
                            {filteredHistoryEvents[0]?.deviceId}
                          </p>
                        </CardContent>
                      </Card>
                      <Card className="border-border/60">
                        <CardContent className="space-y-2 p-4">
                          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                            Last Status
                          </p>
                          <div className="flex items-center gap-2">
                            <Badge
                              variant={
                                filteredHistoryEvents[0]?.ledState === "blink"
                                  ? "destructive"
                                  : "secondary"
                              }
                              className="uppercase"
                            >
                              {filteredHistoryEvents[0]?.ledState || "-"}
                            </Badge>
                            <span className="text-xs text-muted-foreground">
                              {filteredHistoryEvents[0]?.location || "Unknown location"}
                            </span>
                          </div>
                        </CardContent>
                      </Card>
                    </div>

                    <div className="min-w-0 space-y-4">
                      <p className="text-xs text-muted-foreground">
                        Showing {paginatedHistoryDays.length} of {historyDays.length} days
                      </p>
                      {paginatedHistoryDays.map(([dateKey, group]) => (
                        <Card key={dateKey} className="border-border/60">
                          <CardHeader className="space-y-1">
                            <CardTitle className="text-base font-semibold">{group.displayDate}</CardTitle>
                            <p className="text-xs text-muted-foreground">Grouped by production shifts</p>
                          </CardHeader>
                          <CardContent className="space-y-6">
                            {([1, 2, 3] as const).map((shiftNum) => {
                              const events = group.shifts[shiftNum]
                              if (events.length === 0) return null

                              return (
                                <div key={shiftNum} className="space-y-3">
                                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                      <div>
                                        <h4 className="text-sm font-semibold text-foreground">Shift {shiftNum}</h4>
                                        <p className="text-xs text-muted-foreground">
                                          {shiftNum === 1
                                            ? "06:00 - 14:00"
                                            : shiftNum === 2
                                              ? "14:00 - 22:00"
                                              : "22:00 - 06:00"}
                                        </p>
                                      </div>
                                      <Badge variant="secondary" className="font-mono tabular-nums">
                                        Total Shift {shiftNum}: {events.length}
                                      </Badge>
                                    </div>

                                  <div className="-mx-3 overflow-x-auto px-3 sm:mx-0 sm:px-0">
                                  <Table className="min-w-[680px]">
                                    <TableHeader>
                                      <TableRow className="hover:bg-transparent">
                                        <TableHead className="w-[160px]">Time</TableHead>
                                        <TableHead>Device</TableHead>
                                        <TableHead className="hidden md:table-cell">Location</TableHead>
                                        <TableHead className="hidden md:table-cell">Firmware</TableHead>
                                        <TableHead>State</TableHead>
                                        <TableHead className="hidden lg:table-cell">RSSI</TableHead>
                                        <TableHead className="hidden lg:table-cell">Uptime</TableHead>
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
                                          <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                                            {event.location || "-"}
                                          </TableCell>
                                          <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                                            {event.firmware || "-"}
                                          </TableCell>
                                          <TableCell>
                                            <Badge
                                              variant={event.ledState === "blink" ? "destructive" : "secondary"}
                                              className="uppercase"
                                            >
                                              {event.ledState}
                                            </Badge>
                                          </TableCell>
                                          <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
                                            {event.wifiRSSI ?? 0} dBm
                                          </TableCell>
                                          <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
                                            {formatUptime(event.uptimeSeconds)}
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
                                                      setEditingEventSnapshot({ ...event })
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

                      {historyDays.length > 0 && totalHistoryPages > 1 && (
                        <div className="flex justify-center">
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
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="settings" className="space-y-6">
            <Card className="border-border/60">
              <CardHeader className="space-y-1">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Settings className="h-4 w-4" />
                  Target Device
                </CardTitle>
                <CardDescription>Select a device to configure settings.</CardDescription>
              </CardHeader>
              <CardContent>
                {devices.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No devices available.</p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-[200px_minmax(0,1fr)] sm:items-center">
                    <Label htmlFor="settings-device" className="text-sm">
                      Device
                    </Label>
                    <Select
                      value={settingsDeviceId ?? ""}
                      onValueChange={(value) => setSettingsDeviceId(value)}
                    >
                      <SelectTrigger id="settings-device">
                        <SelectValue placeholder="Select device" />
                      </SelectTrigger>
                      <SelectContent>
                        {devices.map((device) => (
                          <SelectItem key={device.id} value={device.id}>
                            {device.info?.name || device.id}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="border-border/60">
                <CardHeader className="space-y-1">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Settings className="h-4 w-4" />
                    Relay Pulse Duration
                  </CardTitle>
                  <CardDescription>
                    Configure the relay pulse length. Leave blank to use the default.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {!settingsDeviceId ? (
                    <p className="text-sm text-muted-foreground">Select a device to edit pulse settings.</p>
                  ) : (
                    <div className="space-y-4">
                      <div className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
                        Editing: {settingsDevice?.info?.name || settingsDeviceId}
                      </div>

                      <div className="grid gap-3 sm:grid-cols-[200px_minmax(0,1fr)] sm:items-start">
                        <Label htmlFor="pulse-ms" className="text-sm">
                          Relay Pulse (ms)
                        </Label>
                        <div className="space-y-2">
                          <Input
                            id="pulse-ms"
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={RELAY_PULSE_MAX_MS}
                            placeholder={`Default (${RELAY_PULSE_DEFAULT_MS} ms)`}
                            value={pulseInput}
                            onChange={(event) => {
                              setPulseInput(event.target.value)
                              setPulseDirty(true)
                            }}
                          />
                          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                            <span>Max {RELAY_PULSE_MAX_MS} ms.</span>
                            <Badge variant="secondary" className="uppercase">
                              Active {activePulseMs} ms
                            </Badge>
                            {!settingsControl.pulseMs && (
                              <Badge variant="outline" className="uppercase text-muted-foreground">
                                Default
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setPulseInput("")
                            setPulseDirty(true)
                          }}
                          disabled={pulseSaving}
                          className="sm:w-auto"
                        >
                          Use default
                        </Button>
                        <Button
                          type="button"
                          onClick={handlePulseSave}
                          disabled={pulseSaving || !settingsDeviceId}
                          className="sm:w-auto"
                        >
                          {pulseSaving ? "Saving..." : "Save"}
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="border-border/60">
                <CardHeader className="space-y-1">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Settings className="h-4 w-4" />
                    Feedback Settings
                  </CardTitle>
                  <CardDescription>
                    Choose digital feedback or analog threshold mode.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {!settingsDeviceId ? (
                    <p className="text-sm text-muted-foreground">Select a device to edit feedback settings.</p>
                  ) : (
                    <div className="space-y-4">
                      <div className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
                        Editing: {settingsDevice?.info?.name || settingsDeviceId}
                      </div>

                      <div className="rounded-lg border bg-muted/30 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-sm font-medium text-foreground">Live Feedback</div>
                          <div className="text-xs text-muted-foreground">
                            Last update: {formatTimestamp(settingsDevice?.status?.timestamp)}
                          </div>
                        </div>

                        {feedbackModeInput === "digital" ? (
                          <div className="mt-3 grid gap-3 sm:grid-cols-2">
                            <div className="rounded-md border bg-background p-3">
                              <div className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                                Pin State
                              </div>
                              <div className="mt-2 flex items-center gap-2">
                                {typeof settingsDevice?.status?.raw === "number" ? (
                                  <Badge
                                    variant={settingsDevice.status.raw === 1 ? "secondary" : "outline"}
                                    className={cn(
                                      "uppercase",
                                      settingsDevice.status.raw === 1 && "bg-emerald-500/10 text-emerald-700"
                                    )}
                                  >
                                    {settingsDevice.status.raw === 1 ? "HIGH" : "LOW"}
                                  </Badge>
                                ) : (
                                  <Badge variant="outline" className="uppercase text-muted-foreground">
                                    Waiting
                                  </Badge>
                                )}
                                <span className="text-xs text-muted-foreground">GPIO</span>
                              </div>
                            </div>
                            <div className="rounded-md border bg-background p-3">
                              <div className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                                Mode
                              </div>
                              <div className="mt-2 flex flex-wrap items-center gap-2">
                                <Badge variant="secondary" className="uppercase">
                                  Digital
                                </Badge>
                                <Badge variant="outline" className="uppercase text-muted-foreground">
                                  {activeFeedbackLevel}
                                </Badge>
                              </div>
                            </div>
                          </div>
                        ) : (
                          (() => {
                            const adc = typeof settingsDevice?.status?.adc === "number" ? settingsDevice.status.adc : null
                            const safeAdc = adc === null ? null : Math.max(0, Math.min(FEEDBACK_ADC_MAX, Math.floor(adc)))
                            const pct = safeAdc === null ? null : formatFeedbackPercent(safeAdc)
                            const isAboveThreshold = safeAdc === null ? null : safeAdc > activeFeedbackThreshold
                            const isActiveHigh = settingsControl.feedbackActiveLevel !== FEEDBACK_ACTIVE_LOW
                            const isHigh =
                              isAboveThreshold === null
                                ? null
                                : isActiveHigh
                                  ? isAboveThreshold
                                  : !isAboveThreshold

                            return (
                              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                                <div className="rounded-md border bg-background p-3 sm:col-span-2">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                                      Signal Level
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                      <Badge variant="secondary" className="uppercase">
                                        Analog
                                      </Badge>
                                      <Badge variant="outline" className="uppercase text-muted-foreground">
                                        Threshold {activeFeedbackThreshold}
                                      </Badge>
                                    </div>
                                  </div>

                                  <div className="mt-3 grid gap-3 md:grid-cols-[minmax(0,1fr)_220px] md:items-center">
                                    <div className="space-y-2">
                                      <Progress value={pct ?? 0} />
                                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                                        <span>{pct === null ? "Waiting" : `${pct}%`}</span>
                                        <span>{safeAdc ?? 0} / {FEEDBACK_ADC_MAX}</span>
                                      </div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2 md:justify-end">
                                      {isHigh === null ? (
                                        <Badge variant="outline" className="uppercase text-muted-foreground">
                                          Waiting
                                        </Badge>
                                      ) : (
                                        <Badge
                                          variant={isHigh ? "secondary" : "outline"}
                                          className={cn(
                                            "uppercase",
                                            isHigh && "bg-emerald-500/10 text-emerald-700"
                                          )}
                                        >
                                          {isHigh ? "HIGH" : "LOW"}
                                        </Badge>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <div className="rounded-md border bg-background p-3">
                                  <div className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                                    ADC
                                  </div>
                                  <div className="mt-2 text-sm font-medium">
                                    {safeAdc === null ? "-" : safeAdc}
                                  </div>
                                </div>
                                <div className="rounded-md border bg-background p-3">
                                  <div className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                                    Voltage
                                  </div>
                                  <div className="mt-2 text-sm font-medium">
                                    {safeAdc === null ? "-" : formatFeedbackVoltage(safeAdc)}
                                  </div>
                                </div>

                                <div className="rounded-md border bg-background p-3 sm:col-span-2">
                                  <div className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                                    Details
                                  </div>
                                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                    <Badge variant="outline" className="uppercase text-muted-foreground">
                                      {activeFeedbackLevel}
                                    </Badge>
                                    <span>ADC max {FEEDBACK_ADC_MAX}</span>
                                    <span>V max {FEEDBACK_VOLTAGE_MAX}</span>
                                  </div>
                                </div>
                              </div>
                            )
                          })()
                        )}
                      </div>

                      <div className="grid gap-3 sm:grid-cols-[200px_minmax(0,1fr)] sm:items-center">
                        <Label htmlFor="feedback-mode" className="text-sm">
                          Feedback Mode
                        </Label>
                        <Select
                          value={feedbackModeInput}
                          onValueChange={(value) => {
                            setFeedbackModeInput(value as "digital" | "analog")
                            setFeedbackDirty(true)
                          }}
                        >
                          <SelectTrigger id="feedback-mode">
                            <SelectValue placeholder="Select mode" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="digital">Digital (GPIO)</SelectItem>
                            <SelectItem value="analog">Analog (ADC)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-[200px_minmax(0,1fr)] sm:items-center">
                        <Label htmlFor="feedback-active-level" className="text-sm">
                          Feedback Active Level
                        </Label>
                        <Select
                          value={feedbackActiveLevelInput}
                          onValueChange={(value) => {
                            setFeedbackActiveLevelInput(value as "high" | "low")
                            setFeedbackDirty(true)
                          }}
                        >
                          <SelectTrigger id="feedback-active-level">
                            <SelectValue placeholder="Select level" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="high">Active High</SelectItem>
                            <SelectItem value="low">Active Low</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-[200px_minmax(0,1fr)] sm:items-start">
                        <Label htmlFor="feedback-threshold" className="text-sm">
                          Analog Threshold
                        </Label>
                        <div className="space-y-2">
                          <Input
                            id="feedback-threshold"
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={FEEDBACK_THRESHOLD_MAX}
                            placeholder={`Default (${FEEDBACK_THRESHOLD_DEFAULT})`}
                            value={feedbackThresholdInput}
                            onChange={(event) => {
                              setFeedbackThresholdInput(event.target.value)
                              setFeedbackDirty(true)
                            }}
                            disabled={feedbackModeInput !== "analog"}
                          />
                          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                            <span>Range 1-{FEEDBACK_THRESHOLD_MAX}.</span>
                            <span className="text-xs text-muted-foreground">Active:</span>
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant="secondary" className="uppercase">
                                {activeFeedbackMode}
                              </Badge>
                              <Badge variant="secondary" className="uppercase">
                                {activeFeedbackLevel}
                              </Badge>
                              <Badge variant="secondary" className="uppercase">
                                Threshold {activeFeedbackThreshold}
                              </Badge>
                            </div>
                            {activeFeedbackMode === "digital" && (
                              <Badge variant="outline" className="uppercase text-muted-foreground">
                                Threshold ignored
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setFeedbackModeInput("digital")
                            setFeedbackThresholdInput("")
                            setFeedbackActiveLevelInput("high")
                            setFeedbackDirty(true)
                          }}
                          disabled={feedbackSaving}
                          className="sm:w-auto"
                        >
                          Use default
                        </Button>
                        <Button
                          type="button"
                          onClick={handleFeedbackSave}
                          disabled={feedbackSaving || !settingsDeviceId}
                          className="sm:w-auto"
                        >
                          {feedbackSaving ? "Saving..." : "Save"}
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="border-border/60 lg:col-span-2">
                <CardHeader className="space-y-1">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Settings className="h-4 w-4" />
                    Control Timeout
                  </CardTitle>
                  <CardDescription>
                    Set the wait time before a control command is marked as timed out.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {!settingsDeviceId ? (
                    <p className="text-sm text-muted-foreground">Select a device to edit timeout settings.</p>
                  ) : (
                    <div className="space-y-4">
                      <div className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
                        Editing: {settingsDevice?.info?.name || settingsDeviceId}
                      </div>

                      <div className="grid gap-3 sm:grid-cols-[200px_minmax(0,1fr)] sm:items-start">
                        <Label htmlFor="timeout-ms" className="text-sm">
                          Timeout (ms)
                        </Label>
                        <div className="space-y-2">
                          <Input
                            id="timeout-ms"
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={CONTROL_TIMEOUT_MAX_MS}
                            placeholder={`Default (${CONTROL_TIMEOUT_DEFAULT_MS} ms)`}
                            value={timeoutInput}
                            onChange={(event) => {
                              setTimeoutInput(event.target.value)
                              setTimeoutDirty(true)
                            }}
                          />
                          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                            <span>Max {CONTROL_TIMEOUT_MAX_MS} ms.</span>
                            <Badge variant="secondary" className="uppercase">
                              Active {activeTimeoutMs} ms
                            </Badge>
                            {!settingsControl.timeoutMs && (
                              <Badge variant="outline" className="uppercase text-muted-foreground">
                                Default
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setTimeoutInput("")
                            setTimeoutDirty(true)
                          }}
                          disabled={timeoutSaving}
                          className="sm:w-auto"
                        >
                          Use default
                        </Button>
                        <Button
                          type="button"
                          onClick={handleTimeoutSave}
                          disabled={timeoutSaving || !settingsDeviceId}
                          className="sm:w-auto"
                        >
                          {timeoutSaving ? "Saving..." : "Save"}
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            <Card className="border-border/60">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Settings className="h-4 w-4" />
                  Device Settings
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm text-muted-foreground">
                <p>
                  Configuration tools for alarm thresholds, notification routing, and maintenance
                  preferences will be available here.
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {["Alarm thresholds", "Notification contacts", "Maintenance windows", "Device metadata"].map(
                    (item) => (
                      <div key={item} className="rounded-lg border p-3">
                        <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Planned</p>
                        <p className="mt-2 text-sm font-medium text-foreground">{item}</p>
                        <p className="text-xs text-muted-foreground">Awaiting configuration</p>
                      </div>
                    )
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      <Dialog
        open={!!editingEvent}
        onOpenChange={(open) => {
          if (!open) {
            setEditingEvent(null)
            setEditingEventSnapshot(null)
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Event</DialogTitle>
            <DialogDescription>
              Make changes to the event details here. Click save when you&apos;re done.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUpdateEvent}>
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="location" className="text-right">
                  Location
                </Label>
                <Input
                  id="location"
                  value={editingEvent?.location || ""}
                  onChange={(event) =>
                    setEditingEvent((prev) => (prev ? { ...prev, location: event.target.value } : null))
                  }
                  className="col-span-3"
                />
              </div>
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="firmware" className="text-right">
                  Firmware
                </Label>
                <Input
                  id="firmware"
                  value={editingEvent?.firmware || ""}
                  onChange={(event) =>
                    setEditingEvent((prev) => (prev ? { ...prev, firmware: event.target.value } : null))
                  }
                  className="col-span-3"
                />
              </div>
              <div className="grid grid-cols-4 items-center gap-4">
                <Label htmlFor="ledState" className="text-right">
                  LED State
                </Label>
                <Select
                  value={editingEvent?.ledState || "off"}
                  onValueChange={(value) =>
                    setEditingEvent((prev) =>
                      prev ? { ...prev, ledState: value as CoolerMonitorHistoryEvent["ledState"] } : null
                    )
                  }
                >
                  <SelectTrigger id="ledState" className="col-span-3">
                    <SelectValue placeholder="Select state" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="on">On</SelectItem>
                    <SelectItem value="off">Off</SelectItem>
                    <SelectItem value="blink">Blink</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button type="submit">Save changes</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!deletingEvent}
        onOpenChange={(open) => {
          if (!open) {
            setDeletingEvent(null)
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete this event from the history log.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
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

      <AlertDialog open={showAccessDenied} onOpenChange={setShowAccessDenied}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Access denied</AlertDialogTitle>
            <AlertDialogDescription>
              You are not an admin. Please contact your administrator to access the Settings tab and make changes.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setShowAccessDenied(false)}>OK</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
