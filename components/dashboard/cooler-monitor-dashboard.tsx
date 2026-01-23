"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Fan,
  Loader2,
  MapPin,
  Signal,
  Thermometer,
  Wifi,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  getAccentClasses,
  type AccentColor,
} from "@/lib/constants/project-config"
import {
  CoolerMonitorDeviceSnapshot,
  subscribeCoolerMonitorDevices,
} from "@/lib/firebase/cooler-monitor"
import { cn } from "@/lib/utils"
import { getIconComponent } from "@/lib/utils/icon-mapper"

interface CoolerMonitorDashboardProps {
  projectName: string
  projectDescription: string
  iconName: string
  accentColor: AccentColor
}

function formatTimestamp(timestamp?: number) {
  if (!timestamp) return "Waiting for signal"
  return new Date(timestamp).toLocaleString()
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
}: {
  device: CoolerMonitorDeviceSnapshot
  isSelected: boolean
  onSelect: (id: string) => void
}) {
  const ledState = device.status?.ledState || "off"
  const isBlinking = ledState === "blink"
  const isOn = ledState === "on"
  
  return (
    <Card
      onClick={() => onSelect(device.id)}
      className={cn(
        "cursor-pointer border-border/60 transition-all hover:border-primary/40 hover:shadow-md",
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
        <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
          <span>Firmware: {device.info?.firmware || "-"}</span>
          <span>
             {device.status?.timestamp ? (
                <span className="flex items-center gap-1">
                   <CheckCircle2 className="h-3 w-3 text-emerald-500" /> Live
                </span>
             ) : (
                "Offline"
             )}
          </span>
        </div>
      </CardContent>
    </Card>
  )
}

function DeviceDetail({
  device,
  onBack,
}: {
  device: CoolerMonitorDeviceSnapshot
  onBack: () => void
}) {
  const ledState = device.status?.ledState || "off"
  const lastUpdate = formatTimestamp(device.status?.timestamp)
  const isAlarm = ledState === "blink"

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Button variant="ghost" size="sm" onClick={onBack} className="-ml-2 h-8 text-muted-foreground">
             <ArrowLeft className="mr-2 h-4 w-4" /> Back to List
          </Button>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight">
            {device.info?.name || device.id}
          </h2>
          <p className="text-sm text-muted-foreground">
            {device.info?.location} • ID: {device.id}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isAlarm && (
            <Badge variant="destructive" className="h-8 animate-pulse px-3">
              <AlertTriangle className="mr-2 h-4 w-4" />
              Check Controller
            </Badge>
          )}
          <Badge variant="outline" className="h-8">
            <Wifi className="mr-2 h-3 w-3" />
            Connected
          </Badge>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Main Status Card */}
        <Card className={cn("flex flex-col items-center justify-center py-10 transition-colors", isAlarm && "border-red-500/30 bg-red-500/5")}>
          <LedIndicator state={ledState} />
          
          <div className="mt-8 text-center text-sm text-muted-foreground">
            <p className="mb-1 font-medium text-foreground">Status Interpretation</p>
            <p>Solid Green = Normal Operation</p>
            <p>Blinking Red = Controller Alarm / Fault</p>
            <p>Off = Unit Powered Down</p>
          </div>
        </Card>

        {/* Details & Actions */}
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
                   <span className="text-sm font-medium">{device.info?.firmware || "Unknown"}</span>
                </div>
                <div className="flex items-center justify-between border-b pb-3 last:border-0 last:pb-0">
                   <span className="text-sm text-muted-foreground">Controller Type</span>
                   <span className="text-sm font-medium">LED Optocoupler Interface</span>
                </div>
             </CardContent>
          </Card>

          {isAlarm && (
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
    </div>
  )
}

// Wrapper for dynamic icon to avoid "nested component" lint error
const DynamicProjectIcon = ({ iconName, className }: { iconName: string, className?: string }) => {
  // eslint-disable-next-line react-hooks/static-components
  const Icon = getIconComponent(iconName)
  return <Icon className={className} />
}

export function CoolerMonitorDashboard({
  projectName,
  projectDescription,
  iconName,
  accentColor,
}: CoolerMonitorDashboardProps) {
  const [devices, setDevices] = useState<CoolerMonitorDeviceSnapshot[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null)

  const accent = getAccentClasses(accentColor)

  useEffect(() => {
    const unsubscribe = subscribeCoolerMonitorDevices(
      (data) => {
        setDevices(data)
        setLoading(false)
        
        // Auto-select first device if none selected and devices exist
        if (!selectedDeviceId && data.length > 0 && window.innerWidth >= 1024) {
           setSelectedDeviceId(data[0].id)
        }
      },
      (err) => {
        setError(err.message)
        setLoading(false)
      }
    )
    return () => unsubscribe()
  }, [selectedDeviceId])

  // Responsive: On mobile/tablet, detailed view might be separate or below. 
  // For simplicity, we toggle views on small screens, split on large.
  const selectedDevice = devices.find((d) => d.id === selectedDeviceId)

  return (
    <div className="px-4 pb-10 pt-6 sm:px-6 lg:px-10">
      <Button variant="ghost" asChild className="mb-6">
        <Link href="/projects">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Projects
        </Link>
      </Button>

      <div className="flex flex-col gap-6">
        {/* Header */}
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div
              className={cn(
                "flex h-12 w-12 items-center justify-center rounded-2xl",
                accent.bg
              )}
            >
              <DynamicProjectIcon iconName={iconName} className={cn("h-6 w-6", accent.text)} />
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
             {/* Device List Column */}
             <div className={cn("space-y-4", selectedDeviceId ? "hidden lg:block" : "block")}>
                <div className="flex items-center justify-between">
                   <h3 className="text-sm font-medium text-muted-foreground">Detected Units</h3>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                   {devices.map(device => (
                      <DeviceCard 
                        key={device.id} 
                        device={device} 
                        isSelected={device.id === selectedDeviceId}
                        onSelect={(id) => setSelectedDeviceId(id)}
                      />
                   ))}
                </div>
             </div>

             {/* Detail Column */}
             <div className={cn("lg:block", !selectedDeviceId ? "hidden lg:block" : "block")}>
                {selectedDevice ? (
                   <DeviceDetail 
                      device={selectedDevice} 
                      onBack={() => setSelectedDeviceId(null)}
                   />
                ) : (
                   // Empty state for large screens
                   <Card className="flex h-full min-h-[400px] flex-col items-center justify-center border-dashed bg-muted/30 text-center">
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
      </div>
    </div>
  )
}
