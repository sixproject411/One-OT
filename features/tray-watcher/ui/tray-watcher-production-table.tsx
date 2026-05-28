import type { ReactNode } from "react"

import { ArrowDown, ArrowRight, PackageCheck, PackageOpen, Siren, Waves } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { cn } from "@/lib/utils"
import type { TrayWatcherNodeSnapshot } from "@/features/tray-watcher/data/realtime"
import {
  formatDistance,
  formatTimer,
  getAlarmPatternLabel,
  getJourneyCaption,
  getJourneyHeadline,
  getJourneyProgress,
  getJourneyStage,
  getSensorValueLabel,
} from "@/features/tray-watcher/ui/tray-watcher-dashboard-utils"

interface TrayWatcherProductionTableProps {
  node: TrayWatcherNodeSnapshot
}

export function TrayWatcherProductionTable({ node }: TrayWatcherProductionTableProps) {
  const status = node.status
  const progressValue = getJourneyProgress(status)
  const stage = getJourneyStage(status)
  const slot1Active = status?.s1 ?? false
  const slot2Active = status?.s2 ?? false
  const alarmActive = (status?.al ?? 0) > 0
  const sensorLabel = getSensorValueLabel(status)

  return (
    <Card className="overflow-hidden border-border/60 bg-[radial-gradient(circle_at_top,_rgba(59,130,246,0.08),_transparent_45%),linear-gradient(180deg,rgba(255,255,255,0.03),transparent)]">
      <CardHeader className="border-b border-border/60 bg-muted/10 pb-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <p className="text-xs font-semibold uppercase tracking-[0.28em] text-muted-foreground">
                Production Table
              </p>
              <Badge variant="outline">{getAlarmPatternLabel(status?.al ?? 0)}</Badge>
              <Badge variant="outline">Stage {stage}/3</Badge>
            </div>
            <CardTitle className="mt-1 text-base font-semibold text-foreground">
              {getJourneyHeadline(status)}
            </CardTitle>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 p-3 sm:p-4">
        <div className="rounded-2xl border border-border/60 bg-background/60 p-3 sm:p-4">
          <div className="mb-2 flex items-center justify-between gap-3 text-sm">
            <span className="font-medium text-foreground">Tray Journey</span>
            <span className="text-muted-foreground">{progressValue}%</span>
          </div>
          <Progress value={progressValue} className="h-2 bg-primary/10" />
          <p className="mt-2 text-sm text-muted-foreground">{getJourneyCaption(status)}</p>
        </div>

        <div className="grid gap-4 md:hidden">
          <FlowMarker label="Tray In" icon={<PackageOpen className="h-4 w-4" />} align="start" active={stage >= 1} />
          <VerticalConnector />
          <SlotStageCard
            title="Slot 1"
            subtitle="Lift pertama"
            active={slot1Active}
            distance={formatDistance(status, status?.d1 ?? 0, status?.d1Ok ?? false, status?.d1Err)}
            timer={formatTimer(status?.s1t ?? 0)}
            accent="blue"
            sensorLabel={sensorLabel}
          />
          <VerticalConnector />
          <SlotStageCard
            title="Slot 2"
            subtitle="Lift kedua"
            active={slot2Active}
            distance={formatDistance(status, status?.d2 ?? 0, status?.d2Ok ?? false, status?.d2Err)}
            timer={formatTimer(status?.s2t ?? 0)}
            accent="violet"
            sensorLabel={sensorLabel}
          />
          <VerticalConnector />
          <FlowMarker label="Tray Out" icon={<PackageCheck className="h-4 w-4" />} align="end" active={slot2Active} />
        </div>

        <div className="hidden items-stretch gap-4 md:grid md:grid-cols-[minmax(0,0.8fr)_auto_minmax(0,1.25fr)_auto_minmax(0,1.25fr)_auto_minmax(0,0.8fr)]">
          <FlowMarker label="Tray In" icon={<PackageOpen className="h-4 w-4" />} align="start" active={stage >= 1} />
          <HorizontalConnector />
          <SlotStageCard
            title="Slot 1"
            subtitle="Manual lift station"
            active={slot1Active}
            distance={formatDistance(status, status?.d1 ?? 0, status?.d1Ok ?? false, status?.d1Err)}
            timer={formatTimer(status?.s1t ?? 0)}
            accent="blue"
            sensorLabel={sensorLabel}
          />
          <HorizontalConnector />
          <SlotStageCard
            title="Slot 2"
            subtitle="Final tray handoff"
            active={slot2Active}
            distance={formatDistance(status, status?.d2 ?? 0, status?.d2Ok ?? false, status?.d2Err)}
            timer={formatTimer(status?.s2t ?? 0)}
            accent="violet"
            sensorLabel={sensorLabel}
          />
          <HorizontalConnector />
          <FlowMarker label="Tray Out" icon={<PackageCheck className="h-4 w-4" />} align="end" active={slot2Active} />
        </div>

        <div className="grid gap-3 lg:grid-cols-[1.4fr_0.9fr]">
          <div className="rounded-2xl border border-border/60 bg-muted/20 p-3 sm:p-4">
            <div className="flex items-center gap-2 text-sm font-medium text-foreground">
              <Waves className="h-4 w-4 text-primary" />
              Table state
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <StatusTile label="Slot 1" value={slot1Active ? "Occupied" : "Ready"} active={slot1Active} />
              <StatusTile label="Slot 2" value={slot2Active ? "Occupied" : "Ready"} active={slot2Active} accent="violet" />
            </div>
          </div>

          <div
            className={cn(
              "rounded-2xl border p-3 sm:p-4",
              alarmActive ? "border-amber-500/40 bg-amber-500/10" : "border-border/60 bg-muted/20"
            )}
          >
            <div className="flex items-center gap-2 text-sm font-medium text-foreground">
              <Siren className={cn("h-4 w-4", alarmActive ? "text-amber-500" : "text-muted-foreground")} />
              Alarm Focus
            </div>
            <p className="mt-2 text-xl font-semibold text-foreground">{getAlarmPatternLabel(status?.al ?? 0)}</p>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {alarmActive
                ? "Gunakan detail sheet untuk cek sensor dan reset reason."
                : "Tidak ada alarm aktif."}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function FlowMarker({
  label,
  icon,
  align,
  active,
}: {
  label: string
  icon: ReactNode
  align: "start" | "end"
  active: boolean
}) {
  return (
    <div
      className={cn(
        "flex min-h-[56px] items-center gap-3 rounded-2xl border border-dashed px-4 py-3",
        active ? "border-primary/40 bg-primary/5" : "border-border/70 bg-muted/20",
        align === "start" ? "justify-start" : "justify-end"
      )}
    >
      <div className={cn("rounded-xl p-1.5", active ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}>{icon}</div>
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">{label}</p>
        <p className="text-xs text-muted-foreground">{align === "start" ? "Input tray" : "Output tray"}</p>
      </div>
    </div>
  )
}

function SlotStageCard({
  title,
  subtitle,
  active,
  distance,
  timer,
  accent,
  sensorLabel,
}: {
  title: string
  subtitle: string
  active: boolean
  distance: string
  timer: string
  accent: "blue" | "violet"
  sensorLabel: string
}) {
  return (
      <div
        className={cn(
          "relative flex min-h-[130px] flex-col justify-between overflow-hidden rounded-[28px] border p-4 shadow-sm transition-colors",
          active
            ? accent === "violet"
              ? "border-violet-500/40 bg-violet-500/10"
              : "border-primary/40 bg-primary/10"
            : "border-border/60 bg-card"
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="relative min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-muted-foreground break-words">{title}</p>
            <p className="mt-1.5 text-base font-semibold text-foreground break-words">{active ? "Tray On Table" : "Standby"}</p>
            <p className="mt-0.5 text-xs text-muted-foreground break-words">{subtitle}</p>
          </div>
          <div
            className={cn(
              "shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.2em]",
              active
                ? accent === "violet"
                  ? "border-violet-500/40 bg-violet-500/10 text-violet-500"
                  : "border-primary/40 bg-primary/10 text-primary"
                : "border-border/60 bg-muted/30 text-muted-foreground"
            )}
          >
            {active ? "Active" : "Idle"}
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 divide-x divide-border/60 rounded-2xl bg-background/70">
          <div className="p-3 text-center">
            <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{sensorLabel}</p>
            <p className="mt-0.5 text-base font-semibold text-foreground">{distance}</p>
          </div>
          <div className="p-3 text-center">
            <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Hold Timer</p>
            <p className="mt-0.5 text-base font-semibold text-foreground">{timer}</p>
          </div>
        </div>
      </div>
  )
}

function StatusTile({
  label,
  value,
  active,
  accent = "blue",
}: {
  label: string
  value: string
  active: boolean
  accent?: "blue" | "violet"
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border p-4",
        active
          ? accent === "violet"
            ? "border-violet-500/40 bg-violet-500/10"
            : "border-primary/40 bg-primary/10"
          : "border-border/60 bg-background/70"
      )}
    >
      <p className="text-[11px] uppercase tracking-[0.22em] text-muted-foreground">{label}</p>
      <p className="mt-2 text-base font-semibold text-foreground">{value}</p>
    </div>
  )
}

function HorizontalConnector() {
  return (
    <div className="flex items-center justify-center text-primary/70">
      <ArrowRight className="h-5 w-5" />
    </div>
  )
}

function VerticalConnector() {
  return (
    <div className="flex items-center justify-center text-primary/70">
      <ArrowDown className="h-5 w-5" />
    </div>
  )
}
