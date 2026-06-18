"use client"

import { useMemo } from "react"
import { AlertTriangle, Check, CheckSquare, ChevronLeft, ChevronRight, Copy, Info, SquarePen, X } from "lucide-react"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Separator } from "@/components/ui/separator"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useIsMobile } from "@/hooks/use-mobile"
import { cn } from "@/lib/utils"

import type { OeeComparisonAnomalyMarker } from "@/features/production-flow/data/config/oee-comparison-anomaly-firestore"
import type { OeeCapacityComparisonRow } from "@/features/production-flow/ui/lib/oee/oee-capacity-comparison"
import { normalizeItemName } from "@/features/production-flow/ui/lib/oee/oee-capacity-comparison"
import type { ItemMetricRow, OeeComparisonMetricDetail, OeeComparisonMetricOutcome, OeeComparisonRow } from "@/features/production-flow/ui/lib/oee/oee-comparison"

interface OeeComparisonDetailViewProps {
  row: OeeComparisonRow | null
  rowKey?: string | null
  open: boolean
  onOpenChange: (open: boolean) => void
  canNavigatePrev: boolean
  canNavigateNext: boolean
  onNavigatePrev: () => void
  onNavigateNext: () => void
  navigationLabel?: string
  isRowDone: boolean
  onToggleDoneAndClose: () => void
  capacityRows: OeeCapacityComparisonRow[]
  anomalyMarkers?: Record<string, OeeComparisonAnomalyMarker>
  onToggleAnomaly?: (rowKey: string, isAnomaly: boolean) => void
  onEditAnomaly?: (rowKey: string) => void
}

function formatComparisonDate(dateKey: string): string {
  const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return dateKey
  return `${match[3]}/${match[2]}/${match[1]}`
}

function formatNumber(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "-"
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  }).format(value)
}

function getStatusLabel(status: OeeComparisonRow["status"]): string {
  switch (status) {
    case "ok":
      return "OK"
    case "mismatch":
      return "Selisih"
    case "missing-entry":
      return "Missing Entry"
    case "missing-report":
      return "Missing Report"
    default:
      return status
  }
}

function getStatusBadgeVariant(status: OeeComparisonRow["status"]): "outline" | "secondary" | "destructive" {
  switch (status) {
    case "ok":
      return "secondary"
    case "mismatch":
    case "missing-entry":
    case "missing-report":
      return "destructive"
    default:
      return "outline"
  }
}

function getMetricOutcomeLabel(outcome: OeeComparisonMetricOutcome): string {
  switch (outcome) {
    case "match":
      return "Match"
    case "mismatch":
      return "Tidak Match"
    case "missing-entry":
      return "Missing Entry"
    case "missing-report":
      return "Missing Report"
    default:
      return outcome
  }
}

function getMetricOutcomeVariant(outcome: OeeComparisonMetricOutcome): "outline" | "secondary" | "destructive" {
  switch (outcome) {
    case "match":
      return "secondary"
    case "mismatch":
    case "missing-entry":
    case "missing-report":
      return "destructive"
    default:
      return "outline"
  }
}

function getMetricUnitLabel(metric: OeeComparisonMetricDetail): string {
  switch (metric.unit) {
    case "minute":
      return "menit"
    case "kg":
      return "kg"
    case "count":
      return "qty"
    default:
      return ""
  }
}

function getMetricShortDescription(metric: OeeComparisonMetricDetail): string | null {
  if (!metric.description) return null
  if (metric.key === "calendarTimeRule") return "Rule Sabtu aktif"
  return null
}

function formatRatePercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "-"
  return `${new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value * 100)}%`
}

function buildDtWarningMessage(
  label: string,
  outcome: OeeComparisonMetricOutcome | undefined,
  entryValue: number | null,
  reportValue: number | null,
): string | null {
  if (!outcome || outcome === "match") return null

  const safeEntryValue = entryValue ?? 0
  const safeReportValue = reportValue ?? 0

  if (outcome === "missing-report") {
    if (safeEntryValue <= 0) return null
    return `${label} tidak ada data Report (Entry: ${formatNumber(safeEntryValue)})`
  }

  if (outcome === "missing-entry") {
    if (safeReportValue <= 0) return null
    return `${label} tidak ada data Entry (Report: ${formatNumber(safeReportValue)})`
  }

  if (safeEntryValue <= 0 && safeReportValue <= 0) return null

  return `${label} masih selisih: Entry ${formatNumber(safeEntryValue)} vs Report ${formatNumber(safeReportValue)}`
}

function copyToClipboard(value: string, label: string): void {
  void navigator.clipboard.writeText(value)
    .then(() => {
      toast.success("Tersalin ke clipboard", {
        description: `${label}: ${value}`,
      })
    })
    .catch(() => {
      toast.error("Gagal menyalin ke clipboard", {
        description: label,
      })
    })
}

interface CopyableTextProps {
  value: string
  label: string
  className?: string
  children?: React.ReactNode
}

function CopyableText({ value, label, className, children }: CopyableTextProps) {
  return (
    <button
      type="button"
      className={cn(
        "group inline-flex w-full items-center gap-1 rounded-sm text-left transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        className,
      )}
      onClick={() => copyToClipboard(value, label)}
      title={`Copy ${label}`}
    >
      <span className="min-w-0 flex-1 truncate">{children ?? value}</span>
      <Copy className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-60" />
    </button>
  )
}

interface CopyValueCellProps {
  value: string
  label: string
  className?: string
  children?: React.ReactNode
}

function CopyValueCell({ value, label, className, children }: CopyValueCellProps) {
  return (
    <TableCell className={cn("p-2 align-middle", className)}>
      <CopyableText value={value} label={label} className="justify-end text-right text-xs">
        {children}
      </CopyableText>
    </TableCell>
  )
}

function getRateOutcomeLabel(
  outcome:
    | "match"
    | "mismatch"
    | "missing-entry"
    | "missing-report"
    | "ambiguous-entry"
    | "ambiguous-report"
    | "ambiguous-both"
    | "no-item"
): string {
  switch (outcome) {
    case "match":
      return "Match"
    case "mismatch":
      return "Tidak Match"
    case "missing-entry":
      return "Missing Entry"
    case "missing-report":
      return "Missing Report"
    case "ambiguous-entry":
      return "Ambiguous Entry"
    case "ambiguous-report":
      return "Ambiguous Report"
    case "ambiguous-both":
      return "Ambiguous Both"
    case "no-item":
      return "No Item"
    default:
      return outcome
  }
}

function getRateOutcomeVariant(
  outcome:
    | "match"
    | "mismatch"
    | "missing-entry"
    | "missing-report"
    | "ambiguous-entry"
    | "ambiguous-report"
    | "ambiguous-both"
    | "no-item"
): "outline" | "secondary" | "destructive" {
  switch (outcome) {
    case "match":
      return "secondary"
    case "no-item":
      return "outline"
    case "mismatch":
    case "missing-entry":
    case "missing-report":
    case "ambiguous-entry":
    case "ambiguous-report":
    case "ambiguous-both":
      return "destructive"
    default:
      return "outline"
  }
}

function getCapacityStatusLabel(status: OeeCapacityComparisonRow["status"]): string {
  switch (status) {
    case "ok":
      return "OK"
    case "mismatch":
      return "Selisih"
    case "missing-master":
      return "Missing Master"
    case "missing-capacity":
      return "Missing Capacity"
    case "missing-both":
      return "Missing Both"
    default:
      return status
  }
}

function getCapacityStatusVariant(status: OeeCapacityComparisonRow["status"]): "outline" | "secondary" | "destructive" {
  switch (status) {
    case "ok":
      return "secondary"
    case "mismatch":
    case "missing-master":
    case "missing-capacity":
    case "missing-both":
      return "destructive"
    default:
      return "outline"
  }
}

function collectLookupItemNames(row: OeeComparisonRow, itemMetric: ItemMetricRow | null): string[] {
  const names = new Set<string>()

  if (itemMetric?.itemDescription && itemMetric.itemDescription !== "-") {
    names.add(itemMetric.itemDescription)
  }
  if (row.entryItemDescription && row.entryItemDescription !== "-") {
    names.add(row.entryItemDescription)
  }
  if (row.reportItemDescription && row.reportItemDescription !== "-") {
    names.add(row.reportItemDescription)
  }

  return Array.from(names)
}

function buildItemMetricDisplayRow(row: OeeComparisonRow, itemMetric: ItemMetricRow): OeeComparisonRow {
  const entryCalendarTime = itemMetric.entryCalendarTime
  const reportCalendarTime = itemMetric.reportCalendarTime
  const entryNoOrder = itemMetric.entryNoOrder
  const reportNoOrder = itemMetric.reportNoOrder
  const entryBreakTime = itemMetric.entryBreakTime
  const reportBreakTime = itemMetric.reportBreakTime
  const entryMaintenance = itemMetric.entryMaintenance
  const reportMaintenance = itemMetric.reportMaintenance
  const entryTrial = itemMetric.entryTrial
  const reportTrial = itemMetric.reportTrial
  const entryScheduleLoss = itemMetric.entryScheduleLoss
  const reportScheduleLoss = itemMetric.reportScheduleLoss
  const entryPlannedDt = itemMetric.entryPlannedDt
  const reportPlannedDt = itemMetric.reportPlannedDt
  const entryUnplannedDt = itemMetric.entryUnplannedDt
  const reportUnplannedDt = itemMetric.reportUnplannedDt
  const entryStandardOutput = itemMetric.entryStandardOutput
  const reportStandardOutput = itemMetric.reportStandardOutput
  const entryGoodOutputKg = itemMetric.entryGoodOutputKg
  const reportGoodOutputKg = itemMetric.reportGoodOutputKg
  const entryActualOutput = itemMetric.entryActualOutput
  const reportActualOutput = itemMetric.reportActualOutput

  return {
    ...row,
    entryCalendarTime,
    reportCalendarTime,
    gapCalendarTime: (entryCalendarTime ?? 0) - (reportCalendarTime ?? 0),
    entryNoOrder,
    reportNoOrder,
    gapNoOrder: (entryNoOrder ?? 0) - (reportNoOrder ?? 0),
    entryBreakTime,
    reportBreakTime,
    gapBreakTime: (entryBreakTime ?? 0) - (reportBreakTime ?? 0),
    entryMaintenance,
    reportMaintenance,
    gapMaintenance: (entryMaintenance ?? 0) - (reportMaintenance ?? 0),
    entryTrial,
    reportTrial,
    gapTrial: (entryTrial ?? 0) - (reportTrial ?? 0),
    entryScheduleLoss,
    reportScheduleLoss,
    gapScheduleLoss: (entryScheduleLoss ?? 0) - (reportScheduleLoss ?? 0),
    entryPlannedDt,
    reportPlannedDt,
    gapPlannedDt: (entryPlannedDt ?? 0) - (reportPlannedDt ?? 0),
    entryUnplannedDt,
    reportUnplannedDt,
    gapUnplannedDt: (entryUnplannedDt ?? 0) - (reportUnplannedDt ?? 0),
    entryStandardOutput,
    reportStandardOutput,
    gapStandardOutput: (entryStandardOutput ?? 0) - (reportStandardOutput ?? 0),
    entryGoodOutputKg,
    reportGoodOutputKg,
    gapGoodOutputKg: (entryGoodOutputKg ?? 0) - (reportGoodOutputKg ?? 0),
    entryActualOutput,
    reportActualOutput,
    gapActualOutput: (entryActualOutput ?? 0) - (reportActualOutput ?? 0),
    entrySetUp: itemMetric.entrySetUp,
    entryChangeOver: itemMetric.entryChangeOver,
    entryShutDown: itemMetric.entryShutDown,
    entryMachineDowntime: itemMetric.entryMachineDowntime,
    entryProductionDowntime: itemMetric.entryProductionDowntime,
    entryMaterialDowntime: itemMetric.entryMaterialDowntime,
    entryOtherDowntime: itemMetric.entryOtherDowntime,
  }
}

function SingleItemBody({
  row,
  itemMetric,
  capacityRows,
  anomalyNote,
  rowKey,
  onToggleAnomaly,
  onEditAnomaly,
}: {
  row: OeeComparisonRow
  itemMetric: ItemMetricRow | null
  capacityRows: OeeCapacityComparisonRow[]
  anomalyNote: string
  rowKey?: string | null
  onToggleAnomaly?: (rowKey: string, isAnomaly: boolean) => void
  onEditAnomaly?: (rowKey: string) => void
}) {
  const displayRow = itemMetric ? buildItemMetricDisplayRow(row, itemMetric) : row
  const plannedDtMetric = row.metricDetails.find((metric) => metric.key === "plannedDt")
  const unplannedDtMetric = row.metricDetails.find((metric) => metric.key === "unplannedDt")
  const plannedDtWarning = buildDtWarningMessage(
    "Planned DT",
    plannedDtMetric?.outcome,
    displayRow.entryPlannedDt,
    displayRow.reportPlannedDt,
  )
  const unplannedDtWarning = buildDtWarningMessage(
    "Unplanned DT",
    unplannedDtMetric?.outcome,
    displayRow.entryUnplannedDt,
    displayRow.reportUnplannedDt,
  )
  const showDtWarning = Boolean(plannedDtWarning || unplannedDtWarning)
  const matchedCapacityRows = useMemo(() => {
    if (capacityRows.length === 0) return []

    const lookupNames = collectLookupItemNames(row, itemMetric)
      .map((value) => normalizeItemName(value))
      .filter(Boolean)

    if (lookupNames.length === 0) return []

    return capacityRows.filter(
      (capacityRow) =>
        capacityRow.lineNormalized === row.lineNumber &&
        lookupNames.includes(capacityRow.itemNormalized),
    )
  }, [capacityRows, itemMetric, row])

  return (
    <div className="space-y-4">
      {showDtWarning ? (
        <Alert className="border-amber-200 bg-amber-50 text-amber-950">
          <AlertTriangle className="h-4 w-4 text-amber-600" />
          <AlertTitle>Warning Planned / Unplanned DT</AlertTitle>
          <AlertDescription className="space-y-1 text-xs text-amber-900">
            {plannedDtWarning ? <p>{plannedDtWarning}</p> : null}
            {unplannedDtWarning ? <p>{unplannedDtWarning}</p> : null}
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant={getStatusBadgeVariant(displayRow.status)} className="text-[10px] sm:text-xs">
          {getStatusLabel(displayRow.status)}
        </Badge>
        {displayRow.hasSplitItem ? (
          <Badge variant="outline" className="text-[10px] sm:text-xs">
            Item Split
          </Badge>
        ) : null}
        {displayRow.hasDuplicateEntry ? (
          <Badge variant="outline" className="text-[10px] sm:text-xs">
            Duplikat Entry
          </Badge>
        ) : null}
        {displayRow.hasDuplicateReport ? (
          <Badge variant="outline" className="text-[10px] sm:text-xs">
            Duplikat Report
          </Badge>
        ) : null}
      </div>

      {itemMetric ? (
        <div className="rounded-md border bg-muted/30 p-3">
          <p className="text-[11px] text-muted-foreground">Item Code</p>
          <CopyableText value={itemMetric.itemCode} label="Item Code" className="text-sm font-semibold">
            {itemMetric.itemCode}
          </CopyableText>
          {itemMetric.itemDescription && itemMetric.itemDescription !== "-" ? (
            <CopyableText value={itemMetric.itemDescription} label="Item Description" className="text-xs text-muted-foreground">
              {itemMetric.itemDescription}
            </CopyableText>
          ) : null}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2 rounded-md border bg-muted/30 p-3 sm:grid-cols-2">
          <div>
            <p className="text-[11px] text-muted-foreground">Item (Entry)</p>
            <CopyableText
              value={displayRow.entryItemCodes.length > 0 ? displayRow.entryItemCodes.join(", ") : "-"}
              label="Item Entry"
              className="text-sm font-semibold"
            >
              {displayRow.entryItemCodes.length > 0 ? displayRow.entryItemCodes.join(", ") : "-"}
            </CopyableText>
            {displayRow.entryItemDescription && displayRow.entryItemDescription !== "-" ? (
              <CopyableText value={displayRow.entryItemDescription} label="Item Entry Description" className="text-xs text-muted-foreground">
                {displayRow.entryItemDescription}
              </CopyableText>
            ) : null}
          </div>
          <div>
            <p className="text-[11px] text-muted-foreground">Item (Report)</p>
            <CopyableText
              value={displayRow.reportItemCodes.length > 0 ? displayRow.reportItemCodes.join(", ") : "-"}
              label="Item Report"
              className="text-sm font-semibold"
            >
              {displayRow.reportItemCodes.length > 0 ? displayRow.reportItemCodes.join(", ") : "-"}
            </CopyableText>
            {displayRow.reportItemDescription && displayRow.reportItemDescription !== "-" ? (
              <CopyableText value={displayRow.reportItemDescription} label="Item Report Description" className="text-xs text-muted-foreground">
                {displayRow.reportItemDescription}
              </CopyableText>
            ) : null}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-md border p-2">
          <p className="text-[11px] text-muted-foreground">Matched</p>
          <CopyableText value={String(row.matchedMetricCount)} label="Matched" className="text-sm font-semibold">
            {String(row.matchedMetricCount)}
          </CopyableText>
        </div>
        <div className="rounded-md border p-2">
          <p className="text-[11px] text-muted-foreground">Mismatch</p>
          <CopyableText value={String(row.mismatchedMetricCount)} label="Mismatch" className="text-sm font-semibold text-destructive">
            {String(row.mismatchedMetricCount)}
          </CopyableText>
        </div>
        <div className="rounded-md border p-2">
          <p className="text-[11px] text-muted-foreground">Row Entry/Report</p>
          <CopyableText value={`${row.entryRowCount} / ${row.reportRowCount}`} label="Row Entry/Report" className="text-sm font-semibold">
            {row.entryRowCount} / {row.reportRowCount}
          </CopyableText>
        </div>
        <div className="rounded-md border p-2">
          <p className="text-[11px] text-muted-foreground">Item Distinct</p>
          <CopyableText value={`${row.entryItemDistinctCount} / ${row.reportItemDistinctCount}`} label="Item Distinct" className="text-sm font-semibold">
            {row.entryItemDistinctCount} / {row.reportItemDistinctCount}
          </CopyableText>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <div className="rounded-md border p-2">
          <p className="text-[11px] text-muted-foreground">Rate Item</p>
          <CopyableText value={String(row.rateItemCount)} label="Rate Item" className="text-sm font-semibold">
            {String(row.rateItemCount)}
          </CopyableText>
        </div>
        <div className="rounded-md border p-2">
          <p className="text-[11px] text-muted-foreground">Rate Mismatch Item</p>
          <CopyableText value={String(row.rateMismatchItemCount)} label="Rate Mismatch Item" className="text-sm font-semibold text-destructive">
            {String(row.rateMismatchItemCount)}
          </CopyableText>
        </div>
        <div className="rounded-md border p-2">
          <p className="text-[11px] text-muted-foreground">Rate Ambiguous Item</p>
          <CopyableText value={String(row.rateAmbiguousItemCount)} label="Rate Ambiguous Item" className="text-sm font-semibold text-destructive">
            {String(row.rateAmbiguousItemCount)}
          </CopyableText>
        </div>
      </div>

      <div className="rounded-md border">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-xs">Parameter</TableHead>
                <TableHead className="text-xs text-right">Entry</TableHead>
                <TableHead className="text-xs text-right">Report</TableHead>
                <TableHead className="text-xs text-right">Selisih</TableHead>
                {itemMetric ? null : (
                  <>
                    <TableHead className="text-xs text-right">Threshold Aktif</TableHead>
                    <TableHead className="text-xs">Hasil</TableHead>
                  </>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {itemMetric ? (
                <>
                  <TableRow>
                    <TableCell className="text-xs">Calendar Time</TableCell>
                    <CopyValueCell value={formatNumber(displayRow.entryCalendarTime)} label="Calendar Time - Entry" />
                    <CopyValueCell value={formatNumber(displayRow.reportCalendarTime)} label="Calendar Time - Report" />
                    <CopyValueCell value={formatNumber(displayRow.gapCalendarTime)} label="Calendar Time - Selisih" />
                  </TableRow>
                  <TableRow>
                    <TableCell className="text-xs">No Order</TableCell>
                    <CopyValueCell value={formatNumber(displayRow.entryNoOrder)} label="No Order - Entry" />
                    <CopyValueCell value={formatNumber(displayRow.reportNoOrder)} label="No Order - Report" />
                    <CopyValueCell value={formatNumber(displayRow.gapNoOrder)} label="No Order - Selisih" />
                  </TableRow>
                  <TableRow>
                    <TableCell className="text-xs">Break Time</TableCell>
                    <CopyValueCell value={formatNumber(displayRow.entryBreakTime)} label="Break Time - Entry" />
                    <CopyValueCell value={formatNumber(displayRow.reportBreakTime)} label="Break Time - Report" />
                    <CopyValueCell value={formatNumber(displayRow.gapBreakTime)} label="Break Time - Selisih" />
                  </TableRow>
                  <TableRow>
                    <TableCell className="text-xs">Maintenance</TableCell>
                    <CopyValueCell value={formatNumber(displayRow.entryMaintenance)} label="Maintenance - Entry" />
                    <CopyValueCell value={formatNumber(displayRow.reportMaintenance)} label="Maintenance - Report" />
                    <CopyValueCell value={formatNumber(displayRow.gapMaintenance)} label="Maintenance - Selisih" />
                  </TableRow>
                  <TableRow>
                    <TableCell className="text-xs">Trial</TableCell>
                    <CopyValueCell value={formatNumber(displayRow.entryTrial)} label="Trial - Entry" />
                    <CopyValueCell value={formatNumber(displayRow.reportTrial)} label="Trial - Report" />
                    <CopyValueCell value={formatNumber(displayRow.gapTrial)} label="Trial - Selisih" />
                  </TableRow>
                  <TableRow>
                    <TableCell className="text-xs">Schedule Loss</TableCell>
                    <CopyValueCell value={formatNumber(displayRow.entryScheduleLoss)} label="Schedule Loss - Entry" />
                    <CopyValueCell value={formatNumber(displayRow.reportScheduleLoss)} label="Schedule Loss - Report" />
                    <CopyValueCell value={formatNumber(displayRow.gapScheduleLoss)} label="Schedule Loss - Selisih" />
                  </TableRow>
                  <TableRow>
                    <TableCell className="text-xs">Planned DT</TableCell>
                    <CopyValueCell value={formatNumber(displayRow.entryPlannedDt)} label="Planned DT - Entry" />
                    <CopyValueCell value={formatNumber(displayRow.reportPlannedDt)} label="Planned DT - Report" />
                    <CopyValueCell value={formatNumber(displayRow.gapPlannedDt)} label="Planned DT - Selisih" />
                  </TableRow>
                  <TableRow>
                    <TableCell className="text-xs">Unplanned DT</TableCell>
                    <CopyValueCell value={formatNumber(displayRow.entryUnplannedDt)} label="Unplanned DT - Entry" />
                    <CopyValueCell value={formatNumber(displayRow.reportUnplannedDt)} label="Unplanned DT - Report" />
                    <CopyValueCell value={formatNumber(displayRow.gapUnplannedDt)} label="Unplanned DT - Selisih" />
                  </TableRow>
                  <TableRow>
                    <TableCell className="text-xs">Standard Output</TableCell>
                    <CopyValueCell value={formatNumber(displayRow.entryStandardOutput)} label="Standard Output - Entry" />
                    <CopyValueCell value={formatNumber(displayRow.reportStandardOutput)} label="Standard Output - Report" />
                    <CopyValueCell value={formatNumber(displayRow.gapStandardOutput)} label="Standard Output - Selisih" />
                  </TableRow>
                  <TableRow>
                    <TableCell className="text-xs">Good Output Kg</TableCell>
                    <CopyValueCell value={formatNumber(displayRow.entryGoodOutputKg)} label="Good Output Kg - Entry" />
                    <CopyValueCell value={formatNumber(displayRow.reportGoodOutputKg)} label="Good Output Kg - Report" />
                    <CopyValueCell value={formatNumber(displayRow.gapGoodOutputKg)} label="Good Output Kg - Selisih" />
                  </TableRow>
                  <TableRow>
                    <TableCell className="text-xs">Actual Output</TableCell>
                    <CopyValueCell value={formatNumber(displayRow.entryActualOutput)} label="Actual Output - Entry" />
                    <CopyValueCell value={formatNumber(displayRow.reportActualOutput)} label="Actual Output - Report" />
                    <CopyValueCell value={formatNumber(displayRow.gapActualOutput)} label="Actual Output - Selisih" />
                  </TableRow>
                </>
              ) : (
                row.metricDetails.map((metric) => (
                  <TableRow key={metric.key}>
                    <TableCell className="text-xs">
                      <div className="min-w-[140px] max-w-[220px] space-y-0.5 sm:max-w-[260px]">
                        <p className="break-words">{metric.label}</p>
                        <p className="text-[10px] text-muted-foreground">{getMetricUnitLabel(metric)}</p>
                        {getMetricShortDescription(metric) ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-[10px] leading-snug text-muted-foreground">
                              {getMetricShortDescription(metric)}
                            </p>
                            <Popover>
                              <PopoverTrigger asChild>
                                <button
                                  type="button"
                                  className="inline-flex items-center justify-center rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                                  aria-label={`Lihat detail rule ${metric.label}`}
                                >
                                  <Info className="h-3.5 w-3.5" />
                                </button>
                              </PopoverTrigger>
                              <PopoverContent align="start" className="w-[min(88vw,320px)] p-3 text-xs leading-relaxed">
                                {metric.description}
                              </PopoverContent>
                            </Popover>
                          </div>
                        ) : metric.description ? (
                          <p className="break-words text-[10px] leading-snug text-muted-foreground">{metric.description}</p>
                        ) : null}
                      </div>
                    </TableCell>
                    <CopyValueCell value={formatNumber(metric.entryValue)} label={`${metric.label} - Entry`} />
                    <CopyValueCell value={formatNumber(metric.reportValue)} label={`${metric.label} - Report`} />
                    <CopyValueCell value={formatNumber(metric.gapValue)} label={`${metric.label} - Selisih`} />
                    <CopyValueCell value={formatNumber(metric.tolerance)} label={`${metric.label} - Threshold`} />
                    <TableCell>
                      <CopyableText value={getMetricOutcomeLabel(metric.outcome)} label={`${metric.label} - Hasil`} className="w-auto">
                        <Badge variant={getMetricOutcomeVariant(metric.outcome)} className="text-[10px] sm:text-xs">
                          {getMetricOutcomeLabel(metric.outcome)}
                        </Badge>
                      </CopyableText>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <Separator />

      <div className="space-y-2">
        <p className="text-xs font-medium">Rincian Planned DT & Unplanned DT</p>
        <div className="overflow-x-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-xs">Parameter</TableHead>
                <TableHead className="text-xs text-right">Entry</TableHead>
                <TableHead className="text-xs text-right">Report</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell colSpan={3} className="bg-muted/50 text-xs font-medium">Planned DT</TableCell>
              </TableRow>
              <TableRow>
                <TableCell className="text-xs">SET UP</TableCell>
                <CopyValueCell value={formatNumber(displayRow.entrySetUp)} label="SET UP - Entry" />
                <TableCell className="text-right text-xs text-muted-foreground">-</TableCell>
              </TableRow>
              <TableRow>
                <TableCell className="text-xs">CHANGE OVER</TableCell>
                <CopyValueCell value={formatNumber(displayRow.entryChangeOver)} label="CHANGE OVER - Entry" />
                <TableCell className="text-right text-xs text-muted-foreground">-</TableCell>
              </TableRow>
              <TableRow>
                <TableCell className="text-xs">SHUT DOWN</TableCell>
                <CopyValueCell value={formatNumber(displayRow.entryShutDown)} label="SHUT DOWN - Entry" />
                <TableCell className="text-right text-xs text-muted-foreground">-</TableCell>
              </TableRow>
              <TableRow>
                <TableCell className="text-xs font-medium">Total Planned DT</TableCell>
                <CopyValueCell value={formatNumber(displayRow.entryPlannedDt)} label="Total Planned DT - Entry" className="font-medium" />
                <CopyValueCell value={formatNumber(displayRow.reportPlannedDt)} label="Total Planned DT - Report" className="font-medium" />
              </TableRow>
              <TableRow>
                <TableCell colSpan={3} className="bg-muted/50 text-xs font-medium">Unplanned DT</TableCell>
              </TableRow>
              <TableRow>
                <TableCell className="text-xs">Machine Downtime</TableCell>
                <CopyValueCell value={formatNumber(displayRow.entryMachineDowntime)} label="Machine Downtime - Entry" />
                <TableCell className="text-right text-xs text-muted-foreground">-</TableCell>
              </TableRow>
              <TableRow>
                <TableCell className="text-xs">Production Downtime</TableCell>
                <CopyValueCell value={formatNumber(displayRow.entryProductionDowntime)} label="Production Downtime - Entry" />
                <TableCell className="text-right text-xs text-muted-foreground">-</TableCell>
              </TableRow>
              <TableRow>
                <TableCell className="text-xs">Material Downtime</TableCell>
                <CopyValueCell value={formatNumber(displayRow.entryMaterialDowntime)} label="Material Downtime - Entry" />
                <TableCell className="text-right text-xs text-muted-foreground">-</TableCell>
              </TableRow>
              <TableRow>
                <TableCell className="text-xs">Other Downtime</TableCell>
                <CopyValueCell value={formatNumber(displayRow.entryOtherDowntime)} label="Other Downtime - Entry" />
                <TableCell className="text-right text-xs text-muted-foreground">-</TableCell>
              </TableRow>
              <TableRow>
                <TableCell className="text-xs font-medium">Total Unplanned DT</TableCell>
                <CopyValueCell value={formatNumber(displayRow.entryUnplannedDt)} label="Total Unplanned DT - Entry" className="font-medium" />
                <CopyValueCell value={formatNumber(displayRow.reportUnplannedDt)} label="Total Unplanned DT - Report" className="font-medium" />
              </TableRow>
            </TableBody>
          </Table>
        </div>
      </div>

      <Separator />

      <div className="space-y-2">
        <p className="text-xs font-medium">Per Item AR/PR/QR/OEE</p>
        {row.rateComparisons.length > 0 ? (
          <div className="space-y-2">
            {row.rateComparisons.map((itemComparison) => (
              <div key={itemComparison.itemKey} className="rounded-md border p-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="text-[10px] sm:text-xs">
                    {itemComparison.itemKey}
                  </Badge>
                  <span className="text-[11px] text-muted-foreground">
                    Row E/R: {itemComparison.entryRowCount} / {itemComparison.reportRowCount}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    Match: {itemComparison.matchedMetricCount}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    Mismatch: {itemComparison.mismatchedMetricCount}
                  </span>
                </div>

                <div className="mt-2 overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-xs">Metric</TableHead>
                        <TableHead className="text-xs text-right">Entry</TableHead>
                        <TableHead className="text-xs text-right">Report</TableHead>
                        <TableHead className="text-xs text-right">Selisih</TableHead>
                        <TableHead className="text-xs text-right">Threshold Aktif</TableHead>
                        <TableHead className="text-xs">Hasil</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {itemComparison.metrics.map((metric) => (
                        <TableRow key={`${itemComparison.itemKey}-${metric.key}`}>
                          <TableCell className="text-xs">{metric.label}</TableCell>
                          <CopyValueCell value={formatRatePercent(metric.entryValue)} label={`${metric.label} - Entry`} />
                          <CopyValueCell value={formatRatePercent(metric.reportValue)} label={`${metric.label} - Report`} />
                          <CopyValueCell value={formatRatePercent(metric.gapValue)} label={`${metric.label} - Selisih`} />
                          <CopyValueCell value={formatRatePercent(metric.tolerance)} label={`${metric.label} - Threshold`} />
                          <TableCell>
                            <CopyableText value={getRateOutcomeLabel(metric.outcome)} label={`${metric.label} - Hasil`} className="w-auto">
                              <Badge variant={getRateOutcomeVariant(metric.outcome)} className="text-[10px] sm:text-xs">
                                {getRateOutcomeLabel(metric.outcome)}
                              </Badge>
                            </CopyableText>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {itemComparison.notes.length > 0 ? (
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                    {itemComparison.notes.map((note) => (
                      <li key={`${itemComparison.itemKey}-${note}`}>{note}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Tidak ada item untuk dibandingkan.</p>
        )}
      </div>

      <Separator />

      <div className="space-y-2">
        <p className="text-xs font-medium">Item Breakdown</p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="rounded-md border p-2">
            <p className="text-[11px] text-muted-foreground">Hanya di Entry</p>
            <CopyableText value={row.itemBreakdown.onlyInEntryItems.join(", ") || "-"} label="Hanya di Entry" className="mt-1 break-words text-xs">
              {row.itemBreakdown.onlyInEntryItems.join(", ") || "-"}
            </CopyableText>
          </div>
          <div className="rounded-md border p-2">
            <p className="text-[11px] text-muted-foreground">Hanya di Report</p>
            <CopyableText value={row.itemBreakdown.onlyInReportItems.join(", ") || "-"} label="Hanya di Report" className="mt-1 break-words text-xs">
              {row.itemBreakdown.onlyInReportItems.join(", ") || "-"}
            </CopyableText>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-medium">Data Capacity</p>
        {matchedCapacityRows.length > 0 ? (
          <div className="space-y-2">
            {matchedCapacityRows.map((capacityRow) => (
              <div key={capacityRow.key} className="rounded-md border p-2">
                <div className="flex flex-wrap items-center gap-2">
                  <CopyableText value={capacityRow.itemNo || "-"} label="Capacity Item No" className="w-auto">
                    <Badge variant="outline" className="text-[10px] sm:text-xs">
                      {capacityRow.itemNo || "-"}
                    </Badge>
                  </CopyableText>
                  <CopyableText value={capacityRow.item} label="Capacity Item" className="text-xs font-medium">
                    {capacityRow.item}
                  </CopyableText>
                  <Badge variant={getCapacityStatusVariant(capacityRow.status)} className="text-[10px] sm:text-xs">
                    {getCapacityStatusLabel(capacityRow.status)}
                  </Badge>
                </div>

                <div className="mt-2 overflow-x-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-xs">Metric</TableHead>
                        <TableHead className="text-xs text-right">Capacity</TableHead>
                        <TableHead className="text-xs text-right">Master</TableHead>
                        <TableHead className="text-xs text-right">Selisih</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {capacityRow.metricDetails.map((metric) => (
                        <TableRow key={`${capacityRow.key}-${metric.key}`}>
                          <TableCell className="text-xs">{metric.label}</TableCell>
                          <CopyValueCell value={formatNumber(metric.capacityValue)} label={`${metric.label} - Capacity`} />
                          <CopyValueCell value={formatNumber(metric.masterValue)} label={`${metric.label} - Master`} />
                          <CopyValueCell value={formatNumber(metric.gapValue)} label={`${metric.label} - Selisih`} />
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {capacityRow.notes.length > 0 ? (
                  <CopyableText value={capacityRow.notes.join(", ")} label="Capacity Notes" className="mt-2 text-[11px] text-muted-foreground">
                    {capacityRow.notes.join(", ")}
                  </CopyableText>
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Tidak ada data capacity yang cocok untuk item ini.</p>
        )}
      </div>

      <div className="space-y-2">
        <p className="text-xs font-medium">Catatan</p>
        {row.notes.length > 0 ? (
          <CopyableText value={row.notes.join("\n")} label="Catatan" className="text-xs text-muted-foreground">
            <ul className="list-disc space-y-1 pl-5">
              {row.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </CopyableText>
        ) : (
          <p className="text-xs text-muted-foreground">Tidak ada catatan tambahan.</p>
        )}
      </div>

      {anomalyNote ? (
        <>
          <Separator />

          <div className="space-y-2">
            <p className="text-xs font-medium">Catatan Anomali</p>
            <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                <CopyableText value={anomalyNote} label="Catatan Anomali" className="leading-relaxed text-amber-950">
                  {anomalyNote}
                </CopyableText>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                onClick={() => rowKey && onEditAnomaly?.(rowKey)}
                disabled={!rowKey}
              >
                <SquarePen className="mr-1 h-3.5 w-3.5" />
                Edit Anomali
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                onClick={() => rowKey && onToggleAnomaly?.(rowKey, false)}
                disabled={!rowKey}
              >
                <X className="mr-1 h-3.5 w-3.5" />
                Hapus Anomali
              </Button>
            </div>
          </div>
        </>
      ) : (
        <>
          <Separator />

          <div className="space-y-2">
            <p className="text-xs font-medium">Catatan Anomali</p>
            <p className="text-xs text-muted-foreground">Belum ada catatan anomali manual untuk row ini.</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={() => rowKey && onEditAnomaly?.(rowKey)}
              disabled={!rowKey}
            >
              <AlertTriangle className="mr-1 h-3.5 w-3.5" />
              Tandai Anomali
            </Button>
          </div>
        </>
      )}
    </div>
  )
}

function DetailBody({
  row,
  rowKey,
  capacityRows,
  anomalyMarkers,
  onToggleAnomaly,
  onEditAnomaly,
}: {
  row: OeeComparisonRow
  rowKey?: string | null
  capacityRows: OeeCapacityComparisonRow[]
  anomalyMarkers?: Record<string, OeeComparisonAnomalyMarker>
  onToggleAnomaly?: (rowKey: string, isAnomaly: boolean) => void
  onEditAnomaly?: (rowKey: string) => void
}) {
  const itemCodes = Object.keys(row.itemMetrics ?? {})
  const anomalyMarker = rowKey ? anomalyMarkers?.[rowKey] : undefined
  const anomalyNote = anomalyMarker?.isAnomaly ? anomalyMarker.note : ""

  if (itemCodes.length >= 2) {
    return (
      <Tabs defaultValue="total" className="w-full">
        <TabsList className="w-full overflow-x-auto">
          <TabsTrigger value="total" className="text-xs shrink-0">Total</TabsTrigger>
          {itemCodes.map((code) => (
            <TabsTrigger key={code} value={code} className="text-xs whitespace-nowrap shrink-0">
              {code}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="total" className="mt-3">
          <SingleItemBody row={row} itemMetric={null} capacityRows={capacityRows} anomalyNote={anomalyNote} rowKey={rowKey} onToggleAnomaly={onToggleAnomaly} onEditAnomaly={onEditAnomaly} />
        </TabsContent>

        {itemCodes.map((code) => (
          <TabsContent key={code} value={code} className="mt-3">
            <SingleItemBody row={row} itemMetric={row.itemMetrics[code]} capacityRows={capacityRows} anomalyNote={anomalyNote} rowKey={rowKey} onToggleAnomaly={onToggleAnomaly} onEditAnomaly={onEditAnomaly} />
          </TabsContent>
        ))}
      </Tabs>
    )
  }

  return <SingleItemBody row={row} itemMetric={null} capacityRows={capacityRows} anomalyNote={anomalyNote} rowKey={rowKey} onToggleAnomaly={onToggleAnomaly} onEditAnomaly={onEditAnomaly} />
}

export function OeeComparisonDetailView({ row, rowKey, open, onOpenChange, canNavigatePrev, canNavigateNext, onNavigatePrev, onNavigateNext, navigationLabel, isRowDone, onToggleDoneAndClose, capacityRows, anomalyMarkers, onToggleAnomaly, onEditAnomaly }: OeeComparisonDetailViewProps) {
  const isMobile = useIsMobile()

  if (!row) return null

  const title = `Detail ${row.lineLabel} - ${row.shiftLabel}`
  const description = `${formatComparisonDate(row.dateKey)} • Regu ${row.reguKey}`

  const navControls = (
    <div className="flex items-center gap-1.5 shrink-0">
      <Button
        variant={isRowDone ? "default" : "outline"}
        size="sm"
        onClick={onToggleDoneAndClose}
        className="h-8 gap-1 px-2 text-xs"
      >
        {isRowDone ? <Check className="h-3.5 w-3.5" /> : <CheckSquare className="h-3.5 w-3.5" />}
        Done
      </Button>
      <Separator orientation="vertical" className="h-6" />
      <Button
        variant="outline"
        size="sm"
        onClick={onNavigatePrev}
        disabled={!canNavigatePrev}
        className="h-8 w-8 p-0"
        aria-label="Previous row"
      >
        <ChevronLeft className="h-4 w-4" />
      </Button>
      {navigationLabel && (
        <span className="text-xs text-muted-foreground px-1 tabular-nums min-w-[48px] text-center">
          {navigationLabel}
        </span>
      )}
      <Button
        variant="outline"
        size="sm"
        onClick={onNavigateNext}
        disabled={!canNavigateNext}
        className="h-8 w-8 p-0"
        aria-label="Next row"
      >
        <ChevronRight className="h-4 w-4" />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => onOpenChange(false)}
        className="h-8 w-8 p-0"
        aria-label="Close"
      >
        <X className="h-4 w-4" />
      </Button>
    </div>
  )

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="bottom" className="h-[90svh] overflow-y-auto">
          <SheetHeader>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <SheetTitle className="truncate">{title}</SheetTitle>
                <SheetDescription className="truncate">{description}</SheetDescription>
              </div>
              {navControls}
            </div>
          </SheetHeader>
          <div className="mt-4">
            <DetailBody row={row} rowKey={rowKey} capacityRows={capacityRows} anomalyMarkers={anomalyMarkers} onToggleAnomaly={onToggleAnomaly} onEditAnomaly={onEditAnomaly} />
          </div>
        </SheetContent>
      </Sheet>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="max-h-[90svh] overflow-y-auto sm:max-w-3xl lg:max-w-4xl">
        <DialogHeader className="flex-row items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <DialogTitle className="truncate">{title}</DialogTitle>
            <DialogDescription className="truncate">{description}</DialogDescription>
          </div>
          {navControls}
        </DialogHeader>
        <ScrollArea className="max-h-[70svh] pr-3">
          <DetailBody row={row} rowKey={rowKey} capacityRows={capacityRows} anomalyMarkers={anomalyMarkers} onToggleAnomaly={onToggleAnomaly} onEditAnomaly={onEditAnomaly} />
        </ScrollArea>
      </DialogContent>
    </Dialog>
  )
}
