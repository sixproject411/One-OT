"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Radio,
  Signal,
  Timer,
  Wifi,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { getAccentClasses } from "@/lib/constants/project-config"
import { subscribeTrayWatcherInfo, subscribeTrayWatcherStatus } from "@/lib/firebase/tray-watcher"
import { getIconComponent } from "@/lib/utils/icon-mapper"
import { cn } from "@/lib/utils"
import type { AccentColor } from "@/lib/constants/project-config"
import type { TrayWatcherInfo, TrayWatcherStatus } from "@/lib/firebase/tray-watcher"

interface TrayWatcherDashboardProps {
  deviceId: string
  projectName: string
  projectDescription: string
  iconName: string
  accentColor: AccentColor
}

const MILESTONE_SECONDS = Array.from({ length: 15 }, (_, index) => (index + 1) * 3)

export function TrayWatcherDashboard({
  deviceId,
  projectName,
  projectDescription,
  iconName,
  accentColor,
}: TrayWatcherDashboardProps) {
  const [status, setStatus] = useState<TrayWatcherStatus | null>(null)
  const [info, setInfo] = useState<TrayWatcherInfo | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const accent = getAccentClasses(accentColor)
  const Icon = getIconComponent(iconName)

  useEffect(() => {
    let statusReady = false
    let infoReady = false

    const unsubscribeStatus = subscribeTrayWatcherStatus(
      deviceId,
      (data) => {
        setStatus(data)
        statusReady = true
        setLoading(!(statusReady && infoReady))
      },
      (err) => {
        setError(err.message)
        setLoading(false)
      }
    )

    const unsubscribeInfo = subscribeTrayWatcherInfo(
      deviceId,
      (data) => {
        setInfo(data)
        infoReady = true
        setLoading(!(statusReady && infoReady))
      },
      (err) => {
        setError(err.message)
        setLoading(false)
      }
    )

    return () => {
      unsubscribeStatus()
      unsubscribeInfo()
    }
  }, [deviceId])

  const alarmLevel = status?.alarmLevel ?? 0
  const isContinuousMode = alarmLevel >= 15

  const lastUpdateLabel = useMemo(() => {
    if (!status?.timestamp) {
      return "Waiting for sync"
    }
    const timestamp = Number(status.timestamp)
    if (!Number.isFinite(timestamp)) {
      return "Waiting for sync"
    }
    return new Date(timestamp).toLocaleString()
  }, [status?.timestamp])

  const uptimeLabel = useMemo(() => {
    if (!status?.uptime) {
      return "0s"
    }
    const totalSeconds = Math.max(0, Math.floor(status.uptime))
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
  }, [status?.uptime])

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
              <Icon className={cn("h-6 w-6", accent.text)} />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-muted-foreground">
                Live Monitoring
              </p>
              <h1 className="text-2xl font-semibold text-foreground sm:text-3xl">
                {projectName}
              </h1>
              <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">
                {projectDescription}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Badge variant={isContinuousMode ? "secondary" : "outline"}>
              {isContinuousMode ? "Continuous Mode" : "Normal Mode"}
            </Badge>
            <Badge variant="outline">Device: {deviceId}</Badge>
          </div>
        </div>

        {error && (
          <Card className="border-destructive/40 bg-destructive/5">
            <CardContent className="flex items-center gap-3 p-4 text-sm text-destructive">
              <AlertTriangle className="h-4 w-4" />
              <span>Realtime sync failed: {error}</span>
            </CardContent>
          </Card>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="border-border/60">
            <CardHeader className="space-y-1">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Alarm Level
              </CardTitle>
              <div className="text-3xl font-semibold text-foreground">
                {loading ? "--" : alarmLevel}
              </div>
            </CardHeader>
          </Card>
          <Card className="border-border/60">
            <CardHeader className="space-y-1">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Last Update
              </CardTitle>
              <div className="text-base font-semibold text-foreground">
                {loading ? "Waiting..." : lastUpdateLabel}
              </div>
            </CardHeader>
          </Card>
          <Card className="border-border/60">
            <CardHeader className="space-y-1">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Device Uptime
              </CardTitle>
              <div className="text-base font-semibold text-foreground">
                {loading ? "--" : uptimeLabel}
              </div>
            </CardHeader>
          </Card>
          <Card className="border-border/60">
            <CardHeader className="space-y-1">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Sensor Status
              </CardTitle>
              <div className="text-base font-semibold text-foreground">
                {loading
                  ? "--"
                  : status?.sensorPressed
                    ? "Pressed"
                    : "Released"}
              </div>
            </CardHeader>
          </Card>
        </div>

        {isContinuousMode && (
          <Card className="border-amber-500/40 bg-amber-500/10">
            <CardContent className="flex flex-col gap-2 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3 text-amber-700">
                <AlertTriangle className="h-4 w-4" />
                <div>
                  <p className="font-semibold">Loss risk detected</p>
                  <p className="text-xs text-amber-700/80">
                    Continuous mode indicates the tray is stuck beyond 45s.
                  </p>
                </div>
              </div>
              <Badge variant="secondary" className="w-fit bg-amber-500/20 text-amber-700">
                Level {alarmLevel}
              </Badge>
            </CardContent>
          </Card>
        )}

        <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
          <Card className="border-border/60">
            <CardHeader>
              <CardTitle className="text-base font-semibold">Milestone Ladder</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Alarm level increments every 3 seconds of continuous sensor press.
                Level 15 triggers continuous mode.
              </p>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {MILESTONE_SECONDS.map((seconds, index) => {
                  const level = index + 1
                  const isActive = alarmLevel >= level
                  return (
                    <div
                      key={`level-${level}`}
                      className={cn(
                        "rounded-lg border px-3 py-2 text-xs font-medium transition",
                        isActive
                          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600"
                          : "border-border/60 text-muted-foreground"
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
                  {loading ? "--" : `${status?.wifiRSSI ?? 0} dBm`}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Signal className="h-4 w-4" />
                  Live Signal
                </span>
                <span className="font-semibold text-foreground">
                  {loading ? "--" : status ? "Online" : "Waiting"}
                </span>
              </div>
              <Separator />
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <Activity className="h-4 w-4" />
                    Device Name
                  </span>
                  <span className="font-semibold text-foreground">
                    {info?.name || "-"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <Radio className="h-4 w-4" />
                    Location
                  </span>
                  <span className="font-semibold text-foreground">
                    {info?.location || "-"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <Timer className="h-4 w-4" />
                    Firmware
                  </span>
                  <span className="font-semibold text-foreground">
                    {info?.firmware || "-"}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
