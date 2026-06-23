"use client"

import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Separator } from "@/components/ui/separator"
import { useIsMobile } from "@/hooks/use-mobile"
import { cn } from "@/lib/utils"

import type { DowntimeProcessingRow } from "@/features/production-flow/ui/lib/downtime/downtime-processing"
import type { OeeDtComparisonRow, OeeDtComparisonStatus } from "@/features/production-flow/ui/lib/oee/oee-dt-comparison"

interface OeeDtComparisonDetailViewProps {
  row: OeeDtComparisonRow | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

const STATUS_CONFIG: Record<OeeDtComparisonStatus, { label: string; className: string }> = {
  exact_match: {
    label: "Cocok",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300",
  },
  match_total_unplan: {
    label: "Total Cocok",
    className: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300",
  },
  misplaced: {
    label: "Salah Tempat",
    className: "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300",
  },
  gap: {
    label: "Selisih",
    className: "border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-900 dark:bg-orange-950 dark:text-orange-300",
  },
  oee_only: {
    label: "OEE Saja",
    className: "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-300",
  },
  dt_only: {
    label: "DT Saja",
    className: "border-purple-200 bg-purple-50 text-purple-700 dark:border-purple-900 dark:bg-purple-950 dark:text-purple-300",
  },
  none: {
    label: "Lainnya",
    className: "border-muted bg-muted/40 text-muted-foreground",
  },
}

const numberFormatter = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})

function formatNumber(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "-"
  return numberFormatter.format(value)
}

function formatGap(value: number) {
  return `${value >= 0 ? "+" : ""}${formatNumber(value)}`
}

function formatDate(dateKey: string) {
  const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return dateKey
  return `${match[3]}/${match[2]}/${match[1]}`
}

function formatText(value: string | null | undefined) {
  const normalized = value?.trim()
  return normalized ? normalized : "-"
}

function StatusBadge({ status }: { status: OeeDtComparisonStatus }) {
  const config = STATUS_CONFIG[status]
  return <Badge variant="outline" className={cn("whitespace-nowrap", config.className)}>{config.label}</Badge>
}

function MetricCard({ label, value, tone = "default" }: { label: string; value: string; tone?: "default" | "warn" | "good" }) {
  return (
    <div className="rounded-md border bg-background p-3">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className={cn("mt-1 text-sm font-semibold tabular-nums", tone === "warn" && "text-destructive", tone === "good" && "text-emerald-600")}>{value}</p>
    </div>
  )
}

function DetailField({ label, value }: { label: string; value: string | number | null | undefined }) {
  return (
    <div className="space-y-1 rounded-md bg-muted/35 p-2">
      <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="break-words text-xs leading-relaxed text-foreground">{typeof value === "number" ? formatNumber(value) : formatText(value)}</p>
    </div>
  )
}

function TechnicalEventCard({ event, index }: { event: DowntimeProcessingRow; index: number }) {
  return (
    <Card className="border-dashed">
      <CardContent className="space-y-3 p-3 sm:p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-sm font-semibold">Event {index + 1} • {event.noMesin || "No Mesin -"}</p>
            <p className="mt-1 text-xs text-muted-foreground">{formatDate(event.dateKey)} • LINE{String(event.line).padStart(2, "0")} • Shift {event.shift}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="secondary" className="text-[10px]">{event.sheetName}</Badge>
            <Badge variant="outline" className="text-[10px]">{formatNumber(event.lineStopMinutes)} menit</Badge>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <DetailField label="Kode Downtime" value={event.kodeDowntime} />
          <DetailField label="No Mesin" value={event.noMesin} />
          <DetailField label="Keterangan Jenis Kerusakan" value={event.keterangan} />
          <DetailField label="Tindakan Perbaikan" value={event.tindakan} />
          <DetailField label="Teknisi" value={event.teknisi} />
          <DetailField label="Operator" value={event.operator} />
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <DetailField label="Jam Terima" value={event.jamTerima} />
          <DetailField label="Jam Mulai" value={event.jamMulai} />
          <DetailField label="Jam Selesai" value={event.jamSelesai} />
          <DetailField label="Jam Diterima" value={event.jamDiterima} />
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <DetailField label="Response Time (B-A)" value={event.responseTime === null ? "-" : `${formatNumber(event.responseTime)} menit`} />
          <DetailField label="Repair Time (D-B)" value={event.repairTime === null ? "-" : `${formatNumber(event.repairTime)} menit`} />
          <DetailField label="Spare Part Terpakai" value={event.sparePart} />
          <DetailField label="Line Stop" value={event.lineStop} />
          <DetailField label="Start Awal" value={event.startAwal} />
          <DetailField label="Stop Karena" value={event.stopKarena} />
        </div>
      </CardContent>
    </Card>
  )
}

function DetailBody({ row }: { row: OeeDtComparisonRow }) {
  const reguLabel = row.reguKeys.length > 0 ? row.reguKeys.join(", ") : "-"
  const itemLabel = row.itemCodes.length > 0 ? row.itemCodes.join(", ") : "-"

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary" className="text-[10px] sm:text-xs">{row.mode === "daily" ? "Mode Harian" : "Mode Per Shift"}</Badge>
        <StatusBadge status={row.status} />
        <Badge variant="outline" className="text-[10px] sm:text-xs">{row.lineLabel}</Badge>
        <Badge variant="outline" className="text-[10px] sm:text-xs">{row.shiftLabel}</Badge>
        <Badge variant="outline" className="text-[10px] sm:text-xs">Regu {reguLabel}</Badge>
        <Badge variant="outline" className="text-[10px] sm:text-xs">{row.technicalEventCount} event teknik</Badge>
      </div>

      <div className="rounded-md border bg-muted/25 p-3">
        <p className="text-[11px] text-muted-foreground">Item OEE</p>
        <p className="mt-1 break-words text-sm font-semibold">{itemLabel}</p>
        {row.mode === "daily" ? (
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            Mode harian menggabungkan seluruh shift pada tanggal dan line yang sama agar event tidak salah terbaca saat cutoff shift OEE dan teknik berbeda.
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <MetricCard label="OEE Machine DT" value={`${formatNumber(row.oeeMachineDowntime)} menit`} />
        <MetricCard label="DT Teknik Line Stop" value={`${formatNumber(row.technicalLineStopMinutes)} menit`} />
        <MetricCard label="Gap Machine vs Teknik" value={`${formatGap(row.gapMachineVsTechnical)} menit`} tone={row.gapMachineVsTechnical === 0 ? "good" : "warn"} />
        <MetricCard label="Sheet Teknik" value={row.technicalSheets.join(", ") || "-"} />
      </div>

      <div className="rounded-md border p-3">
        <p className="mb-3 text-sm font-semibold">Konteks OEE Entry</p>
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
          <MetricCard label="Machine DT" value={`${formatNumber(row.oeeMachineDowntime)} menit`} />
          <MetricCard label="Production DT" value={`${formatNumber(row.oeeProductionDowntime)} menit`} />
          <MetricCard label="Material DT" value={`${formatNumber(row.oeeMaterialDowntime)} menit`} />
          <MetricCard label="Other DT" value={`${formatNumber(row.oeeOtherDowntime)} menit`} />
          <MetricCard label="Total Unplanned" value={`${formatNumber(row.oeeTotalUnplannedDowntime)} menit`} />
        </div>
      </div>

      <div className="space-y-3">
        <div>
          <p className="text-sm font-semibold">Detail Event Downtime Teknik</p>
          <p className="mt-1 text-xs text-muted-foreground">Data ini berasal dari sheet downtime teknik lama yang tergabung dalam baris perbandingan ini.</p>
        </div>
        {row.technicalEvents.length > 0 ? (
          <div className="space-y-3">
            {row.technicalEvents.map((event, index) => <TechnicalEventCard key={event.id} event={event} index={index} />)}
          </div>
        ) : (
          <div className="rounded-md border border-dashed p-5 text-center text-sm text-muted-foreground">
            Tidak ada data downtime teknik untuk baris ini.
          </div>
        )}
      </div>
    </div>
  )
}

export function OeeDtComparisonDetailView({ row, open, onOpenChange }: OeeDtComparisonDetailViewProps) {
  const isMobile = useIsMobile()

  if (!row) return null

  const description = `${formatDate(row.dateKey)} • Regu ${row.reguKeys.join(", ") || "-"}`

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="bottom" className="h-[85svh] overflow-auto px-5 py-4">
          <SheetHeader className="text-left">
            <SheetTitle>{row.lineLabel} - {row.shiftLabel}</SheetTitle>
            <SheetDescription>{description}</SheetDescription>
          </SheetHeader>
          <div className="mt-4">
            <DetailBody row={row} />
          </div>
        </SheetContent>
      </Sheet>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[92vw] sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>{row.lineLabel} - {row.shiftLabel}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <ScrollArea className="max-h-[72svh] pr-3">
          <DetailBody row={row} />
          <Separator className="mt-4 opacity-0" />
        </ScrollArea>
      </DialogContent>
    </Dialog>
  )
}
