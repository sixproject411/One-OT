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

  return (
    <Card className="overflow-hidden border-border/60 bg-[radial-gradient(circle_at_top,_rgba(59,130,246,0.08),_transparent_45%),linear-gradient(180deg,rgba(255,255,255,0.03),transparent)]">
      <CardHeader className="border-b border-border/60 bg-muted/10 pb-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-muted-foreground">
              Production Table
            </p>
            <CardTitle className="mt-2 text-xl font-semibold text-foreground">
              Visual meja tray manual dengan fokus ke posisi tray saat ini
            </CardTitle>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{getJourneyHeadline(status)}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant="outline">{getAlarmPatternLabel(status?.al ?? 0)}</Badge>
            <Badge variant="outline">Stage {stage}/3</Badge>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-6 p-4 sm:p-6">
        <div className="rounded-3xl border border-border/60 bg-background/60 p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-3 text-sm">
            <span className="font-medium text-foreground">Tray Journey</span>
            <span className="text-muted-foreground">{progressValue}%</span>
          </div>
          <Progress value={progressValue} className="h-2.5 bg-primary/10" />
          <p className="mt-3 text-sm text-muted-foreground">{getJourneyCaption(status)}</p>
        </div>

        <div className="grid gap-4 md:hidden">
          <FlowMarker label="Tray In" icon={<PackageOpen className="h-4 w-4" />} align="start" active={stage >= 1} />
          <VerticalConnector />
          <SlotStageCard
            title="Slot 1"
            subtitle="Lift pertama"
            active={slot1Active}
            distance={formatDistance(status?.d1 ?? 0, status?.d1Ok ?? false, status?.d1Err)}
            timer={formatTimer(status?.s1t ?? 0)}
            accent="blue"
          />
          <VerticalConnector />
          <SlotStageCard
            title="Slot 2"
            subtitle="Lift kedua"
            active={slot2Active}
            distance={formatDistance(status?.d2 ?? 0, status?.d2Ok ?? false, status?.d2Err)}
            timer={formatTimer(status?.s2t ?? 0)}
            accent="violet"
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
            distance={formatDistance(status?.d1 ?? 0, status?.d1Ok ?? false, status?.d1Err)}
            timer={formatTimer(status?.s1t ?? 0)}
            accent="blue"
          />
          <HorizontalConnector />
          <SlotStageCard
            title="Slot 2"
            subtitle="Final tray handoff"
            active={slot2Active}
            distance={formatDistance(status?.d2 ?? 0, status?.d2Ok ?? false, status?.d2Err)}
            timer={formatTimer(status?.s2t ?? 0)}
            accent="violet"
          />
          <HorizontalConnector />
          <FlowMarker label="Tray Out" icon={<PackageCheck className="h-4 w-4" />} align="end" active={slot2Active} />
        </div>

        <div className="grid gap-3 lg:grid-cols-[1.4fr_0.9fr]">
          <div className="rounded-3xl border border-border/60 bg-muted/20 p-4 sm:p-5">
            <div className="flex items-center gap-2 text-sm font-medium text-foreground">
              <Waves className="h-4 w-4 text-primary" />
              Table state
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <StatusTile label="Slot 1" value={slot1Active ? "Occupied" : "Ready"} active={slot1Active} />
              <StatusTile label="Slot 2" value={slot2Active ? "Occupied" : "Ready"} active={slot2Active} accent="violet" />
            </div>
          </div>

          <div
            className={cn(
              "rounded-3xl border p-4 sm:p-5",
              alarmActive ? "border-amber-500/40 bg-amber-500/10" : "border-border/60 bg-muted/20"
            )}
          >
            <div className="flex items-center gap-2 text-sm font-medium text-foreground">
              <Siren className={cn("h-4 w-4", alarmActive ? "text-amber-500" : "text-muted-foreground")} />
              Alarm Focus
            </div>
            <p className="mt-3 text-2xl font-semibold text-foreground">{getAlarmPatternLabel(status?.al ?? 0)}</p>
            <p className="mt-2 text-sm text-muted-foreground">
              {alarmActive
                ? "Gunakan detail sheet untuk cek sensor dan reset reason tanpa mengotori layar utama."
                : "Tidak ada alarm aktif. Meja siap menerima tray berikutnya."}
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
        "flex min-h-[120px] flex-col justify-center rounded-3xl border border-dashed p-4 text-center",
        active ? "border-primary/40 bg-primary/5" : "border-border/70 bg-muted/20",
        align === "start" ? "items-start text-left" : "items-end text-right",
        "md:items-center md:text-center"
      )}
    >
      <div className={cn("rounded-2xl p-2", active ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}>{icon}</div>
      <p className="mt-4 text-xs font-semibold uppercase tracking-[0.24em] text-muted-foreground">{label}</p>
      <p className="mt-2 text-sm text-muted-foreground">{align === "start" ? "Input tray" : "Output tray"}</p>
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
}: {
  title: string
  subtitle: string
  active: boolean
  distance: string
  timer: string
  accent: "blue" | "violet"
}) {
  return (
    <div
      className={cn(
        "relative flex min-h-[200px] flex-col justify-between overflow-hidden rounded-[32px] border p-5 shadow-sm transition-colors",
        active
          ? accent === "violet"
            ? "border-violet-500/40 bg-violet-500/10"
            : "border-primary/40 bg-primary/10"
          : "border-border/60 bg-card"
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="relative min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-muted-foreground break-words">{title}</p>
          <p className="mt-2 text-lg font-semibold text-foreground break-words">{active ? "Tray On Table" : "Standby"}</p>
          <p className="mt-1 text-sm text-muted-foreground break-words">{subtitle}</p>
        </div>
        <div
          className={cn(
            "rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em]",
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

      <div className="relative mt-14 grid gap-3 sm:grid-cols-1">
        <div className="rounded-2xl bg-background/70 p-4">
          <p className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Distance</p>
          <p className="mt-2 text-xl font-semibold text-foreground break-words">{distance}</p>
          <p className="mt-3 text-xs uppercase tracking-[0.22em] text-muted-foreground">Hold Timer</p>
          <p className="mt-1 text-lg font-semibold text-foreground break-words">{timer}</p>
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
