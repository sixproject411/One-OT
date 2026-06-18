"use client"

import { CheckSquare } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Separator } from "@/components/ui/separator"
import { useIsMobile } from "@/hooks/use-mobile"

import type { OeeDowntimeRow } from "@/features/production-flow/ui/lib/oee/oee-downtime-view"

interface OeeDowntimeDetailViewProps {
  row: OeeDowntimeRow | null
  open: boolean
  onOpenChange: (open: boolean) => void
  isRowDone: boolean
  onToggleDone: () => void
}

function formatNumber(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "-"
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  }).format(value)
}

function formatGap(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "-"
  return `${value >= 0 ? "+" : ""}${formatNumber(value)}`
}

function formatDate(dateKey: string): string {
  const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return dateKey
  return `${match[3]}/${match[2]}/${match[1]}`
}

function getChecksumBadge(status: OeeDowntimeRow["plannedBreakdownStatus"]): {
  label: string
  variant: "secondary" | "destructive" | "outline"
} {
  switch (status) {
    case "ok":
      return { label: "OK", variant: "secondary" }
    case "issue":
      return { label: "Issue", variant: "destructive" }
    default:
      return { label: "Kosong", variant: "outline" }
  }
}

function MetricRow({
  label,
  entry,
  report,
  gap,
}: {
  label: string
  entry: number | null
  report: number | null
  gap?: number | null
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 text-xs sm:grid-cols-[minmax(0,1fr)_100px_100px_100px]">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-mono">{formatNumber(entry)}</span>
      <span className="text-right font-mono">{formatNumber(report)}</span>
      {gap !== undefined ? <span className="hidden text-right font-mono sm:block">{formatGap(gap)}</span> : null}
    </div>
  )
}

function DetailBody({ row, isRowDone, onToggleDone }: { row: OeeDowntimeRow; isRowDone: boolean; onToggleDone: () => void }) {
  const plannedBadge = getChecksumBadge(row.plannedBreakdownStatus)
  const unplannedBadge = getChecksumBadge(row.unplannedBreakdownStatus)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline" className="text-[10px] sm:text-xs">{row.lineLabel}</Badge>
        <Badge variant="outline" className="text-[10px] sm:text-xs">{row.shiftLabel}</Badge>
        <Badge variant="outline" className="text-[10px] sm:text-xs">Regu {row.reguKey}</Badge>
        <Badge variant={isRowDone ? "secondary" : "outline"} className="text-[10px] sm:text-xs">
          {isRowDone ? "Done" : "Belum Done"}
        </Badge>
      </div>

      <div className="grid grid-cols-1 gap-2 rounded-md border bg-muted/30 p-3 sm:grid-cols-2">
        <div>
          <p className="text-[11px] text-muted-foreground">Item (Entry)</p>
          <p className="text-sm font-semibold">{row.entryItemDescription || "-"}</p>
        </div>
        <div>
          <p className="text-[11px] text-muted-foreground">Item (Report)</p>
          <p className="text-sm font-semibold">{row.reportItemDescription || "-"}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-md border p-2">
          <p className="text-[11px] text-muted-foreground">Tanggal</p>
          <p className="text-sm font-semibold">{formatDate(row.dateKey)}</p>
        </div>
        <div className="rounded-md border p-2">
          <p className="text-[11px] text-muted-foreground">Total DT Entry</p>
          <p className="text-sm font-semibold">{formatNumber(row.totalDowntimeEntry)}</p>
        </div>
        <div className="rounded-md border p-2">
          <p className="text-[11px] text-muted-foreground">Total DT Report</p>
          <p className="text-sm font-semibold">{formatNumber(row.totalDowntimeReport)}</p>
        </div>
        <div className="rounded-md border p-2">
          <p className="text-[11px] text-muted-foreground">Toggle</p>
          <Button type="button" variant={isRowDone ? "secondary" : "outline"} size="sm" onClick={onToggleDone} className="mt-1 h-7 text-xs">
            <CheckSquare className="mr-1 h-3.5 w-3.5" />
            {isRowDone ? "Batalkan Done" : "Tandai Done"}
          </Button>
        </div>
      </div>

      <div className="rounded-md border p-3">
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="text-sm font-semibold">Planned DT</p>
          <Badge variant={plannedBadge.variant} className="text-[10px] sm:text-xs">{plannedBadge.label}</Badge>
        </div>
        <div className="mb-2 hidden grid-cols-[minmax(0,1fr)_100px_100px_100px] gap-3 border-b pb-2 text-[11px] text-muted-foreground sm:grid">
          <span>Metric</span>
          <span className="text-right">Entry</span>
          <span className="text-right">Report</span>
          <span className="text-right">Gap</span>
        </div>
        <div className="space-y-2">
          <MetricRow label="Planned DT Total" entry={row.entryPlannedDt} report={row.reportPlannedDt} gap={row.gapPlannedDt} />
          <MetricRow label="SET UP" entry={row.entrySetUp} report={null} />
          <MetricRow label="CHANGE OVER" entry={row.entryChangeOver} report={null} />
          <MetricRow label="SHUT DOWN" entry={row.entryShutDown} report={null} />
          <MetricRow label="Breakdown Total" entry={row.plannedBreakdownTotal} report={null} />
        </div>
      </div>

      <div className="rounded-md border p-3">
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="text-sm font-semibold">Unplanned DT</p>
          <Badge variant={unplannedBadge.variant} className="text-[10px] sm:text-xs">{unplannedBadge.label}</Badge>
        </div>
        <div className="mb-2 hidden grid-cols-[minmax(0,1fr)_100px_100px_100px] gap-3 border-b pb-2 text-[11px] text-muted-foreground sm:grid">
          <span>Metric</span>
          <span className="text-right">Entry</span>
          <span className="text-right">Report</span>
          <span className="text-right">Gap</span>
        </div>
        <div className="space-y-2">
          <MetricRow label="Unplanned DT Total" entry={row.entryUnplannedDt} report={row.reportUnplannedDt} gap={row.gapUnplannedDt} />
          <MetricRow label="Machine DT" entry={row.entryMachineDowntime} report={null} />
          <MetricRow label="Production DT" entry={row.entryProductionDowntime} report={null} />
          <MetricRow label="Material DT" entry={row.entryMaterialDowntime} report={null} />
          <MetricRow label="Other DT" entry={row.entryOtherDowntime} report={null} />
          <MetricRow label="Breakdown Total" entry={row.unplannedBreakdownTotal} report={null} />
        </div>
      </div>

      <div className="rounded-md border p-3">
        <p className="mb-3 text-sm font-semibold">Other Time Loss</p>
        <div className="mb-2 hidden grid-cols-[minmax(0,1fr)_100px_100px_100px] gap-3 border-b pb-2 text-[11px] text-muted-foreground sm:grid">
          <span>Metric</span>
          <span className="text-right">Entry</span>
          <span className="text-right">Report</span>
          <span className="text-right">Gap</span>
        </div>
        <div className="space-y-2">
          <MetricRow label="Calendar Time" entry={row.entryCalendarTime} report={row.reportCalendarTime} />
          <MetricRow label="Schedule Loss" entry={row.entryScheduleLoss} report={row.reportScheduleLoss} />
          <MetricRow label="No Order" entry={row.entryNoOrder} report={row.reportNoOrder} />
          <MetricRow label="Break Time" entry={row.entryBreakTime} report={row.reportBreakTime} />
          <MetricRow label="Maintenance" entry={row.entryMaintenance} report={row.reportMaintenance} />
          <MetricRow label="Trial" entry={row.entryTrial} report={row.reportTrial} />
        </div>
      </div>
    </div>
  )
}

export function OeeDowntimeDetailView({ row, open, onOpenChange, isRowDone, onToggleDone }: OeeDowntimeDetailViewProps) {
  const isMobile = useIsMobile()

  if (!row) return null

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="bottom" className="h-[85svh] overflow-auto px-5 py-4">
          <SheetHeader className="text-left">
            <SheetTitle>{row.lineLabel} - {row.shiftLabel}</SheetTitle>
            <SheetDescription>{formatDate(row.dateKey)} • Regu {row.reguKey}</SheetDescription>
          </SheetHeader>
          <div className="mt-4">
            <DetailBody row={row} isRowDone={isRowDone} onToggleDone={onToggleDone} />
          </div>
        </SheetContent>
      </Sheet>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[92vw] sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{row.lineLabel} - {row.shiftLabel}</DialogTitle>
          <DialogDescription>{formatDate(row.dateKey)} • Regu {row.reguKey}</DialogDescription>
        </DialogHeader>
        <ScrollArea className="max-h-[70svh] pr-3">
          <DetailBody row={row} isRowDone={isRowDone} onToggleDone={onToggleDone} />
          <Separator className="mt-4 opacity-0" />
        </ScrollArea>
      </DialogContent>
    </Dialog>
  )
}
