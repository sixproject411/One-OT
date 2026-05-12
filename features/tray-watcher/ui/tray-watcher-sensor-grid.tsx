import { Gauge, ShieldAlert, ShieldCheck } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import type { TrayWatcherNodeSnapshot } from "@/features/tray-watcher/data/realtime"
import {
  formatDistance,
  formatTimer,
  getResetReasonLabel,
} from "@/features/tray-watcher/ui/tray-watcher-dashboard-utils"

interface TrayWatcherSensorGridProps {
  node: TrayWatcherNodeSnapshot
}

export function TrayWatcherSensorGrid({ node }: TrayWatcherSensorGridProps) {
  const status = node.status

  return (
    <div className="grid gap-4 xl:grid-cols-[1.35fr_1.35fr_1fr]">
      <SensorCard
        title="Sensor 1 / Slot 1"
        distance={formatDistance(status?.d1 ?? 0, status?.d1Ok ?? false)}
        ok={status?.d1Ok ?? false}
        timer={formatTimer(status?.s1t ?? 0)}
        trayPresent={status?.s1 ?? false}
      />
      <SensorCard
        title="Sensor 2 / Slot 2"
        distance={formatDistance(status?.d2 ?? 0, status?.d2Ok ?? false)}
        ok={status?.d2Ok ?? false}
        timer={formatTimer(status?.s2t ?? 0)}
        trayPresent={status?.s2 ?? false}
      />
      <Card className="border-border/60">
        <CardHeader>
          <CardTitle className="text-base font-semibold">Operational Notes</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div className="rounded-2xl border border-border/60 bg-muted/20 p-4">
            <p className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Reset memory</p>
            <p className="mt-2 font-semibold text-foreground">{getResetReasonLabel(status?.rr)}</p>
          </div>
          <div className="rounded-2xl border border-border/60 bg-muted/20 p-4">
            <p className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Boot count</p>
            <p className="mt-2 font-semibold text-foreground">{status?.b ?? 0}</p>
          </div>
          <div className="rounded-2xl border border-border/60 bg-muted/20 p-4">
            <p className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Mesh heartbeat</p>
            <p className="mt-2 font-semibold text-foreground">
              {node.receivedAt ? new Date(node.receivedAt).toLocaleTimeString() : "Waiting"}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function SensorCard({
  title,
  distance,
  ok,
  timer,
  trayPresent,
}: {
  title: string
  distance: string
  ok: boolean
  timer: string
  trayPresent: boolean
}) {
  return (
    <Card className="border-border/60">
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="text-base font-semibold">{title}</CardTitle>
          <p className="mt-1 text-sm text-muted-foreground">Distance feedback and tray occupancy state</p>
        </div>
        <Badge variant={ok ? "secondary" : "outline"}>{ok ? "Stable" : "Check"}</Badge>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-border/60 bg-muted/20 p-4">
          <div className="flex items-center gap-2 text-xs uppercase tracking-[0.22em] text-muted-foreground">
            <Gauge className="h-3.5 w-3.5" />
            Distance
          </div>
          <p className="mt-2 text-2xl font-semibold text-foreground">{distance}</p>
        </div>
        <div className="rounded-2xl border border-border/60 bg-muted/20 p-4">
          <div className="flex items-center gap-2 text-xs uppercase tracking-[0.22em] text-muted-foreground">
            {ok ? <ShieldCheck className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5" />}
            Slot state
          </div>
          <p className="mt-2 text-2xl font-semibold text-foreground">{trayPresent ? "Occupied" : "Clear"}</p>
          <p className="mt-1 text-sm text-muted-foreground">Elapsed {timer}</p>
        </div>
      </CardContent>
    </Card>
  )
}
