"use client"

import { createElement, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Droplets,
  Gauge,
  Loader2,
  Play,
  RotateCcw,
  Square,
  Waves,
} from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  getAccentClasses,
  type AccentColor,
} from "@/lib/constants/project-config"
import {
  MixerDeviceSnapshot,
  sendMixerCommand,
  subscribeMixerDevices,
} from "@/lib/firebase/mixer"
import { cn } from "@/lib/utils"
import { getIconComponent } from "@/lib/utils/icon-mapper"

interface MixerDashboardProps {
  projectName: string
  projectDescription: string
  iconName: string
  accentColor: AccentColor
}

// Custom Liquid Gauge Component
function LiquidGauge({
  current,
  target,
  isFilling,
  flowRate,
}: {
  current: number
  target: number
  isFilling: boolean
  flowRate: number
}) {
  const percentage = target > 0 ? Math.min(100, Math.max(0, (current / target) * 100)) : 0
  
  // Calculate stroke dashoffset for the circle
  // Radius = 90, Circumference = 2 * PI * 90 ≈ 565.48
  const circumference = 565.48
  const strokeDashoffset = circumference - (percentage / 100) * circumference

  return (
    <div className="relative flex flex-col items-center justify-center">
      <div className="relative flex h-64 w-64 items-center justify-center">
        {/* Background Circle */}
        <svg className="absolute h-full w-full -rotate-90 transform" viewBox="0 0 200 200">
          <circle
            cx="100"
            cy="100"
            r="90"
            fill="transparent"
            stroke="currentColor"
            strokeWidth="10"
            className="text-muted/20"
          />
          {/* Progress Circle */}
          <circle
            cx="100"
            cy="100"
            r="90"
            fill="transparent"
            stroke="currentColor"
            strokeWidth="10"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            className={cn(
              "text-primary transition-all duration-500 ease-out",
              isFilling && "text-sky-500"
            )}
          />
        </svg>

        {/* Inner Content */}
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <div className="flex flex-col items-center">
            <span className="text-4xl font-bold tracking-tighter sm:text-5xl">
              {current.toFixed(1)}
            </span>
            <span className="text-sm font-medium text-muted-foreground">
              / {target.toFixed(0)} Liters
            </span>
          </div>
          
          {/* Flow Animation */}
          {flowRate > 0 && (
            <div className="mt-4 flex items-center gap-2 animate-pulse rounded-full bg-sky-500/10 px-3 py-1 text-xs font-medium text-sky-600">
              <Waves className="h-3 w-3" />
              <span>{flowRate} L/m</span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function MixerControlPanel({ device }: { device: MixerDeviceSnapshot }) {
  const [manualVolume, setManualVolume] = useState<string>("")
  const [activeTab, setActiveTab] = useState("manual")
  
  const status = device.status
  const isFilling = status?.state === "FILLING"
  const isFault = status?.state === "FAULT"
  const isCompleted = status?.state === "COMPLETED"

  const handleStart = async (volume: number) => {
    if (volume <= 0) {
      toast.error("Please enter a valid volume")
      return
    }
    
    try {
      await sendMixerCommand(device.id, {
        action: "START",
        targetVolume: volume,
      })
      toast.success(`Started filling ${volume} Liters`)
    } catch (error) {
      toast.error("Failed to send command")
      console.error(error)
    }
  }

  const handleStop = async () => {
    try {
      await sendMixerCommand(device.id, { action: "STOP" })
      toast.warning("Stopping water flow...")
    } catch (_error) {
      toast.error("Failed to send stop command")
    }
  }

  const handleReset = async () => {
    try {
      await sendMixerCommand(device.id, { action: "RESET" })
      toast.success("Reset command sent")
    } catch (_error) {
      toast.error("Failed to reset")
    }
  }

  const presets = [
    { name: "Wafer Coklat", volume: 120, color: "bg-amber-500/10 text-amber-700 hover:bg-amber-500/20" },
    { name: "Wafer Vanilla", volume: 100, color: "bg-yellow-500/10 text-yellow-700 hover:bg-yellow-500/20" },
    { name: "Wafer Berry", volume: 80, color: "bg-rose-500/10 text-rose-700 hover:bg-rose-500/20" },
    { name: "Standard Batch", volume: 50, color: "bg-slate-500/10 text-slate-700 hover:bg-slate-500/20" },
  ]

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Left Column: Visual Monitor */}
      <Card className={cn("border-border/60 transition-all duration-300", isFilling && "border-sky-500/30 shadow-lg shadow-sky-500/5")}>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Droplets className={cn("h-5 w-5", isFilling ? "text-sky-500" : "text-muted-foreground")} />
              Live Monitor
            </CardTitle>
            <Badge 
              variant={isFilling ? "default" : isFault ? "destructive" : "secondary"}
              className={cn(isFilling && "bg-sky-500 hover:bg-sky-600")}
            >
              {status?.state || "OFFLINE"}
            </Badge>
          </div>
          <CardDescription>Real-time water level and flow status</CardDescription>
        </CardHeader>
        <CardContent className="pb-8">
          <LiquidGauge 
            current={status?.currentVolume || 0}
            target={status?.targetVolume || 0}
            isFilling={isFilling}
            flowRate={status?.flowRate || 0}
          />
          
          <div className="mt-8 grid grid-cols-2 gap-4">
            <div className="flex flex-col items-center justify-center rounded-lg border bg-muted/30 p-3 text-center">
              <span className="text-xs font-medium text-muted-foreground">Valve Status</span>
              <span className={cn("mt-1 font-semibold", status?.valveOpen ? "text-emerald-600" : "text-muted-foreground")}>
                {status?.valveOpen ? "OPEN" : "CLOSED"}
              </span>
            </div>
            <div className="flex flex-col items-center justify-center rounded-lg border bg-muted/30 p-3 text-center">
              <span className="text-xs font-medium text-muted-foreground">Flow Rate</span>
              <span className="mt-1 font-semibold text-foreground">
                {status?.flowRate || 0} L/m
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Right Column: Controls */}
      <div className="flex flex-col gap-6">
        <Card className="border-border/60">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Gauge className="h-5 w-5 text-muted-foreground" />
              Control Panel
            </CardTitle>
            <CardDescription>Set target volume and start filling</CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="manual">Manual Input</TabsTrigger>
                <TabsTrigger value="presets">Recipe Presets</TabsTrigger>
              </TabsList>
              
              <TabsContent value="manual" className="space-y-4 pt-4">
                <div className="space-y-2">
                  <Label htmlFor="volume">Target Volume (Liters)</Label>
                  <div className="flex gap-2">
                    <Input
                      id="volume"
                      type="number"
                      placeholder="e.g. 50"
                      value={manualVolume}
                      onChange={(e) => setManualVolume(e.target.value)}
                      className="text-lg"
                      disabled={isFilling}
                    />
                    <Button 
                      size="lg"
                      className="bg-emerald-600 hover:bg-emerald-700 text-white min-w-[100px]"
                      onClick={() => handleStart(Number(manualVolume))}
                      disabled={isFilling || !manualVolume || Number(manualVolume) <= 0}
                    >
                      <Play className="mr-2 h-4 w-4" />
                      START
                    </Button>
                  </div>
                </div>
              </TabsContent>
              
              <TabsContent value="presets" className="space-y-4 pt-4">
                <div className="grid grid-cols-2 gap-3">
                  {presets.map((preset) => (
                    <button
                      key={preset.name}
                      onClick={() => handleStart(preset.volume)}
                      disabled={isFilling}
                      className={cn(
                        "flex flex-col items-start rounded-xl border p-4 text-left transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:hover:scale-100",
                        preset.color
                      )}
                    >
                      <span className="font-semibold">{preset.name}</span>
                      <span className="text-2xl font-bold">{preset.volume}<span className="text-base font-normal opacity-70">L</span></span>
                    </button>
                  ))}
                </div>
              </TabsContent>
            </Tabs>

            <Separator className="my-6" />

            <div className="space-y-4">
              <Button 
                variant="destructive" 
                size="lg" 
                className="w-full h-14 text-lg font-bold shadow-lg shadow-destructive/20 hover:shadow-destructive/40 transition-all active:scale-[0.98]"
                onClick={handleStop}
                disabled={!isFilling && !status?.valveOpen} // Only disable if truly idle/safe
              >
                <Square className="mr-2 h-5 w-5 fill-current" />
                EMERGENCY STOP
              </Button>
              
              {(isFault || isCompleted) && (
                <Button 
                  variant="outline" 
                  className="w-full"
                  onClick={handleReset}
                >
                  <RotateCcw className="mr-2 h-4 w-4" />
                  Reset System
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Safety Notice Card */}
        <Card className="border-amber-500/20 bg-amber-500/5">
          <CardContent className="flex items-start gap-3 p-4 text-sm text-amber-700 dark:text-amber-400">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <div>
              <p className="font-semibold">Safety Interlock</p>
              <p className="mt-1 opacity-90">
                Ensure the mixer tank is empty and the drain valve is closed before starting.
                Emergency Stop will immediately cut power to the solenoid valve.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export function MixerDashboard({
  projectName,
  projectDescription,
  iconName,
  accentColor,
}: MixerDashboardProps) {
  const [devices, setDevices] = useState<MixerDeviceSnapshot[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  
  const accent = getAccentClasses(accentColor)
  const iconElement = useMemo(
    () => createElement(getIconComponent(iconName), { className: cn("h-6 w-6", accent.text) }),
    [accent.text, iconName]
  )

  useEffect(() => {
    const unsubscribe = subscribeMixerDevices(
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
              {iconElement}
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-muted-foreground">
                Smart Water Dosing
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
             <Badge variant="outline" className="h-8">
                <Activity className="mr-2 h-3.5 w-3.5 text-emerald-500" />
                System Online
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
            <p>Connecting to dosing controller...</p>
          </div>
        ) : devices.length === 0 ? (
          <Card className="border-border/60">
            <CardContent className="flex flex-col items-center justify-center p-12 text-center">
              <div className="rounded-full bg-muted p-4">
                <Waves className="h-8 w-8 text-muted-foreground" />
              </div>
              <h3 className="mt-4 text-lg font-semibold">No Dosing Unit Found</h3>
              <p className="mt-2 text-sm text-muted-foreground">
                Please check the network connection of your water controller.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-8">
             {/* If multiple devices exist, we could map them. For now, we assume one main mixer or show a selector.
                 We will show the first one by default as the main control unit. */}
             <MixerControlPanel device={devices[0]} />
             
             {/* If more devices exist, list them below */}
             {devices.length > 1 && (
                <div className="mt-8">
                  <h3 className="mb-4 text-lg font-semibold">Other Connected Units</h3>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                     {devices.slice(1).map(device => (
                        <Card key={device.id} className="opacity-75">
                           <CardHeader>
                              <CardTitle className="text-base">{device.info?.name || device.id}</CardTitle>
                              <CardDescription>
                                 Status: {device.status?.state || "Unknown"}
                              </CardDescription>
                           </CardHeader>
                        </Card>
                     ))}
                  </div>
                </div>
             )}
          </div>
        )}
      </div>
    </div>
  )
}
