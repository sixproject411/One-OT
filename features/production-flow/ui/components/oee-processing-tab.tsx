"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useVirtualizer } from "@tanstack/react-virtual"
import * as XLSX from "xlsx-js-style"
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  Filter,
  Layers,
  List,
  Loader2,
  RotateCcw,
  Settings2,
  SquarePen,
  X,
} from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Switch } from "@/components/ui/switch"
import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import {
  clearOeeComparisonAnomalyMarker,
  resetOeeComparisonAnomalyState,
  saveOeeComparisonAnomalyMarker,
  subscribeOeeComparisonAnomalyState,
  type OeeComparisonAnomalyMarker,
} from "@/features/production-flow/data/oee-comparison-anomaly-firestore"
import {
  DEFAULT_OEE_COMPARISON_THRESHOLDS,
  sanitizeOeeComparisonThresholds,
  saveOeeComparisonThresholdConfig,
  subscribeOeeComparisonThresholdConfig,
  type OeeComparisonThresholds,
} from "@/features/production-flow/data/oee-comparison-threshold-firestore"
import {
  subscribeOeeComparisonDoneState,
  toggleOeeComparisonDoneKey,
  resetOeeComparisonDoneState,
} from "@/features/production-flow/data/oee-comparison-done-firestore"
import {
  subscribeOeeEntryByMonth,
  type OeeEntrySavedDocument,
} from "@/features/production-flow/data/oee-entry-firestore"
import {
  subscribeOeeReportByMonth,
  type OeeReportSavedDocument,
} from "@/features/production-flow/data/oee-report-firestore"
import {
  subscribeOeeCapacityByMonth,
  type OeeCapacitySavedDocument,
} from "@/features/production-flow/data/oee-capacity-firestore"
import {
  subscribeOeeMasterCapacityByMonth,
  type OeeMasterCapacitySavedDocument,
} from "@/features/production-flow/data/oee-master-capacity-firestore"
import {
  subscribeLhpInputFgItemsByMonth,
  type ProductionItemsDocument,
} from "@/features/production-flow/data/production-items-firestore"
import { OeeCapacityComparisonTab } from "@/features/production-flow/ui/components/oee-capacity-comparison-tab"
import { OeeDowntimeTab } from "@/features/production-flow/ui/components/oee-downtime-tab"
import {
  buildOeeCapacityComparison,
  type OeeCapacityComparisonRow,
} from "@/features/production-flow/ui/lib/oee-capacity-comparison"
import {
  buildDateFormattedAoA,
  buildExportBaseFilename,
  buildSanitizedCsv,
  downloadTextFile,
  sanitizeSheetNameForExcel,
  type CellValue,
} from "@/features/production-flow/ui/lib/dashboard-utils"
import { formatDateTimeIndonesia, type DateDisplayMode } from "@/features/production-flow/ui/lib/date-display"
import {
  applyOeeComparisonThresholds,
  buildOeeComparisonBase,
  buildOeeComparisonDetailRow,
  filterOeeComparisonRows,
  type OeeComparisonStatus,
  type OeeComparisonTableRow,
} from "@/features/production-flow/ui/lib/oee-comparison"
import { OeeComparisonDetailView } from "@/features/production-flow/ui/components/oee-comparison-detail-view"

interface OeeProcessingTabProps {
  projectId: string
  reportMonthKey: string
  activeLineNumbers: Set<number>
}

function formatComparisonDate(dateKey: string): string {
  const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return dateKey
  return `${match[3]}/${match[2]}/${match[1]}`
}

function formatOutputNumber(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "-"
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  }).format(value)
}

function formatAnomalyNotePreview(note: string): string {
  const trimmed = note.trim()
  if (!trimmed) return "-"
  return trimmed.length > 42 ? `${trimmed.slice(0, 42).trimEnd()}...` : trimmed
}

function getStatusLabel(status: OeeComparisonStatus): string {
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

function getStatusBadgeVariant(status: OeeComparisonStatus): "outline" | "secondary" | "destructive" {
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

const THRESHOLD_FIELDS: Array<{ key: keyof OeeComparisonThresholds; label: string; unit: string }> = [
  { key: "noOrder", label: "No Order", unit: "menit" },
  { key: "breakTime", label: "Break Time", unit: "menit" },
  { key: "maintenance", label: "Maintenance", unit: "menit" },
  { key: "trial", label: "Trial", unit: "menit" },
  { key: "calendarTime", label: "Calendar Time", unit: "menit" },
  { key: "calendarTimeRule", label: "Calendar Time Rule", unit: "menit" },
  { key: "scheduleLoss", label: "Schedule Loss", unit: "menit" },
  { key: "plannedDt", label: "Planned DT", unit: "menit" },
  { key: "unplannedDt", label: "Unplanned DT", unit: "menit" },
  { key: "standardOutput", label: "Standard Output", unit: "qty" },
  { key: "goodOutputKg", label: "Good Output Kg", unit: "kg" },
  { key: "actualOutput", label: "Actual Output", unit: "qty" },
]

const MISMATCH_METRIC_OPTIONS = [
  { key: "calendarTime", label: "Calendar Time" },
  { key: "noOrder", label: "No Order" },
  { key: "breakTime", label: "Break Time" },
  { key: "maintenance", label: "Maintenance" },
  { key: "trial", label: "Trial" },
  { key: "scheduleLoss", label: "Schedule Loss" },
  { key: "plannedDt", label: "Planned DT" },
  { key: "unplannedDt", label: "Unplanned DT" },
  { key: "standardOutput", label: "Standard Output" },
  { key: "goodOutputKg", label: "Good Output Kg" },
  { key: "actualOutput", label: "Actual Output" },
] as const

const SUMMARY_TOTAL_METRICS = [
  { key: "calendarTime", label: "Calendar Time", entryKey: "entryCalendarTime", reportKey: "reportCalendarTime" },
  { key: "noOrder", label: "No Order", entryKey: "entryNoOrder", reportKey: "reportNoOrder" },
  { key: "breakTime", label: "Break Time", entryKey: "entryBreakTime", reportKey: "reportBreakTime" },
  { key: "maintenance", label: "Maintenance", entryKey: "entryMaintenance", reportKey: "reportMaintenance" },
  { key: "trial", label: "Trial", entryKey: "entryTrial", reportKey: "reportTrial" },
  { key: "scheduleLoss", label: "Schedule Loss", entryKey: "entryScheduleLoss", reportKey: "reportScheduleLoss" },
  { key: "plannedDt", label: "Planned DT", entryKey: "entryPlannedDt", reportKey: "reportPlannedDt" },
  { key: "unplannedDt", label: "Unplanned DT", entryKey: "entryUnplannedDt", reportKey: "reportUnplannedDt" },
  { key: "standardOutput", label: "Standard Output", entryKey: "entryStandardOutput", reportKey: "reportStandardOutput" },
  { key: "goodOutputKg", label: "Good Output Kg", entryKey: "entryGoodOutputKg", reportKey: "reportGoodOutputKg" },
  { key: "actualOutput", label: "Actual Output", entryKey: "entryActualOutput", reportKey: "reportActualOutput" },
] as const

function formatThresholdInput(value: number): string {
  if (!Number.isFinite(value)) return ""
  return String(value)
}

function parseThresholdInput(raw: string): number | undefined {
  const trimmed = raw.trim()
  if (!trimmed) return undefined
  const normalized = trimmed.replace(/,/g, ".")
  const parsed = Number(normalized)
  if (!Number.isFinite(parsed) || parsed < 0) return undefined
  return parsed
}

function thresholdsToInputs(thresholds: OeeComparisonThresholds): Record<keyof OeeComparisonThresholds, string> {
  return {
    noOrder: formatThresholdInput(thresholds.noOrder),
    breakTime: formatThresholdInput(thresholds.breakTime),
    maintenance: formatThresholdInput(thresholds.maintenance),
    trial: formatThresholdInput(thresholds.trial),
    calendarTime: formatThresholdInput(thresholds.calendarTime),
    calendarTimeRule: formatThresholdInput(thresholds.calendarTimeRule),
    scheduleLoss: formatThresholdInput(thresholds.scheduleLoss),
    plannedDt: formatThresholdInput(thresholds.plannedDt),
    unplannedDt: formatThresholdInput(thresholds.unplannedDt),
    standardOutput: formatThresholdInput(thresholds.standardOutput),
    goodOutputKg: formatThresholdInput(thresholds.goodOutputKg),
    actualOutput: formatThresholdInput(thresholds.actualOutput),
  }
}

function isSameThresholds(left: OeeComparisonThresholds, right: OeeComparisonThresholds): boolean {
  return THRESHOLD_FIELDS.every((field) => Math.abs(left[field.key] - right[field.key]) < 1e-12)
}

function isSameSettings(params: {
  leftThresholds: OeeComparisonThresholds
  rightThresholds: OeeComparisonThresholds
  leftCalendarTimeRuleEnabled: boolean
  rightCalendarTimeRuleEnabled: boolean
}): boolean {
  return (
    isSameThresholds(params.leftThresholds, params.rightThresholds) &&
    params.leftCalendarTimeRuleEnabled === params.rightCalendarTimeRuleEnabled
  )
}

type ColumnFilterKey =
  | "date"
  | "line"
  | "shift"
  | "regu"
  | "item"
  | "item-desc"
  | "calendar"
  | "no-order"
  | "break-time"
  | "maintenance"
  | "trial"
  | "schedule-loss"
  | "planned-dt"
  | "unplanned-dt"
  | "std-output"
  | "good-kg"
  | "actual"
  | "item-distinct"
  | "status"
  | "done"
  | "anomaly"
  | "notes"

const ALL_COLUMN_FILTER_KEYS: ColumnFilterKey[] = [
  "date", "line", "shift", "regu", "item", "item-desc",
  "calendar", "no-order", "break-time", "maintenance", "trial",
  "schedule-loss", "planned-dt", "unplanned-dt", "std-output",
  "good-kg", "actual", "item-distinct", "status", "done", "anomaly", "notes",
]

function createEmptyColumnFilters(): Record<ColumnFilterKey, Set<string>> {
  const result = {} as Record<ColumnFilterKey, Set<string>>
  for (const key of ALL_COLUMN_FILTER_KEYS) {
    result[key] = new Set()
  }
  return result
}

function getRowCellValue(
  row: OeeComparisonTableRow,
  columnKey: ColumnFilterKey,
  doneKeys: Set<string>,
  anomalyMarkers: Record<string, OeeComparisonAnomalyMarker>
): string {
  switch (columnKey) {
    case "date":
      return row.dateKey
    case "line":
      return row.lineLabel
    case "shift":
      return row.shiftLabel
    case "regu":
      return row.reguKey
    case "item":
      return Array.from(new Set([...row.entryItemCodes, ...row.reportItemCodes])).sort().join(", ") || "(NONE)"
    case "item-desc":
      return row.entryItemDescription
    case "calendar":
      return `${formatOutputNumber(row.entryCalendarTime)} / ${formatOutputNumber(row.reportCalendarTime)}`
    case "no-order":
      return `${formatOutputNumber(row.entryNoOrder)} / ${formatOutputNumber(row.reportNoOrder)}`
    case "break-time":
      return `${formatOutputNumber(row.entryBreakTime)} / ${formatOutputNumber(row.reportBreakTime)}`
    case "maintenance":
      return `${formatOutputNumber(row.entryMaintenance)} / ${formatOutputNumber(row.reportMaintenance)}`
    case "trial":
      return `${formatOutputNumber(row.entryTrial)} / ${formatOutputNumber(row.reportTrial)}`
    case "schedule-loss":
      return `${formatOutputNumber(row.entryScheduleLoss)} / ${formatOutputNumber(row.reportScheduleLoss)}`
    case "planned-dt":
      return `${formatOutputNumber(row.entryPlannedDt)} / ${formatOutputNumber(row.reportPlannedDt)}`
    case "unplanned-dt":
      return `${formatOutputNumber(row.entryUnplannedDt)} / ${formatOutputNumber(row.reportUnplannedDt)}`
    case "std-output":
      return `${formatOutputNumber(row.entryStandardOutput)} / ${formatOutputNumber(row.reportStandardOutput)}`
    case "good-kg":
      return `${formatOutputNumber(row.entryGoodOutputKg)} / ${formatOutputNumber(row.reportGoodOutputKg)}`
    case "actual":
      return `${formatOutputNumber(row.entryActualOutput)} / ${formatOutputNumber(row.reportActualOutput)}`
    case "item-distinct":
      return `${row.entryItemDistinctCount} / ${row.reportItemDistinctCount}`
    case "status":
      return row.status
    case "done":
      return doneKeys.has(row.key) ? "✓" : "✗"
    case "anomaly":
      return anomalyMarkers[row.key]?.isAnomaly ? "✓" : "✗"
    case "notes":
      return row.notes.length > 0 ? row.notes.join(", ") : "-"
  }
}

type MatchToggleState = "none" | "matched" | "mismatched"

const E_R_PAIR_COLUMNS = new Set<ColumnFilterKey>([
  "calendar", "no-order", "break-time", "maintenance", "trial",
  "schedule-loss", "planned-dt", "unplanned-dt", "std-output",
  "good-kg", "actual", "item-distinct",
])

function isMatchedValue(value: string): boolean {
  const parts = value.split(" / ")
  if (parts.length !== 2) return false
  return parts[0] === parts[1]
}

const OEE_TABLE_COLUMNS = [
  { key: "date", label: "Tanggal", className: "minmax(96px, 1fr)" },
  { key: "line", label: "Line", className: "minmax(88px, 0.85fr)" },
  { key: "shift", label: "Shift", className: "minmax(84px, 0.85fr)" },
  { key: "regu", label: "Regu", className: "minmax(70px, 0.7fr)" },
  { key: "item", label: "Item", className: "minmax(160px, 1.2fr)" },
  { key: "item-desc", label: "Nama Item", className: "minmax(300px, 2.5fr)" },
  { key: "calendar", label: "Calendar (E/R)", className: "minmax(140px, 1.15fr)" },
  { key: "no-order", label: "No Order (E/R)", className: "minmax(140px, 1.15fr)" },
  { key: "break-time", label: "Break Time (E/R)", className: "minmax(140px, 1.15fr)" },
  { key: "maintenance", label: "Maintenance (E/R)", className: "minmax(150px, 1.2fr)" },
  { key: "trial", label: "Trial (E/R)", className: "minmax(120px, 1fr)" },
  { key: "schedule-loss", label: "Schedule Loss (E/R)", className: "minmax(155px, 1.25fr)" },
  { key: "planned-dt", label: "Planned DT (E/R)", className: "minmax(145px, 1.2fr)" },
  { key: "unplanned-dt", label: "Unplanned DT (E/R)", className: "minmax(155px, 1.25fr)" },
  { key: "std-output", label: "Std Output (E/R)", className: "minmax(145px, 1.15fr)" },
  { key: "good-kg", label: "Good Kg (E/R)", className: "minmax(135px, 1.1fr)" },
  { key: "actual", label: "Actual (E/R)", className: "minmax(130px, 1.05fr)" },
  { key: "item-distinct", label: "Item Distinct (E/R)", className: "minmax(150px, 1.2fr)" },
  { key: "status", label: "Status", className: "minmax(138px, 1.05fr)" },
  { key: "done", label: "Done", className: "minmax(72px, 0.5fr)" },
  { key: "anomaly", label: "Anomali", className: "minmax(230px, 1.6fr)" },
  { key: "notes", label: "Catatan", className: "minmax(220px, 1.9fr)" },
] as const

const OEE_TABLE_GRID_TEMPLATE = OEE_TABLE_COLUMNS.map((column) => column.className).join(" ")
const OEE_TABLE_ROW_HEIGHT = 44

interface OeeComparisonVirtualTableProps {
  rows: OeeComparisonTableRow[]
  onOpenDetail: (rowKey: string) => void
  doneKeys: Set<string>
  onToggleDone: (rowKey: string, isDone: boolean) => void
  anomalyMarkers: Record<string, OeeComparisonAnomalyMarker>
  onToggleAnomaly: (rowKey: string, isAnomaly: boolean) => void
  onEditAnomaly: (rowKey: string) => void
  uniqueValues: Record<ColumnFilterKey, string[]>
  columnFilters: Record<ColumnFilterKey, Set<string>>
  onColumnFilterChange: (key: ColumnFilterKey, filter: Set<string>) => void
  matchToggleState: Record<string, MatchToggleState>
  onMatchToggle: (columnKey: string, options: string[]) => void
}

function FilterableHeaderCell({
  label,
  options,
  activeFilter,
  onChange,
  formatOption,
  showMatchToggle,
  matchToggleState,
  onMatchToggle,
}: {
  label: string
  options: string[]
  activeFilter: Set<string>
  onChange: (filter: Set<string>) => void
  formatOption?: (value: string) => string
  showMatchToggle?: boolean
  matchToggleState?: MatchToggleState
  onMatchToggle?: () => void
}) {
  const isActive = activeFilter.size > 0
  const allSelected = activeFilter.size === options.length && options.length > 0

  function toggleOption(value: string) {
    const next = new Set(activeFilter)
    if (next.has(value)) next.delete(value)
    else next.add(value)
    onChange(next)
  }

  function toggleAll() {
    if (allSelected) {
      onChange(new Set())
    } else {
      onChange(new Set(options))
    }
  }

  function clearFilter() {
    onChange(new Set())
  }

  return (
    <div className="border-r px-2 py-1.5 last:border-r-0">
      <div className="flex items-center justify-between gap-1">
        <span className="truncate text-xs font-medium">{label}</span>
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className={cn(
                "shrink-0 rounded p-0.5 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                isActive ? "text-primary" : "text-muted-foreground"
              )}
              aria-label={`Filter ${label}`}
            >
              <Filter className="h-3.5 w-3.5" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-[min(92vw,260px)] p-0">
            <div className="p-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium">Filter {label}</span>
                {isActive && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 px-1.5 text-[10px]"
                    onClick={clearFilter}
                  >
                    <X className="mr-1 h-3 w-3" />
                    Clear
                  </Button>
                )}
              </div>
              <div className="mt-1.5 flex gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-6 flex-1 px-1.5 text-[10px]"
                  onClick={toggleAll}
                >
                  {allSelected ? "Unselect All" : "Select All"}
                </Button>
                {showMatchToggle && onMatchToggle && (
                  <Button
                    variant="outline"
                    size="sm"
                    className={cn(
                      "h-6 flex-1 px-1.5 text-[10px] whitespace-nowrap",
                      matchToggleState === "matched" && "border-primary text-primary",
                      matchToggleState === "mismatched" && "border-destructive text-destructive",
                    )}
                    onClick={onMatchToggle}
                  >
                    {matchToggleState === "mismatched" ? "Clear Match" : matchToggleState === "matched" ? "Select Mismatched" : "Select Matched"}
                  </Button>
                )}
              </div>
              <div className="mt-2 max-h-[240px] space-y-0.5 overflow-y-auto">
                {options.map((option) => (
                  <label
                    key={option}
                    className="flex cursor-pointer items-center gap-2 rounded-sm px-1.5 py-1 hover:bg-accent"
                  >
                    <Checkbox
                      checked={activeFilter.has(option)}
                      onCheckedChange={() => toggleOption(option)}
                      className="h-3.5 w-3.5"
                    />
                    <span className="text-xs">{formatOption ? formatOption(option) : option}</span>
                  </label>
                ))}
              </div>
              {isActive && (
                <div className="mt-2 border-t pt-2 text-[10px] text-muted-foreground">
                  {activeFilter.size} / {options.length} selected
                </div>
              )}
            </div>
          </PopoverContent>
        </Popover>
      </div>
      {isActive && (
        <div className="mt-0.5 text-[10px] text-primary">
          {activeFilter.size} selected
        </div>
      )}
    </div>
  )
}

function OeeComparisonVirtualTable({
  rows,
  onOpenDetail,
  doneKeys,
  onToggleDone,
  anomalyMarkers,
  onToggleAnomaly,
  onEditAnomaly,
  uniqueValues,
  columnFilters,
  onColumnFilterChange,
  matchToggleState,
  onMatchToggle,
}: OeeComparisonVirtualTableProps) {
  const parentRef = useRef<HTMLDivElement | null>(null)
  const widthOwnerStyle = useMemo(
    () => ({
      width: "max-content",
      minWidth: "max(100%, 2200px)",
    }),
    [],
  )
  const sharedGridStyle = useMemo(
    () => ({
      gridTemplateColumns: OEE_TABLE_GRID_TEMPLATE,
      width: "100%",
    }),
    [],
  )
  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => OEE_TABLE_ROW_HEIGHT,
    overscan: 8,
  })
  const virtualRows = rowVirtualizer.getVirtualItems()

  const formatOptionMap: Partial<Record<ColumnFilterKey, (v: string) => string>> = {
    date: formatComparisonDate,
    regu: (v) => `Regu ${v}`,
    status: (v) => getStatusLabel(v as OeeComparisonStatus),
  }

  return (
    <div ref={parentRef} className="h-[60vh] overflow-auto" style={{ contain: "strict" }}>
      <div style={widthOwnerStyle}>
        <div
          className="sticky top-0 z-10 grid border-b bg-background shadow-sm text-xs font-medium text-muted-foreground"
          style={sharedGridStyle}
        >
          {OEE_TABLE_COLUMNS.map((column) => {
            const columnKey = column.key as ColumnFilterKey
            const filterOptions = uniqueValues[columnKey] ?? []
            const activeFilter = columnFilters[columnKey] ?? new Set()
            const formatOption = formatOptionMap[columnKey]

            if (filterOptions.length > 0) {
              return (
                <FilterableHeaderCell
                  key={column.key}
                  label={column.label}
                  options={filterOptions}
                  activeFilter={activeFilter}
                  onChange={(filter) => onColumnFilterChange(columnKey, filter)}
                  formatOption={formatOption}
                  showMatchToggle={E_R_PAIR_COLUMNS.has(columnKey)}
                  matchToggleState={matchToggleState[column.key]}
                  onMatchToggle={() => onMatchToggle(column.key, filterOptions)}
                />
              )
            }

            return (
              <div key={column.key} className="border-r px-3 py-2 last:border-r-0">
                {column.label}
              </div>
            )
          })}
        </div>

        {rows.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-muted-foreground">
            Tidak ada data perbandingan untuk filter saat ini.
          </div>
        ) : (
          <div className="relative" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
            {virtualRows.map((virtualRow) => {
            const row = rows[virtualRow.index]
            const anomalyMarker = anomalyMarkers[row.key]
            return (
              <div
                key={row.key}
                role="button"
                tabIndex={0}
                onClick={() => onOpenDetail(row.key)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpenDetail(row.key) } }}
                className="absolute left-0 right-0 top-0 grid cursor-pointer border-b text-xs transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
                style={{
                  ...sharedGridStyle,
                  transform: `translateY(${virtualRow.start}px)`,
                  minHeight: `${virtualRow.size}px`,
                }}
                aria-label={`Lihat detail ${getStatusLabel(row.status)} untuk ${row.lineLabel} ${row.shiftLabel} Regu ${row.reguKey}`}
              >
                <div className="border-r px-3 py-2">{formatComparisonDate(row.dateKey)}</div>
                <div className="border-r px-3 py-2">{row.lineLabel}</div>
                <div className="border-r px-3 py-2">{row.shiftLabel}</div>
                <div className="border-r px-3 py-2">{row.reguKey}</div>
                <div className="border-r px-3 py-2 max-w-[180px] truncate">
                  {(() => {
                    const allCodes = Array.from(new Set([...row.entryItemCodes, ...row.reportItemCodes])).sort()
                    if (allCodes.length === 0) return "(NONE)"
                    if (allCodes.length === 1) return allCodes[0]
                    return (
                      <span className="inline-flex items-center gap-1">
                        <span className="truncate">{allCodes[0]}</span>
                        <span className="shrink-0 text-[10px] text-muted-foreground">+{allCodes.length - 1}</span>
                      </span>
                    )
                  })()}
                </div>
                <div className="border-r px-3 py-2">{row.entryItemDescription}</div>
                <div className="border-r px-3 py-2 text-right">{formatOutputNumber(row.entryCalendarTime)} / {formatOutputNumber(row.reportCalendarTime)}</div>
                <div className="border-r px-3 py-2 text-right">{formatOutputNumber(row.entryNoOrder)} / {formatOutputNumber(row.reportNoOrder)}</div>
                <div className="border-r px-3 py-2 text-right">{formatOutputNumber(row.entryBreakTime)} / {formatOutputNumber(row.reportBreakTime)}</div>
                <div className="border-r px-3 py-2 text-right">{formatOutputNumber(row.entryMaintenance)} / {formatOutputNumber(row.reportMaintenance)}</div>
                <div className="border-r px-3 py-2 text-right">{formatOutputNumber(row.entryTrial)} / {formatOutputNumber(row.reportTrial)}</div>
                <div className="border-r px-3 py-2 text-right">{formatOutputNumber(row.entryScheduleLoss)} / {formatOutputNumber(row.reportScheduleLoss)}</div>
                <div className="border-r px-3 py-2 text-right">{formatOutputNumber(row.entryPlannedDt)} / {formatOutputNumber(row.reportPlannedDt)}</div>
                <div className="border-r px-3 py-2 text-right">{formatOutputNumber(row.entryUnplannedDt)} / {formatOutputNumber(row.reportUnplannedDt)}</div>
                <div className="border-r px-3 py-2 text-right">{formatOutputNumber(row.entryStandardOutput)} / {formatOutputNumber(row.reportStandardOutput)}</div>
                <div className="border-r px-3 py-2 text-right">{formatOutputNumber(row.entryGoodOutputKg)} / {formatOutputNumber(row.reportGoodOutputKg)}</div>
                <div className="border-r px-3 py-2 text-right">{formatOutputNumber(row.entryActualOutput)} / {formatOutputNumber(row.reportActualOutput)}</div>
                <div className="border-r px-3 py-2 text-right">{row.entryItemDistinctCount} / {row.reportItemDistinctCount}</div>
                <div className="flex items-center border-r px-3 py-2">
                  <Badge variant={getStatusBadgeVariant(row.status)} className="text-[10px] sm:text-xs">
                    {getStatusLabel(row.status)}
                  </Badge>
                </div>
                <div className="flex items-center justify-center border-r px-3 py-2">
                  <Checkbox
                    checked={doneKeys.has(row.key)}
                    onCheckedChange={(checked) => onToggleDone(row.key, !!checked)}
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => e.stopPropagation()}
                    aria-label={`Tandai done untuk ${row.lineLabel} ${row.shiftLabel}`}
                  />
                </div>
                <div className="flex items-center gap-2 border-r px-3 py-2">
                  <Checkbox
                    checked={Boolean(anomalyMarker?.isAnomaly)}
                    onCheckedChange={(checked) => onToggleAnomaly(row.key, !!checked)}
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => e.stopPropagation()}
                    aria-label={`Tandai anomali untuk ${row.lineLabel} ${row.shiftLabel}`}
                  />
                  {anomalyMarker?.isAnomaly ? (
                    <button
                      type="button"
                      className="flex min-w-0 flex-1 items-center gap-1.5 rounded-sm px-1.5 py-1 text-left text-[11px] text-amber-700 transition-colors hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      onClick={(e) => {
                        e.stopPropagation()
                        onEditAnomaly(row.key)
                      }}
                      onKeyDown={(e) => e.stopPropagation()}
                      title={anomalyMarker.note}
                      aria-label={`Edit catatan anomali untuk ${row.lineLabel} ${row.shiftLabel}`}
                    >
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{formatAnomalyNotePreview(anomalyMarker.note)}</span>
                      <SquarePen className="h-3 w-3 shrink-0 text-muted-foreground" />
                    </button>
                  ) : (
                    <span className="text-[11px] text-muted-foreground">-</span>
                  )}
                </div>
                <div className="px-3 py-2 text-muted-foreground">{row.notes.length > 0 ? row.notes.join(", ") : "-"}</div>
              </div>
            )
          })}
          </div>
        )}
      </div>
    </div>
  )
}

export function OeeProcessingTab({ projectId, reportMonthKey, activeLineNumbers }: OeeProcessingTabProps) {
  const [entryData, setEntryData] = useState<OeeEntrySavedDocument | null>(null)
  const [entrySnapshotKey, setEntrySnapshotKey] = useState("")
  const [reportData, setReportData] = useState<OeeReportSavedDocument | null>(null)
  const [reportSnapshotKey, setReportSnapshotKey] = useState("")
  const [capacityData, setCapacityData] = useState<OeeCapacitySavedDocument | null>(null)
  const [capacitySnapshotKey, setCapacitySnapshotKey] = useState("")
  const [masterCapacityData, setMasterCapacityData] = useState<OeeMasterCapacitySavedDocument | null>(null)
  const [masterCapacitySnapshotKey, setMasterCapacitySnapshotKey] = useState("")
  const [lhpItemsDoc, setLhpItemsDoc] = useState<ProductionItemsDocument | null>(null)
  const [lhpItemsSnapshotKey, setLhpItemsSnapshotKey] = useState("")

  const [columnFilters, setColumnFilters] = useState<Record<ColumnFilterKey, Set<string>>>(createEmptyColumnFilters)
  const [matchToggleState, setMatchToggleState] = useState<Record<string, MatchToggleState>>({})
  const [doneKeys, setDoneKeys] = useState<Set<string>>(new Set())
  const [anomalyMarkers, setAnomalyMarkers] = useState<Record<string, OeeComparisonAnomalyMarker>>({})
  const [hideMatchedRows, setHideMatchedRows] = useState(false)
  const [hideZeroRows, setHideZeroRows] = useState(false)
  const [showAnomalyOnly, setShowAnomalyOnly] = useState(false)
  const [mismatchMetricFilter, setMismatchMetricFilter] = useState<Set<string>>(new Set())
  const [selisihItemPopoverOpen, setSelisihItemPopoverOpen] = useState(false)
  const [isExportingCsv, setIsExportingCsv] = useState(false)
  const [isExportingExcel, setIsExportingExcel] = useState(false)
  const [isSavingAnomaly, setIsSavingAnomaly] = useState(false)
  const [summaryPage, setSummaryPage] = useState(0)
  const [adjSheetOpen, setAdjSheetOpen] = useState(false)
  const [adjShiftCount, setAdjShiftCount] = useState(1)
  const [selectedItem, setSelectedItem] = useState("all")
  const [selectedParam, setSelectedParam] = useState<"availabilityRate" | "performanceRate" | "qualityRate">("performanceRate")
  const [showCompletePlan, setShowCompletePlan] = useState(false)
  const [completePlanShiftCount, setCompletePlanShiftCount] = useState(1)
  const [completePlanSelectedItem, setCompletePlanSelectedItem] = useState("all")
  const [selectedDetailRowKey, setSelectedDetailRowKey] = useState<string | null>(null)
  const [detailNavigation, setDetailNavigation] = useState<{
    allRowsForLine: OeeComparisonTableRow[]
    currentIndex: number
  } | null>(null)
  const [isSavingThresholds, setIsSavingThresholds] = useState(false)
  const [thresholdUpdatedAt, setThresholdUpdatedAt] = useState<Date | null>(null)
  const [savedThresholds, setSavedThresholds] = useState<OeeComparisonThresholds>(DEFAULT_OEE_COMPARISON_THRESHOLDS)
  const [appliedThresholds, setAppliedThresholds] = useState<OeeComparisonThresholds>(DEFAULT_OEE_COMPARISON_THRESHOLDS)
  const [savedCalendarTimeRuleEnabled, setSavedCalendarTimeRuleEnabled] = useState(false)
  const [appliedCalendarTimeRuleEnabled, setAppliedCalendarTimeRuleEnabled] = useState(false)
  const [calendarTimeRuleEnabled, setCalendarTimeRuleEnabled] = useState(false)
  const [thresholdInputs, setThresholdInputs] = useState<Record<keyof OeeComparisonThresholds, string>>(
    thresholdsToInputs(DEFAULT_OEE_COMPARISON_THRESHOLDS)
  )
  const [editingAnomalyRowKey, setEditingAnomalyRowKey] = useState<string | null>(null)
  const [anomalyNoteInput, setAnomalyNoteInput] = useState("")

  const activeMonthSnapshotKey = reportMonthKey ? `${projectId}:${reportMonthKey}` : ""

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeOeeEntryByMonth(projectId, reportMonthKey, (monthlyData) => {
      setEntryData(monthlyData)
      setEntrySnapshotKey(snapshotKey)
    })

    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeOeeCapacityByMonth(projectId, reportMonthKey, (monthlyData) => {
      setCapacityData(monthlyData)
      setCapacitySnapshotKey(snapshotKey)
    })

    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeOeeMasterCapacityByMonth(projectId, reportMonthKey, (monthlyData) => {
      setMasterCapacityData(monthlyData)
      setMasterCapacitySnapshotKey(snapshotKey)
    })

    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeLhpInputFgItemsByMonth(projectId, reportMonthKey, (monthlyData) => {
      setLhpItemsDoc(monthlyData)
      setLhpItemsSnapshotKey(snapshotKey)
    })

    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    const unsub = subscribeOeeComparisonThresholdConfig(
      projectId,
      (config) => {
        setSavedThresholds(config.thresholds)
        setAppliedThresholds(config.thresholds)
        setSavedCalendarTimeRuleEnabled(config.calendarTimeRuleEnabled)
        setAppliedCalendarTimeRuleEnabled(config.calendarTimeRuleEnabled)
        setCalendarTimeRuleEnabled(config.calendarTimeRuleEnabled)
        setThresholdInputs(thresholdsToInputs(config.thresholds))
        setThresholdUpdatedAt(config.updatedAt)
      },
      () => {
        toast.error("Gagal memuat pengaturan threshold OEE")
      }
    )

    return unsub
  }, [projectId])

  useEffect(() => {
    if (!reportMonthKey) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDoneKeys(new Set())
      return () => {}
    }
    const unsub = subscribeOeeComparisonDoneState(
      projectId,
      reportMonthKey,
      (state) => {
        const keys = new Set(
          Object.entries(state.doneKeys)
            .filter(([, isDone]) => isDone)
            .map(([key]) => key)
        )
        setDoneKeys(keys)
      },
      () => {
        toast.error("Gagal memuat status done OEE")
      }
    )

    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAnomalyMarkers({})
      return () => {}
    }

    const unsub = subscribeOeeComparisonAnomalyState(
      projectId,
      reportMonthKey,
      (state) => {
        setAnomalyMarkers(state.anomalyMarkers)
      },
      () => {
        toast.error("Gagal memuat catatan anomali OEE")
      }
    )

    return unsub
  }, [projectId, reportMonthKey])

  const effectiveThresholds = useMemo<OeeComparisonThresholds>(() => {
    const parsed: Partial<OeeComparisonThresholds> = {}
    for (const field of THRESHOLD_FIELDS) {
      const value = parseThresholdInput(thresholdInputs[field.key])
      if (value !== undefined) {
        parsed[field.key] = value
      }
    }
    return sanitizeOeeComparisonThresholds(parsed)
  }, [thresholdInputs])

  const isThresholdDirty = useMemo(
    () =>
      !isSameSettings({
        leftThresholds: effectiveThresholds,
        rightThresholds: savedThresholds,
        leftCalendarTimeRuleEnabled: calendarTimeRuleEnabled,
        rightCalendarTimeRuleEnabled: savedCalendarTimeRuleEnabled,
      }),
    [calendarTimeRuleEnabled, effectiveThresholds, savedCalendarTimeRuleEnabled, savedThresholds]
  )

  const isThresholdPendingApply = useMemo(
    () =>
      !isSameSettings({
        leftThresholds: effectiveThresholds,
        rightThresholds: appliedThresholds,
        leftCalendarTimeRuleEnabled: calendarTimeRuleEnabled,
        rightCalendarTimeRuleEnabled: appliedCalendarTimeRuleEnabled,
      }),
    [appliedCalendarTimeRuleEnabled, appliedThresholds, calendarTimeRuleEnabled, effectiveThresholds]
  )

  const isUsingDefaultThreshold = useMemo(
    () =>
      isSameSettings({
        leftThresholds: appliedThresholds,
        rightThresholds: DEFAULT_OEE_COMPARISON_THRESHOLDS,
        leftCalendarTimeRuleEnabled: appliedCalendarTimeRuleEnabled,
        rightCalendarTimeRuleEnabled: false,
      }),
    [appliedCalendarTimeRuleEnabled, appliedThresholds]
  )

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeOeeReportByMonth(projectId, reportMonthKey, (monthlyData) => {
      setReportData(monthlyData)
      setReportSnapshotKey(snapshotKey)
    })

    return unsub
  }, [projectId, reportMonthKey])

  const scopedEntryData = entrySnapshotKey === activeMonthSnapshotKey ? entryData : null
  const scopedReportData = reportSnapshotKey === activeMonthSnapshotKey ? reportData : null
  const scopedCapacityData = capacitySnapshotKey === activeMonthSnapshotKey ? capacityData : null
  const scopedMasterCapacityData =
    masterCapacitySnapshotKey === activeMonthSnapshotKey ? masterCapacityData : null
  const scopedLhpItemsDoc = lhpItemsSnapshotKey === activeMonthSnapshotKey ? lhpItemsDoc : null

  const entryLoading = Boolean(activeMonthSnapshotKey) && entrySnapshotKey !== activeMonthSnapshotKey
  const reportLoading = Boolean(activeMonthSnapshotKey) && reportSnapshotKey !== activeMonthSnapshotKey
  const capacityLoading = Boolean(activeMonthSnapshotKey) && capacitySnapshotKey !== activeMonthSnapshotKey
  const masterCapacityLoading =
    Boolean(activeMonthSnapshotKey) && masterCapacitySnapshotKey !== activeMonthSnapshotKey
  const lhpItemsLoading = Boolean(activeMonthSnapshotKey) && lhpItemsSnapshotKey !== activeMonthSnapshotKey
  const isLoading = entryLoading || reportLoading

  const capacityComparisonRows = useMemo<OeeCapacityComparisonRow[]>(() => {
    if (!scopedCapacityData?.aoa || !scopedMasterCapacityData?.aoa || !scopedLhpItemsDoc) return []
    if (capacityLoading || masterCapacityLoading || lhpItemsLoading) return []

    return buildOeeCapacityComparison({
      capacityAoa: scopedCapacityData.aoa as CellValue[][],
      masterCapacityAoa: scopedMasterCapacityData.aoa as CellValue[][],
      lhpItems: scopedLhpItemsDoc.items,
    }).rows
  }, [
    capacityLoading,
    lhpItemsLoading,
    masterCapacityLoading,
    scopedCapacityData,
    scopedLhpItemsDoc,
    scopedMasterCapacityData,
  ])

  const comparisonBaseResult = useMemo(() => {
    if (!scopedEntryData?.aoa || !scopedReportData?.aoa) return null
    return buildOeeComparisonBase({
      entryAoa: scopedEntryData.aoa as CellValue[][],
      reportAoa: scopedReportData.aoa as CellValue[][],
      activeLineNumbers,
    })
  }, [activeLineNumbers, scopedEntryData, scopedReportData])

  const comparisonResult = useMemo(() => {
    if (!comparisonBaseResult) return null
    return applyOeeComparisonThresholds(comparisonBaseResult, appliedThresholds, {
      calendarTimeRuleEnabled: appliedCalendarTimeRuleEnabled,
    })
  }, [appliedCalendarTimeRuleEnabled, appliedThresholds, comparisonBaseResult])

  const comparisonRows = useMemo<OeeComparisonTableRow[]>(() => comparisonResult?.rows ?? [], [comparisonResult?.rows])

  const selisihLineItemPairs = useMemo(() => {
    const pairs = new Set<string>()
    for (const row of comparisonRows) {
      if (row.status === "mismatch") {
        const item = row.entryItemDescription !== "-" ? row.entryItemDescription : "(none)"
        pairs.add(`${row.lineLabel} - ${item}`)
      }
    }
    return Array.from(pairs).sort()
  }, [comparisonRows])

  const uniqueValues = useMemo<Record<ColumnFilterKey, string[]>>(() => {
    const sets: Record<ColumnFilterKey, Set<string>> = {} as Record<ColumnFilterKey, Set<string>>
    for (const key of ALL_COLUMN_FILTER_KEYS) {
      sets[key] = new Set()
    }
    sets.done.add("✓")
    sets.done.add("✗")
    sets.anomaly.add("✓")
    sets.anomaly.add("✗")
    sets.status.add("ok")
    sets.status.add("mismatch")
    sets.status.add("missing-entry")
    sets.status.add("missing-report")
    for (const row of comparisonRows) {
      sets.date.add(row.dateKey)
      sets.line.add(row.lineLabel)
      sets.shift.add(row.shiftLabel)
      sets.regu.add(row.reguKey)
      const allCodes = Array.from(new Set([...row.entryItemCodes, ...row.reportItemCodes]))
      for (const code of allCodes) sets.item.add(code)
      if (row.entryItemDescription && row.entryItemDescription !== "-") {
        sets["item-desc"].add(row.entryItemDescription)
      }
      sets.calendar.add(`${formatOutputNumber(row.entryCalendarTime)} / ${formatOutputNumber(row.reportCalendarTime)}`)
      sets["no-order"].add(`${formatOutputNumber(row.entryNoOrder)} / ${formatOutputNumber(row.reportNoOrder)}`)
      sets["break-time"].add(`${formatOutputNumber(row.entryBreakTime)} / ${formatOutputNumber(row.reportBreakTime)}`)
      sets.maintenance.add(`${formatOutputNumber(row.entryMaintenance)} / ${formatOutputNumber(row.reportMaintenance)}`)
      sets.trial.add(`${formatOutputNumber(row.entryTrial)} / ${formatOutputNumber(row.reportTrial)}`)
      sets["schedule-loss"].add(`${formatOutputNumber(row.entryScheduleLoss)} / ${formatOutputNumber(row.reportScheduleLoss)}`)
      sets["planned-dt"].add(`${formatOutputNumber(row.entryPlannedDt)} / ${formatOutputNumber(row.reportPlannedDt)}`)
      sets["unplanned-dt"].add(`${formatOutputNumber(row.entryUnplannedDt)} / ${formatOutputNumber(row.reportUnplannedDt)}`)
      sets["std-output"].add(`${formatOutputNumber(row.entryStandardOutput)} / ${formatOutputNumber(row.reportStandardOutput)}`)
      sets["good-kg"].add(`${formatOutputNumber(row.entryGoodOutputKg)} / ${formatOutputNumber(row.reportGoodOutputKg)}`)
      sets.actual.add(`${formatOutputNumber(row.entryActualOutput)} / ${formatOutputNumber(row.reportActualOutput)}`)
      sets["item-distinct"].add(`${row.entryItemDistinctCount} / ${row.reportItemDistinctCount}`)
      sets.anomaly.add(anomalyMarkers[row.key]?.isAnomaly ? "✓" : "✗")
      if (row.notes.length > 0) {
        for (const note of row.notes) sets.notes.add(note)
      } else {
        sets.notes.add("-")
      }
    }
    const result = {} as Record<ColumnFilterKey, string[]>
    for (const key of ALL_COLUMN_FILTER_KEYS) {
      result[key] = Array.from(sets[key]).sort()
    }
    return result
  }, [anomalyMarkers, comparisonRows])

  const filteredComparisonRows = useMemo(
    () => {
      let rows = filterOeeComparisonRows(comparisonRows, {
        status: "all",
        hideMatched: hideMatchedRows,
        hideZero: hideZeroRows,
      })

      if (showAnomalyOnly) {
        rows = rows.filter((row) => Boolean(anomalyMarkers[row.key]?.isAnomaly))
      }

      for (const key of ALL_COLUMN_FILTER_KEYS) {
        const filter = columnFilters[key]
        if (filter.size === 0) continue
        if (key === "item") {
          rows = rows.filter((row) => {
            const allCodes = new Set([...row.entryItemCodes, ...row.reportItemCodes])
            return Array.from(filter).some((f) => allCodes.has(f))
          })
        } else {
          rows = rows.filter((row) => filter.has(getRowCellValue(row, key, doneKeys, anomalyMarkers)))
        }
      }

      if (mismatchMetricFilter.size > 0) {
        return rows.filter((row) =>
          Array.from(mismatchMetricFilter).some((metricKey) => {
            const gapKey = `gap${metricKey.charAt(0).toUpperCase()}${metricKey.slice(1)}` as keyof OeeComparisonTableRow
            const gap = row[gapKey] as number | null | undefined
            const thresholdKey = metricKey as keyof OeeComparisonThresholds
            const threshold = appliedThresholds[thresholdKey] ?? 0
            return gap != null && Math.abs(gap) > threshold
          })
        )
      }

      return rows
    },
    [comparisonRows, hideMatchedRows, hideZeroRows, showAnomalyOnly, anomalyMarkers, mismatchMetricFilter, appliedThresholds, columnFilters, doneKeys],
  )

  // Summary pages: page 0 = all lines, page 1+ = per line
  const summaryPages = useMemo(() => {
    const lineGroups = new Map<number, OeeComparisonTableRow[]>()
    filteredComparisonRows.forEach((row) => {
      const ln = row.lineNumber
      if (!lineGroups.has(ln)) lineGroups.set(ln, [])
      lineGroups.get(ln)!.push(row)
    })

    const pages: { label: string; rowCount: number; rows: OeeComparisonTableRow[] }[] = [
      {
        label: `Semua Line (${lineGroups.size} lines, ${filteredComparisonRows.length} rows)`,
        rowCount: filteredComparisonRows.length,
        rows: filteredComparisonRows,
      },
    ]

    Array.from(lineGroups.entries())
      .sort(([a], [b]) => a - b)
      .forEach(([lineNum, rows]) => {
        const lineLabel = `LINE${String(lineNum).padStart(2, "0")}`
        pages.push({
          label: `${lineLabel} (${rows.length} rows)`,
          rowCount: rows.length,
          rows,
        })
      })

    return pages
  }, [filteredComparisonRows])

  const summaryPageCount = summaryPages.length
  const safeSummaryPage = Math.min(summaryPage, Math.max(summaryPageCount - 1, 0))

  const summaryTotals = useMemo(() => {
    const page = summaryPages[safeSummaryPage]
    if (!page) return []

    const totals: Array<{ key: string; label: string; entryTotal: number | null; reportTotal: number | null; gap: number | null; isPercent: boolean }> = SUMMARY_TOTAL_METRICS.map((m) => {
      let entryTotal = 0
      let reportTotal = 0
      page.rows.forEach((row) => {
        const e = row[m.entryKey as keyof OeeComparisonTableRow] as number | null | undefined
        const r = row[m.reportKey as keyof OeeComparisonTableRow] as number | null | undefined
        if (e != null) entryTotal += e
        if (r != null) reportTotal += r
      })
      return {
        key: m.key,
        label: m.label,
        entryTotal,
        reportTotal,
        gap: entryTotal - reportTotal,
        isPercent: false,
      }
    })

    // Calculate Performance Rate
    const stdEntry = totals.find((m) => m.key === "standardOutput")?.entryTotal ?? 0
    const stdReport = totals.find((m) => m.key === "standardOutput")?.reportTotal ?? 0
    const actualEntry = totals.find((m) => m.key === "actualOutput")?.entryTotal ?? 0
    const actualReport = totals.find((m) => m.key === "actualOutput")?.reportTotal ?? 0
    const goodEntry = totals.find((m) => m.key === "goodOutputKg")?.entryTotal ?? 0
    const goodReport = totals.find((m) => m.key === "goodOutputKg")?.reportTotal ?? 0
    const calEntry = totals.find((m) => m.key === "calendarTime")?.entryTotal ?? 0
    const calReport = totals.find((m) => m.key === "calendarTime")?.reportTotal ?? 0
    const schedLossEntry = totals.find((m) => m.key === "scheduleLoss")?.entryTotal ?? 0
    const schedLossReport = totals.find((m) => m.key === "scheduleLoss")?.reportTotal ?? 0
    const plannedDtEntry = totals.find((m) => m.key === "plannedDt")?.entryTotal ?? 0
    const plannedDtReport = totals.find((m) => m.key === "plannedDt")?.reportTotal ?? 0
    const unplannedDtEntry = totals.find((m) => m.key === "unplannedDt")?.entryTotal ?? 0
    const unplannedDtReport = totals.find((m) => m.key === "unplannedDt")?.reportTotal ?? 0

    // Availability Rate: Available Time / MPT * 100
    const mptEntry = calEntry - schedLossEntry
    const mptReport = calReport - schedLossReport
    const availTimeEntry = mptEntry - plannedDtEntry - unplannedDtEntry
    const availTimeReport = mptReport - plannedDtReport - unplannedDtReport
    const arEntry = mptEntry !== 0 ? (availTimeEntry / mptEntry) * 100 : null
    const arReport = mptReport !== 0 ? (availTimeReport / mptReport) * 100 : null
    const arGap = (arEntry !== null && arReport !== null) ? arEntry - arReport : null

    totals.push({
      key: "availabilityRate",
      label: "Availability Rate",
      entryTotal: arEntry,
      reportTotal: arReport,
      gap: arGap,
      isPercent: true,
    })

    // Performance Rate
    const prEntry = stdEntry !== 0 ? (actualEntry / stdEntry) * 100 : null
    const prReport = stdReport !== 0 ? (actualReport / stdReport) * 100 : null
    const prGap = (prEntry !== null && prReport !== null) ? prEntry - prReport : null

    totals.push({
      key: "performanceRate",
      label: "Performance Rate",
      entryTotal: prEntry,
      reportTotal: prReport,
      gap: prGap,
      isPercent: true,
    })

    // Quality Rate: Good Output / Actual Output * 100
    const qrEntry = actualEntry !== 0 ? (goodEntry / actualEntry) * 100 : null
    const qrReport = actualReport !== 0 ? (goodReport / actualReport) * 100 : null
    const qrGap = (qrEntry !== null && qrReport !== null) ? qrEntry - qrReport : null

    totals.push({
      key: "qualityRate",
      label: "Quality Rate",
      entryTotal: qrEntry,
      reportTotal: qrReport,
      gap: qrGap,
      isPercent: true,
    })

    // OEE: AR * PR * QR / 10000
    const oeeEntry = (arEntry !== null && prEntry !== null && qrEntry !== null)
      ? (arEntry / 100) * (prEntry / 100) * (qrEntry / 100) * 100
      : null
    const oeeReport = (arReport !== null && prReport !== null && qrReport !== null)
      ? (arReport / 100) * (prReport / 100) * (qrReport / 100) * 100
      : null
    const oeeGap = (oeeEntry !== null && oeeReport !== null) ? oeeEntry - oeeReport : null

    totals.push({
      key: "oee",
      label: "OEE",
      entryTotal: oeeEntry,
      reportTotal: oeeReport,
      gap: oeeGap,
      isPercent: true,
    })

    return totals
  }, [summaryPages, safeSummaryPage])

  const selectedDetailRow = useMemo(
    () =>
      selectedDetailRowKey && comparisonBaseResult
        ? buildOeeComparisonDetailRow(comparisonBaseResult, selectedDetailRowKey, appliedThresholds, {
            calendarTimeRuleEnabled: appliedCalendarTimeRuleEnabled,
          })
        : null,
    [appliedCalendarTimeRuleEnabled, appliedThresholds, comparisonBaseResult, selectedDetailRowKey]
  )

  const editingAnomalyRow = useMemo(
    () => comparisonRows.find((row) => row.key === editingAnomalyRowKey) ?? null,
    [comparisonRows, editingAnomalyRowKey]
  )

  // Adjustment Distribution Sheet helpers (component-level useMemo to avoid setState during render)
  const hasValidItemCode = (codes: string[] | undefined) =>
    codes?.some((code) => code !== "(NONE)" && code !== "0" && code !== "") ?? false

  const adjUniqueItems = useMemo(() => {
    const page = summaryPages[safeSummaryPage]
    if (!page) return []
    const activeRows = page.rows.filter((row: OeeComparisonTableRow) => {
      if (!hasValidItemCode(row.entryItemCodes) && !hasValidItemCode(row.reportItemCodes)) return false
      if ((row.entryActualOutput ?? 0) <= 0 && (row.reportActualOutput ?? 0) <= 0) return false
      if ((row.entryGoodOutputKg ?? 0) <= 0 && (row.reportGoodOutputKg ?? 0) <= 0) return false
      return true
    })
    const items = new Set<string>()
    activeRows.forEach((row) => {
      const item = row.entryItemDescription || row.reportItemDescription
      if (item && item !== "—") items.add(item)
    })
    return Array.from(items).sort()
  }, [summaryPages, safeSummaryPage])

  const adjItemFilteredRows = useMemo(() => {
    const page = summaryPages[safeSummaryPage]
    if (!page) return []
    const activeRows = page.rows.filter((row: OeeComparisonTableRow) => {
      if (!hasValidItemCode(row.entryItemCodes) && !hasValidItemCode(row.reportItemCodes)) return false
      if ((row.entryActualOutput ?? 0) <= 0 && (row.reportActualOutput ?? 0) <= 0) return false
      if ((row.entryGoodOutputKg ?? 0) <= 0 && (row.reportGoodOutputKg ?? 0) <= 0) return false
      return true
    })
    if (selectedItem === "all") return activeRows
    return activeRows.filter(
      (row) =>
        row.entryItemDescription === selectedItem ||
        row.reportItemDescription === selectedItem,
    )
  }, [summaryPages, safeSummaryPage, selectedItem])

  // Compute adjustment info for any adjustable parameter (AR, PR, QR)
  function computeAdjustmentInfo(param: "availabilityRate" | "performanceRate" | "qualityRate") {
    const page = summaryPages[safeSummaryPage]
    if (!page) return { entryValue: null, reportValue: null, targetNeeded: null, adjRequired: null, unitLabel: "", label: "" }

    const calEntry = page.rows.reduce((sum, r) => sum + (r.entryCalendarTime ?? 0), 0)
    const calReport = page.rows.reduce((sum, r) => sum + (r.reportCalendarTime ?? 0), 0)
    const schedLossEntry = page.rows.reduce((sum, r) => sum + (r.entryScheduleLoss ?? 0), 0)
    const schedLossReport = page.rows.reduce((sum, r) => sum + (r.reportScheduleLoss ?? 0), 0)
    const plannedDtEntry = page.rows.reduce((sum, r) => sum + (r.entryPlannedDt ?? 0), 0)
    const plannedDtReport = page.rows.reduce((sum, r) => sum + (r.reportPlannedDt ?? 0), 0)
    const unplannedDtEntry = page.rows.reduce((sum, r) => sum + (r.entryUnplannedDt ?? 0), 0)
    const unplannedDtReport = page.rows.reduce((sum, r) => sum + (r.reportUnplannedDt ?? 0), 0)
    const stdEntry = page.rows.reduce((sum, r) => sum + (r.entryStandardOutput ?? 0), 0)
    const stdReport = page.rows.reduce((sum, r) => sum + (r.reportStandardOutput ?? 0), 0)
    const actualEntry = page.rows.reduce((sum, r) => sum + (r.entryActualOutput ?? 0), 0)
    const actualReport = page.rows.reduce((sum, r) => sum + (r.reportActualOutput ?? 0), 0)
    const goodEntry = page.rows.reduce((sum, r) => sum + (r.entryGoodOutputKg ?? 0), 0)
    const goodReport = page.rows.reduce((sum, r) => sum + (r.reportGoodOutputKg ?? 0), 0)

    const mptEntry = calEntry - schedLossEntry
    const mptReport = calReport - schedLossReport
    const availTimeEntry = mptEntry - plannedDtEntry - unplannedDtEntry
    const availTimeReport = mptReport - plannedDtReport - unplannedDtReport

    const arEntry = mptEntry !== 0 ? (availTimeEntry / mptEntry) * 100 : null
    const arReport = mptReport !== 0 ? (availTimeReport / mptReport) * 100 : null
    const prEntry = stdEntry !== 0 ? (actualEntry / stdEntry) * 100 : null
    const prReport = stdReport !== 0 ? (actualReport / stdReport) * 100 : null
    const qrEntry = actualEntry !== 0 ? (goodEntry / actualEntry) * 100 : null
    const qrReport = actualReport !== 0 ? (goodReport / actualReport) * 100 : null

    if (param === "availabilityRate") {
      const targetNeeded = arEntry !== null && mptReport !== 0 ? (arEntry / 100) * mptReport : null
      const adjRequired = targetNeeded !== null ? targetNeeded - availTimeReport : null
      return { entryValue: arEntry, reportValue: arReport, targetNeeded, adjRequired, unitLabel: "menit", label: "Availability Rate" }
    }
    if (param === "performanceRate") {
      const targetNeeded = prEntry !== null && stdReport !== 0 ? (prEntry / 100) * stdReport : null
      const adjRequired = targetNeeded !== null ? targetNeeded - actualReport : null
      return { entryValue: prEntry, reportValue: prReport, targetNeeded, adjRequired, unitLabel: "", label: "Performance Rate" }
    }
    // qualityRate
    const targetNeeded = qrEntry !== null && actualReport !== 0 ? (qrEntry / 100) * actualReport : null
    const adjRequired = targetNeeded !== null ? targetNeeded - goodReport : null
    return { entryValue: qrEntry, reportValue: qrReport, targetNeeded, adjRequired, unitLabel: "kg", label: "Quality Rate" }
  }

  // Compute complete sequential adjustment plan to match ALL metrics (AR, PR, QR, OEE)
  function computeCompleteAdjustmentPlan() {
    const page = summaryPages[safeSummaryPage]
    if (!page) return null

    const hasValidItemCode = (codes: string[] | undefined) =>
      codes?.some((code) => code !== "(NONE)" && code !== "0" && code !== "") ?? false
    const isActiveShift = (row: OeeComparisonTableRow): boolean => {
      if (!hasValidItemCode(row.entryItemCodes) && !hasValidItemCode(row.reportItemCodes)) return false
      if ((row.entryActualOutput ?? 0) <= 0 && (row.reportActualOutput ?? 0) <= 0) return false
      if ((row.entryGoodOutputKg ?? 0) <= 0 && (row.reportGoodOutputKg ?? 0) <= 0) return false
      return true
    }

    // Filter rows by active shift + item selection
    const activeRows = page.rows.filter(isActiveShift)
    const planRows = completePlanSelectedItem === "all" ? activeRows : activeRows.filter(
      (row) => row.entryItemDescription === completePlanSelectedItem || row.reportItemDescription === completePlanSelectedItem,
    )

    // Compute unique shift key (Date + Shift + Regu)
    const shiftKey = (r: OeeComparisonTableRow) => `${r.dateKey}|${r.shiftNumber}|${r.reguKey}`

    // Aggregate by unique shifts (group rows by shift, then aggregate)
    const shiftMap = new Map<string, OeeComparisonTableRow[]>()
    planRows.forEach(row => {
      const key = shiftKey(row)
      if (!shiftMap.has(key)) shiftMap.set(key, [])
      shiftMap.get(key)!.push(row)
    })

    // Compute per-shift aggregated values
    const shiftAggregates: {
      key: string
      dateKey: string
      shiftNumber: number
      reguKey: string
      item: string
      calReport: number
      schedLossReport: number
      plannedDtReport: number
      unplannedDtReport: number
      stdReport: number
      actualReport: number
      goodReport: number
    }[] = []

    shiftMap.forEach((rows, key) => {
      shiftAggregates.push({
        key,
        dateKey: rows[0].dateKey,
        shiftNumber: rows[0].shiftNumber,
        reguKey: rows[0].reguKey,
        item: rows[0].entryItemDescription || rows[0].reportItemDescription || "—",
        calReport: rows.reduce((s, r) => s + (r.reportCalendarTime ?? 0), 0),
        schedLossReport: rows.reduce((s, r) => s + (r.reportScheduleLoss ?? 0), 0),
        plannedDtReport: rows.reduce((s, r) => s + (r.reportPlannedDt ?? 0), 0),
        unplannedDtReport: rows.reduce((s, r) => s + (r.reportUnplannedDt ?? 0), 0),
        stdReport: rows.reduce((s, r) => s + (r.reportStandardOutput ?? 0), 0),
        actualReport: rows.reduce((s, r) => s + (r.reportActualOutput ?? 0), 0),
        goodReport: rows.reduce((s, r) => s + (r.reportGoodOutputKg ?? 0), 0),
      })
    })

    // Aggregate all values from filtered rows
    const calEntry = planRows.reduce((s, r) => s + (r.entryCalendarTime ?? 0), 0)
    const calReport = planRows.reduce((s, r) => s + (r.reportCalendarTime ?? 0), 0)
    const schedLossEntry = planRows.reduce((s, r) => s + (r.entryScheduleLoss ?? 0), 0)
    const schedLossReport = planRows.reduce((s, r) => s + (r.reportScheduleLoss ?? 0), 0)
    const plannedDtEntry = planRows.reduce((s, r) => s + (r.entryPlannedDt ?? 0), 0)
    const plannedDtReport = planRows.reduce((s, r) => s + (r.reportPlannedDt ?? 0), 0)
    const unplannedDtEntry = planRows.reduce((s, r) => s + (r.entryUnplannedDt ?? 0), 0)
    const unplannedDtReport = planRows.reduce((s, r) => s + (r.reportUnplannedDt ?? 0), 0)
    const stdEntry = planRows.reduce((s, r) => s + (r.entryStandardOutput ?? 0), 0)
    const stdReport = planRows.reduce((s, r) => s + (r.reportStandardOutput ?? 0), 0)
    const actualEntry = planRows.reduce((s, r) => s + (r.entryActualOutput ?? 0), 0)
    const actualReport = planRows.reduce((s, r) => s + (r.reportActualOutput ?? 0), 0)
    const goodEntry = planRows.reduce((s, r) => s + (r.entryGoodOutputKg ?? 0), 0)
    const goodReport = planRows.reduce((s, r) => s + (r.reportGoodOutputKg ?? 0), 0)

    const mptEntry = calEntry - schedLossEntry
    const mptReport = calReport - schedLossReport
    const availTimeEntry = mptEntry - plannedDtEntry - unplannedDtEntry
    const availTimeReport = mptReport - plannedDtReport - unplannedDtReport

    const arEntry = mptEntry !== 0 ? (availTimeEntry / mptEntry) * 100 : null
    const arReport = mptReport !== 0 ? (availTimeReport / mptReport) * 100 : null
    const prEntry = stdEntry !== 0 ? (actualEntry / stdEntry) * 100 : null
    const prReport = stdReport !== 0 ? (actualReport / stdReport) * 100 : null
    const qrEntry = actualEntry !== 0 ? (goodEntry / actualEntry) * 100 : null
    const qrReport = actualReport !== 0 ? (goodReport / actualReport) * 100 : null

    const oeeEntry = (arEntry !== null && prEntry !== null && qrEntry !== null) ? (arEntry / 100) * (prEntry / 100) * (qrEntry / 100) * 100 : null
    const oeeReport = (arReport !== null && prReport !== null && qrReport !== null) ? (arReport / 100) * (prReport / 100) * (qrReport / 100) * 100 : null

    // Step 1: Fix AR
    const arTargetAvailTime = arEntry !== null && mptReport !== 0 ? (arEntry / 100) * mptReport : null
    const arAdj = arTargetAvailTime !== null ? arTargetAvailTime - availTimeReport : null

    // Step 2: Fix PR
    const prTargetActual = prEntry !== null && stdReport !== 0 ? (prEntry / 100) * stdReport : null
    const prAdj = prTargetActual !== null ? prTargetActual - actualReport : null

    // Step 3: Fix QR (use NEW Actual Output from Step 2)
    const newActual = prTargetActual !== null ? prTargetActual : actualReport
    const qrTargetGood = qrEntry !== null && newActual !== 0 ? (qrEntry / 100) * newActual : null
    const qrAdj = qrTargetGood !== null ? qrTargetGood - goodReport : null

    // New OEE after adjustment
    const newAR = arEntry
    const newPR = prEntry
    const newQR = qrEntry
    const newOEE = (newAR !== null && newPR !== null && newQR !== null) ? (newAR / 100) * (newPR / 100) * (newQR / 100) * 100 : null

    // Downtime breakdown (proportional to current Planned DT / Unplanned DT)
    const totalDtReport = plannedDtReport + unplannedDtReport
    const plannedDtRatio = totalDtReport > 0 ? plannedDtReport / totalDtReport : 0.5
    const unplannedDtRatio = 1 - plannedDtRatio
    const plannedDtAdj = arAdj !== null ? arAdj * plannedDtRatio : null
    const unplannedDtAdj = arAdj !== null ? arAdj * unplannedDtRatio : null

    // Unique shifts count and sorted list
    const uniqueShiftKeys = Array.from(shiftMap.keys())
    const availableShifts = uniqueShiftKeys.length

    // Distribution per unique shift (equal distribution)
    const shiftCount = Math.min(Math.max(completePlanShiftCount, 1), Math.max(availableShifts, 1))
    const perShiftBase = {
      downtime: shiftCount > 0 && arAdj !== null ? arAdj / shiftCount : 0,
      plannedDt: shiftCount > 0 && plannedDtAdj !== null ? plannedDtAdj / shiftCount : 0,
      unplannedDt: shiftCount > 0 && unplannedDtAdj !== null ? unplannedDtAdj / shiftCount : 0,
      actual: shiftCount > 0 && prAdj !== null ? prAdj / shiftCount : 0,
      good: shiftCount > 0 && qrAdj !== null ? qrAdj / shiftCount : 0,
    }

    // Last shift gets rounding compensation
    const lastShift = {
      downtime: arAdj !== null ? arAdj - perShiftBase.downtime * (shiftCount - 1) : 0,
      plannedDt: plannedDtAdj !== null ? plannedDtAdj - perShiftBase.plannedDt * (shiftCount - 1) : 0,
      unplannedDt: unplannedDtAdj !== null ? unplannedDtAdj - perShiftBase.unplannedDt * (shiftCount - 1) : 0,
      actual: prAdj !== null ? prAdj - perShiftBase.actual * (shiftCount - 1) : 0,
      good: qrAdj !== null ? qrAdj - perShiftBase.good * (shiftCount - 1) : 0,
    }

    // Preview rows: one per unique shift (first N shifts)
    const previewShifts = shiftAggregates.slice(0, shiftCount).map((shift, i) => {
      const isLast = i === shiftCount - 1
      return {
        ...shift,
        downtimeAdj: isLast ? lastShift.downtime : perShiftBase.downtime,
        plannedDtAdj: isLast ? lastShift.plannedDt : perShiftBase.plannedDt,
        unplannedDtAdj: isLast ? lastShift.unplannedDt : perShiftBase.unplannedDt,
        actualAdj: isLast ? lastShift.actual : perShiftBase.actual,
        goodAdj: isLast ? lastShift.good : perShiftBase.good,
      }
    })

    // Unique items for dropdown
    const uniqueItemsSet = new Set<string>()
    activeRows.forEach(row => {
      const item = row.entryItemDescription || row.reportItemDescription
      if (item && item !== "—") uniqueItemsSet.add(item)
    })
    const uniqueItems = Array.from(uniqueItemsSet).sort()

    // "Before" values from planRows (consistent with adjustment calculation)
    const beforeValues = {
      availTime: availTimeReport,
      actualOutput: actualReport,
      goodOutput: goodReport,
    }

    return {
      ar: { entry: arEntry, report: arReport, target: arTargetAvailTime, adjustment: arAdj, unit: "menit" },
      pr: { entry: prEntry, report: prReport, target: prTargetActual, adjustment: prAdj, unit: "" },
      qr: { entry: qrEntry, report: qrReport, target: qrTargetGood, adjustment: qrAdj, unit: "kg" },
      oee: { entry: oeeEntry, report: oeeReport, newOEE: newOEE },
      downtimeBreakdown: { plannedDt: plannedDtAdj, unplannedDt: unplannedDtAdj, unit: "menit" },
      beforeValues,
      shiftCount,
      availableShifts,
      uniqueItems,
      previewShifts,
    }
  }

  function handleOpenDetail(rowKey: string) {
    setSelectedDetailRowKey(rowKey)
    const clickedRow = comparisonRows.find((r) => r.key === rowKey)
    if (clickedRow) {
      const sameLineRows = comparisonRows
        .filter((r) => r.lineNumber === clickedRow.lineNumber)
        .sort((a, b) => {
          if (a.dateKey !== b.dateKey) return a.dateKey.localeCompare(b.dateKey)
          return a.shiftNumber - b.shiftNumber
        })
      const idx = sameLineRows.findIndex((r) => r.key === rowKey)
      setDetailNavigation({ allRowsForLine: sameLineRows, currentIndex: idx })
    }
  }

  function handleDetailOpenChange(open: boolean) {
    if (!open) {
      setSelectedDetailRowKey(null)
      setDetailNavigation(null)
    }
  }

  function handleNavigateDetail(direction: "prev" | "next") {
    if (!detailNavigation) return
    const newIndex = detailNavigation.currentIndex + (direction === "prev" ? -1 : 1)
    if (newIndex < 0 || newIndex >= detailNavigation.allRowsForLine.length) return
    const newRow = detailNavigation.allRowsForLine[newIndex]
    setSelectedDetailRowKey(newRow.key)
    setDetailNavigation((prev) => prev ? { ...prev, currentIndex: newIndex } : null)
  }

  function handleToggleDoneAndClose(rowKey: string) {
    const isDone = doneKeys.has(rowKey)
    setDoneKeys((prev) => {
      const next = new Set(prev)
      if (!isDone) next.add(rowKey)
      else next.delete(rowKey)
      return next
    })
    toggleOeeComparisonDoneKey(projectId, reportMonthKey, rowKey, !isDone).then((result) => {
      if (result.error) {
        setDoneKeys((prev) => {
          const next = new Set(prev)
          if (isDone) next.add(rowKey)
          else next.delete(rowKey)
          return next
        })
        toast.error(result.error)
      } else {
        toast.success(isDone ? "Status done dihapus" : "Row ditandai done")
      }
    })
    setSelectedDetailRowKey(null)
    setDetailNavigation(null)
  }

  function toggleMismatchMetric(key: string) {
    setMismatchMetricFilter((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function selectAllMismatchMetrics() {
    setMismatchMetricFilter(new Set(MISMATCH_METRIC_OPTIONS.map((m) => m.key)))
  }

  function clearAllMismatchMetrics() {
    setMismatchMetricFilter(new Set())
  }

  async function handleToggleDone(rowKey: string, isDone: boolean) {
    setDoneKeys((prev) => {
      const next = new Set(prev)
      if (isDone) next.add(rowKey)
      else next.delete(rowKey)
      return next
    })

    const result = await toggleOeeComparisonDoneKey(projectId, reportMonthKey, rowKey, isDone)
    if (result.error) {
      toast.error(result.error)
      setDoneKeys((prev) => {
        const next = new Set(prev)
        if (!isDone) next.add(rowKey)
        else next.delete(rowKey)
        return next
      })
    }
  }

  async function handleResetDone() {
    const result = await resetOeeComparisonDoneState(projectId, reportMonthKey)
    if (result.error) {
      toast.error(result.error)
      return
    }
    setDoneKeys(new Set())
    toast.success("Status done berhasil direset")
  }

  async function handleResetAnomaly() {
    const result = await resetOeeComparisonAnomalyState(projectId, reportMonthKey)
    if (result.error) {
      toast.error(result.error)
      return
    }
    setAnomalyMarkers({})
    toast.success("Catatan anomali berhasil direset")
  }

  function openAnomalyDialog(rowKey: string) {
    setEditingAnomalyRowKey(rowKey)
    setAnomalyNoteInput(anomalyMarkers[rowKey]?.note ?? "")
  }

  function handleAnomalyDialogChange(open: boolean) {
    if (!open) {
      setEditingAnomalyRowKey(null)
      setAnomalyNoteInput("")
      return
    }

    if (editingAnomalyRowKey) {
      setAnomalyNoteInput(anomalyMarkers[editingAnomalyRowKey]?.note ?? "")
    }
  }

  async function handleToggleAnomaly(rowKey: string, isAnomaly: boolean) {
    if (!reportMonthKey) return

    if (isAnomaly) {
      openAnomalyDialog(rowKey)
      return
    }

    const previousMarker = anomalyMarkers[rowKey]
    if (!previousMarker?.isAnomaly) return

    setAnomalyMarkers((prev) => {
      const next = { ...prev }
      delete next[rowKey]
      return next
    })

    const result = await clearOeeComparisonAnomalyMarker(projectId, reportMonthKey, rowKey)
    if (result.error) {
      setAnomalyMarkers((prev) => ({ ...prev, [rowKey]: previousMarker }))
      toast.error(result.error)
      return
    }

    toast.success("Tanda anomali dihapus")
  }

  async function handleSaveAnomaly() {
    if (!editingAnomalyRowKey || !reportMonthKey) return

    const note = anomalyNoteInput.trim()
    if (!note) {
      toast.error("Catatan anomali wajib diisi")
      return
    }

    const rowKey = editingAnomalyRowKey
    const previousMarker = anomalyMarkers[rowKey]

    setIsSavingAnomaly(true)
    setAnomalyMarkers((prev) => ({
      ...prev,
      [rowKey]: {
        isAnomaly: true,
        note,
        updatedAt: prev[rowKey]?.updatedAt ?? new Date(),
      },
    }))

    const result = await saveOeeComparisonAnomalyMarker(projectId, reportMonthKey, rowKey, note)
    setIsSavingAnomaly(false)

    if (result.error) {
      setAnomalyMarkers((prev) => {
        const next = { ...prev }
        if (previousMarker?.isAnomaly) next[rowKey] = previousMarker
        else delete next[rowKey]
        return next
      })
      toast.error(result.error)
      return
    }

    setEditingAnomalyRowKey(null)
    setAnomalyNoteInput("")
    toast.success(previousMarker?.isAnomaly ? "Catatan anomali diperbarui" : "Row ditandai anomali")
  }

  function handleClearAllFilters() {
    setColumnFilters(createEmptyColumnFilters())
    setMismatchMetricFilter(new Set())
    setMatchToggleState({})
    setShowAnomalyOnly(false)
  }

  function handleMatchToggle(columnKey: string, options: string[]) {
    const current = matchToggleState[columnKey] ?? "none"
    const next: MatchToggleState = current === "none" ? "matched" : current === "matched" ? "mismatched" : "none"

    let newFilter: Set<string>
    if (next === "matched") {
      newFilter = new Set(options.filter(isMatchedValue))
    } else if (next === "mismatched") {
      newFilter = new Set(options.filter((v) => !isMatchedValue(v)))
    } else {
      newFilter = new Set()
    }

    setMatchToggleState((prev) => ({ ...prev, [columnKey]: next }))
    setColumnFilters((prev) => ({ ...prev, [columnKey]: newFilter }))
  }

  const hasActiveFilters = useMemo(
    () => ALL_COLUMN_FILTER_KEYS.some((key) => columnFilters[key].size > 0) || mismatchMetricFilter.size > 0 || showAnomalyOnly,
    [columnFilters, mismatchMetricFilter, showAnomalyOnly],
  )

  function handleThresholdInputChange(key: keyof OeeComparisonThresholds, value: string) {
    setThresholdInputs((current) => ({ ...current, [key]: value }))
  }

  function handleResetThresholdToDefault() {
    setThresholdInputs(thresholdsToInputs(DEFAULT_OEE_COMPARISON_THRESHOLDS))
    setCalendarTimeRuleEnabled(false)
  }

  function handleApplyThresholds() {
    setAppliedThresholds(effectiveThresholds)
    setAppliedCalendarTimeRuleEnabled(calendarTimeRuleEnabled)
  }

  async function handleSaveThresholds() {
    setIsSavingThresholds(true)
    const result = await saveOeeComparisonThresholdConfig(projectId, {
      thresholds: effectiveThresholds,
      calendarTimeRuleEnabled,
    })
    setIsSavingThresholds(false)
    if (result.error) {
      toast.error(result.error)
      return
    }
    setSavedThresholds(effectiveThresholds)
    setAppliedThresholds(effectiveThresholds)
    setSavedCalendarTimeRuleEnabled(calendarTimeRuleEnabled)
    setAppliedCalendarTimeRuleEnabled(calendarTimeRuleEnabled)
    toast.success("Threshold OEE berhasil disimpan")
  }

  const comparisonExportAoa = useMemo<CellValue[][]>(() => {
    const header: CellValue[] = [
      "Tanggal",
      "Line",
      "Shift",
      "Regu",
      "Item",
      "Nama Item",
      "Calendar Time Entry",
      "Calendar Time Report",
      "Selisih Calendar Time",
      "No Order Entry",
      "No Order Report",
      "Selisih No Order",
      "Break Time Entry",
      "Break Time Report",
      "Selisih Break Time",
      "Maintenance Entry",
      "Maintenance Report",
      "Selisih Maintenance",
      "Trial Entry",
      "Trial Report",
      "Selisih Trial",
      "Schedule Loss Entry",
      "Schedule Loss Report",
      "Selisih Schedule Loss",
      "Planned DT Entry",
      "Planned DT Report",
      "Selisih Planned DT",
      "Unplanned DT Entry",
      "Unplanned DT Report",
      "Selisih Unplanned DT",
      "Standard Output Entry",
      "Standard Output Report",
      "Selisih Standard Output",
      "Good Output Kg Entry",
      "Good Output Kg Report",
      "Selisih Good Output Kg",
      "Actual Output Entry",
      "Actual Output Report",
      "Selisih Actual Output",
      "Item Distinct Entry",
      "Item Distinct Report",
      "Status",
      "Done",
      "Anomali",
      "Catatan Anomali",
      "Catatan",
      "Jumlah Row Entry",
      "Jumlah Row Report",
    ]

    if (appliedCalendarTimeRuleEnabled) {
      header.splice(
        7,
        0,
        "Expected Calendar Time Entry",
        "Expected Calendar Time Report",
        "Selisih Calendar Time Rule Entry",
        "Selisih Calendar Time Rule Report",
        "Hasil Calendar Time Rule"
      )
    }

    if (filteredComparisonRows.length === 0) {
      return [header]
    }

    const rows = filteredComparisonRows.map<CellValue[]>((row) => {
        const anomalyMarker = anomalyMarkers[row.key]
        const exportRow: CellValue[] = [
          row.dateKey,
          row.lineLabel,
          row.shiftLabel,
          row.reguKey,
          row.itemCode,
          row.entryItemDescription,
          row.entryCalendarTime,
          row.reportCalendarTime,
          row.gapCalendarTime,
        ]

        if (appliedCalendarTimeRuleEnabled) {
          exportRow.push(
            row.entryExpectedCalendarTime,
            row.reportExpectedCalendarTime,
            row.entryCalendarTimeRuleGap,
            row.reportCalendarTimeRuleGap,
            row.calendarTimeRuleOutcome,
          )
        }

        exportRow.push(
          row.entryNoOrder,
          row.reportNoOrder,
          row.gapNoOrder,
          row.entryBreakTime,
          row.reportBreakTime,
          row.gapBreakTime,
          row.entryMaintenance,
          row.reportMaintenance,
          row.gapMaintenance,
          row.entryTrial,
          row.reportTrial,
          row.gapTrial,
          row.entryScheduleLoss,
          row.reportScheduleLoss,
          row.gapScheduleLoss,
          row.entryPlannedDt,
          row.reportPlannedDt,
          row.gapPlannedDt,
          row.entryUnplannedDt,
          row.reportUnplannedDt,
          row.gapUnplannedDt,
          row.entryStandardOutput,
          row.reportStandardOutput,
          row.gapStandardOutput,
          row.entryGoodOutputKg,
          row.reportGoodOutputKg,
          row.gapGoodOutputKg,
          row.entryActualOutput,
          row.reportActualOutput,
          row.gapActualOutput,
          row.entryItemDistinctCount,
          row.reportItemDistinctCount,
          getStatusLabel(row.status),
          doneKeys.has(row.key) ? "✓" : "✗",
          anomalyMarker?.isAnomaly ? "✓" : "✗",
          anomalyMarker?.note ?? "",
          row.notes.join("; "),
          row.entryRowCount,
          row.reportRowCount,
        )

        return exportRow
      })

    return [header, ...rows]
  }, [appliedCalendarTimeRuleEnabled, filteredComparisonRows, doneKeys, anomalyMarkers])

  async function handleExportCsv() {
    if (!scopedEntryData || filteredComparisonRows.length === 0) return
    setIsExportingCsv(true)
    await new Promise((resolve) => setTimeout(resolve, 50))

    const csv = buildSanitizedCsv(comparisonExportAoa, "full" as DateDisplayMode)
    const baseFileName = buildExportBaseFilename(scopedEntryData.metadata.fileName, "Banding OEE Group Compare")
    downloadTextFile(`${baseFileName}.csv`, `\uFEFF${csv}`, "text/csv;charset=utf-8")

    setIsExportingCsv(false)
    toast.success("CSV Banding OEE berhasil di-export")
  }

  async function handleExportExcel() {
    if (!scopedEntryData || filteredComparisonRows.length === 0) return
    setIsExportingExcel(true)
    await new Promise((resolve) => setTimeout(resolve, 50))

    const wb = XLSX.utils.book_new()
    const exportAoa = buildDateFormattedAoA(comparisonExportAoa, "full" as DateDisplayMode)
    const ws = XLSX.utils.aoa_to_sheet(exportAoa)
    ws["!freeze"] = { xSplit: 0, ySplit: 1 }

    const rows = exportAoa.length
    const cols = exportAoa[0]?.length ?? 0
    const colInfos: XLSX.ColInfo[] = []
    for (let c = 0; c < cols; c += 1) {
      let max = 10
      for (let r = 0; r < rows; r += 1) {
        const len = String(exportAoa[r]?.[c] ?? "").length
        if (len + 2 > max) max = len + 2
      }
      colInfos.push({ wch: Math.min(max, 44) })
    }
    ws["!cols"] = colInfos

    XLSX.utils.book_append_sheet(wb, ws, sanitizeSheetNameForExcel("Banding OEE Compare"))
    const baseFileName = buildExportBaseFilename(scopedEntryData.metadata.fileName, "Banding OEE Group Compare")
    XLSX.writeFile(wb, `${baseFileName}.xlsx`)

    setIsExportingExcel(false)
    toast.success("Excel Banding OEE berhasil di-export")
  }

  const savedAtEntry = scopedEntryData?.savedAt ? formatDateTimeIndonesia(scopedEntryData.savedAt) : "-"
  const savedAtReport = scopedReportData?.savedAt ? formatDateTimeIndonesia(scopedReportData.savedAt) : "-"
  const thresholdSavedAtLabel = thresholdUpdatedAt ? formatDateTimeIndonesia(thresholdUpdatedAt) : "-"

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16 sm:py-20">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Memuat data OEE Entry dan OEE Report...</p>
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!scopedEntryData || !scopedReportData) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16 sm:py-20">
          <div className="flex flex-col items-center gap-4 text-center">
            <Database className="h-12 w-12 text-muted-foreground/50" />
            <div className="space-y-1.5">
              <p className="text-base font-medium text-muted-foreground">Data OEE belum lengkap untuk dibandingkan</p>
              <p className="max-w-sm text-sm text-muted-foreground/70">
                Simpan OEE Entry dan OEE Report untuk bulan yang sama di tab Input -&gt; Preview terlebih dahulu.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader className="space-y-3 pb-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <CardTitle className="break-words text-sm leading-snug sm:text-base lg:text-lg">
              Pengolahan OEE - Group Compare
            </CardTitle>
            <CardDescription className="break-words text-[11px] leading-relaxed sm:text-xs">
              Perbandingan level grup Tanggal + Line + Shift + Regu sesuai workbook OEE. Item dipakai sebagai breakdown diagnostik.
            </CardDescription>
          </div>
        </div>

        <div className="flex flex-wrap gap-1 sm:gap-1.5">
          {scopedEntryData.metadata.monthKey ? (
            <Badge variant="secondary" className="text-[10px] sm:text-xs">
              Bulan: {scopedEntryData.metadata.monthKey}
            </Badge>
          ) : null}
          <Badge variant="outline" className="text-[10px] sm:text-xs">
            Entry: {savedAtEntry}
          </Badge>
          <Badge variant="outline" className="text-[10px] sm:text-xs">
            Report: {savedAtReport}
          </Badge>
          <Badge variant="outline" className="text-[10px] sm:text-xs">
            Threshold: {thresholdSavedAtLabel}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <Tabs defaultValue="group-compare" className="w-full">
          <TabsList className="grid w-full grid-cols-3 max-w-md">
            <TabsTrigger value="group-compare" className="text-xs">
              Group Compare
            </TabsTrigger>
            <TabsTrigger value="capacity" className="text-xs">
              Capacity
            </TabsTrigger>
            <TabsTrigger value="downtime" className="text-xs">
              Downtime
            </TabsTrigger>
          </TabsList>

          <TabsContent value="group-compare" className="mt-4 space-y-4">
        {comparisonResult ? (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-md border p-2">
                <p className="text-[11px] text-muted-foreground">Overlap Hari</p>
                <p className="text-sm font-semibold">{comparisonResult.summary.overlapDateCount}</p>
              </div>
              <div className="rounded-md border p-2">
                <p className="text-[11px] text-muted-foreground">OK</p>
                <p className="text-sm font-semibold">{comparisonResult.summary.okCount}</p>
              </div>
              <Popover open={selisihItemPopoverOpen} onOpenChange={setSelisihItemPopoverOpen}>
                <PopoverTrigger asChild>
                  <div className="rounded-md border p-2 cursor-pointer select-none transition-colors hover:bg-accent/50">
                    <div className="flex items-center justify-between gap-1">
                      <p className="text-[11px] text-muted-foreground">Selisih</p>
                      {selisihLineItemPairs.length > 0 && (
                        <span className="rounded bg-muted px-1 py-0.5 text-[10px] text-muted-foreground">
                          {selisihLineItemPairs.length}
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-semibold text-destructive">{comparisonResult.summary.mismatchCount}</p>
                  </div>
                </PopoverTrigger>
                <PopoverContent align="start" className="w-[min(92vw,400px)] max-h-[60vh] overflow-y-auto p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-xs font-semibold">Line - Item</p>
                    <p className="text-[11px] text-muted-foreground">{selisihLineItemPairs.length} item</p>
                  </div>
                  {selisihLineItemPairs.length === 0 ? (
                    <p className="py-2 text-center text-xs text-muted-foreground">Tidak ada line-item selisih</p>
                  ) : (
                    <ul className="space-y-1">
                      {selisihLineItemPairs.map((pair, index) => (
                        <li key={index} className="rounded-sm px-1 py-0.5 text-xs hover:bg-accent">
                          {pair}
                        </li>
                      ))}
                    </ul>
                  )}
                </PopoverContent>
              </Popover>
              <div className="rounded-md border p-2">
                <p className="text-[11px] text-muted-foreground">Missing Entry</p>
                <p className="text-sm font-semibold text-destructive">{comparisonResult.summary.missingEntryCount}</p>
              </div>
              <div className="rounded-md border p-2">
                <p className="text-[11px] text-muted-foreground">Missing Report</p>
                <p className="text-sm font-semibold text-destructive">{comparisonResult.summary.missingReportCount}</p>
              </div>
              <div className="rounded-md border p-2">
                <p className="text-[11px] text-muted-foreground">Split Item</p>
                <p className="text-sm font-semibold">{comparisonResult.summary.splitItemCount}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm" className="h-8 text-xs font-normal">
                    Metric Selisih
                    {mismatchMetricFilter.size > 0 && (
                      <Badge variant="secondary" className="ml-1 h-4 px-1 text-[10px]">
                        {mismatchMetricFilter.size}
                      </Badge>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="start" className="w-[min(92vw,320px)] p-0">
                  <div className="p-3">
                    <div className="flex gap-1.5">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 flex-1 px-2 text-xs"
                        onClick={selectAllMismatchMetrics}
                      >
                        Pilih Semua
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 flex-1 px-2 text-xs"
                        onClick={clearAllMismatchMetrics}
                      >
                        Hapus Semua
                      </Button>
                    </div>
                    <div className="mt-2 space-y-1.5">
                      {MISMATCH_METRIC_OPTIONS.map((metric) => (
                        <label
                          key={metric.key}
                          className="flex cursor-pointer items-center gap-2 rounded-sm px-1 py-0.5 hover:bg-accent"
                        >
                          <Checkbox
                            checked={mismatchMetricFilter.has(metric.key)}
                            onCheckedChange={() => toggleMismatchMetric(metric.key)}
                          />
                          <span className="text-xs">{metric.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </PopoverContent>
              </Popover>

              <div className="flex items-center gap-2">
                <Switch id="hide-matched-oee-comparison" checked={hideMatchedRows} onCheckedChange={setHideMatchedRows} />
                <Label htmlFor="hide-matched-oee-comparison" className="cursor-pointer text-xs leading-tight whitespace-nowrap">
                  Sembunyikan OK
                </Label>
              </div>

              <div className="flex items-center gap-2">
                <Switch id="hide-zero-oee-comparison" checked={hideZeroRows} onCheckedChange={setHideZeroRows} />
                <Label htmlFor="hide-zero-oee-comparison" className="cursor-pointer text-xs leading-tight whitespace-nowrap">
                  Sembunyikan nol-nol
                </Label>
              </div>

              <div className="flex items-center gap-2">
                <Switch id="show-anomaly-only-oee-comparison" checked={showAnomalyOnly} onCheckedChange={setShowAnomalyOnly} />
                <Label htmlFor="show-anomaly-only-oee-comparison" className="cursor-pointer text-xs leading-tight whitespace-nowrap">
                  Anomali saja
                </Label>
              </div>

              <Badge variant="outline" className="text-[10px] whitespace-nowrap">
                {filteredComparisonRows.length} / {comparisonRows.length}
              </Badge>

              {/* Summary Total Popover */}
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs whitespace-nowrap">
                    <BarChart3 className="h-3.5 w-3.5" />
                    Summary Total
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="start" className="w-[min(92vw,520px)] p-0">
                  <div className="p-3">
                    {/* Navigation bar */}
                    <div className="flex items-center justify-between mb-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs px-2"
                        disabled={safeSummaryPage <= 0}
                        onClick={() => setSummaryPage((p) => Math.max(0, p - 1))}
                      >
                        ‹ Prev
                      </Button>
                      <span className="text-xs font-medium text-muted-foreground">
                        Page {safeSummaryPage + 1} of {summaryPageCount}
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs px-2"
                        disabled={safeSummaryPage >= summaryPageCount - 1}
                        onClick={() => setSummaryPage((p) => Math.min(summaryPageCount - 1, p + 1))}
                      >
                        Next ›
                      </Button>
                    </div>

                    {/* Page label */}
                    <p className="text-sm font-semibold mb-2">
                      {safeSummaryPage === 0 ? (
                        <Layers className="h-4 w-4 inline-block mr-1 -mt-0.5" />
                      ) : (
                        <List className="h-4 w-4 inline-block mr-1 -mt-0.5" />
                      )}
                      {summaryPages[safeSummaryPage]?.label}
                    </p>

                    {/* Table */}
                    <div className="max-h-[60vh] overflow-auto rounded-md border">
                      <table className="w-full text-xs">
                        <thead className="sticky top-0 bg-muted/80 backdrop-blur-sm">
                          <tr className="border-b">
                            <th className="text-left py-2 px-3 font-semibold text-muted-foreground">Metric</th>
                            <th className="text-right py-2 px-2 font-semibold text-blue-600">Entry</th>
                            <th className="text-right py-2 px-2 font-semibold text-orange-600">Report</th>
                            <th className="text-right py-2 px-3 font-semibold text-muted-foreground">Selisih</th>
                          </tr>
                        </thead>
                        <tbody>
                          {summaryTotals.map((s) => {
                            const fmtVal = (v: number | null) => {
                              if (v === null || v === 0) return "—"
                              return s.isPercent ? `${v.toFixed(2)}%` : formatOutputNumber(v)
                            }
                            const fmtGap = (g: number | null) => {
                              if (g === null) return "—"
                              return s.isPercent ? `${g >= 0 ? "+" : ""}${g.toFixed(2)}%` : `${g >= 0 ? "+" : ""}${formatOutputNumber(g)}`
                            }
                            const hasNoValue = (s.entryTotal === null || s.entryTotal === 0) && (s.reportTotal === null || s.reportTotal === 0)

                            // AR, PR, QR rows are clickable for per-parameter Adjustment Distribution
                            const isAdjustableRow = s.key === "availabilityRate" || s.key === "performanceRate" || s.key === "qualityRate"
                            const isClickable = isAdjustableRow && s.reportTotal !== null && Math.abs(s.gap ?? 0) > 0.001
                            // OEE row is clickable for Complete Adjustment Plan
                            const isOEERow = s.key === "oee"
                            const isOEERowClickable = isOEERow && Math.abs(s.gap ?? 0) > 0.001

                            return (
                              <tr
                                key={s.key}
                                className={cn(
                                  "border-b last:border-b-0",
                                  isClickable && "cursor-pointer hover:bg-accent/50",
                                  isOEERowClickable && "cursor-pointer hover:bg-accent/50 font-semibold",
                                )}
                                onClick={() => {
                                  if (isClickable) {
                                    setSelectedParam(s.key as typeof selectedParam)
                                    setAdjSheetOpen(true)
                                  } else if (isOEERowClickable) {
                                    setShowCompletePlan(true)
                                  }
                                }}
                              >
                                <td className="py-1.5 px-3 font-medium">
                                  {s.label}
                                </td>
                                <td className="py-1.5 px-2 text-right font-mono tabular-nums">
                                  {s.entryTotal === null ? "—" : (s.isPercent ? `${s.entryTotal.toFixed(2)}%` : formatOutputNumber(s.entryTotal))}
                                </td>
                                <td className="py-1.5 px-2 text-right font-mono tabular-nums">
                                  {fmtVal(s.reportTotal)}
                                </td>
                                <td className={cn(
                                  "py-1.5 px-3 text-right font-mono tabular-nums",
                                  s.gap === 0 ? "text-green-600" : "text-red-600 font-semibold",
                                )}>
                                  {hasNoValue ? "—" : fmtGap(s.gap)}
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-2">
                      Berdasarkan {summaryPages[safeSummaryPage]?.rowCount ?? 0} baris
                    </p>
                  </div>
                </PopoverContent>
              </Popover>

              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs whitespace-nowrap">
                    <Settings2 className="h-3.5 w-3.5" />
                    Pengaturan
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-[min(92vw,360px)] space-y-3 p-3">
                  <div className="space-y-1">
                    <p className="text-sm font-medium">Threshold / Tolerance</p>
                    <p className="text-xs text-muted-foreground">Ubah ambang per parameter untuk status Match/Selisih.</p>
                  </div>

                  <div className="rounded-lg border p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <Label htmlFor="oee-calendar-time-rule-enabled" className="cursor-pointer text-xs font-medium">
                          Aktifkan Calendar Time Rule
                        </Label>
                        <p className="text-[11px] leading-relaxed text-muted-foreground">
                          Saat non-aktif, rule Sabtu disembunyikan dan tidak mempengaruhi status compare atau export.
                        </p>
                      </div>
                      <Switch
                        id="oee-calendar-time-rule-enabled"
                        checked={calendarTimeRuleEnabled}
                        onCheckedChange={setCalendarTimeRuleEnabled}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {THRESHOLD_FIELDS.map((field) => {
                      if (field.key === "calendarTimeRule" && !calendarTimeRuleEnabled) {
                        return null
                      }

                      return (
                        <div key={field.key} className="space-y-1">
                          <Label htmlFor={`oee-threshold-${field.key}`} className="text-[11px]">
                            {field.label}
                          </Label>
                          <div className="flex items-center gap-1.5">
                            <Input
                              id={`oee-threshold-${field.key}`}
                              inputMode="decimal"
                              value={thresholdInputs[field.key]}
                              onChange={(event) => handleThresholdInputChange(field.key, event.target.value)}
                              className="h-8 text-xs"
                              placeholder={formatThresholdInput(DEFAULT_OEE_COMPARISON_THRESHOLDS[field.key])}
                            />
                            <span className="text-[11px] text-muted-foreground">{field.unit}</span>
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-between">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleResetThresholdToDefault}
                      className="h-8 justify-start px-2 text-xs sm:justify-center"
                    >
                      Reset default
                    </Button>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleApplyThresholds}
                        disabled={!isThresholdPendingApply}
                        className="h-8 text-xs"
                      >
                        Terapkan
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleSaveThresholds}
                        disabled={!isThresholdDirty || isSavingThresholds}
                        className="h-8 text-xs"
                      >
                        {isSavingThresholds ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
                        Simpan
                      </Button>
                    </div>
                  </div>

                  <p className="text-[11px] text-muted-foreground">
                    Mode aktif: {isUsingDefaultThreshold ? "Default" : "Custom"}
                  </p>
                </PopoverContent>
              </Popover>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleClearAllFilters}
                disabled={!hasActiveFilters}
                className="h-8 w-full justify-center gap-1.5 sm:w-auto"
              >
                <X className="h-3.5 w-3.5" />
                <span className="text-xs">Clear All Filter</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExportCsv}
                disabled={filteredComparisonRows.length === 0 || isExportingCsv}
                className="h-8 w-full justify-center gap-1.5 sm:w-auto"
              >
                {isExportingCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                <span className="text-xs">Export CSV</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExportExcel}
                disabled={filteredComparisonRows.length === 0 || isExportingExcel}
                className="h-8 w-full justify-center gap-1.5 sm:w-auto"
              >
                {isExportingExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                <span className="text-xs">Export Excel</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleResetDone}
                disabled={doneKeys.size === 0}
                className="h-8 w-full justify-center gap-1.5 sm:w-auto"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="text-xs">Reset Done ({doneKeys.size})</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleResetAnomaly}
                disabled={Object.keys(anomalyMarkers).length === 0}
                className="h-8 w-full justify-center gap-1.5 sm:w-auto"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="text-xs">Reset Anomali ({Object.keys(anomalyMarkers).length})</span>
              </Button>
            </div>

            <div className="rounded-md border">
              <OeeComparisonVirtualTable
                rows={filteredComparisonRows}
                onOpenDetail={handleOpenDetail}
                doneKeys={doneKeys}
                onToggleDone={handleToggleDone}
                anomalyMarkers={anomalyMarkers}
                onToggleAnomaly={handleToggleAnomaly}
                onEditAnomaly={openAnomalyDialog}
                uniqueValues={uniqueValues}
                columnFilters={columnFilters}
                onColumnFilterChange={(key, filter) => setColumnFilters((prev) => ({ ...prev, [key]: filter }))}
                matchToggleState={matchToggleState}
                onMatchToggle={handleMatchToggle}
              />
            </div>
          </>
        ) : (
          <div className="rounded-md border border-dashed px-4 py-8 text-center text-xs text-muted-foreground">
            Struktur data OEE Entry/OEE Report belum sesuai untuk dibandingkan.
          </div>
        )}

        <OeeComparisonDetailView
          row={selectedDetailRow}
          rowKey={selectedDetailRowKey}
          open={Boolean(selectedDetailRow)}
          onOpenChange={handleDetailOpenChange}
          canNavigatePrev={detailNavigation ? detailNavigation.currentIndex > 0 : false}
          canNavigateNext={detailNavigation ? detailNavigation.currentIndex < detailNavigation.allRowsForLine.length - 1 : false}
          onNavigatePrev={() => handleNavigateDetail("prev")}
          onNavigateNext={() => handleNavigateDetail("next")}
          navigationLabel={detailNavigation ? `${detailNavigation.currentIndex + 1} / ${detailNavigation.allRowsForLine.length}` : undefined}
          isRowDone={selectedDetailRowKey ? doneKeys.has(selectedDetailRowKey) : false}
          onToggleDoneAndClose={() => selectedDetailRowKey && handleToggleDoneAndClose(selectedDetailRowKey)}
          capacityRows={capacityComparisonRows}
          anomalyMarkers={anomalyMarkers}
          onToggleAnomaly={handleToggleAnomaly}
          onEditAnomaly={openAnomalyDialog}
        />

        <Dialog open={Boolean(editingAnomalyRowKey)} onOpenChange={handleAnomalyDialogChange}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Tandai Anomali</DialogTitle>
              <DialogDescription>
                {editingAnomalyRow
                  ? `${formatComparisonDate(editingAnomalyRow.dateKey)} · ${editingAnomalyRow.lineLabel} · ${editingAnomalyRow.shiftLabel} · Regu ${editingAnomalyRow.reguKey}`
                  : "Tambahkan alasan kenapa baris ini dianggap anomali."}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-2">
              <Label htmlFor="oee-anomaly-note">Catatan anomali</Label>
              <Textarea
                id="oee-anomaly-note"
                value={anomalyNoteInput}
                onChange={(event) => setAnomalyNoteInput(event.target.value)}
                placeholder="Contoh: nilai output aktual tidak masuk akal, kemungkinan salah input report."
                className="min-h-28 text-sm"
              />
              <p className="text-[11px] text-muted-foreground">
                Catatan ini manual, terpisah dari catatan sistem seperti duplikat atau item split.
              </p>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleAnomalyDialogChange(false)}
                disabled={isSavingAnomaly}
              >
                Batal
              </Button>
              <Button
                type="button"
                onClick={handleSaveAnomaly}
                disabled={isSavingAnomaly || anomalyNoteInput.trim().length === 0}
              >
                {isSavingAnomaly ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
                Simpan
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Adjustment Distribution Sheet */}
        <Sheet open={adjSheetOpen} onOpenChange={(open) => { setAdjSheetOpen(open); if (!open) setAdjShiftCount(1) }}>
          <SheetContent className="h-[80svh] sm:h-[70svh] overflow-auto px-6 py-4" side="bottom">
            {(() => {
              const currentPage = summaryPages[safeSummaryPage]
              if (!currentPage) return null

              const adjInfo = computeAdjustmentInfo(selectedParam)
              const adjTotal = adjInfo.adjRequired ?? 0
              const availableShifts = adjItemFilteredRows.length
              const clampedShiftCount = Math.min(Math.max(adjShiftCount, 1), Math.max(availableShifts, 1))
              const perShift = clampedShiftCount > 0 && adjTotal !== 0 ? adjTotal / clampedShiftCount : 0
              const roundedTotal = clampedShiftCount > 0 ? perShift * clampedShiftCount : 0
              const roundingDiff = adjTotal - roundedTotal

              const selectedRows = adjItemFilteredRows.slice(0, clampedShiftCount)

              return (
                <>
                  <SheetHeader>
                    <SheetTitle>
                      <List className="h-4 w-4 inline-block mr-1 -mt-0.5" />
                      Adjustment Distribution — {adjInfo.label} — {currentPage.label}
                    </SheetTitle>
                    <SheetDescription>
                      Sebarkan adjustment ke shift-shift yang tersedia
                    </SheetDescription>
                  </SheetHeader>

                  <div className="space-y-4 py-4">
                    {/* Parameter Comparison Info */}
                    <div className="rounded-lg border p-4 space-y-3 bg-muted/20">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <p className="text-xs text-muted-foreground mb-1">{adjInfo.label} Entry</p>
                          <p className="text-xl font-bold font-mono text-blue-600">
                            {adjInfo.entryValue !== null ? `${adjInfo.entryValue.toFixed(2)}%` : "—"}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground mb-1">{adjInfo.label} Report</p>
                          <p className="text-xl font-bold font-mono text-orange-600">
                            {adjInfo.reportValue !== null ? `${adjInfo.reportValue.toFixed(2)}%` : "—"}
                          </p>
                        </div>
                      </div>
                      <Separator />
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <p className="text-xs text-muted-foreground mb-1">Target Needed{adjInfo.unitLabel ? ` (${adjInfo.unitLabel})` : ""}</p>
                          <p className="text-lg font-bold font-mono">
                            {adjInfo.targetNeeded !== null ? formatOutputNumber(adjInfo.targetNeeded) : "—"}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground mb-1">Adj. Required{adjInfo.unitLabel ? ` (${adjInfo.unitLabel})` : ""}</p>
                          <p className={cn(
                            "text-lg font-bold font-mono",
                            adjInfo.adjRequired !== null && adjInfo.adjRequired > 0 ? "text-green-600" : adjInfo.adjRequired !== null && adjInfo.adjRequired < 0 ? "text-red-600" : "",
                          )}>
                            {adjInfo.adjRequired !== null ? `${adjInfo.adjRequired >= 0 ? "+" : ""}${formatOutputNumber(adjInfo.adjRequired)}` : "—"}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Input */}
                    <div className="space-y-2">
                      <Label htmlFor="adj-item-select" className="text-sm">
                        Pilih Item
                      </Label>
                      <Select
                        value={selectedItem}
                        onValueChange={(v) => { setSelectedItem(v); setAdjShiftCount(1) }}
                      >
                        <SelectTrigger id="adj-item-select" className="h-9 text-sm">
                          <SelectValue placeholder="Pilih item" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">Semua Item ({adjUniqueItems.length})</SelectItem>
                          {adjUniqueItems.map((item) => (
                            <SelectItem key={item} value={item}>
                              {item}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="adj-shift-count" className="text-sm">
                        Sebarkan ke berapa shift?
                      </Label>
                      <div className="flex items-center gap-2">
                        <Input
                          id="adj-shift-count"
                          type="number"
                          min={1}
                          max={availableShifts}
                          value={clampedShiftCount}
                          onChange={(e) => {
                            const v = parseInt(e.target.value, 10)
                            if (!Number.isNaN(v) && v >= 1) {
                              setAdjShiftCount(Math.min(v, availableShifts))
                            }
                          }}
                          className="w-24 h-9 text-sm"
                        />
                        <span className="text-sm text-muted-foreground">
                          dari {availableShifts} shift tersedia
                        </span>
                      </div>
                      {clampedShiftCount === availableShifts && availableShifts > 0 && (
                        <p className="text-xs text-amber-600">
                          Semua shift akan terpengaruh
                        </p>
                      )}
                    </div>

                    {/* Result */}
                    {adjTotal !== 0 && clampedShiftCount > 0 && (
                      <div className="rounded-lg border p-4 space-y-3">
                        <div>
                          <p className="text-sm text-muted-foreground mb-1">Hasil per shift</p>
                          <p className="text-xl font-bold font-mono text-blue-600">
                            {perShift >= 0 ? "+" : ""}{formatOutputNumber(perShift)}
                          </p>
                        </div>

                        {/* Preview Table */}
                        <div className="overflow-x-auto rounded-md border">
                          <table className="w-full text-xs">
                            <thead className="bg-muted/50">
                              <tr className="border-b">
                                <th className="text-left py-1.5 px-2 font-semibold text-muted-foreground">Tanggal</th>
                                <th className="text-center py-1.5 px-2 font-semibold text-muted-foreground">Shift</th>
                                <th className="text-center py-1.5 px-2 font-semibold text-muted-foreground">Regu</th>
                                <th className="text-left py-1.5 px-2 font-semibold text-muted-foreground">Item</th>
                                <th className="text-right py-1.5 px-2 font-semibold text-muted-foreground">Adj/Shift</th>
                                <th className="text-right py-1.5 px-2 font-semibold text-muted-foreground">
                                  {selectedParam === "availabilityRate" ? "Avail. Time" : selectedParam === "qualityRate" ? "Good Output" : "Actual Output"}
                                </th>
                                <th className="text-right py-1.5 px-2 font-semibold text-muted-foreground">After Adj.</th>
                              </tr>
                            </thead>
                            <tbody>
                              {selectedRows.map((row: OeeComparisonTableRow, i: number) => {
                                // Get current value based on selected parameter
                                const currentValue = selectedParam === "availabilityRate"
                                  ? (row.reportCalendarTime ?? 0) - (row.reportScheduleLoss ?? 0) - (row.reportPlannedDt ?? 0) - (row.reportUnplannedDt ?? 0)
                                  : selectedParam === "qualityRate"
                                  ? (row.reportGoodOutputKg ?? 0)
                                  : (row.reportActualOutput ?? 0)

                                return (
                                  <tr key={row.key} className="border-b last:border-b-0">
                                    <td className="py-1 px-2 font-mono">{row.dateKey}</td>
                                    <td className="py-1 px-2 text-center font-mono">{row.shiftNumber}</td>
                                    <td className="py-1 px-2 text-center font-mono">{row.reguKey}</td>
                                    <td className="py-1 px-2 text-xs truncate max-w-[160px]" title={row.entryItemDescription || row.reportItemDescription}>
                                      {row.entryItemDescription || row.reportItemDescription || "—"}
                                    </td>
                                    <td className={cn(
                                      "py-1 px-2 text-right font-mono tabular-nums",
                                      i < selectedRows.length - 1 || Math.abs(roundingDiff) > 0.001
                                        ? "text-red-600"
                                        : "text-green-600",
                                    )}>
                                      {i === selectedRows.length - 1 && Math.abs(roundingDiff) > 0.001
                                        ? `${(perShift - roundingDiff) >= 0 ? "+" : ""}${formatOutputNumber(perShift - roundingDiff)}`
                                        : `${perShift >= 0 ? "+" : ""}${formatOutputNumber(perShift)}`
                                      }
                                    </td>
                                    <td className="py-1 px-2 text-right font-mono tabular-nums">
                                      {formatOutputNumber(currentValue)}
                                    </td>
                                    <td className="py-1 px-2 text-right font-mono tabular-nums text-blue-600 font-semibold">
                                      {formatOutputNumber(currentValue + perShift)}
                                    </td>
                                  </tr>
                                )
                              })}
                            </tbody>
                          </table>
                        </div>

                        {/* Total check */}
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-muted-foreground">Total ({clampedShiftCount} shifts)</span>
                          <span className={cn(
                            "font-mono font-semibold",
                            Math.abs(roundingDiff) > 0.001 ? "text-amber-600" : "text-green-600",
                          )}>
                            {formatOutputNumber(roundedTotal)}
                            {Math.abs(roundingDiff) > 0.001 && (
                              <span className="ml-1 text-[10px] text-muted-foreground">
                                (Δ {formatOutputNumber(Math.abs(roundingDiff))} rounding)
                              </span>
                            )}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )
            })()}
          </SheetContent>
        </Sheet>

        {/* Complete Adjustment Plan Sheet */}
        <Sheet open={showCompletePlan} onOpenChange={(open) => { setShowCompletePlan(open); if (!open) { setCompletePlanShiftCount(1); setCompletePlanSelectedItem("all") } }}>
          <SheetContent className="h-[85svh] sm:h-[80svh] overflow-auto px-6 py-4" side="bottom">
            {(() => {
              const plan = computeCompleteAdjustmentPlan()
              if (!plan) return null

              return (
                <>
                  <SheetHeader>
                    <SheetTitle>
                      <List className="h-4 w-4 inline-block mr-1 -mt-0.5" />
                      Complete Adjustment Plan — {summaryPages[safeSummaryPage]?.label}
                    </SheetTitle>
                    <SheetDescription>
                      Sequential adjustment to match AR, PR, QR, OEE with Entry
                    </SheetDescription>
                  </SheetHeader>

                  <div className="space-y-4 py-4">
                    {/* Step 1: AR */}
                    <div className="rounded-lg border p-4 space-y-2">
                      <div className="flex items-center gap-2">
                        <div className="h-6 w-6 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-xs font-bold">1</div>
                        <p className="font-semibold text-sm">Availability Rate: {plan.ar.report?.toFixed(2) ?? "—"}% → {plan.ar.entry?.toFixed(2) ?? "—"}%</p>
                      </div>
                      <p className="text-sm text-muted-foreground ml-8">
                        Adj. to Planned DT: <span className="font-mono font-semibold text-green-600">
                          {plan.downtimeBreakdown.plannedDt !== null ? `${plan.downtimeBreakdown.plannedDt >= 0 ? "+" : ""}${formatOutputNumber(plan.downtimeBreakdown.plannedDt)} ${plan.ar.unit}` : "—"}
                        </span>
                      </p>
                      <p className="text-sm text-muted-foreground ml-8">
                        Adj. to Unplanned DT: <span className="font-mono font-semibold text-green-600">
                          {plan.downtimeBreakdown.unplannedDt !== null ? `${plan.downtimeBreakdown.unplannedDt >= 0 ? "+" : ""}${formatOutputNumber(plan.downtimeBreakdown.unplannedDt)} ${plan.ar.unit}` : "—"}
                        </span>
                      </p>
                      <p className="text-xs text-muted-foreground ml-8">
                        → Available Time: {formatOutputNumber(plan.beforeValues.availTime)} → {plan.ar.target !== null ? formatOutputNumber(plan.ar.target) : "—"} {plan.ar.unit}
                      </p>
                    </div>

                    {/* Step 2: PR */}
                    <div className="rounded-lg border p-4 space-y-2">
                      <div className="flex items-center gap-2">
                        <div className="h-6 w-6 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-xs font-bold">2</div>
                        <p className="font-semibold text-sm">Performance Rate: {plan.pr.report?.toFixed(2) ?? "—"}% → {plan.pr.entry?.toFixed(2) ?? "—"}%</p>
                      </div>
                      <p className="text-sm text-muted-foreground ml-8">
                        Adj. to Actual Output: <span className={cn("font-mono font-semibold", plan.pr.adjustment !== null && plan.pr.adjustment > 0 ? "text-green-600" : "text-red-600")}>
                          {plan.pr.adjustment !== null ? `${plan.pr.adjustment >= 0 ? "+" : ""}${formatOutputNumber(plan.pr.adjustment)}${plan.pr.unit ? ` ${plan.pr.unit}` : ""}` : "—"}
                        </span>
                      </p>
                      <p className="text-xs text-muted-foreground ml-8">
                        → Actual Output: {formatOutputNumber(plan.beforeValues.actualOutput)} → {plan.pr.target !== null ? formatOutputNumber(plan.pr.target) : "—"}
                      </p>
                    </div>

                    {/* Step 3: QR */}
                    <div className="rounded-lg border p-4 space-y-2">
                      <div className="flex items-center gap-2">
                        <div className="h-6 w-6 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-xs font-bold">3</div>
                        <p className="font-semibold text-sm">Quality Rate: {plan.qr.report?.toFixed(2) ?? "—"}% → {plan.qr.entry?.toFixed(2) ?? "—"}%</p>
                      </div>
                      <p className="text-xs text-muted-foreground ml-8">
                        (dengan Actual Output baru: {plan.pr.target !== null ? formatOutputNumber(plan.pr.target) : "—"})
                      </p>
                      <p className="text-sm text-muted-foreground ml-8">
                        Adj. to Good Output: <span className={cn("font-mono font-semibold", plan.qr.adjustment !== null && plan.qr.adjustment > 0 ? "text-green-600" : "text-red-600")}>
                          {plan.qr.adjustment !== null ? `${plan.qr.adjustment >= 0 ? "+" : ""}${formatOutputNumber(plan.qr.adjustment)} ${plan.qr.unit}` : "—"}
                        </span>
                      </p>
                      <p className="text-xs text-muted-foreground ml-8">
                        → Good Output: {formatOutputNumber(plan.beforeValues.goodOutput)} → {plan.qr.target !== null ? formatOutputNumber(plan.qr.target) : "—"} {plan.qr.unit}
                      </p>
                    </div>

                    {/* Summary */}
                    <div className="rounded-lg border p-4 bg-green-50 dark:bg-green-950/20 border-green-200 dark:border-green-800">
                      <p className="text-sm font-semibold text-green-800 dark:text-green-200 mb-2 flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4" />
                        Setelah adjustment:
                      </p>
                      <div className="grid grid-cols-4 gap-3 text-center">
                        <div>
                          <p className="text-xs text-muted-foreground">AR</p>
                          <p className="text-lg font-bold font-mono text-green-700">{plan.ar.entry?.toFixed(2) ?? "—"}%</p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">PR</p>
                          <p className="text-lg font-bold font-mono text-green-700">{plan.pr.entry?.toFixed(2) ?? "—"}%</p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">QR</p>
                          <p className="text-lg font-bold font-mono text-green-700">{plan.qr.entry?.toFixed(2) ?? "—"}%</p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">OEE</p>
                          <p className="text-lg font-bold font-mono text-green-700">{plan.oee.newOEE?.toFixed(2) ?? "—"}%</p>
                        </div>
                      </div>
                    </div>

                    <Separator />

                    {/* Controls */}
                    <div className="space-y-3">
                      {/* Item Selector */}
                      <div className="space-y-2">
                        <Label htmlFor="complete-plan-item" className="text-sm">Pilih Item</Label>
                        <Select
                          value={completePlanSelectedItem}
                          onValueChange={(v) => { setCompletePlanSelectedItem(v); setCompletePlanShiftCount(1) }}
                        >
                          <SelectTrigger id="complete-plan-item" className="h-9 text-sm">
                            <SelectValue placeholder="Pilih item" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">Semua Item ({plan.uniqueItems.length})</SelectItem>
                            {plan.uniqueItems.map((item) => (
                              <SelectItem key={item} value={item}>{item}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      {/* Shift Count */}
                      <div className="space-y-2">
                        <Label htmlFor="complete-plan-shift" className="text-sm">Sebarkan ke berapa shift?</Label>
                        <div className="flex items-center gap-2">
                          <Input
                            id="complete-plan-shift"
                            type="number"
                            min={1}
                            max={plan.availableShifts}
                            value={plan.shiftCount}
                            onChange={(e) => {
                              const v = parseInt(e.target.value, 10)
                              if (!Number.isNaN(v) && v >= 1) {
                                setCompletePlanShiftCount(Math.min(v, plan.availableShifts))
                              }
                            }}
                            className="w-24 h-9 text-sm"
                          />
                          <span className="text-sm text-muted-foreground">dari {plan.availableShifts} shift tersedia</span>
                        </div>
                      </div>
                    </div>

                    {/* Preview Table */}
                    {plan.previewShifts.length > 0 && (
                      <div className="overflow-x-auto rounded-md border">
                        <table className="w-full text-xs">
                          <thead className="bg-muted/50">
                            <tr className="border-b">
                              <th className="text-left py-1.5 px-2 font-semibold text-muted-foreground">Tanggal</th>
                              <th className="text-center py-1.5 px-2 font-semibold text-muted-foreground">Shift</th>
                              <th className="text-center py-1.5 px-2 font-semibold text-muted-foreground">Regu</th>
                              <th className="text-left py-1.5 px-2 font-semibold text-muted-foreground">Item</th>
                              <th className="text-right py-1.5 px-2 font-semibold text-muted-foreground">Adj. P-DT</th>
                              <th className="text-right py-1.5 px-2 font-semibold text-muted-foreground">Adj. U-DT</th>
                              <th className="text-right py-1.5 px-2 font-semibold text-muted-foreground">Adj. Actual</th>
                              <th className="text-right py-1.5 px-2 font-semibold text-muted-foreground">Adj. Good</th>
                            </tr>
                          </thead>
                          <tbody>
                            {plan.previewShifts.map((shift) => (
                              <tr key={shift.key} className="border-b last:border-b-0">
                                <td className="py-1 px-2 font-mono">{shift.dateKey}</td>
                                <td className="py-1 px-2 text-center font-mono">{shift.shiftNumber}</td>
                                <td className="py-1 px-2 text-center font-mono">{shift.reguKey}</td>
                                <td className="py-1 px-2 text-xs truncate max-w-[120px]" title={shift.item}>
                                  {shift.item}
                                </td>
                                <td className="py-1 px-2 text-right font-mono tabular-nums text-green-600">
                                  {shift.plannedDtAdj >= 0 ? "+" : ""}{formatOutputNumber(shift.plannedDtAdj)}
                                </td>
                                <td className="py-1 px-2 text-right font-mono tabular-nums text-green-600">
                                  {shift.unplannedDtAdj >= 0 ? "+" : ""}{formatOutputNumber(shift.unplannedDtAdj)}
                                </td>
                                <td className="py-1 px-2 text-right font-mono tabular-nums text-blue-600">
                                  {shift.actualAdj >= 0 ? "+" : ""}{formatOutputNumber(shift.actualAdj)}
                                </td>
                                <td className="py-1 px-2 text-right font-mono tabular-nums text-purple-600">
                                  {shift.goodAdj >= 0 ? "+" : ""}{formatOutputNumber(shift.goodAdj)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              )
            })()}
          </SheetContent>
        </Sheet>
          </TabsContent>

          <TabsContent value="capacity" className="mt-4">
            <OeeCapacityComparisonTab
              projectId={projectId}
              reportMonthKey={reportMonthKey}
            />
          </TabsContent>

          <TabsContent value="downtime" className="mt-4">
            <OeeDowntimeTab projectId={projectId} rows={comparisonRows} reportMonthKey={reportMonthKey} />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  )
}
