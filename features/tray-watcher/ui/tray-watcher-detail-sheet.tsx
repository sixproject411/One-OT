"use client"

import type { ReactNode } from "react"

import {
  AlertTriangle,
  Cpu,
  Gauge,
  HardDrive,
  Radio,
  Settings,
  Thermometer,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import type { TrayWatcherNodeSnapshot } from "@/features/tray-watcher/data/realtime"
import { TrayWatcherConfigDialog } from "@/features/tray-watcher/ui/tray-watcher-config-dialog"
import {
  formatConfigMs,
  formatDistance,
  formatMetric,
  formatTimer,
  getAlarmPatternLabel,
  getAlarmToneClasses,
  getResetReasonLabel,
  getSensorValueLabel,
  getSystemHealthLabel,
  getSystemHealthValue,
  isNodeOnline,
} from "@/features/tray-watcher/ui/tray-watcher-dashboard-utils"
import { useRole } from "@/lib/hooks/use-role"

interface TrayWatcherDetailSheetProps {
  gatewayId: string
  node: TrayWatcherNodeSnapshot
  now: number
}

export function TrayWatcherDetailSheet({ gatewayId, node, now }: TrayWatcherDetailSheetProps) {
  const status = node.status
  const online = isNodeOnline(node, now)
  const { isAdmin } = useRole()
  const sensorValueLabel = getSensorValueLabel(status)
  const systemHealthLabel = getSystemHealthLabel(status)

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm" className="h-9 rounded-full px-4">
          Detail Node
        </Button>
      </SheetTrigger>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader className="space-y-3 text-left">
          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-primary/10 p-2 text-primary">
              <Cpu className="h-4 w-4" />
            </div>
            <div>
              <SheetTitle>Node {node.id}</SheetTitle>
              <SheetDescription>
                Snapshot sensor, status sistem, dan detail operasional tray watcher.
              </SheetDescription>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant={online ? "secondary" : "outline"}>{online ? "LIVE" : "STALE"}</Badge>
            <Badge variant="outline">Boot #{status?.b ?? 0}</Badge>
            <Badge variant="outline">{getResetReasonLabel(status?.rr)}</Badge>
            <Badge className={getAlarmToneClasses(status?.al ?? 0)} variant="outline">
              {getAlarmPatternLabel(status?.al ?? 0)}
            </Badge>
          </div>
        </SheetHeader>

        <div className="mt-6 grid gap-4 px-4 sm:px-6">
          <SectionCard
            title="Environment"
            icon={<Thermometer className="h-4 w-4" />}
            items={[
              { label: "Temperature", value: formatMetric(status?.t ?? null, "°C", 1) },
              { label: "Humidity", value: formatMetric(status?.h ?? null, "%", 1) },
              { label: "Uptime", value: formatTimer(status?.up ?? 0) },
            ]}
          />

          <SectionCard
            title="Sensors"
            icon={<Gauge className="h-4 w-4" />}
            items={[
              { label: `Sensor 1 (${sensorValueLabel})`, value: formatDistance(status, status?.d1 ?? 0, status?.d1Ok ?? false, status?.d1Err) },
              { label: `Sensor 2 (${sensorValueLabel})`, value: formatDistance(status, status?.d2 ?? 0, status?.d2Ok ?? false, status?.d2Err) },
              { label: "Slot 1 Timer", value: formatTimer(status?.s1t ?? 0) },
              { label: "Slot 2 Timer", value: formatTimer(status?.s2t ?? 0) },
            ]}
          />

          <SectionCard
            title="System"
            icon={<HardDrive className="h-4 w-4" />}
            items={[
              { label: systemHealthLabel, value: getSystemHealthValue(status) },
              { label: "Slot 1", value: status?.s1 ? "Occupied" : "Empty" },
              { label: "Slot 2", value: status?.s2 ? "Occupied" : "Empty" },
              {
                label: "Mesh Last Seen",
                value: node.receivedAt ? new Date(node.receivedAt).toLocaleTimeString() : "Waiting",
              },
            ]}
          />

          {status?.holdMs !== undefined && (
            <SectionCard
              title="Config"
              icon={<Settings className="h-4 w-4" />}
              action={isAdmin ? <TrayWatcherConfigDialog gatewayId={gatewayId} nodeId={node.id} status={status} /> : null}
              items={[
                { label: "Hold Timer", value: formatConfigMs(status.holdMs) },
                { label: "Warn 1", value: formatConfigMs(status.w1 ?? 0) },
                { label: "Warn 2", value: formatConfigMs(status.w2 ?? 0) },
                { label: "Warn 3", value: formatConfigMs(status.w3 ?? 0) },
                { label: "Warn 4", value: formatConfigMs(status.w4 ?? 0) },
                { label: "Warn 5", value: formatConfigMs(status.w5 ?? 0) },
              ]}
            />
          )}

          <Card className="border-border/60">
            <CardContent className="space-y-3 p-4 text-sm">
              <div className="flex items-center gap-2 text-foreground">
                <Radio className="h-4 w-4 text-primary" />
                <span className="font-medium">Operational Notes</span>
              </div>
              <div className="space-y-2 rounded-2xl bg-muted/30 p-4 text-muted-foreground">
                <p>Node ini mengirim snapshot mesh langsung ke Firebase RTDB melalui bridge.</p>
                <p>
                  Kalau dua slot aktif bersamaan atau pembacaan sensor terlihat tidak wajar, validasi tray transfer secara
                  manual di meja produksi.
                </p>
              </div>
            </CardContent>
          </Card>

          {(status?.i2c || (status?.al ?? 0) > 0) && (
            <Card className="border-amber-500/40 bg-amber-500/5">
              <CardContent className="flex gap-3 p-4 text-sm text-amber-700 dark:text-amber-300">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-medium">Perlu perhatian operator</p>
                  <p className="mt-1 text-amber-700/80 dark:text-amber-300/80">
                    Alarm aktif atau status sensor perlu dicek. Buka tray table utama untuk memantau tahap
                    proses secara langsung.
                  </p>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}

function SectionCard({
  title,
  icon,
  action,
  items,
}: {
  title: string
  icon: ReactNode
  action?: ReactNode
  items: { label: string; value: string }[]
}) {
  return (
    <Card className="border-border/60">
      <CardContent className="space-y-4 p-4">
        <div className="flex items-start justify-between gap-3 text-foreground">
          <div className="flex items-center gap-2">
            <div className="rounded-xl bg-primary/10 p-2 text-primary">{icon}</div>
            <div>
              <p className="text-sm font-medium">{title}</p>
              <p className="text-xs text-muted-foreground">Secondary telemetry and diagnostics</p>
            </div>
          </div>
          {action}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {items.map((item) => (
            <div key={item.label} className="rounded-2xl bg-muted/30 p-4">
              <p className="text-[11px] uppercase tracking-[0.22em] text-muted-foreground">{item.label}</p>
              <p className="mt-2 text-base font-semibold text-foreground">{item.value}</p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
