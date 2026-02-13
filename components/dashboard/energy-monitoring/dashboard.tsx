"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { format, subDays } from "date-fns"
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts"
import {
  Activity,
  ArrowLeft,
  CalendarIcon,
  Download,
  Loader2,
  Search,
  Shuffle,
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
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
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
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import { getAccentClasses, type AccentColor } from "@/lib/constants/project-config"
import {
  createEnergyMonitoringDevice,
  sendEnergyMonitoringStatus,
  subscribeEnergyMonitoringDevices,
  subscribeEnergyMonitoringStatus,
  type EnergyMonitoringDeviceSnapshot,
} from "@/lib/firebase/energy-monitoring"
import {
  createEnergyMonitoringHistoryEvent,
  getAllEnergyMonitoringHistory,
  subscribeEnergyMonitoringHistory,
  type EnergyMonitoringHistoryEvent,
} from "@/lib/firebase/energy-monitoring-history"
import { generatePageNumbers } from "@/lib/hooks/use-projects-filter"
import { useRole } from "@/lib/hooks/use-role"
import { exportToExcel } from "@/lib/utils/excel"
import { getIconComponent } from "@/lib/utils/icon-mapper"
import { cn } from "@/lib/utils"

interface EnergyMonitoringDashboardProps {
  projectName: string
  projectDescription: string
  iconName: string
  accentColor: AccentColor
}

const ONLINE_THRESHOLD_MS = 120_000
const ITEMS_PER_PAGE = 8
const HISTORY_ITEMS_PER_PAGE = 10
const PROJECT_ID = "energy-monitoring"
const HISTORY_DEVICE_ALL = "all"
const REALTIME_BUFFER_LIMIT = 10
const costFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
})

const METRIC_FIELDS = [
  { key: "voltage", label: "Voltage (V)", placeholder: "220" },
  { key: "current", label: "Current (A)", placeholder: "1.25" },
  { key: "power", label: "Power (W)", placeholder: "250" },
  { key: "energy", label: "Energy (kWh)", placeholder: "3.75" },
  { key: "frequency", label: "Frequency (Hz)", placeholder: "50" },
  { key: "powerFactor", label: "Power Factor", placeholder: "0.98" },
  { key: "cost", label: "Cost (IDR)", placeholder: "5000" },
] as const

const HISTORY_CHART_SERIES = [
  { key: "voltage", label: "Voltage (V)", color: "var(--chart-1)" },
  { key: "current", label: "Current (A)", color: "var(--chart-2)" },
  { key: "power", label: "Power (W)", color: "var(--chart-3)" },
  { key: "energy", label: "Energy (kWh)", color: "var(--chart-4)" },
  { key: "frequency", label: "Frequency (Hz)", color: "var(--chart-5)" },
  { key: "powerFactor", label: "Power Factor", color: "var(--chart-6)" },
  { key: "cost", label: "Cost (IDR)", color: "var(--chart-7)" },
] as const

type HistoryChartSeriesKey = (typeof HISTORY_CHART_SERIES)[number]["key"]

const historyChartConfig = {
  voltage: {
    label: "Voltage (V)",
    color: "var(--chart-1)",
  },
  current: {
    label: "Current (A)",
    color: "var(--chart-2)",
  },
  power: {
    label: "Power (W)",
    color: "var(--chart-3)",
  },
  energy: {
    label: "Energy (kWh)",
    color: "var(--chart-4)",
  },
  frequency: {
    label: "Frequency (Hz)",
    color: "var(--chart-5)",
  },
  powerFactor: {
    label: "Power Factor",
    color: "var(--chart-6)",
  },
  cost: {
    label: "Cost (IDR)",
    color: "var(--chart-7)",
  },
} satisfies ChartConfig

type MetricKey = (typeof METRIC_FIELDS)[number]["key"]
type MetricInputs = Record<MetricKey, string>
type RealtimeChartPoint = {
  timeLabel: string
  timeShort: string
  voltage: number | null
  current: number | null
  power: number | null
  energy: number | null
  frequency: number | null
  powerFactor: number | null
  cost: number | null
}

const EMPTY_METRICS = METRIC_FIELDS.reduce((acc, field) => {
  acc[field.key] = ""
  return acc
}, {} as MetricInputs)

function formatNumber(value: number | null | undefined, decimals: number) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "-"
  }
  return value.toFixed(decimals)
}

function formatWithUnit(value: number | null | undefined, decimals: number, unit: string) {
  const formatted = formatNumber(value, decimals)
  return formatted === "-" ? "-" : `${formatted} ${unit}`
}

function formatPower(value: number | null | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "-"
  }
  if (value >= 1000) {
    return `${(value / 1000).toFixed(2)} kW`
  }
  return `${value.toFixed(0)} W`
}

function formatEnergy(value: number | null | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "-"
  }
  return `${value.toFixed(2)} kWh`
}

function formatCost(value: number | null | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "-"
  }
  return costFormatter.format(value)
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

function formatHistoryTimestamp(eventAt?: EnergyMonitoringHistoryEvent["eventAt"]) {
  if (!eventAt) {
    return "-"
  }
  return eventAt.toDate().toLocaleString()
}

function formatHistoryChartLabel(eventAt?: EnergyMonitoringHistoryEvent["eventAt"]) {
  if (!eventAt) {
    return "-"
  }
  return format(eventAt.toDate(), "MMM d, HH:mm")
}

function formatStatusChartLabel(timestamp?: number) {
  if (!timestamp || !Number.isFinite(timestamp)) {
    return "-"
  }
  return format(new Date(timestamp), "MMM d, HH:mm:ss")
}

function formatStatusChartTick(timestamp?: number) {
  if (!timestamp || !Number.isFinite(timestamp)) {
    return "-"
  }
  return format(new Date(timestamp), "HH:mm")
}

function resolveChartValue(value?: number | null) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null
  }
  return value
}

function isDeviceOnline(timestamp?: number, now = Date.now()) {
  if (typeof timestamp !== "number" || !Number.isFinite(timestamp)) {
    return false
  }
  return now - timestamp <= ONLINE_THRESHOLD_MS
}

function parseMetricInputs(inputs: MetricInputs) {
  const parsed = {} as Record<MetricKey, number>

  for (const field of METRIC_FIELDS) {
    const raw = inputs[field.key].trim()
    const value = raw === "" ? 0 : Number(raw)

    if (!Number.isFinite(value)) {
      return { error: `${field.label} must be a number` }
    }

    parsed[field.key] = value
  }

  return { values: parsed }
}

function randomInRange(min: number, max: number, decimals: number) {
  const value = Math.random() * (max - min) + min
  return Number(value.toFixed(decimals))
}

function generateRandomMetrics(): MetricInputs {
  return {
    voltage: randomInRange(210, 240, 1).toString(),
    current: randomInRange(0.1, 20, 2).toString(),
    power: randomInRange(50, 4000, 0).toString(),
    energy: randomInRange(0.1, 50, 2).toString(),
    frequency: randomInRange(49.5, 50.5, 2).toString(),
    powerFactor: randomInRange(0.6, 1, 2).toString(),
    cost: randomInRange(1000, 250000, 0).toString(),
  }
}

function MetricTile({ label, value }: { label: string; value: string }) {
  return (
    <Card className="border-border/60">
      <CardHeader className="space-y-1">
        <CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle>
        <div className="text-2xl font-semibold text-foreground tabular-nums">{value}</div>
      </CardHeader>
    </Card>
  )
}

function MetricInputGrid({
  idPrefix,
  values,
  onChange,
}: {
  idPrefix: string
  values: MetricInputs
  onChange: (key: MetricKey, value: string) => void
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {METRIC_FIELDS.map((field) => (
        <div key={`${idPrefix}-${field.key}`} className="space-y-2">
          <Label htmlFor={`${idPrefix}-${field.key}`}>{field.label}</Label>
          <Input
            id={`${idPrefix}-${field.key}`}
            type="number"
            inputMode="decimal"
            step="0.01"
            placeholder={field.placeholder}
            value={values[field.key]}
            onChange={(event) => onChange(field.key, event.target.value)}
          />
        </div>
      ))}
    </div>
  )
}


function EnergyDeviceDetail({
  device,
  onBack,
  now,
  showHeader = true,
  layout = "page",
}: {
  device: EnergyMonitoringDeviceSnapshot
  onBack: () => void
  now: number
  showHeader?: boolean
  layout?: "page" | "sheet"
}) {
  const status = device.status
  const info = device.info
  const isOnline = isDeviceOnline(status?.timestamp, now)
  const lastUpdate = formatTimestamp(status?.timestamp)
  const detailGridClass =
    layout === "sheet" ? "grid gap-4 sm:grid-cols-2" : "grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
  const showRealtimeChart = layout === "sheet"
  const [realtimeSeries, setRealtimeSeries] = useState<HistoryChartSeriesKey[]>([
    "power",
    "energy",
    "cost",
  ])
  const [realtimeChartData, setRealtimeChartData] = useState<RealtimeChartPoint[]>([])
  const [realtimeError, setRealtimeError] = useState<string | null>(null)
  const realtimeSeriesSet = useMemo(() => new Set(realtimeSeries), [realtimeSeries])
  const visibleRealtimeSeries = HISTORY_CHART_SERIES.filter((series) =>
    realtimeSeriesSet.has(series.key)
  )
  const hasRealtimeSeries = visibleRealtimeSeries.length > 0

  useEffect(() => {
    if (!showRealtimeChart || !device.id) {
      return
    }

    const unsubscribe = subscribeEnergyMonitoringStatus(
      device.id,
      (nextStatus) => {
        if (!nextStatus) {
          return
        }

        setRealtimeError(null)
        const timestamp = nextStatus.timestamp
        const nextPoint: RealtimeChartPoint = {
          timeLabel: formatStatusChartLabel(timestamp),
          timeShort: formatStatusChartTick(timestamp),
          voltage: resolveChartValue(nextStatus.voltage),
          current: resolveChartValue(nextStatus.current),
          power: resolveChartValue(nextStatus.power),
          energy: resolveChartValue(nextStatus.energy),
          frequency: resolveChartValue(nextStatus.frequency),
          powerFactor: resolveChartValue(nextStatus.powerFactor),
          cost: resolveChartValue(nextStatus.cost),
        }

        setRealtimeChartData((prev) => {
          const updated = [...prev, nextPoint]
          if (updated.length > REALTIME_BUFFER_LIMIT) {
            updated.shift()
          }
          return updated
        })
      },
      (error) => {
        setRealtimeError(error.message)
      }
    )

    return unsubscribe
  }, [device.id, showRealtimeChart])

  return (
    <div className="space-y-4">
      {showHeader && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-muted-foreground">
              Device Detail
            </p>
            <h2 className="text-2xl font-semibold text-foreground">{info?.name || device.id}</h2>
            <p className="text-sm text-muted-foreground">
              {info?.location || "Unknown location"} • Firmware {info?.firmware || "-"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={isOnline ? "secondary" : "outline"}>
              {isOnline ? "ONLINE" : "OFFLINE"}
            </Badge>
            <Button onClick={onBack}>Back to Devices</Button>
          </div>
        </div>
      )}

      {showRealtimeChart && (
        <Card className="border-border/60">
          <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">Realtime Trend</CardTitle>
              <CardDescription>Latest 30 readings from RTDB.</CardDescription>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="w-full sm:w-auto">
                  Series ({visibleRealtimeSeries.length})
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem
                  onSelect={(event) => event.preventDefault()}
                  onClick={() =>
                    setRealtimeSeries(HISTORY_CHART_SERIES.map((series) => series.key))
                  }
                >
                  Select all
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={(event) => event.preventDefault()}
                  onClick={() => setRealtimeSeries([])}
                >
                  Clear all
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {HISTORY_CHART_SERIES.map((series) => (
                  <DropdownMenuCheckboxItem
                    key={series.key}
                    checked={realtimeSeriesSet.has(series.key)}
                    onSelect={(event) => event.preventDefault()}
                    onCheckedChange={(checked) => {
                      setRealtimeSeries((prev) => {
                        const next = new Set(prev)
                        if (checked) {
                          next.add(series.key)
                        } else {
                          next.delete(series.key)
                        }
                        return Array.from(next)
                      })
                    }}
                  >
                    {series.label}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </CardHeader>
          <CardContent className="pt-0">
            {realtimeError ? (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
                Failed to load realtime data: {realtimeError}
              </div>
            ) : realtimeChartData.length === 0 ? (
              <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                Waiting for realtime data...
              </div>
            ) : !hasRealtimeSeries ? (
              <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                Select at least one series to render the chart.
              </div>
            ) : (
              <ChartContainer
                config={historyChartConfig}
                className="aspect-auto h-[220px] w-full sm:h-[280px] lg:h-[320px]"
              >
                <LineChart data={realtimeChartData} margin={{ left: 8, right: 16, top: 16 }}>
                  <CartesianGrid vertical={false} />
                  <YAxis tickLine={false} axisLine={false} tickMargin={8} width={48} />
                  <XAxis dataKey="timeShort" tickLine={false} axisLine={false} tickMargin={8} />
                  <ChartTooltip
                    cursor={false}
                    content={
                      <ChartTooltipContent
                        indicator="dot"
                        labelFormatter={(_, payload) =>
                          payload?.[0]?.payload?.timeLabel ?? "Realtime reading"
                        }
                      />
                    }
                  />
                  {visibleRealtimeSeries.map((series) => (
                    <Line
                      key={series.key}
                      dataKey={series.key}
                      type="monotone"
                      stroke={`var(--color-${series.key})`}
                      strokeWidth={2}
                      dot={false}
                    />
                  ))}
                </LineChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>
      )}

      <div className={detailGridClass}>
        <MetricTile label="Voltage" value={formatWithUnit(status?.voltage, 1, "V")} />
        <MetricTile label="Current" value={formatWithUnit(status?.current, 2, "A")} />
        <MetricTile label="Power" value={formatPower(status?.power)} />
        <MetricTile label="Energy" value={formatEnergy(status?.energy)} />
        <MetricTile label="Frequency" value={formatWithUnit(status?.frequency, 2, "Hz")} />
        <MetricTile label="Power Factor" value={formatNumber(status?.powerFactor, 2)} />
        <MetricTile label="Cost" value={formatCost(status?.cost)} />
        <Card className="border-border/60">
          <CardHeader className="space-y-1">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Last Update
            </CardTitle>
            <div className="text-sm font-semibold text-foreground tabular-nums break-words">
              {lastUpdate}
            </div>
          </CardHeader>
        </Card>
      </div>
    </div>
  )
}

function SettingsPlaceholder() {
  return (
    <Card className="border-border/60">
      <CardHeader>
        <CardTitle className="text-base">Device Settings</CardTitle>
        <CardDescription>Configuration tools for energy alarms and tariff settings.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm text-muted-foreground">
        <p>
          Settings for alert thresholds, billing tariffs, and reporting preferences will be available
          here.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {["Alert thresholds", "Tariff configuration", "Reporting schedule", "Device metadata"].map(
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
  )
}

export function EnergyMonitoringDashboard({
  projectName,
  projectDescription,
  iconName,
  accentColor,
}: EnergyMonitoringDashboardProps) {
  const [devices, setDevices] = useState<EnergyMonitoringDeviceSnapshot[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [historyEvents, setHistoryEvents] = useState<EnergyMonitoringHistoryEvent[]>([])
  const [historyLoading, setHistoryLoading] = useState(true)
  const [historyError, setHistoryError] = useState<string | null>(null)
  const [historySearchQuery, setHistorySearchQuery] = useState("")
  const [historyPage, setHistoryPage] = useState(1)
  const [selectedHistoryDeviceId, setSelectedHistoryDeviceId] = useState("")
  const [activeHistorySeries, setActiveHistorySeries] = useState<HistoryChartSeriesKey[]>([
    "power",
    "energy",
    "cost",
  ])
  const [activeTab, setActiveTab] = useState("devices")
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null)
  const [deviceSearchQuery, setDeviceSearchQuery] = useState("")
  const [devicePage, setDevicePage] = useState(1)
  const [now, setNow] = useState(() => Date.now())
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: subDays(new Date(), 7),
    to: new Date(),
  })
  const [exportLoading, setExportLoading] = useState(false)
  const [devDeviceId, setDevDeviceId] = useState("")
  const [devSelectedDeviceId, setDevSelectedDeviceId] = useState("")
  const [devInfoName, setDevInfoName] = useState("")
  const [devInfoLocation, setDevInfoLocation] = useState("")
  const [devInfoFirmware, setDevInfoFirmware] = useState("")
  const [devInfoModel, setDevInfoModel] = useState("")
  const [devStatusInputs, setDevStatusInputs] = useState<MetricInputs>({ ...EMPTY_METRICS })
  const [devHistoryInputs, setDevHistoryInputs] = useState<MetricInputs>({ ...EMPTY_METRICS })
  const [createDeviceLoading, setCreateDeviceLoading] = useState(false)
  const [sendStatusLoading, setSendStatusLoading] = useState(false)
  const [sendHistoryLoading, setSendHistoryLoading] = useState(false)

  const accent = getAccentClasses(accentColor)
  const Icon = getIconComponent(iconName)
  const { isAdmin } = useRole()

  useEffect(() => {
    const unsubscribe = subscribeEnergyMonitoringDevices(
      (data) => {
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
    const interval = window.setInterval(() => {
      setNow(Date.now())
    }, 30_000)

    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    if (!dateRange?.from || !dateRange?.to) {
      return
    }

    setHistoryLoading(true)
    setHistoryError(null)

    const unsubscribe = subscribeEnergyMonitoringHistory(
      PROJECT_ID,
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

  useEffect(() => {
    if (devices.length === 0) {
      if (devSelectedDeviceId) {
        setDevSelectedDeviceId("")
      }
      return
    }

    if (!devSelectedDeviceId || !devices.some((device) => device.id === devSelectedDeviceId)) {
      setDevSelectedDeviceId(devices[0].id)
    }
  }, [devices, devSelectedDeviceId])

  useEffect(() => {
    if (devices.length === 0) {
      if (selectedHistoryDeviceId !== HISTORY_DEVICE_ALL) {
        setSelectedHistoryDeviceId(HISTORY_DEVICE_ALL)
      }
      return
    }

    const hasSelectedDevice = devices.some((device) => device.id === selectedHistoryDeviceId)
    if (
      !selectedHistoryDeviceId ||
      (!hasSelectedDevice && selectedHistoryDeviceId !== HISTORY_DEVICE_ALL)
    ) {
      setSelectedHistoryDeviceId(devices[0].id)
    }
  }, [devices, selectedHistoryDeviceId])

  useEffect(() => {
    if (selectedHistoryDeviceId) {
      setHistoryPage(1)
    }
  }, [selectedHistoryDeviceId])

  const filteredDevices = useMemo(() => {
    if (!deviceSearchQuery.trim()) {
      return devices
    }

    const lowered = deviceSearchQuery.toLowerCase()
    return devices.filter((device) => {
      const statusLabel = isDeviceOnline(device.status?.timestamp, now) ? "online" : "offline"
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

  const historyDeviceOptions = useMemo(() => {
    return devices.map((device) => ({
      id: device.id,
      label: device.info?.name?.trim() || device.id,
    }))
  }, [devices])

  const deviceKpis = useMemo(() => {
    let totalPower = 0
    let totalEnergy = 0
    let totalCost = 0
    let voltageSum = 0
    let powerCount = 0
    let energyCount = 0
    let costCount = 0
    let voltageCount = 0
    let onlineCount = 0

    filteredDevices.forEach((device) => {
      const status = device.status
      if (status) {
        if (typeof status.power === "number" && Number.isFinite(status.power)) {
          totalPower += status.power
          powerCount += 1
        }
        if (typeof status.energy === "number" && Number.isFinite(status.energy)) {
          totalEnergy += status.energy
          energyCount += 1
        }
        if (typeof status.cost === "number" && Number.isFinite(status.cost)) {
          totalCost += status.cost
          costCount += 1
        }
        if (typeof status.voltage === "number" && Number.isFinite(status.voltage)) {
          voltageSum += status.voltage
          voltageCount += 1
        }
      }

      if (isDeviceOnline(status?.timestamp, now)) {
        onlineCount += 1
      }
    })

    return {
      totalPower,
      totalEnergy,
      totalCost,
      avgVoltage: voltageCount > 0 ? voltageSum / voltageCount : null,
      powerCount,
      energyCount,
      costCount,
      voltageCount,
      onlineCount,
      totalDevices: filteredDevices.length,
    }
  }, [filteredDevices, now])

  const totalDevicePages = Math.max(1, Math.ceil(filteredDevices.length / ITEMS_PER_PAGE))
  const safeDevicePage = Math.min(devicePage, totalDevicePages)
  const paginatedDevices = useMemo(() => {
    const startIndex = (safeDevicePage - 1) * ITEMS_PER_PAGE
    return filteredDevices.slice(startIndex, startIndex + ITEMS_PER_PAGE)
  }, [filteredDevices, safeDevicePage])

  const selectedDevice = useMemo(() => {
    if (!selectedDeviceId) {
      return null
    }
    return devices.find((device) => device.id === selectedDeviceId) ?? null
  }, [devices, selectedDeviceId])

  const isDetailOpen = Boolean(selectedDeviceId)
  const detailStatus = selectedDevice?.status
  const detailName = selectedDevice?.info?.name || selectedDevice?.id || "Device Detail"
  const detailSubtitle = selectedDevice
    ? `ID: ${selectedDevice.id} - ${selectedDevice.info?.location || "Unknown location"}`
    : "Select a device to view details."
  const detailIsOnline = selectedDevice ? isDeviceOnline(detailStatus?.timestamp, now) : false
  const detailLastUpdate = selectedDevice ? formatTimestamp(detailStatus?.timestamp) : "-"

  useEffect(() => {
    if (!selectedDeviceId || devices.length === 0) {
      return
    }
    const stillExists = devices.some((device) => device.id === selectedDeviceId)
    if (!stillExists) {
      setSelectedDeviceId(null)
    }
  }, [devices, selectedDeviceId])

  const filteredHistoryEvents = useMemo(() => {
    const lowered = historySearchQuery.trim().toLowerCase()
    const shouldFilterByDevice =
      selectedHistoryDeviceId !== HISTORY_DEVICE_ALL && Boolean(selectedHistoryDeviceId)

    return historyEvents.filter((event) => {
      const matchesDevice = shouldFilterByDevice
        ? event.deviceId === selectedHistoryDeviceId
        : true

      if (!lowered) {
        return matchesDevice
      }

      const eventDate = event.eventAt?.toDate()
      const formattedTimestamp = eventDate ? format(eventDate, "yyyy-MM-dd HH:mm:ss") : ""
      const formattedDate = eventDate ? format(eventDate, "yyyy-MM-dd") : ""
      const formattedSlashDate = eventDate ? format(eventDate, "MM/dd/yyyy") : ""
      const formattedLocale = eventDate ? format(eventDate, "PPpp") : ""
      const searchableText = [
        event.deviceId,
        event.location ?? "",
        event.firmware ?? "",
        formattedTimestamp,
        formattedDate,
        formattedSlashDate,
        formattedLocale,
        String(event.voltage ?? ""),
        String(event.current ?? ""),
        String(event.power ?? ""),
        String(event.energy ?? ""),
        String(event.frequency ?? ""),
        String(event.powerFactor ?? ""),
        String(event.cost ?? ""),
      ]
        .join(" ")
        .toLowerCase()

      return matchesDevice && searchableText.includes(lowered)
    })
  }, [historyEvents, historySearchQuery, selectedHistoryDeviceId])

  const totalHistoryPages = Math.max(
    1,
    Math.ceil(filteredHistoryEvents.length / HISTORY_ITEMS_PER_PAGE)
  )
  const safeHistoryPage = Math.min(historyPage, totalHistoryPages)
  const paginatedHistoryEvents = useMemo(() => {
    const startIndex = (safeHistoryPage - 1) * HISTORY_ITEMS_PER_PAGE
    return filteredHistoryEvents.slice(startIndex, startIndex + HISTORY_ITEMS_PER_PAGE)
  }, [filteredHistoryEvents, safeHistoryPage])

  const historyChartTimeFormat = useMemo(() => {
    const chartDates = paginatedHistoryEvents
      .map((event) => event.eventAt?.toDate())
      .filter((value): value is Date => Boolean(value))

    if (chartDates.length === 0) {
      return "MMM d"
    }

    const firstDay = format(chartDates[0], "yyyy-MM-dd")
    const isSameDay = chartDates.every((date) => format(date, "yyyy-MM-dd") === firstDay)
    return isSameDay ? "HH:mm" : "MMM d"
  }, [paginatedHistoryEvents])

  const historyChartData = useMemo(() => {
    return [...paginatedHistoryEvents]
      .sort((a, b) => (a.eventAt?.toMillis() ?? 0) - (b.eventAt?.toMillis() ?? 0))
      .map((event) => {
        const eventAt = event.eventAt
        const timeLabel = formatHistoryChartLabel(eventAt)
        const timeShort = eventAt ? format(eventAt.toDate(), historyChartTimeFormat) : "-"

        return {
          timeLabel,
          timeShort,
          voltage: resolveChartValue(event.voltage),
          current: resolveChartValue(event.current),
          power: resolveChartValue(event.power),
          energy: resolveChartValue(event.energy),
          frequency: resolveChartValue(event.frequency),
          powerFactor: resolveChartValue(event.powerFactor),
          cost: resolveChartValue(event.cost),
        }
      })
  }, [paginatedHistoryEvents, historyChartTimeFormat])

  const activeHistorySeriesSet = useMemo(
    () => new Set(activeHistorySeries),
    [activeHistorySeries]
  )
  const visibleHistorySeries = HISTORY_CHART_SERIES.filter((series) =>
    activeHistorySeriesSet.has(series.key)
  )
  const hasActiveHistorySeries = visibleHistorySeries.length > 0
  const hasHistorySearchQuery = Boolean(historySearchQuery.trim())
  const isHistoryDeviceAll =
    selectedHistoryDeviceId === HISTORY_DEVICE_ALL || !selectedHistoryDeviceId
  const historyEmptyMessage = hasHistorySearchQuery
    ? "No history entries match your search."
    : isHistoryDeviceAll
      ? "No history entries match your filters."
      : "No history entries for this device yet."

  const latestHistoryEvent = filteredHistoryEvents[0]

  const handleSelectDevice = (deviceId: string) => {
    setSelectedDeviceId(deviceId)
  }

  const handleExport = async (type: "current" | "all") => {
    try {
      setExportLoading(true)
      let dataToExport: EnergyMonitoringHistoryEvent[] = []
      let filename = `energy-monitoring-${format(new Date(), "yyyy-MM-dd")}`
      const shouldFilterByDevice =
        selectedHistoryDeviceId !== HISTORY_DEVICE_ALL && Boolean(selectedHistoryDeviceId)

      if (type === "current") {
        dataToExport = filteredHistoryEvents
        filename += "-current-view"
      } else {
        dataToExport = await getAllEnergyMonitoringHistory(PROJECT_ID)
        if (shouldFilterByDevice) {
          dataToExport = dataToExport.filter(
            (event) => event.deviceId === selectedHistoryDeviceId
          )
        }
        filename += "-all-history"
      }

      if (dataToExport.length === 0) {
        toast.error("No data available to export")
        return
      }

      const formattedData = dataToExport.map((event) => ({
        "Event Time": event.eventAt
          ? format(event.eventAt.toDate(), "yyyy-MM-dd HH:mm:ss")
          : "-",
        "Device ID": event.deviceId,
        "Voltage (V)": event.voltage ?? 0,
        "Current (A)": event.current ?? 0,
        "Power (W)": event.power ?? 0,
        "Energy (kWh)": event.energy ?? 0,
        "Frequency (Hz)": event.frequency ?? 0,
        "Power Factor": event.powerFactor ?? 0,
        "Cost": event.cost ?? 0,
        Location: event.location ?? "-",
        Firmware: event.firmware ?? "-",
      }))

      exportToExcel(formattedData, filename)
      toast.success(`Successfully exported ${dataToExport.length} records`)
    } catch (error) {
      console.error("Export failed:", error)
      toast.error("Failed to export data")
    } finally {
      setExportLoading(false)
    }
  }

  const devToolsEnabled = isAdmin

  const getCreateDeviceId = () => {
    const trimmed = devDeviceId.trim()
    if (!trimmed) {
      toast.error("Device ID is required")
      return null
    }
    return trimmed
  }

  const getSelectedDeviceId = () => {
    const trimmed = devSelectedDeviceId.trim()
    if (!trimmed) {
      toast.error("Select a target device")
      return null
    }
    return trimmed
  }

  const resolveMetrics = (inputs: MetricInputs) => {
    const parsed = parseMetricInputs(inputs)
    if ("error" in parsed) {
      toast.error(parsed.error)
      return null
    }
    return parsed.values
  }

  const handleCreateDevice = async () => {
    const deviceId = getCreateDeviceId()
    if (!deviceId) {
      return
    }

    const info = {
      name: devInfoName.trim() || `Device ${deviceId}`,
      location: devInfoLocation.trim() || "Unknown location",
      ...(devInfoFirmware.trim() ? { firmware: devInfoFirmware.trim() } : {}),
      ...(devInfoModel.trim() ? { model: devInfoModel.trim() } : {}),
    }

    try {
      setCreateDeviceLoading(true)
      await createEnergyMonitoringDevice(deviceId, info)
      toast.success(`Device ${deviceId} created`)
    } catch (error) {
      console.error("Create device failed:", error)
      toast.error("Failed to create device")
    } finally {
      setCreateDeviceLoading(false)
    }
  }

  const handleSendStatus = async () => {
    const deviceId = getSelectedDeviceId()
    if (!deviceId) {
      return
    }

    const metrics = resolveMetrics(devStatusInputs)
    if (!metrics) {
      return
    }

    try {
      setSendStatusLoading(true)
      await sendEnergyMonitoringStatus(deviceId, metrics)
      toast.success(`Realtime data sent to ${deviceId}`)
    } catch (error) {
      console.error("Send status failed:", error)
      toast.error("Failed to send realtime data")
    } finally {
      setSendStatusLoading(false)
    }
  }

  const handleCreateHistory = async () => {
    const deviceId = getSelectedDeviceId()
    if (!deviceId) {
      return
    }

    const metrics = resolveMetrics(devHistoryInputs)
    if (!metrics) {
      return
    }

    try {
      setSendHistoryLoading(true)
      await createEnergyMonitoringHistoryEvent(PROJECT_ID, {
        deviceId,
        ...metrics,
        ...(devInfoLocation.trim() ? { location: devInfoLocation.trim() } : {}),
        ...(devInfoFirmware.trim() ? { firmware: devInfoFirmware.trim() } : {}),
      })
      toast.success(`History entry added for ${deviceId}`)
    } catch (error) {
      console.error("Create history failed:", error)
      toast.error("Failed to add history entry")
    } finally {
      setSendHistoryLoading(false)
    }
  }

  const handleRandomizeStatus = () => {
    setDevStatusInputs(generateRandomMetrics())
  }

  const handleRandomizeHistory = () => {
    setDevHistoryInputs(generateRandomMetrics())
  }

  const handleToggleHistorySeries = (key: HistoryChartSeriesKey, checked: boolean) => {
    setActiveHistorySeries((prev) => {
      const next = new Set(prev)
      if (checked) {
        next.add(key)
      } else {
        next.delete(key)
      }
      return Array.from(next)
    })
  }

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
            <div className={cn("flex h-12 w-12 items-center justify-center rounded-2xl", accent.bg)}>
              <Icon className={cn("h-6 w-6", accent.text)} />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-muted-foreground">
                Energy Monitoring
              </p>
              <h1 className="text-2xl font-semibold text-foreground sm:text-3xl">{projectName}</h1>
              <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">
                {projectDescription}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="h-8">
              <Activity className="mr-2 h-3.5 w-3.5 text-emerald-500" />
              Realtime RTDB
            </Badge>
            <Badge variant="outline" className="h-8">
              Devices: {devices.length}
            </Badge>
          </div>
        </div>

        {error && (
          <Card className="border-destructive/40 bg-destructive/5">
            <CardContent className="flex items-center gap-3 p-4 text-sm text-destructive">
              <span>Realtime sync failed: {error}</span>
            </CardContent>
          </Card>
        )}

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList className="w-full justify-start sm:w-auto">
            <TabsTrigger value="devices">Devices</TabsTrigger>
            <TabsTrigger value="history">History</TabsTrigger>
            <TabsTrigger value="settings">Settings</TabsTrigger>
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
                  No energy monitoring devices detected yet.
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="relative w-full max-w-md">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      placeholder="Search devices by name, ID, location..."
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
                  <p className="text-sm text-muted-foreground">
                    {deviceSearchQuery
                      ? `Showing ${filteredDevices.length} of ${devices.length} devices`
                      : `${devices.length} devices`}
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <MetricTile
                    label="Total Power"
                    value={deviceKpis.powerCount > 0 ? formatPower(deviceKpis.totalPower) : "-"}
                  />
                  <MetricTile
                    label="Total Energy"
                    value={deviceKpis.energyCount > 0 ? formatEnergy(deviceKpis.totalEnergy) : "-"}
                  />
                  <MetricTile
                    label="Total Cost"
                    value={deviceKpis.costCount > 0 ? formatCost(deviceKpis.totalCost) : "-"}
                  />
                  <MetricTile
                    label="Avg Voltage"
                    value={
                      deviceKpis.voltageCount > 0
                        ? formatWithUnit(deviceKpis.avgVoltage, 1, "V")
                        : "-"
                    }
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>
                    Online devices: {deviceKpis.onlineCount} / {deviceKpis.totalDevices}
                  </span>
                  <span>KPI reflects current filtered list</span>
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
                  <div className="space-y-6">
                    <div className="-mx-4 overflow-x-auto rounded-lg border border-border/60 px-4 sm:mx-0 sm:px-0">
                      <Table className="min-w-[760px]">
                        <TableHeader>
                          <TableRow className="hover:bg-transparent">
                            <TableHead className="min-w-[180px]">Device</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="hidden md:table-cell">Voltage (V)</TableHead>
                            <TableHead className="hidden md:table-cell">Current (A)</TableHead>
                            <TableHead>Power</TableHead>
                            <TableHead className="hidden md:table-cell">Energy</TableHead>
                            <TableHead className="hidden lg:table-cell">Frequency (Hz)</TableHead>
                            <TableHead className="hidden lg:table-cell">Power Factor</TableHead>
                            <TableHead className="hidden md:table-cell">Cost</TableHead>
                            <TableHead className="min-w-[160px]">Last Update</TableHead>
                            <TableHead className="text-right">Action</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {paginatedDevices.map((device) => {
                            const status = device.status
                            const isOnline = isDeviceOnline(status?.timestamp, now)
                            const name = device.info?.name || device.id
                            return (
                              <TableRow
                                key={device.id}
                                onClick={() => handleSelectDevice(device.id)}
                                className={cn(
                                  "cursor-pointer transition-colors hover:bg-muted/40",
                                  selectedDeviceId === device.id && "bg-muted/30"
                                )}
                              >
                                <TableCell>
                                  <div className="flex flex-col">
                                    <span className="text-sm font-medium text-foreground">{name}</span>
                                    <span className="text-xs text-muted-foreground">{device.id}</span>
                                  </div>
                                </TableCell>
                                <TableCell>
                                  <Badge
                                    variant={isOnline ? "secondary" : "outline"}
                                    className={cn("uppercase", !isOnline && "text-muted-foreground")}
                                  >
                                    {isOnline ? "Online" : "Offline"}
                                  </Badge>
                                </TableCell>
                                <TableCell className="hidden text-sm text-muted-foreground tabular-nums md:table-cell">
                                  {formatNumber(status?.voltage, 1)}
                                </TableCell>
                                <TableCell className="hidden text-sm text-muted-foreground tabular-nums md:table-cell">
                                  {formatNumber(status?.current, 2)}
                                </TableCell>
                                <TableCell className="text-sm text-muted-foreground tabular-nums">
                                  {formatPower(status?.power)}
                                </TableCell>
                                <TableCell className="hidden text-sm text-muted-foreground tabular-nums md:table-cell">
                                  {formatEnergy(status?.energy)}
                                </TableCell>
                                <TableCell className="hidden text-sm text-muted-foreground tabular-nums lg:table-cell">
                                  {formatNumber(status?.frequency, 2)}
                                </TableCell>
                                <TableCell className="hidden text-sm text-muted-foreground tabular-nums lg:table-cell">
                                  {formatNumber(status?.powerFactor, 2)}
                                </TableCell>
                                <TableCell className="hidden text-sm text-muted-foreground tabular-nums md:table-cell">
                                  {formatCost(status?.cost)}
                                </TableCell>
                                <TableCell className="text-xs text-muted-foreground tabular-nums">
                                  {formatTimestamp(status?.timestamp)}
                                </TableCell>
                                <TableCell className="text-right">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={(event) => {
                                      event.stopPropagation()
                                      handleSelectDevice(device.id)
                                    }}
                                  >
                                    View
                                  </Button>
                                </TableCell>
                              </TableRow>
                            )
                          })}
                        </TableBody>
                      </Table>
                    </div>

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
                )}
              </div>
            )}
            <Sheet
              open={isDetailOpen}
              onOpenChange={(open) => {
                if (!open) {
                  setSelectedDeviceId(null)
                }
              }}
            >
              <SheetContent
                side="right"
                className="w-full sm:max-w-md lg:max-w-lg overflow-hidden"
              >
                <SheetHeader className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <SheetTitle className="text-lg">{detailName}</SheetTitle>
                      <SheetDescription className="break-words">
                        {detailSubtitle}
                      </SheetDescription>
                    </div>
                  </div>
                  {selectedDevice && (
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <Badge
                        variant={detailIsOnline ? "secondary" : "outline"}
                        className={cn(!detailIsOnline && "text-muted-foreground")}
                      >
                        {detailIsOnline ? "ONLINE" : "OFFLINE"}
                      </Badge>
                      <span className="tabular-nums">Last update: {detailLastUpdate}</span>
                    </div>
                  )}
                </SheetHeader>
                <div className="max-h-[calc(100vh-160px)] overflow-y-auto px-4 pb-6">
                  {selectedDevice ? (
                    <EnergyDeviceDetail
                      key={selectedDevice.id}
                      device={selectedDevice}
                      onBack={() => setSelectedDeviceId(null)}
                      now={now}
                      showHeader={false}
                      layout="sheet"
                    />
                  ) : (
                    <p className="text-sm text-muted-foreground">Select a device to view details.</p>
                  )}
                </div>
              </SheetContent>
            </Sheet>
          </TabsContent>

          <TabsContent value="history" className="space-y-6">
            <Card className="border-border/60">
              <CardHeader className="flex flex-col gap-4 space-y-0 sm:flex-row sm:items-center sm:justify-between">
                <CardTitle className="text-base">History</CardTitle>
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
                  <Select
                    value={selectedHistoryDeviceId}
                    onValueChange={(value) => {
                      setSelectedHistoryDeviceId(value)
                      setHistoryPage(1)
                    }}
                  >
                    <SelectTrigger className="w-full sm:w-[220px]">
                      <SelectValue placeholder="Select device" />
                    </SelectTrigger>
                    <SelectContent align="start">
                      <SelectItem value={HISTORY_DEVICE_ALL}>All devices</SelectItem>
                      {historyDeviceOptions.map((device) => (
                        <SelectItem key={device.id} value={device.id}>
                          {device.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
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
                  <p className="text-sm text-muted-foreground">No energy readings recorded yet.</p>
                ) : filteredHistoryEvents.length === 0 ? (
                  <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                    <p>{historyEmptyMessage}</p>
                    {hasHistorySearchQuery && (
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
                    )}
                  </div>
                ) : (
                  <div className="space-y-6">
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
                            {formatHistoryTimestamp(latestHistoryEvent?.eventAt)}
                          </p>
                        </CardContent>
                      </Card>
                      <Card className="border-border/60">
                        <CardContent className="space-y-1 p-4">
                          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                            Latest Device
                          </p>
                          <p className="text-sm font-semibold text-foreground">
                            {latestHistoryEvent?.deviceId || "-"}
                          </p>
                        </CardContent>
                      </Card>
                    </div>

                    <Card className="border-border/60">
                      <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <CardTitle className="text-base">History Trend</CardTitle>
                          <CardDescription>
                            Showing page {safeHistoryPage} of {totalHistoryPages}.
                          </CardDescription>
                        </div>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="outline" size="sm" className="w-full sm:w-auto">
                              Series ({visibleHistorySeries.length})
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-48">
                            <DropdownMenuItem
                              onSelect={(event) => event.preventDefault()}
                              onClick={() =>
                                setActiveHistorySeries(
                                  HISTORY_CHART_SERIES.map((series) => series.key)
                                )
                              }
                            >
                              Select all
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onSelect={(event) => event.preventDefault()}
                              onClick={() => setActiveHistorySeries([])}
                            >
                              Clear all
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            {HISTORY_CHART_SERIES.map((series) => (
                              <DropdownMenuCheckboxItem
                                key={series.key}
                                checked={activeHistorySeriesSet.has(series.key)}
                                onSelect={(event) => event.preventDefault()}
                                onCheckedChange={(checked) =>
                                  handleToggleHistorySeries(series.key, Boolean(checked))
                                }
                              >
                                {series.label}
                              </DropdownMenuCheckboxItem>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </CardHeader>
                      <CardContent className="pt-0">
                        {paginatedHistoryEvents.length === 0 ? (
                          <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                            No history data on this page yet.
                          </div>
                        ) : !hasActiveHistorySeries ? (
                          <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                            Select at least one series to render the chart.
                          </div>
                        ) : (
                          <ChartContainer
                            config={historyChartConfig}
                            className="aspect-auto h-[260px] w-full sm:h-[320px] lg:h-[360px]"
                          >
                            <LineChart data={historyChartData} margin={{ left: 8, right: 16, top: 16 }}>
                              <CartesianGrid vertical={false} />
                              <YAxis tickLine={false} axisLine={false} tickMargin={8} width={48} />
                              <XAxis
                                dataKey="timeShort"
                                tickLine={false}
                                axisLine={false}
                                tickMargin={8}
                              />
                              <ChartTooltip
                                cursor={false}
                                content={
                                  <ChartTooltipContent
                                    indicator="dot"
                                    labelFormatter={(_, payload) =>
                                      payload?.[0]?.payload?.timeLabel ?? "Event time"
                                    }
                                  />
                                }
                              />
                              {visibleHistorySeries.map((series) => (
                                <Line
                                  key={series.key}
                                  dataKey={series.key}
                                  type="monotone"
                                  stroke={`var(--color-${series.key})`}
                                  strokeWidth={2}
                                  dot={false}
                                />
                              ))}
                            </LineChart>
                          </ChartContainer>
                        )}
                      </CardContent>
                    </Card>

                    <div className="-mx-4 overflow-x-auto rounded-lg border border-border/60 px-4 sm:mx-0 sm:px-0">
                      <Table className="min-w-[720px]">
                        <TableHeader>
                          <TableRow className="hover:bg-transparent">
                            <TableHead className="w-[180px]">Time</TableHead>
                            <TableHead>Device</TableHead>
                            <TableHead className="hidden md:table-cell">Voltage (V)</TableHead>
                            <TableHead className="hidden md:table-cell">Current (A)</TableHead>
                            <TableHead>Power (W)</TableHead>
                            <TableHead className="hidden md:table-cell">Energy (kWh)</TableHead>
                            <TableHead className="hidden lg:table-cell">Frequency (Hz)</TableHead>
                            <TableHead className="hidden lg:table-cell">Power Factor</TableHead>
                            <TableHead className="hidden md:table-cell">Cost</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {paginatedHistoryEvents.map((event) => (
                            <TableRow key={event.id}>
                              <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                                {formatHistoryTimestamp(event.eventAt)}
                              </TableCell>
                              <TableCell className="text-sm font-medium text-foreground">
                                {event.deviceId}
                              </TableCell>
                              <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                                {formatNumber(event.voltage, 1)}
                              </TableCell>
                              <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                                {formatNumber(event.current, 2)}
                              </TableCell>
                              <TableCell className="text-sm text-muted-foreground">
                                {formatNumber(event.power, 1)}
                              </TableCell>
                              <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                                {formatNumber(event.energy, 2)}
                              </TableCell>
                              <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
                                {formatNumber(event.frequency, 2)}
                              </TableCell>
                              <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
                                {formatNumber(event.powerFactor, 2)}
                              </TableCell>
                              <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                                {formatCost(event.cost)}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>

                    {filteredHistoryEvents.length > 0 && totalHistoryPages > 1 && (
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
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="settings" className="space-y-6">
            {devToolsEnabled ? (
              <div className="space-y-6">
                <Card className="border-border/60">
                  <CardHeader className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="text-base">Dev Tools</CardTitle>
                      <Badge variant="secondary" className="uppercase">
                        Dev only
                      </Badge>
                    </div>
                    <CardDescription>
                      Generate test devices and readings for the energy monitoring dashboard.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div className="rounded-lg border border-dashed p-4 text-xs text-muted-foreground">
                      Available to admin users only. Non-admin users cannot access these tools.
                    </div>

                    <div className="space-y-4">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <h3 className="text-sm font-semibold text-foreground">Device Setup</h3>
                          <p className="text-xs text-muted-foreground">
                            Create a device entry in RTDB with default status values.
                          </p>
                        </div>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button disabled={createDeviceLoading} className="w-full sm:w-auto">
                              {createDeviceLoading ? (
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                              ) : null}
                              Create Device
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Create device in RTDB?</AlertDialogTitle>
                              <AlertDialogDescription>
                                This will create a device entry with default values for the selected
                                device ID.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction
                                onClick={handleCreateDevice}
                                disabled={createDeviceLoading}
                              >
                                Create Device
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="space-y-2 sm:col-span-2">
                          <Label htmlFor="dev-device-id">Device ID</Label>
                          <Input
                            id="dev-device-id"
                            placeholder="energy-001"
                            value={devDeviceId}
                            onChange={(event) => setDevDeviceId(event.target.value)}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="dev-device-name">Name</Label>
                          <Input
                            id="dev-device-name"
                            placeholder="Main Panel"
                            value={devInfoName}
                            onChange={(event) => setDevInfoName(event.target.value)}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="dev-device-location">Location</Label>
                          <Input
                            id="dev-device-location"
                            placeholder="Utility Room"
                            value={devInfoLocation}
                            onChange={(event) => setDevInfoLocation(event.target.value)}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="dev-device-firmware">Firmware</Label>
                          <Input
                            id="dev-device-firmware"
                            placeholder="1.0.0"
                            value={devInfoFirmware}
                            onChange={(event) => setDevInfoFirmware(event.target.value)}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="dev-device-model">Model</Label>
                          <Input
                            id="dev-device-model"
                            placeholder="PZEM-004T"
                            value={devInfoModel}
                            onChange={(event) => setDevInfoModel(event.target.value)}
                          />
                        </div>
                      </div>
                    </div>

                    <Separator />

                    <div className="space-y-4">
                      <div>
                        <h3 className="text-sm font-semibold text-foreground">Target Device</h3>
                        <p className="text-xs text-muted-foreground">
                          Select an existing device to receive RTDB or history test data.
                        </p>
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label htmlFor="dev-target-device">Device</Label>
                          <Select
                            value={devSelectedDeviceId}
                            onValueChange={(value) => setDevSelectedDeviceId(value)}
                            disabled={devices.length === 0}
                          >
                            <SelectTrigger id="dev-target-device">
                              <SelectValue
                                placeholder={
                                  devices.length === 0 ? "Create device first" : "Select device"
                                }
                              />
                            </SelectTrigger>
                            <SelectContent>
                              {devices.map((device) => (
                                <SelectItem key={device.id} value={device.id}>
                                  {device.info?.name ? `${device.info.name} • ${device.id}` : device.id}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
                          {devices.length === 0
                            ? "No devices available. Create a device first."
                            : "Selected device will be used for RTDB and history actions."}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <h3 className="text-sm font-semibold text-foreground">Send Realtime Data</h3>
                          <p className="text-xs text-muted-foreground">
                            Push a realtime reading to RTDB for the selected device.
                          </p>
                        </div>
                        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                          <Button
                            variant="outline"
                            onClick={handleRandomizeStatus}
                            className="w-full sm:w-auto"
                          >
                            <Shuffle className="mr-2 h-4 w-4" />
                            Randomize
                          </Button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                disabled={sendStatusLoading || !devSelectedDeviceId}
                                className="w-full sm:w-auto"
                              >
                                {sendStatusLoading ? (
                                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                ) : null}
                                Send RTDB Reading
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Send realtime data?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  This will overwrite the RTDB status payload for the selected device.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={handleSendStatus}
                                  disabled={sendStatusLoading || !devSelectedDeviceId}
                                >
                                  Send Data
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </div>

                      <MetricInputGrid
                        idPrefix="dev-status"
                        values={devStatusInputs}
                        onChange={(key, value) =>
                          setDevStatusInputs((prev) => ({
                            ...prev,
                            [key]: value,
                          }))
                        }
                      />
                    </div>

                    <Separator />

                    <div className="space-y-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <h3 className="text-sm font-semibold text-foreground">Add History Entry</h3>
                          <p className="text-xs text-muted-foreground">
                            Add a historical reading to Firestore for the selected device.
                          </p>
                        </div>
                        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                          <Button
                            variant="outline"
                            onClick={handleRandomizeHistory}
                            className="w-full sm:w-auto"
                          >
                            <Shuffle className="mr-2 h-4 w-4" />
                            Randomize
                          </Button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                disabled={sendHistoryLoading || !devSelectedDeviceId}
                                className="w-full sm:w-auto"
                              >
                                {sendHistoryLoading ? (
                                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                ) : null}
                                Add History Entry
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Add history entry?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  This will create a new history document with the current timestamp.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={handleCreateHistory}
                                  disabled={sendHistoryLoading || !devSelectedDeviceId}
                                >
                                  Add Entry
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </div>

                      <MetricInputGrid
                        idPrefix="dev-history"
                        values={devHistoryInputs}
                        onChange={(key, value) =>
                          setDevHistoryInputs((prev) => ({
                            ...prev,
                            [key]: value,
                          }))
                        }
                      />
                    </div>
                  </CardContent>
                </Card>

                <SettingsPlaceholder />
              </div>
            ) : (
              <SettingsPlaceholder />
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
