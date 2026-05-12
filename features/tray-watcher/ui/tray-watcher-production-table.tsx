import { ArrowDown, ArrowRight, CircleDot, PackageCheck, PackageOpen } from "lucide-react"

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
} from "@/features/tray-watcher/ui/tray-watcher-dashboard-utils"

interface TrayWatcherProductionTableProps {
  node: TrayWatcherNodeSnapshot
}

export function TrayWatcherProductionTable({ node }: TrayWatcherProductionTableProps) {
  const status = node.status
  const progressValue = getJourneyProgress(status)

  return (
    <Card className="overflow-hidden border-border/60">
      <CardHeader className="border-b border-border/60 bg-muted/20 pb-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-muted-foreground">
              Production Table
            </p>
            <CardTitle className="mt-2 text-xl font-semibold text-foreground">
              Tray manual flow: masuk, angkat ke S1, transfer ke S2, lalu keluar
            </CardTitle>
            <p className="mt-2 max-w-3xl text-sm text-muted-foreground">{getJourneyHeadline(status)}</p>
          </div>
          <Badge variant="outline">{getAlarmPatternLabel(status?.al ?? 0)}</Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-6 p-4 sm:p-6">
        <div className="rounded-2xl border border-border/60 bg-background/70 p-4">
          <div className="mb-3 flex items-center justify-between gap-3 text-sm">
            <span className="font-medium text-foreground">Tray journey</span>
            <span className="text-muted-foreground">{progressValue}% stage progress</span>
          </div>
          <Progress value={progressValue} className="h-2.5 bg-primary/10" />
          <p className="mt-3 text-sm text-muted-foreground">{getJourneyCaption(status)}</p>
        </div>

        <div className="grid gap-4 md:hidden">
          <FlowMarker label="Tray In" icon={<PackageOpen className="h-4 w-4" />} align="start" />
          <VerticalConnector />
          <SlotStageCard
            title="Slot 1"
            subtitle="Tray diangkat ke meja pertama"
            active={status?.s1 ?? false}
            timer={status?.s1t ?? 0}
            distance={formatDistance(status?.d1 ?? 0, status?.d1Ok ?? false)}
          />
          <VerticalConnector />
          <SlotStageCard
            title="Slot 2"
            subtitle="Tray dipindahkan ke meja kedua"
            active={status?.s2 ?? false}
            timer={status?.s2t ?? 0}
            distance={formatDistance(status?.d2 ?? 0, status?.d2Ok ?? false)}
          />
          <VerticalConnector />
          <FlowMarker label="Tray Out" icon={<PackageCheck className="h-4 w-4" />} align="end" />
        </div>

        <div className="hidden items-stretch gap-4 md:grid md:grid-cols-[minmax(0,0.9fr)_auto_minmax(0,1.15fr)_auto_minmax(0,1.15fr)_auto_minmax(0,0.9fr)]">
          <FlowMarker label="Tray In" icon={<PackageOpen className="h-4 w-4" />} align="start" />
          <HorizontalConnector />
          <SlotStageCard
            title="Slot 1"
            subtitle="Manual lift station"
            active={status?.s1 ?? false}
            timer={status?.s1t ?? 0}
            distance={formatDistance(status?.d1 ?? 0, status?.d1Ok ?? false)}
          />
          <HorizontalConnector />
          <SlotStageCard
            title="Slot 2"
            subtitle="Final tray handoff"
            active={status?.s2 ?? false}
            timer={status?.s2t ?? 0}
            distance={formatDistance(status?.d2 ?? 0, status?.d2Ok ?? false)}
          />
          <HorizontalConnector />
          <FlowMarker label="Tray Out" icon={<PackageCheck className="h-4 w-4" />} align="end" />
        </div>
      </CardContent>
    </Card>
  )
}

function FlowMarker({
  label,
  icon,
  align,
}: {
  label: string
  icon: React.ReactNode
  align: "start" | "end"
}) {
  return (
    <div
      className={cn(
        "flex min-h-[120px] flex-col justify-center rounded-2xl border border-dashed border-border/70 bg-muted/20 p-4 text-center",
        align === "start" ? "items-start text-left" : "items-end text-right",
        "md:items-center md:text-center"
      )}
    >
      <div className="rounded-2xl bg-primary/10 p-2 text-primary">{icon}</div>
      <p className="mt-4 text-xs font-semibold uppercase tracking-[0.24em] text-muted-foreground">
        {label}
      </p>
      <p className="mt-2 text-sm text-muted-foreground">
        {align === "start" ? "Tray datang dari operator" : "Tray keluar dari area kerja"}
      </p>
    </div>
  )
}

function SlotStageCard({
  title,
  subtitle,
  active,
  timer,
  distance,
}: {
  title: string
  subtitle: string
  active: boolean
  timer: number
  distance: string
}) {
  return (
    <div
      className={cn(
        "relative flex min-h-[160px] flex-col justify-between rounded-[28px] border p-5 shadow-sm transition-colors",
        active
          ? "border-primary/40 bg-primary/10"
          : "border-border/60 bg-card"
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-muted-foreground">
            {title}
          </p>
          <p className="mt-2 text-lg font-semibold text-foreground">{active ? "Tray detected" : "Ready"}</p>
          <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
        </div>
        <div
          className={cn(
            "rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em]",
            active
              ? "border-primary/40 bg-primary/10 text-primary"
              : "border-border/60 bg-muted/30 text-muted-foreground"
          )}
        >
          {active ? "Active" : "Idle"}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl bg-background/70 p-4">
          <p className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Elapsed</p>
          <p className="mt-2 text-xl font-semibold text-foreground">{formatTimer(timer)}</p>
        </div>
        <div className="rounded-2xl bg-background/70 p-4">
          <p className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Distance</p>
          <p className="mt-2 text-xl font-semibold text-foreground">{distance}</p>
        </div>
      </div>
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
      <CircleDot className="ml-2 h-3.5 w-3.5" />
    </div>
  )
}
