"use client"

import { memo, useEffect, useMemo, useRef, useState } from "react"
import { useVirtualizer } from "@tanstack/react-virtual"
import { CalendarIcon, Database, Info, Layers3, Loader2 } from "lucide-react"
import type { DateRange } from "react-day-picker"

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import {
  subscribeBpRekapBsByMonth,
  type BpRekapBsSavedDocument,
} from "@/features/production-flow/data/bp-bs/bp-rekap-bs-firestore"
import { subscribeDowntimeByMonth, type DowntimeSavedDocument } from "@/features/production-flow/data/downtime/downtime-firestore"
import {
  subscribeEepeManualMonthlyByMonth,
  type EepeManualSavedDocument,
} from "@/features/production-flow/data/eepe/eepe-manual-monthly-firestore"
import {
  subscribeEepeManualPershiftMonthlyByMonth,
  type EepeManualPershiftSavedDocument,
} from "@/features/production-flow/data/eepe/eepe-manual-pershift-monthly-firestore"
import {
  subscribeItemMappingGroups,
  type ItemMappingByLine,
} from "@/features/production-flow/data/item-mapping/item-mapping-by-line-firestore"
import {
  subscribeLhpInputFgPershiftByMonth,
  type LhpInputFgPershiftSavedDocument,
} from "@/features/production-flow/data/lhp/lhp-input-fg-pershift-firestore"
import {
  subscribePlanVsActualTableConfig,
  type PlanVsActualTableConfigDocument,
} from "@/features/production-flow/data/config/plan-vs-actual-table-config-firestore"
import { subscribeLhpInputFgByMonth, type LhpInputFgSavedDocument } from "@/features/production-flow/data/lhp/lhp-input-fg-firestore"
import { subscribeOeeEntryByMonth, type OeeEntrySavedDocument } from "@/features/production-flow/data/oee/oee-entry-firestore"
import { subscribeRpWaferAwalByMonth, type RpWaferAwalSavedDocument } from "@/features/production-flow/data/rp-wafer/rp-wafer-awal-firestore"
import { subscribeRpWaferByMonth, type RpWaferSavedDocument } from "@/features/production-flow/data/rp-wafer/rp-wafer-firestore"
import {
  buildDailyAnalysisSnapshot,
  buildDateRangeAnalysisSnapshot,
  type DailyAnalysisMetricCard,
  type DailyAnalysisSection,
  getMonthDateKeys,
  type DailyAnalysisLineSummary,
} from "@/features/production-flow/ui/lib/misc/daily-analysis"
import type { CellValue } from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import { rowPassesCrossPairingFilter } from "@/features/production-flow/ui/lib/pva/plan-vs-actual-display"
import { cn } from "@/lib/utils"

interface AnalisaProcessingTabProps {
  projectId: string
  reportMonthKey: string
  activeLineNumbers: Set<number>
}

const DATE_LABEL_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "long",
  year: "numeric",
})

const NUMBER_FORMATTER = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 })

const PERCENT_FORMATTER = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

interface AnalysisLineSummaryColumn {
  key: string
  label: string
  template: string
  align?: "left" | "right"
}

const ANALYSIS_LINE_SUMMARY_COLUMNS: AnalysisLineSummaryColumn[] = [
  { key: "line", label: "Line", template: "minmax(100px, 1fr)" },
  { key: "rp-awal", label: "Awal", template: "minmax(120px, 1fr)", align: "right" },
  { key: "rp-update", label: "Update", template: "minmax(120px, 1fr)", align: "right" },
  { key: "lhp", label: "Actual", template: "minmax(120px, 1fr)", align: "right" },
  { key: "percent-awal", label: "% Awal", template: "minmax(110px, 0.95fr)", align: "right" },
  { key: "percent-update", label: "% Update", template: "minmax(110px, 0.95fr)", align: "right" },
  { key: "bp", label: "BP BS %", template: "minmax(120px, 1fr)", align: "right" },
  { key: "eepe", label: "EEPE BS %", template: "minmax(120px, 1fr)", align: "right" },
  { key: "oee-reject", label: "OEE Reject", template: "minmax(120px, 1fr)", align: "right" },
  { key: "oee-output", label: "OEE Output Kg", template: "minmax(140px, 1.1fr)", align: "right" },
  { key: "oee-percent", label: "OEE %", template: "minmax(120px, 1fr)", align: "right" },
  { key: "downtime", label: "Downtime", template: "minmax(120px, 1fr)", align: "right" },
]

const ANALYSIS_LINE_SUMMARY_ROW_HEIGHT = 42
const ANALYSIS_SECTION_ROW_HEIGHT = 40

interface PvaVisibilityState {
  hideAwal: boolean
  hideUpdate: boolean
  hideLhp: boolean
}

function buildLineSummaryGridTemplate(columns: AnalysisLineSummaryColumn[]): string {
  return columns.map((column) => column.template).join(" ")
}

function computePvaPercent(planValue: number | null, actualValue: number | null): number | null {
  if (planValue === null || actualValue === null) return null
  if (!Number.isFinite(planValue) || !Number.isFinite(actualValue) || Math.abs(planValue) < 1e-12) return null
  return (actualValue / planValue) * 100
}

function projectPlanVsActualSection(section: DailyAnalysisSection, visibility: PvaVisibilityState): DailyAnalysisSection {
  if (section.key !== "plan-vs-actual") return section

  const visibleRows = section.rows.filter((row) =>
    rowPassesCrossPairingFilter(row, visibility.hideAwal, visibility.hideUpdate, visibility.hideLhp),
  )

  const visibleColumnIndexes = [0]
  if (!visibility.hideAwal) visibleColumnIndexes.push(1, 2)
  if (!visibility.hideUpdate) visibleColumnIndexes.push(3, 4)
  if (!visibility.hideLhp) visibleColumnIndexes.push(5, 6)
  visibleColumnIndexes.push(7, 8, 9, 10, 11)

  const sortedIndexes = visibleColumnIndexes.sort((left, right) => left - right)
  return {
    ...section,
    rowCount: visibleRows.length,
    columns: sortedIndexes.map((index) => section.columns[index] ?? ""),
    rows: visibleRows.map((row) => sortedIndexes.map((index) => row[index] ?? null)),
  }
}

function getLineSummaryValue(line: DailyAnalysisLineSummary, columnKey: string): CellValue {
  switch (columnKey) {
    case "line":
      return line.lineLabel
    case "rp-awal":
      return line.rpAwalPlan
    case "rp-update":
      return line.rpUpdatePlan
    case "lhp":
      return line.lhpActual
    case "percent-awal":
      return computePvaPercent(line.rpAwalPlan, line.lhpActual)
    case "percent-update":
      return computePvaPercent(line.rpUpdatePlan, line.lhpActual)
    case "bp":
      return line.bpTotalBs
    case "eepe":
      return line.eepeTotalBs
    case "oee-reject":
      return line.oeeRejects
    case "oee-output":
      return line.oeeActualOutputKg
    case "oee-percent":
      return line.oeePercent
    case "downtime":
      return line.downtimeMinutes
    default:
      return null
  }
}

function getAnalysisSectionGridTemplate(section: DailyAnalysisSection): string {
  if (section.key === "plan-vs-actual") {
    const templateByColumn: Record<string, string> = {
      Line: "minmax(88px,0.7fr)",
      "Awal Item No": "minmax(108px,0.8fr)",
      "Awal Item": "minmax(180px,1.3fr)",
      "Update Item No": "minmax(108px,0.8fr)",
      "Update Item": "minmax(180px,1.3fr)",
      "Actual Item No": "minmax(108px,0.8fr)",
      "Actual Item": "minmax(180px,1.3fr)",
      Awal: "minmax(100px,0.8fr)",
      Update: "minmax(100px,0.8fr)",
      Actual: "minmax(100px,0.8fr)",
      "% Awal": "minmax(96px,0.75fr)",
      "% Update": "minmax(96px,0.75fr)",
    }
    return section.columns.map((column) => templateByColumn[column] ?? "minmax(140px,1fr)").join(" ")
  }
  if (section.key === "downtime") {
    return "minmax(100px,0.8fr) minmax(140px,1fr) minmax(88px,0.7fr) minmax(88px,0.7fr) minmax(110px,0.8fr) minmax(120px,0.9fr) minmax(110px,0.8fr) minmax(360px,2.4fr)"
  }
  if (section.key === "lhp-pershift") {
    return [
      "minmax(100px,0.8fr)",
      "minmax(92px,0.75fr)",
      "minmax(118px,0.95fr)",
      "minmax(240px,1.9fr)",
      ...Array.from({ length: 12 }, () => "minmax(96px,0.75fr)"),
    ].join(" ")
  }
  if (section.key === "eepe-manual-pershift") {
    return [
      "minmax(100px,0.8fr)",
      "minmax(92px,0.75fr)",
      "minmax(96px,0.75fr)",
      "minmax(220px,1.8fr)",
      ...Array.from({ length: 4 }, () => "minmax(96px,0.75fr)"),
    ].join(" ")
  }
  return `repeat(${Math.max(section.columns.length, 1)}, minmax(140px, 1fr))`
}

function parseDateKey(dateKey: string): Date | undefined {
  const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return undefined
  const year = Number(match[1])
  const monthIndex = Number(match[2]) - 1
  const day = Number(match[3])
  const date = new Date(year, monthIndex, day)
  if (date.getFullYear() !== year || date.getMonth() !== monthIndex || date.getDate() !== day) return undefined
  return date
}

function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

function getWeekToDateRange(): DateRange {
  const now = new Date()
  const dayOfWeek = now.getDay()
  const mondayOffset = dayOfWeek === 0 ? 6 : dayOfWeek - 1
  const monday = new Date(now)
  monday.setDate(now.getDate() - mondayOffset)
  monday.setHours(0, 0, 0, 0)
  return { from: monday, to: now }
}

function formatDateRangeLabel(range: DateRange | undefined): string {
  if (!range?.from) return "Pilih rentang tanggal"
  const fromLabel = DATE_LABEL_FORMATTER.format(range.from)
  if (!range.to) return fromLabel
  const toLabel = DATE_LABEL_FORMATTER.format(range.to)
  return `${fromLabel} - ${toLabel}`
}

function formatDateLabel(dateKey: string): string {
  const date = parseDateKey(dateKey)
  if (!date) return dateKey
  return DATE_LABEL_FORMATTER.format(date)
}

function formatMetricValue(value: number | null, unit: string): string {
  if (value === null || !Number.isFinite(value)) return "-"
  const formatted = NUMBER_FORMATTER.format(value)
  return unit === "%" ? `${formatted}%` : `${formatted} ${unit}`
}

function formatPercentNumber(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "-"
  return `${PERCENT_FORMATTER.format(value)}%`
}

function formatCellValue(value: CellValue): string {
  if (value === null || value === "") return "-"
  if (typeof value === "number") {
    return NUMBER_FORMATTER.format(value)
  }
  if (typeof value === "string") {
    const trimmed = value.trim()
    if (trimmed.endsWith("%")) {
      const numericPart = trimmed.slice(0, -1).trim()
      const parsed = Number(numericPart)
      if (Number.isFinite(parsed)) {
        return `${PERCENT_FORMATTER.format(parsed)}%`
      }
    }
  }
  return String(value)
}

interface AnalysisInfoPanelProps {
  sections: DailyAnalysisSection[]
  formattedAvailableDatesLabel: string
}

const AnalysisInfoPanel = memo(function AnalysisInfoPanel({
  sections,
  formattedAvailableDatesLabel,
}: AnalysisInfoPanelProps) {
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="text-sm font-medium">Status Sumber</div>
        <div className="grid gap-2 sm:grid-cols-2">
          {sections.map((section) => (
            <div key={section.key} className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm">
              <span
                className={cn(
                  "min-w-0 text-muted-foreground",
                  "whitespace-normal break-words [overflow-wrap:anywhere]",
                )}
              >
                {section.label}
              </span>
              <Badge variant={section.available ? "secondary" : "outline"} className="shrink-0 rounded-full px-2.5">
                {section.available ? "Ada" : "Kosong"}
              </Badge>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <div className="text-sm font-medium">Tanggal Tersedia</div>
        <div className="max-h-48 overflow-y-auto rounded-md border bg-muted/30 px-3 py-2 text-xs leading-5 text-muted-foreground sm:text-sm">
          {formattedAvailableDatesLabel || "Belum ada tanggal tersimpan untuk bulan ini."}
        </div>
      </div>
    </div>
  )
})

function buildLineOptions(lines: DailyAnalysisLineSummary[], activeLineNumbers: Set<number>) {
  const seen = new Set<string>()
  const options: Array<{ value: string; label: string }> = [{ value: "all", label: "Semua line" }]

  for (const line of Array.from(activeLineNumbers).sort((left, right) => left - right)) {
    const value = String(line)
    seen.add(value)
    options.push({ value, label: `Line ${value.padStart(2, "0")}` })
  }

  for (const line of lines) {
    const value = String(line.lineNumber)
    if (seen.has(value)) continue
    seen.add(value)
    options.push({ value, label: line.lineLabel })
  }

  return options
}

function buildSummaryCardsFromLines(
  lines: DailyAnalysisLineSummary[],
  sourceCount: number,
  bpTotalPercent: number | null,
  eepeTotalPercent: number | null,
  oeeTotalPercent: number | null,
  useOverallPercent: boolean,
): DailyAnalysisMetricCard[] {
  const sumField = (selector: (line: DailyAnalysisLineSummary) => number | null): number | null => {
    let found = false
    let total = 0
    for (const line of lines) {
      const value = selector(line)
      if (value === null) continue
      found = true
      total += value
    }
    return found ? total : null
  }

  const selectedLineOeePercent = lines.length === 1 ? lines[0]?.oeePercent ?? null : null

  return [
    { key: "sources", label: "Sumber Tersedia", value: sourceCount, unit: "/ 8" },
    { key: "rp-awal", label: "Total Awal", value: sumField((line) => line.rpAwalPlan), unit: "qty" },
    { key: "rp-update", label: "Total Update", value: sumField((line) => line.rpUpdatePlan), unit: "qty" },
    { key: "lhp", label: "Total Actual", value: sumField((line) => line.lhpActual), unit: "qty" },
    { key: "bp", label: "Total BS BP", value: useOverallPercent ? bpTotalPercent : sumField((line) => line.bpTotalBs), unit: "%" },
    { key: "eepe", label: "Total BS EEPE", value: useOverallPercent ? eepeTotalPercent : sumField((line) => line.eepeTotalBs), unit: "%" },
    { key: "oee", label: "Total Reject OEE", value: sumField((line) => line.oeeRejects), unit: "qty" },
    { key: "oee-output", label: "Actual Output OEE", value: sumField((line) => line.oeeActualOutputKg), unit: "kg" },
    { key: "oee-percent", label: "OEE Total %", value: useOverallPercent ? oeeTotalPercent : selectedLineOeePercent, unit: "%" },
    { key: "downtime", label: "Total Downtime", value: sumField((line) => line.downtimeMinutes), unit: "menit" },
  ]
}

function getSectionLineColumnIndex(sectionKey: DailyAnalysisSection["key"]): number | null {
  switch (sectionKey) {
    case "downtime":
      return 1
    case "plan-vs-actual":
    case "rp-awal":
    case "rp-update":
    case "lhp":
    case "lhp-pershift":
    case "bp":
    case "bp-total":
    case "bp-gramasi":
    case "eepe-manual":
    case "eepe-manual-pershift":
    case "oee-entry":
      return 0
    default:
      return null
  }
}

function filterSectionRowsByLine(section: DailyAnalysisSection, selectedLineLabel: string | null): DailyAnalysisSection {
  if (!selectedLineLabel) {
    return section
  }

  const lineColumnIndex = getSectionLineColumnIndex(section.key)
  if (lineColumnIndex === null) {
    return section
  }

  const rows = section.rows.filter((row) => String(row[lineColumnIndex] ?? "").trim() === selectedLineLabel)
  const stats = [
    ...section.stats.filter((stat) => stat.label !== "Filter Line"),
    { label: "Filter Line", value: selectedLineLabel },
  ]

  return {
    ...section,
    rowCount: rows.length,
    rows,
    stats,
  }
}

interface AnalysisLineSummaryVirtualTableProps {
  rows: DailyAnalysisLineSummary[]
  columns: AnalysisLineSummaryColumn[]
  onSelectLine: (line: DailyAnalysisLineSummary) => void
}

const AnalysisLineSummaryVirtualTable = memo(function AnalysisLineSummaryVirtualTable({ rows, columns, onSelectLine }: AnalysisLineSummaryVirtualTableProps) {
  const parentRef = useRef<HTMLDivElement | null>(null)
  const gridTemplateColumns = useMemo(() => buildLineSummaryGridTemplate(columns), [columns])
  // TanStack Virtual manages its own imperative virtualizer instance here.
  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => ANALYSIS_LINE_SUMMARY_ROW_HEIGHT,
    overscan: 8,
  })
  const virtualRows = rowVirtualizer.getVirtualItems()

  if (rows.length === 0) {
    return <div className="px-4 py-8 text-center text-sm text-muted-foreground">Tidak ada data line untuk filter ini.</div>
  }

  return (
      <div className="min-w-max min-w-full">
        <div className="grid border-b bg-muted/30 text-xs font-medium text-muted-foreground" style={{ gridTemplateColumns }}>
          {columns.map((column) => (
          <div
            key={column.key}
            className={cn(
              "border-r px-3 py-2 whitespace-normal break-words [overflow-wrap:anywhere] last:border-r-0",
              column.align === "right" ? "text-right" : "text-left",
            )}
          >
             {column.label}
          </div>
          ))}
        </div>
      <div ref={parentRef} className="h-[240px] overflow-auto sm:h-[300px] md:h-[360px]" style={{ contain: "strict" }}>
        <div className="relative w-full" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
          {virtualRows.map((virtualRow) => {
            const line = rows[virtualRow.index]
            return (
              <button
                key={`line-row-${virtualRow.index}`}
                type="button"
                className="absolute left-0 top-0 grid w-full border-b text-left text-xs hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                style={{
                  gridTemplateColumns,
                  transform: `translateY(${virtualRow.start}px)`,
                  minHeight: `${virtualRow.size}px`,
                }}
                onClick={() => onSelectLine(line)}
              >
                {columns.map((column, columnIndex) => {
                  const value = getLineSummaryValue(line, column.key)
                  return (
                    <div
                      key={`line-cell-${virtualRow.index}-${columnIndex}`}
                      className={cn(
                        "px-3 py-2 whitespace-normal break-words [overflow-wrap:anywhere]",
                        columnIndex < columns.length - 1 ? "border-r" : "",
                        column.key === "line" ? "font-medium text-left" : column.align === "right" ? "text-right" : "text-left",
                      )}
                    >
                      {column.key === "oee-percent" || column.key === "bp" || column.key === "eepe" || column.key === "percent-awal" || column.key === "percent-update"
                        ? formatPercentNumber(value as number | null)
                        : formatCellValue(value)}
                    </div>
                  )
                })}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
})

interface AnalysisSectionVirtualTableProps {
  section: DailyAnalysisSection
}

const AnalysisSectionVirtualTable = memo(function AnalysisSectionVirtualTable({ section }: AnalysisSectionVirtualTableProps) {
  const parentRef = useRef<HTMLDivElement | null>(null)
  const gridTemplateColumns = useMemo(() => getAnalysisSectionGridTemplate(section), [section])
  const widthOwnerStyle = useMemo(
    () => ({
      width: "max-content",
      minWidth: "100%",
    }),
    [],
  )
  const sharedGridStyle = useMemo(
    () => ({
      gridTemplateColumns,
      width: "100%",
    }),
    [gridTemplateColumns],
  )

  // TanStack Virtual manages its own imperative virtualizer instance here.
  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: section.rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => ANALYSIS_SECTION_ROW_HEIGHT,
    overscan: 6,
    measureElement: (element) => element.getBoundingClientRect().height,
  })
  const virtualRows = rowVirtualizer.getVirtualItems()

  if (section.rows.length === 0) {
    return <div className="px-4 py-8 text-center text-sm text-muted-foreground">Tidak ada data untuk tanggal ini.</div>
  }

  return (
    <div ref={parentRef} className="h-[220px] overflow-auto sm:h-[280px] md:h-[320px]" style={{ contain: "strict" }}>
      <div className="relative" style={widthOwnerStyle}>
        <div className="sticky top-0 z-10 grid border-b bg-muted/95 text-xs font-medium text-muted-foreground backdrop-blur supports-[backdrop-filter]:bg-muted/80" style={sharedGridStyle}>
          {section.columns.map((column, colIndex) => (
            <div
              key={`${section.key}-header-${colIndex}`}
              className={cn(
                "border-r px-3 py-2 whitespace-normal break-words [overflow-wrap:anywhere] last:border-r-0",
                section.key === "lhp-pershift" ? "whitespace-pre-line leading-4" : "",
              )}
            >
              {column}
            </div>
          ))}
        </div>
        <div className="relative" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
          {virtualRows.map((virtualRow) => {
            const row = section.rows[virtualRow.index] ?? []
            return (
              <div
                key={`${section.key}-row-${virtualRow.index}`}
                data-index={virtualRow.index}
                ref={rowVirtualizer.measureElement}
                className="absolute left-0 right-0 top-0 grid border-b text-xs"
                style={{
                  ...sharedGridStyle,
                  transform: `translateY(${virtualRow.start}px)`,
                  minHeight: `${virtualRow.size}px`,
                }}
                >
                  {section.columns.map((_column, cellIndex) => (
                    <div
                      key={`${section.key}-cell-${virtualRow.index}-${cellIndex}`}
                      className={cn(
                        "min-w-0 border-r px-3 py-2 whitespace-normal break-words [overflow-wrap:anywhere] last:border-r-0",
                        cellIndex === 0 ? "font-medium" : "",
                        section.key === "lhp-pershift" ? "whitespace-pre-line" : "",
                      )}
                      title={typeof row[cellIndex] === "string" ? row[cellIndex] : undefined}
                    >
                      {formatCellValue(row[cellIndex] ?? null)}
                    </div>
                  ))}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
})

export function AnalisaProcessingTab({ projectId, reportMonthKey, activeLineNumbers }: AnalisaProcessingTabProps) {
  const snapshotKey = reportMonthKey ? `${projectId}:${reportMonthKey}` : ""
  const [dateRangeMode, setDateRangeMode] = useState<"single" | "range">("single")
  const [selectedDateKey, setSelectedDateKey] = useState("")
  const [selectedDateRange, setSelectedDateRange] = useState<DateRange | undefined>(undefined)
  const [selectedLine, setSelectedLine] = useState("all")
  const [selectedLineDetail, setSelectedLineDetail] = useState<DailyAnalysisLineSummary | null>(null)
  const [isInfoSheetOpen, setIsInfoSheetOpen] = useState(false)
  const [hidePvaAwal, setHidePvaAwal] = useState(true)
  const [hidePvaUpdate, setHidePvaUpdate] = useState(true)
  const [hidePvaLhp, setHidePvaLhp] = useState(false)
  const [itemMappings, setItemMappings] = useState<ItemMappingByLine[]>([])
  const [itemMappingsSnapshotKey, setItemMappingsSnapshotKey] = useState("")
  const [pvaTableConfig, setPvaTableConfig] = useState<PlanVsActualTableConfigDocument | null>(null)
  const [pvaTableConfigSnapshotKey, setPvaTableConfigSnapshotKey] = useState("")

  const [rpAwalData, setRpAwalData] = useState<RpWaferAwalSavedDocument | null>(null)
  const [rpAwalSnapshotKey, setRpAwalSnapshotKey] = useState("")
  const [rpUpdateData, setRpUpdateData] = useState<RpWaferSavedDocument | null>(null)
  const [rpUpdateSnapshotKey, setRpUpdateSnapshotKey] = useState("")
  const [lhpData, setLhpData] = useState<LhpInputFgSavedDocument | null>(null)
  const [lhpSnapshotKey, setLhpSnapshotKey] = useState("")
  const [lhpPershiftData, setLhpPershiftData] = useState<LhpInputFgPershiftSavedDocument | null>(null)
  const [lhpPershiftSnapshotKey, setLhpPershiftSnapshotKey] = useState("")
  const [bpData, setBpData] = useState<BpRekapBsSavedDocument | null>(null)
  const [bpSnapshotKey, setBpSnapshotKey] = useState("")
  const [eepeData, setEepeData] = useState<EepeManualSavedDocument | null>(null)
  const [eepeSnapshotKey, setEepeSnapshotKey] = useState("")
  const [eepePershiftData, setEepePershiftData] = useState<EepeManualPershiftSavedDocument | null>(null)
  const [eepePershiftSnapshotKey, setEepePershiftSnapshotKey] = useState("")
  const [oeeData, setOeeData] = useState<OeeEntrySavedDocument | null>(null)
  const [oeeSnapshotKey, setOeeSnapshotKey] = useState("")
  const [downtimeDocuments, setDowntimeDocuments] = useState<DowntimeSavedDocument[]>([])
  const [downtimeSnapshotKey, setDowntimeSnapshotKey] = useState("")

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const mappingsSnapshotKey = `${projectId}:${reportMonthKey}`
    return subscribeItemMappingGroups(projectId, reportMonthKey, (mappings) => {
      setItemMappings(mappings)
      setItemMappingsSnapshotKey(mappingsSnapshotKey)
    })
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) {
      return () => {}
    }
    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    return subscribePlanVsActualTableConfig(projectId, reportMonthKey, (config) => {
      setPvaTableConfig(config)
      setPvaTableConfigSnapshotKey(currentSnapshotKey)
    })
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) {
      return () => {}
    }
    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    return subscribeEepeManualPershiftMonthlyByMonth(projectId, reportMonthKey, (data) => {
      setEepePershiftData(data)
      setEepePershiftSnapshotKey(currentSnapshotKey)
    })
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) {
      return () => {}
    }
    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    return subscribeLhpInputFgPershiftByMonth(projectId, reportMonthKey, (data) => {
      setLhpPershiftData(data)
      setLhpPershiftSnapshotKey(currentSnapshotKey)
    })
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) {
      return () => {}
    }
    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    return subscribeRpWaferAwalByMonth(projectId, reportMonthKey, (data) => {
      setRpAwalData(data)
      setRpAwalSnapshotKey(currentSnapshotKey)
    })
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) {
      return () => {}
    }
    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    return subscribeRpWaferByMonth(projectId, reportMonthKey, (data) => {
      setRpUpdateData(data)
      setRpUpdateSnapshotKey(currentSnapshotKey)
    })
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) {
      return () => {}
    }
    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    return subscribeLhpInputFgByMonth(projectId, reportMonthKey, (data) => {
      setLhpData(data)
      setLhpSnapshotKey(currentSnapshotKey)
    })
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) {
      return () => {}
    }
    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    return subscribeBpRekapBsByMonth(projectId, reportMonthKey, (data) => {
      setBpData(data)
      setBpSnapshotKey(currentSnapshotKey)
    })
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) {
      return () => {}
    }
    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    return subscribeEepeManualMonthlyByMonth(projectId, reportMonthKey, (data) => {
      setEepeData(data)
      setEepeSnapshotKey(currentSnapshotKey)
    })
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) {
      return () => {}
    }
    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    return subscribeOeeEntryByMonth(projectId, reportMonthKey, (data) => {
      setOeeData(data)
      setOeeSnapshotKey(currentSnapshotKey)
    })
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) {
      return () => {}
    }
    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    return subscribeDowntimeByMonth(
      projectId,
      reportMonthKey,
      (data) => {
        setDowntimeDocuments(data)
        setDowntimeSnapshotKey(currentSnapshotKey)
      },
      () => {
        setDowntimeDocuments([])
        setDowntimeSnapshotKey(currentSnapshotKey)
      },
    )
  }, [projectId, reportMonthKey])

  const loading =
    Boolean(snapshotKey) &&
    [
      rpAwalSnapshotKey,
      rpUpdateSnapshotKey,
      lhpSnapshotKey,
      lhpPershiftSnapshotKey,
      bpSnapshotKey,
      eepeSnapshotKey,
      eepePershiftSnapshotKey,
      oeeSnapshotKey,
      downtimeSnapshotKey,
      pvaTableConfigSnapshotKey,
    ].some((key) => key !== snapshotKey)
    || (Boolean(snapshotKey) && itemMappingsSnapshotKey !== snapshotKey)

  const monthDateKeys = useMemo(() => getMonthDateKeys(reportMonthKey), [reportMonthKey])
  const monthDateKeySet = useMemo(() => new Set(monthDateKeys), [monthDateKeys])

  const scopedRpAwal = rpAwalSnapshotKey === snapshotKey ? rpAwalData : null
  const scopedRpUpdate = rpUpdateSnapshotKey === snapshotKey ? rpUpdateData : null
  const scopedLhp = lhpSnapshotKey === snapshotKey ? lhpData : null
  const scopedLhpPershift = lhpPershiftSnapshotKey === snapshotKey ? lhpPershiftData : null
  const scopedBp = bpSnapshotKey === snapshotKey ? bpData : null
  const scopedEepe = eepeSnapshotKey === snapshotKey ? eepeData : null
  const scopedEepePershift = eepePershiftSnapshotKey === snapshotKey ? eepePershiftData : null
  const scopedOee = oeeSnapshotKey === snapshotKey ? oeeData : null
  const scopedPvaTableConfig = pvaTableConfigSnapshotKey === snapshotKey ? pvaTableConfig : null
  const scopedDowntime = useMemo(() => (downtimeSnapshotKey === snapshotKey ? downtimeDocuments : []), [downtimeDocuments, downtimeSnapshotKey, snapshotKey])
  const scopedItemMappings = useMemo(
    () => (itemMappingsSnapshotKey === snapshotKey ? itemMappings : []),
    [itemMappings, itemMappingsSnapshotKey, snapshotKey],
  )
  const pvaCutoffDay = scopedPvaTableConfig?.config.cutoffDay ?? null
  const effectiveSelectedDateKey = useMemo(() => {
    if (!reportMonthKey) return ""
    if (selectedDateKey && monthDateKeySet.has(selectedDateKey)) return selectedDateKey
    return monthDateKeys[0] ?? ""
  }, [monthDateKeySet, monthDateKeys, reportMonthKey, selectedDateKey])

  const effectiveDateRange = useMemo(() => {
    if (dateRangeMode !== "range" || !selectedDateRange?.from) return null
    const fromKey = toDateKey(selectedDateRange.from)
    const toKey = selectedDateRange.to ? toDateKey(selectedDateRange.to) : fromKey
    if (!monthDateKeySet.has(fromKey)) return null
    if (selectedDateRange.to && !monthDateKeySet.has(toKey)) return null
    return { from: fromKey, to: toKey }
  }, [dateRangeMode, monthDateKeySet, selectedDateRange])

  const analysis = useMemo(() => {
    if (!reportMonthKey) return null

    if (dateRangeMode === "range" && effectiveDateRange) {
      return buildDateRangeAnalysisSnapshot({
        monthKey: reportMonthKey,
        startDateKey: effectiveDateRange.from,
        endDateKey: effectiveDateRange.to,
        activeLineNumbers,
        rpAwalData: scopedRpAwal,
        rpUpdateData: scopedRpUpdate,
        lhpData: scopedLhp,
        lhpPershiftData: scopedLhpPershift,
        itemMappings: scopedItemMappings,
        pvaCutoffDay,
        bpData: scopedBp,
        eepeManualData: scopedEepe,
        eepeManualPershiftData: scopedEepePershift,
        oeeEntryData: scopedOee,
        downtimeDocuments: scopedDowntime,
      })
    }

    if (!effectiveSelectedDateKey) return null
    return buildDailyAnalysisSnapshot({
      monthKey: reportMonthKey,
      dateKey: effectiveSelectedDateKey,
      activeLineNumbers,
      rpAwalData: scopedRpAwal,
      rpUpdateData: scopedRpUpdate,
      lhpData: scopedLhp,
      lhpPershiftData: scopedLhpPershift,
      itemMappings: scopedItemMappings,
      pvaCutoffDay,
      bpData: scopedBp,
      eepeManualData: scopedEepe,
      eepeManualPershiftData: scopedEepePershift,
      oeeEntryData: scopedOee,
      downtimeDocuments: scopedDowntime,
    })
  }, [activeLineNumbers, dateRangeMode, effectiveDateRange, effectiveSelectedDateKey, pvaCutoffDay, reportMonthKey, scopedBp, scopedDowntime, scopedEepe, scopedEepePershift, scopedItemMappings, scopedLhp, scopedLhpPershift, scopedOee, scopedRpAwal, scopedRpUpdate])

  const lineOptions = useMemo(() => buildLineOptions(analysis?.lines ?? [], activeLineNumbers), [activeLineNumbers, analysis?.lines])
  const effectiveSelectedLine = useMemo(() => {
    if (selectedLine === "all") return "all"
    return lineOptions.some((option) => option.value === selectedLine) ? selectedLine : "all"
  }, [lineOptions, selectedLine])
  const filteredLines = useMemo(() => {
    if (!analysis) return []
    if (effectiveSelectedLine === "all") return analysis.lines
    return analysis.lines.filter((line) => String(line.lineNumber) === effectiveSelectedLine)
  }, [analysis, effectiveSelectedLine])
  const filteredSections = useMemo(() => {
    if (!analysis) return []
    const selectedLineLabel = effectiveSelectedLine === "all" ? null : `Line ${effectiveSelectedLine.padStart(2, "0")}`
    return analysis.sections.map((section) => {
      const filteredSection = filterSectionRowsByLine(section, selectedLineLabel)
      return projectPlanVsActualSection(filteredSection, {
        hideAwal: hidePvaAwal,
        hideUpdate: hidePvaUpdate,
        hideLhp: hidePvaLhp,
      })
    })
  }, [analysis, effectiveSelectedLine, hidePvaAwal, hidePvaLhp, hidePvaUpdate])
  const visibleSummaryCards = useMemo(() => {
    if (!analysis) return []
    return buildSummaryCardsFromLines(
      filteredLines,
      analysis.availableSourceCount,
      analysis.summaryCards.find((card) => card.key === "bp")?.value ?? null,
      analysis.summaryCards.find((card) => card.key === "eepe")?.value ?? null,
      analysis.summaryCards.find((card) => card.key === "oee-percent")?.value ?? null,
      effectiveSelectedLine === "all",
    )
  }, [analysis, effectiveSelectedLine, filteredLines])
  const visibleLineSummaryColumns = useMemo(() => ANALYSIS_LINE_SUMMARY_COLUMNS, [])
  const visibleLineDetailCards = useMemo(
    () => [
      ["Awal", selectedLineDetail?.rpAwalPlan],
      ["Update", selectedLineDetail?.rpUpdatePlan],
      ["Actual", selectedLineDetail?.lhpActual],
      ["% Awal", computePvaPercent(selectedLineDetail?.rpAwalPlan ?? null, selectedLineDetail?.lhpActual ?? null)],
      ["% Update", computePvaPercent(selectedLineDetail?.rpUpdatePlan ?? null, selectedLineDetail?.lhpActual ?? null)],
      ["BP BS %", selectedLineDetail?.bpTotalBs],
      ["EEPE BS %", selectedLineDetail?.eepeTotalBs],
      ["OEE Reject", selectedLineDetail?.oeeRejects],
      ["OEE Actual Output Kg", selectedLineDetail?.oeeActualOutputKg],
      ["OEE Total %", selectedLineDetail?.oeePercent],
      ["Downtime", selectedLineDetail?.downtimeMinutes],
    ],
    [selectedLineDetail],
  )

  const selectedDate = useMemo(() => parseDateKey(effectiveSelectedDateKey), [effectiveSelectedDateKey])
  const availableDateSet = useMemo(() => new Set(analysis?.availableDates ?? []), [analysis?.availableDates])
  const formattedAvailableDatesLabel = useMemo(() => {
    if (availableDateSet.size === 0) return ""
    return Array.from(availableDateSet).map(formatDateLabel).join(", ")
  }, [availableDateSet])

  if (!reportMonthKey) {
    return (
      <Card>
        <CardContent className="pt-6 text-sm text-muted-foreground">
          Pilih bulan laporan terlebih dahulu untuk membuka tab Analisa.
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
            <Layers3 className="h-4 w-4" />
            Analisa Harian
          </CardTitle>
          <CardDescription>
            {dateRangeMode === "range"
              ? "Gabungkan data produksi untuk rentang tanggal. Persentase dihitung ulang dari total kumulatif, bukan rata-rata sederhana."
              : "Gabungkan RP Awal, RP Update, LHP, LHP Pershift, BP Rekap BS, EEPE Manual, EEPE Manual Pershift, OEE Entry, dan Downtime untuk satu tanggal."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-3">
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,260px)_minmax(0,220px)_minmax(0,220px)] xl:items-end">
              <div className="space-y-1.5">
                <Label>Tanggal</Label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className={cn(
                      "flex-1 rounded-md border px-3 py-2 text-xs font-medium transition-colors",
                      dateRangeMode === "single" ? "border-primary bg-primary/10 text-primary" : "bg-background text-muted-foreground hover:bg-muted/50",
                    )}
                    onClick={() => setDateRangeMode("single")}
                  >
                    Single
                  </button>
                  <button
                    type="button"
                    className={cn(
                      "flex-1 rounded-md border px-3 py-2 text-xs font-medium transition-colors",
                      dateRangeMode === "range" ? "border-primary bg-primary/10 text-primary" : "bg-background text-muted-foreground hover:bg-muted/50",
                    )}
                    onClick={() => setDateRangeMode("range")}
                  >
                    Range
                  </button>
                </div>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="h-10 w-full justify-start text-left font-normal">
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {dateRangeMode === "range"
                        ? formatDateRangeLabel(selectedDateRange)
                        : effectiveSelectedDateKey
                          ? formatDateLabel(effectiveSelectedDateKey)
                          : "Pilih tanggal"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    {dateRangeMode === "range" ? (
                      <Calendar
                        mode="range"
                        selected={selectedDateRange}
                        defaultMonth={selectedDateRange?.from ?? selectedDate ?? parseDateKey(monthDateKeys[0] ?? "")}
                        onSelect={(range) => {
                          setSelectedDateRange(range)
                        }}
                        disabled={(date) => {
                          const nextKey = toDateKey(date)
                          return !monthDateKeySet.has(nextKey)
                        }}
                        initialFocus
                      />
                    ) : (
                      <Calendar
                        mode="single"
                        selected={selectedDate}
                        defaultMonth={selectedDate ?? parseDateKey(monthDateKeys[0] ?? "")}
                        onSelect={(date) => {
                          if (!date) return
                          const nextKey = toDateKey(date)
                          if (monthDateKeySet.has(nextKey)) {
                            setSelectedDateKey(nextKey)
                          }
                        }}
                        disabled={(date) => {
                          const nextKey = toDateKey(date)
                          return !monthDateKeySet.has(nextKey)
                        }}
                        initialFocus
                      />
                    )}
                  </PopoverContent>
                </Popover>
                {dateRangeMode === "range" && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 w-full text-xs"
                    onClick={() => setSelectedDateRange(getWeekToDateRange())}
                  >
                    Week-to-Date
                  </Button>
                )}
              </div>

              <div className="space-y-1.5">
                <Label>Filter Line</Label>
                <Select value={effectiveSelectedLine} onValueChange={setSelectedLine}>
                  <SelectTrigger className="h-10">
                    <SelectValue placeholder="Pilih line" />
                  </SelectTrigger>
                  <SelectContent>
                    {lineOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Informasi</Label>
                <div className="flex gap-2">
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className="hidden h-10 w-full items-center justify-start gap-2 sm:inline-flex xl:justify-center">
                        <Info className="h-4 w-4" />
                        Info Data
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent align="end" className="hidden w-[min(92vw,34rem)] p-4 sm:block">
                      <AnalysisInfoPanel
                        sections={analysis?.sections ?? []}
                        formattedAvailableDatesLabel={formattedAvailableDatesLabel}
                      />
                    </PopoverContent>
                  </Popover>

                  <Button variant="outline" className="h-10 w-full items-center justify-start gap-2 sm:hidden" onClick={() => setIsInfoSheetOpen(true)}>
                    <Info className="h-4 w-4" />
                    Info Data
                  </Button>
                </div>
              </div>
            </div>

            <div className="rounded-lg border bg-muted/20 p-3 sm:p-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div className="space-y-1">
                  <Label className="text-sm">Tampilan PvA</Label>
                  <p className="text-xs text-muted-foreground">Atur metadata sumber yang ingin disembunyikan tanpa mengubah nilai utama plan dan actual.</p>
                </div>

                <div className="flex flex-wrap gap-3 lg:justify-end">
                  <label className="flex min-h-10 items-center gap-2 rounded-md border bg-background px-3 text-xs sm:text-sm">
                    <Checkbox checked={hidePvaAwal} onCheckedChange={(checked) => setHidePvaAwal(Boolean(checked))} />
                    <span>Hide Awal</span>
                  </label>
                  <label className="flex min-h-10 items-center gap-2 rounded-md border bg-background px-3 text-xs sm:text-sm">
                    <Checkbox checked={hidePvaUpdate} onCheckedChange={(checked) => setHidePvaUpdate(Boolean(checked))} />
                    <span>Hide Update</span>
                  </label>
                  <label className="flex min-h-10 items-center gap-2 rounded-md border bg-background px-3 text-xs sm:text-sm">
                    <Checkbox checked={hidePvaLhp} onCheckedChange={(checked) => setHidePvaLhp(Boolean(checked))} />
                    <span>Hide LHP</span>
                  </label>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <Card>
          <CardContent className="flex items-center gap-2 pt-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Memuat semua sumber analisa...
          </CardContent>
        </Card>
      ) : null}

      {!loading && analysis ? (
        <> 
          <div className="grid grid-cols-2 gap-2 sm:gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-10">
            {visibleSummaryCards.map((card) => (
              <Card key={card.key}>
                <CardContent className="space-y-1 p-3 sm:p-4">
                  <p className="text-[10px] sm:text-xs text-muted-foreground">{card.label}</p>
                  <p className="text-xs sm:text-sm font-semibold md:text-base">{formatMetricValue(card.value, card.unit)}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Ringkasan Per Line</CardTitle>
              <CardDescription>
                {"startDateKey" in analysis
                  ? `${formatDateLabel(analysis.startDateKey)} - ${formatDateLabel(analysis.endDateKey)}`
                  : formatDateLabel(analysis.dateKey)}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-md border">
                <AnalysisLineSummaryVirtualTable rows={filteredLines} columns={visibleLineSummaryColumns} onSelectLine={setSelectedLineDetail} />
              </div>
              <p className="mt-3 text-xs text-muted-foreground">Ketuk atau klik baris untuk melihat detail line dalam tampilan ringkas.</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Database className="h-4 w-4" />
                Detail per Sumber
              </CardTitle>
              <CardDescription>
                {dateRangeMode === "range"
                  ? "Data agregat dari semua tanggal dalam rentang terpilih. Setiap baris menunjukkan tanggal asalnya."
                  : "Setiap section menunjukkan data mentah yang relevan untuk tanggal terpilih."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Accordion type="multiple" className="w-full space-y-3">
                {filteredSections.map((section) => (
                  <AccordionItem key={section.key} value={section.key} className="rounded-lg border px-3 sm:px-4">
                    <AccordionTrigger className="gap-4 py-3 text-left hover:no-underline sm:py-4">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{section.label}</span>
                          <Badge variant={section.available ? "secondary" : "outline"}>{section.available ? "Tersedia" : "Belum ada data"}</Badge>
                          <Badge variant="outline">{section.rowCount} baris</Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">{section.description}</p>
                      </div>
                    </AccordionTrigger>
                    <AccordionContent className="space-y-3 pb-4">
                      {section.stats.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {section.stats.map((stat) => (
                            <Badge key={`${section.key}-${stat.label}`} variant="outline" className="rounded-full px-3 py-1">
                              {stat.label}: {stat.value}
                            </Badge>
                          ))}
                        </div>
                      ) : null}

                      <div className="overflow-x-auto rounded-md border">
                        <AnalysisSectionVirtualTable section={section} />
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </CardContent>
          </Card>
        </>
      ) : null}

      <Sheet open={selectedLineDetail !== null} onOpenChange={(open) => !open && setSelectedLineDetail(null)}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader className="px-6 pt-6 sm:px-7">
            <SheetTitle>{selectedLineDetail?.lineLabel ?? "Detail Line"}</SheetTitle>
             <SheetDescription>{effectiveSelectedDateKey ? formatDateLabel(effectiveSelectedDateKey) : "Tanggal belum dipilih"}</SheetDescription>
          </SheetHeader>

          {selectedLineDetail ? (
            <div className="mt-6 grid gap-3 px-6 pb-6 sm:grid-cols-2 sm:px-7">
              {visibleLineDetailCards.map(([label, value]) => (
                <Card key={String(label)}>
                  <CardContent className="space-y-1 p-4">
                    <p className="text-xs text-muted-foreground">{label}</p>
                    <p className="text-sm font-semibold">
                      {label === "OEE Total %" || label === "BP BS %" || label === "EEPE BS %" || label === "% Awal" || label === "% Update"
                        ? formatPercentNumber(value as number | null)
                        : formatCellValue(value as number | null)}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : null}
        </SheetContent>
      </Sheet>

      <Sheet open={isInfoSheetOpen} onOpenChange={setIsInfoSheetOpen}>
        <SheetContent side="bottom" className="h-[80vh] overflow-y-auto sm:hidden">
          <SheetHeader className="px-1 pb-4">
            <SheetTitle className="flex items-center gap-2">
              <Info className="h-4 w-4" />
              Info Data Analisa
            </SheetTitle>
            <SheetDescription>Status sumber dan tanggal tersimpan untuk bulan laporan aktif.</SheetDescription>
          </SheetHeader>

          <div className="px-1 pb-6">
            <AnalysisInfoPanel sections={analysis?.sections ?? []} formattedAvailableDatesLabel={formattedAvailableDatesLabel} />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
