import type { ReactNode } from "react"
import { Activity, AlertTriangle, Droplets, ShieldCheck, Thermometer } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import type { TrayWatcherNodeSnapshot } from "@/features/tray-watcher/data/realtime"
import {
  formatMetric,
  formatTimer,
  getAlarmPatternLabel,
  getAlarmToneClasses,
  getResetReasonLabel,
  isNodeOnline,
} from "@/features/tray-watcher/ui/tray-watcher-dashboard-utils"

interface TrayWatcherSummaryCardsProps {
  node: TrayWatcherNodeSnapshot
  now: number
}

export function TrayWatcherSummaryCards({ node, now }: TrayWatcherSummaryCardsProps) {
  const status = node.status
  const online = isNodeOnline(node, now)

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <MetricCard
        title="Temperature"
        value={formatMetric(status?.t ?? null, "°C", 1)}
        description="Lingkungan sekitar tray watcher"
        icon={<Thermometer className="h-4 w-4" />}
      />
      <MetricCard
        title="Humidity"
        value={formatMetric(status?.h ?? null, "%", 1)}
        description="Kelembapan area produksi"
        icon={<Droplets className="h-4 w-4" />}
      />
      <MetricCard
        title="System"
        value={status?.i2c ? "I2C Warning" : "I2C Healthy"}
        description={`Boot #${status?.b ?? 0} · ${online ? "Live" : "Stale"}`}
        icon={status?.i2c ? <AlertTriangle className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
        tone={status?.i2c ? "warn" : "ok"}
      />
      <Card className="border-border/60">
        <CardHeader className="space-y-1 pb-3">
          <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <Activity className="h-4 w-4" />
            Node Snapshot
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">Reset reason</span>
            <Badge variant="outline">{getResetReasonLabel(status?.rr)}</Badge>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">Alarm state</span>
            <Badge className={getAlarmToneClasses(status?.al ?? 0)} variant="outline">
              {getAlarmPatternLabel(status?.al ?? 0)}
            </Badge>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">Uptime</span>
            <span className="font-semibold text-foreground">{formatTimer(status?.up ?? 0)}</span>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function MetricCard({
  title,
  value,
  description,
  icon,
  tone = "default",
}: {
  title: string
  value: string
  description: string
  icon: ReactNode
  tone?: "default" | "ok" | "warn"
}) {
  const toneClassName =
    tone === "ok"
      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300"
      : tone === "warn"
        ? "bg-amber-500/10 text-amber-600 dark:text-amber-300"
        : "bg-primary/10 text-primary"

  return (
    <Card className="border-border/60">
      <CardHeader className="space-y-1 pb-3">
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-3xl font-semibold tracking-tight text-foreground">{value}</p>
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          </div>
          <div className={`rounded-2xl p-2 ${toneClassName}`}>{icon}</div>
        </div>
      </CardContent>
    </Card>
  )
}
