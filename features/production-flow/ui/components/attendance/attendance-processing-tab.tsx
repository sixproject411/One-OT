"use client"

import * as XLSX from "xlsx-js-style"
import { useEffect, useMemo, useRef, useState } from "react"
import { useVirtualizer } from "@tanstack/react-virtual"
import { AlertTriangle, ArrowLeftRight, CheckCircle2, FileSpreadsheet, Filter, GitCompareArrows, Link2, Loader2, Search, Trash2, UserX, Users, X } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { subscribeAttendanceByMonth, type AttendanceSavedDocument } from "@/features/production-flow/data/attendance/attendance-firestore"
import {
  deleteAttendanceHlIdMappingsBatch,
  deleteAttendanceHlIdMapping,
  saveAttendanceHlIdMapping,
  saveAttendanceHlIdMappingsBatch,
  subscribeAttendanceHlIdMappings,
  type AttendanceHlIdMappingRecord,
} from "@/features/production-flow/data/attendance/attendance-hl-id-mapping-firestore"
import { subscribeAttendanceManualByMonth, type AttendanceManualSavedDocument } from "@/features/production-flow/data/attendance/attendance-manual-firestore"
import {
  subscribeEmployeeDatabaseLatest,
  type EmployeeDatabaseSavedDocument,
} from "@/features/production-flow/data/master/employee-database-firestore"
import {
  buildAttendanceBaselineComparison,
  type AttendanceBaselineDetailRow,
  type AttendanceBaselineResultType,
  type AttendanceBaselineStatusClass,
  type AttendanceBaselineSystemRow,
  type AttendanceEmployeeRegistryRow,
} from "@/features/production-flow/ui/lib/attendance/attendance-comparison"
import {
  buildDateFormattedAoA,
  buildExportBaseFilename,
  buildSanitizedCsv,
  downloadTextFile,
  sanitizeSheetNameForExcel,
  type CellValue,
} from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import {
  buildEmployeeSelisihSummary,
  type AttendanceEmployeeSelisihRow,
} from "@/features/production-flow/ui/lib/attendance/attendance-selisih"
import {
  buildHlIdMappingRosters,
  buildHlIdMappingSuggestions,
  type HlIdMappingSuggestionRow,
} from "@/features/production-flow/ui/lib/attendance/attendance-hl-id-mapping"
import {
  buildAttendanceRawComparison,
  buildExcludedDirectCompareEmployeeSummary,
  buildRawCompareEmployeeSummary,
  type ExcludedDirectCompareEmployeeRow,
  type RawCompareDetailRow,
  type RawCompareEmployeeRow,
  type RawCompareResultType,
} from "@/features/production-flow/ui/lib/attendance/attendance-raw-compare"
import {
  buildSystemNotInMasterSummary,
  buildSystemNotInMasterDetailRows,
  type SystemNotInMasterRow,
} from "@/features/production-flow/ui/lib/attendance/attendance-system-not-in-master"
import { useIsMobile } from "@/hooks/use-mobile"
import { useAuth } from "@/lib/firebase/auth-context"
import { cn } from "@/lib/utils"

interface AttendanceProcessingTabProps {
  projectId: string
  reportMonthKey: string
}

type SelisihSortOption = "selisih-desc" | "selisih-asc" | "name" | "system-days" | "manual-days"

const DATE_LABEL_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "long",
  year: "numeric",
})

function formatDateLabel(dateKey: string): string {
  const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return dateKey
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  if (Number.isNaN(date.getTime())) return dateKey
  return DATE_LABEL_FORMATTER.format(date)
}

function getBaselineResultLabel(resultType: AttendanceBaselineResultType): string {
  switch (resultType) {
    case "present-both": return "Present Both"
    case "present-system-only": return "System Only"
    case "present-manual-only": return "Manual Only"
    case "off-both": return "Off Both"
    case "leave-both": return "Leave Both"
    case "status-mismatch": return "Mismatch"
    case "no-record-both": return "No Record"
    case "excluded": return "Excluded"
    default: return resultType
  }
}

function getBaselineResultBadgeClassName(resultType: AttendanceBaselineResultType): string {
  switch (resultType) {
    case "present-both": return "border-emerald-200 bg-emerald-50 text-emerald-700"
    case "present-system-only": return "border-sky-200 bg-sky-50 text-sky-700"
    case "present-manual-only": return "border-violet-200 bg-violet-50 text-violet-700"
    case "off-both": return "border-slate-200 bg-slate-50 text-slate-700"
    case "leave-both": return "border-amber-200 bg-amber-50 text-amber-700"
    case "status-mismatch": return "border-rose-200 bg-rose-50 text-rose-700"
    case "no-record-both": return "border-zinc-200 bg-zinc-50 text-zinc-700"
    case "excluded": return "border-neutral-200 bg-neutral-50 text-neutral-700"
    default: return ""
  }
}

function getRawCompareResultLabel(resultType: RawCompareResultType): string {
  switch (resultType) {
    case "present-both":
      return "Present Both"
    case "present-system-only":
      return "System Only"
    case "present-manual-only":
      return "Manual Only"
    case "system-non-present":
      return "System Non Present"
    default:
      return resultType
  }
}

function getRawCompareResultBadgeClassName(resultType: RawCompareResultType): string {
  switch (resultType) {
    case "present-both":
      return "border-emerald-200 bg-emerald-50 text-emerald-700"
    case "present-system-only":
      return "border-sky-200 bg-sky-50 text-sky-700"
    case "present-manual-only":
      return "border-violet-200 bg-violet-50 text-violet-700"
    case "system-non-present":
      return "border-amber-200 bg-amber-50 text-amber-700"
    default:
      return ""
  }
}

function getRawCompareDailyDelta(row: RawCompareDetailRow): number {
  return (row.systemStatusClass === "present" ? 1 : 0) - (row.manualStatusClass === "present" ? 1 : 0)
}

function getStatusClassLabel(statusClass: AttendanceBaselineStatusClass): string {
  switch (statusClass) {
    case "present": return "Present"
    case "off": return "Off"
    case "leave": return "Leave"
    case "excluded": return "Excluded"
    case "unknown": return "Unknown"
    case "none": return "No Record"
    default: return statusClass
  }
}

function formatSignedDelta(value: number): string {
  if (value > 0) return `+${value}`
  return String(value)
}

function getDeltaTextClassName(value: number): string {
  if (value > 0) return "text-emerald-700"
  if (value < 0) return "text-rose-700"
  return "text-muted-foreground"
}

function getManualLocationLabel(section: string, regu: string, line: string): string {
  const parts = [section, regu ? `Regu ${regu}` : "", line ? `Line ${line}` : ""].filter(Boolean)
  return parts.join(" • ")
}

function hasPresentStatus(row: AttendanceBaselineDetailRow): boolean {
  return row.systemStatusClass === "present" || row.manualStatusClass === "present"
}

function getPresenceBadgeClassName(statusClass: AttendanceBaselineStatusClass): string {
  switch (statusClass) {
    case "present":
      return "border-emerald-200 bg-emerald-50 text-emerald-700"
    case "off":
      return "border-slate-200 bg-slate-50 text-slate-700"
    case "leave":
      return "border-amber-200 bg-amber-50 text-amber-700"
    case "excluded":
      return "border-neutral-200 bg-neutral-50 text-neutral-700"
    case "unknown":
      return "border-rose-200 bg-rose-50 text-rose-700"
    default:
      return "border-zinc-200 bg-zinc-50 text-zinc-700"
  }
}

function downloadExportCsv(aoa: CellValue[][], baseFileName: string): void {
  const csv = buildSanitizedCsv(aoa, "full")
  downloadTextFile(`${baseFileName}.csv`, `\uFEFF${csv}`, "text/csv;charset=utf-8")
}

function downloadExportExcel(aoa: CellValue[][], baseFileName: string, sheetName: string): void {
  const workbook = XLSX.utils.book_new()
  const exportAoa = buildDateFormattedAoA(aoa, "full")
  const worksheet = XLSX.utils.aoa_to_sheet(exportAoa)
  worksheet["!freeze"] = { xSplit: 0, ySplit: 1 }

  const rows = exportAoa.length
  const cols = exportAoa[0]?.length ?? 0
  const colInfos: XLSX.ColInfo[] = []
  for (let c = 0; c < cols; c += 1) {
    let max = 10
    for (let r = 0; r < rows; r += 1) {
      const len = String(exportAoa[r]?.[c] ?? "").length
      if (len + 2 > max) max = len + 2
    }
    colInfos.push({ wch: Math.min(max, 60) })
  }
  worksheet["!cols"] = colInfos

  XLSX.utils.book_append_sheet(workbook, worksheet, sanitizeSheetNameForExcel(sheetName))
  XLSX.writeFile(workbook, `${baseFileName}.xlsx`)
}

function FilterableHeaderCell({
  label,
  options,
  activeFilter,
  onChange,
}: {
  label: string
  options: string[]
  activeFilter: Set<string>
  onChange: (filter: Set<string>) => void
}) {
  const isActive = activeFilter.size > 0
  const allSelected = activeFilter.size === options.length && options.length > 0
  const [optionQuery, setOptionQuery] = useState("")

  const visibleOptions = useMemo(() => {
    if (!optionQuery) return options
    const query = optionQuery.toLowerCase()
    return options.filter((option) => option.toLowerCase().includes(query))
  }, [optionQuery, options])

  function toggleOption(value: string) {
    const next = new Set(activeFilter)
    if (next.has(value)) next.delete(value)
    else next.add(value)
    onChange(next)
  }

  function toggleAll() {
    if (allSelected) onChange(new Set())
    else onChange(new Set(options))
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
                isActive ? "text-primary" : "text-muted-foreground",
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
                  <Button variant="ghost" size="sm" className="h-6 px-1.5 text-[10px]" onClick={clearFilter}>
                    <X className="mr-1 h-3 w-3" /> Clear
                  </Button>
                )}
              </div>
              <div className="mt-1.5 flex gap-1.5">
                <Button variant="outline" size="sm" className="h-6 flex-1 px-1.5 text-[10px]" onClick={toggleAll}>
                  {allSelected ? "Unselect All" : "Select All"}
                </Button>
              </div>
              <div className="mt-2">
                <input
                  type="text"
                  value={optionQuery}
                  onChange={(event) => setOptionQuery(event.target.value)}
                  placeholder={`Cari ${label.toLowerCase()}...`}
                  className="flex h-7 w-full rounded-md border border-input bg-transparent px-2 text-xs shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                />
              </div>
              <div className="mt-2 max-h-[240px] space-y-0.5 overflow-y-auto">
                {visibleOptions.map((option) => (
                  <label key={option} className="flex cursor-pointer items-center gap-2 rounded-sm px-1.5 py-1 hover:bg-accent">
                    <Checkbox checked={activeFilter.has(option)} onCheckedChange={() => toggleOption(option)} className="h-3.5 w-3.5" />
                    <span className="text-xs">{option}</span>
                  </label>
                ))}
                {visibleOptions.length === 0 ? (
                  <div className="px-1.5 py-2 text-xs text-muted-foreground">Tidak ada opsi yang cocok.</div>
                ) : null}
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

export function AttendanceProcessingTab({ projectId, reportMonthKey }: AttendanceProcessingTabProps) {
  const snapshotKey = reportMonthKey ? `${projectId}:${reportMonthKey}` : ""
  const isMobile = useIsMobile()
  const { user, userProfile } = useAuth()
  const [attendanceData, setAttendanceData] = useState<AttendanceSavedDocument | null>(null)
  const [attendanceSnapshotKey, setAttendanceSnapshotKey] = useState("")
  const [manualData, setManualData] = useState<AttendanceManualSavedDocument | null>(null)
  const [manualSnapshotKey, setManualSnapshotKey] = useState("")
  const [employeeDbData, setEmployeeDbData] = useState<EmployeeDatabaseSavedDocument | null>(null)
  const [selectedDateKey, setSelectedDateKey] = useState("")
  const [detailFilter, setDetailFilter] = useState<"all" | AttendanceBaselineResultType>("all")
  const [sectionFilter, setSectionFilter] = useState("all")
  const [reguFilter, setReguFilter] = useState("all")
  const [lineFilter, setLineFilter] = useState("all")
  const [needsReviewFilter, setNeedsReviewFilter] = useState("all")
  const [detailViewTab, setDetailViewTab] = useState<"all" | "present-both" | "present-system-only" | "present-manual-only" | "status-mismatch" | "no-record-both" | "excluded">("all")
  const [isExportingSummaryCsv, setIsExportingSummaryCsv] = useState(false)
  const [isExportingSummaryExcel, setIsExportingSummaryExcel] = useState(false)
  const [isExportingDetailCsv, setIsExportingDetailCsv] = useState(false)
  const [isExportingDetailExcel, setIsExportingDetailExcel] = useState(false)
  const [selectedEmployee, setSelectedEmployee] = useState<AttendanceEmployeeRegistryRow | null>(null)
  const [selisihDateFilter, setSelisihDateFilter] = useState("all")
  const [selisihSearch, setSelisihSearch] = useState("")
  const [selisihSortBy, setSelisihSortBy] = useState<SelisihSortOption>("selisih-desc")
  const [selectedSelisihEmployeeId, setSelectedSelisihEmployeeId] = useState("")
  const [rawCompareDateFilter, setRawCompareDateFilter] = useState("all")
  const [rawCompareSearch, setRawCompareSearch] = useState("")
  const [rawCompareSortBy, setRawCompareSortBy] = useState<SelisihSortOption>("selisih-desc")
  const [selectedRawCompareRowKey, setSelectedRawCompareRowKey] = useState("")
  const [excludedDirectCompareSearch, setExcludedDirectCompareSearch] = useState("")
  const [hlIdMappings, setHlIdMappings] = useState<AttendanceHlIdMappingRecord[]>([])
  const [hlMappingSearch, setHlMappingSearch] = useState("")
  const [hlSuggestionSearch, setHlSuggestionSearch] = useState("")
  const [selectedHlMappingKeys, setSelectedHlMappingKeys] = useState<string[]>([])
  const [selectedHlSuggestionKeys, setSelectedHlSuggestionKeys] = useState<string[]>([])
  const [manualSystemId, setManualSystemId] = useState("")
  const [manualManualId, setManualManualId] = useState("")
  const [isSavingHlMapping, setIsSavingHlMapping] = useState(false)
  const [deletingHlMappingId, setDeletingHlMappingId] = useState("")
  const [isDeletingHlMappings, setIsDeletingHlMappings] = useState(false)
  const [systemNotInMasterSearch, setSystemNotInMasterSearch] = useState("")
  const [selectedNotInMasterId, setSelectedNotInMasterId] = useState("")
  const [isExportingRawCompareSummaryCsv, setIsExportingRawCompareSummaryCsv] = useState(false)
  const [isExportingRawCompareSummaryExcel, setIsExportingRawCompareSummaryExcel] = useState(false)
  const [isExportingRawCompareEmployeeCsv, setIsExportingRawCompareEmployeeCsv] = useState(false)
  const [isExportingRawCompareEmployeeExcel, setIsExportingRawCompareEmployeeExcel] = useState(false)
  const [isExportingSelisihCsv, setIsExportingSelisihCsv] = useState(false)
  const [isExportingSelisihExcel, setIsExportingSelisihExcel] = useState(false)
  const [isExportingSystemNotInMasterCsv, setIsExportingSystemNotInMasterCsv] = useState(false)
  const [isExportingSystemNotInMasterExcel, setIsExportingSystemNotInMasterExcel] = useState(false)
  const [isExportingHlMappingCsv, setIsExportingHlMappingCsv] = useState(false)
  const [isExportingHlMappingExcel, setIsExportingHlMappingExcel] = useState(false)
  const [isExportingHlSuggestionCsv, setIsExportingHlSuggestionCsv] = useState(false)
  const [isExportingHlSuggestionExcel, setIsExportingHlSuggestionExcel] = useState(false)

  useEffect(() => {
    if (!reportMonthKey) return () => {}

    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    const unsubscribe = subscribeAttendanceByMonth(projectId, reportMonthKey, (data) => {
      setAttendanceData(data)
      setAttendanceSnapshotKey(currentSnapshotKey)
    })
    return unsubscribe
  }, [projectId, reportMonthKey])

  useEffect(() => {
    return subscribeAttendanceHlIdMappings(projectId, setHlIdMappings)
  }, [projectId])

  useEffect(() => {
    if (!reportMonthKey) return () => {}

    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    const unsubscribe = subscribeAttendanceManualByMonth(projectId, reportMonthKey, (data) => {
      setManualData(data)
      setManualSnapshotKey(currentSnapshotKey)
    })
    return unsubscribe
  }, [projectId, reportMonthKey])

  useEffect(() => {
    return subscribeEmployeeDatabaseLatest(projectId, setEmployeeDbData)
  }, [projectId])

  const isAttendanceLoading = Boolean(snapshotKey) && attendanceSnapshotKey !== snapshotKey
  const isManualLoading = Boolean(snapshotKey) && manualSnapshotKey !== snapshotKey
  const isLoading = isAttendanceLoading || isManualLoading

  const scopedAttendance = reportMonthKey && attendanceSnapshotKey === snapshotKey ? attendanceData : null
  const scopedManual = reportMonthKey && manualSnapshotKey === snapshotKey ? manualData : null

  const comparison = useMemo(
    () => buildAttendanceBaselineComparison({
      masterEmployeeAoa: employeeDbData?.aoa ?? null,
      attendanceAoa: scopedAttendance?.aoa ?? null,
      manualAoa: scopedManual?.aoa ?? null,
      hlIdMappings,
    }),
    [employeeDbData?.aoa, hlIdMappings, scopedAttendance?.aoa, scopedManual?.aoa],
  )
  const rawComparison = useMemo(
    () => buildAttendanceRawComparison(scopedAttendance?.aoa ?? null, scopedManual?.aoa ?? null, hlIdMappings),
    [hlIdMappings, scopedAttendance?.aoa, scopedManual?.aoa],
  )
  const hlIdMappingSuggestions = useMemo(
    () => buildHlIdMappingSuggestions(scopedAttendance?.aoa ?? null, scopedManual?.aoa ?? null, hlIdMappings),
    [hlIdMappings, scopedAttendance?.aoa, scopedManual?.aoa],
  )
  const hlIdMappingRosters = useMemo(
    () => buildHlIdMappingRosters(scopedAttendance?.aoa ?? null, scopedManual?.aoa ?? null),
    [scopedAttendance?.aoa, scopedManual?.aoa],
  )

  const allDateOptions = useMemo(() => comparison.allDates, [comparison.allDates])

  const effectiveSelectedDateKey = useMemo(() => {
    if (selectedDateKey === "all") return "all"
    if (selectedDateKey && allDateOptions.includes(selectedDateKey)) return selectedDateKey
    if (allDateOptions.length > 0) return allDateOptions[0]
    return "all"
  }, [allDateOptions, selectedDateKey])

  const filteredSummaryRows = useMemo(() => {
    return comparison.summaryRows.filter((row) => {
      if (effectiveSelectedDateKey !== "all" && row.dateKey !== effectiveSelectedDateKey) return false
      return true
    })
  }, [comparison.summaryRows, effectiveSelectedDateKey])

  const activeDetailRows = useMemo(() => {
    const targetDateKeys = effectiveSelectedDateKey === "all"
      ? filteredSummaryRows.map((row) => row.dateKey)
      : [effectiveSelectedDateKey]

    const rows = targetDateKeys.flatMap((dateKey) => comparison.detailsByDate[dateKey] ?? [])
    return rows.filter((row) => {
      if (detailFilter !== "all" && row.resultType !== detailFilter) return false
      if (sectionFilter !== "all" && row.manualSection !== sectionFilter) return false
      if (reguFilter !== "all" && row.manualRegu !== reguFilter) return false
      if (lineFilter !== "all" && row.manualLine !== lineFilter) return false
      if (needsReviewFilter !== "all" && row.manualNeedsReview !== needsReviewFilter) return false
      return true
    })
  }, [comparison.detailsByDate, detailFilter, effectiveSelectedDateKey, filteredSummaryRows, lineFilter, needsReviewFilter, reguFilter, sectionFilter])

  const visibleDetailRows = useMemo(() => {
    switch (detailViewTab) {
      case "present-both":
      case "present-system-only":
      case "present-manual-only":
      case "status-mismatch":
      case "no-record-both":
      case "excluded":
        return activeDetailRows.filter((row) => row.resultType === detailViewTab)
      default:
        return activeDetailRows
    }
  }, [activeDetailRows, detailViewTab])

  const exportSourceFileName = scopedAttendance?.metadata.fileName ?? scopedManual?.metadata.fileName ?? `attendance-compare-${reportMonthKey}.xlsx`

  const summaryExportAoa = useMemo<CellValue[][]>(() => {
    const header: CellValue[] = [
      "Tanggal",
      "Eligible Employees",
      "System Present",
      "Manual Present",
      "Selisih",
      "Present Both",
      "System Only",
      "Manual Only",
      "Off Both",
      "Leave Both",
      "Mismatch",
      "No Record",
      "Excluded",
      "Unknown System",
      "Unknown Manual",
    ]

    const rows: CellValue[][] = filteredSummaryRows.map((row) => [
      row.dateKey,
      row.eligibleCount,
      row.systemPresentCount,
      row.manualPresentCount,
      row.systemPresentCount - row.manualPresentCount,
      row.presentBothCount,
      row.presentSystemOnlyCount,
      row.presentManualOnlyCount,
      row.offBothCount,
      row.leaveBothCount,
      row.statusMismatchCount,
      row.noRecordBothCount,
      row.excludedCount,
      row.unknownSystemCount,
      row.unknownManualCount,
    ])

    return [header, ...rows]
  }, [filteredSummaryRows])

  const detailExportAoa = useMemo<CellValue[][]>(() => {
    const header: CellValue[] = [
      "Tanggal",
      "Employee ID",
      "Employee Name",
      "Result",
      "Source Type",
      "Employment Status",
      "Work Group",
      "System Status",
      "System Shift",
      "System Work Hours",
      "Manual Status",
      "Manual Section",
      "Manual Regu",
      "Manual Line",
      "Manual Work Hours",
      "Needs Review",
      "Reason",
    ]

    const rows: CellValue[][] = visibleDetailRows.map((row) => [
      row.dateKey,
      row.employeeId,
      row.employeeName,
      getBaselineResultLabel(row.resultType),
      row.sourceType,
      row.employmentStatus,
      row.workGroup,
      row.systemStatusRaw,
      row.systemShiftName,
      row.systemWorkHours,
      row.manualStatusRaw,
      row.manualSection,
      row.manualRegu,
      row.manualLine,
      row.manualWorkHours,
      row.manualNeedsReview,
      row.reason,
    ])

    return [header, ...rows]
  }, [visibleDetailRows])

  const summaryTotals = useMemo(() => {
    return filteredSummaryRows.reduce(
      (acc, row) => {
        acc.systemPresentCount += row.systemPresentCount
        acc.manualPresentCount += row.manualPresentCount
        acc.presentGapCount += row.systemPresentCount - row.manualPresentCount
        acc.eligibleCount += row.eligibleCount
        acc.presentBothCount += row.presentBothCount
        acc.presentSystemOnlyCount += row.presentSystemOnlyCount
        acc.presentManualOnlyCount += row.presentManualOnlyCount
        acc.noRecordBothCount += row.noRecordBothCount
        return acc
      },
      {
        eligibleCount: 0,
        systemPresentCount: 0,
        manualPresentCount: 0,
        presentGapCount: 0,
        presentBothCount: 0,
        presentSystemOnlyCount: 0,
        presentManualOnlyCount: 0,
        noRecordBothCount: 0,
      },
    )
  }, [filteredSummaryRows])

  const sectionOptions = useMemo(
    () => Array.from(new Set(activeDetailRows.map((row) => row.manualSection).filter(Boolean))).sort(),
    [activeDetailRows],
  )
  const reguOptions = useMemo(
    () => Array.from(new Set(activeDetailRows.map((row) => row.manualRegu).filter(Boolean))).sort(),
    [activeDetailRows],
  )
  const lineOptions = useMemo(
    () => Array.from(new Set(activeDetailRows.map((row) => row.manualLine).filter(Boolean))).sort(),
    [activeDetailRows],
  )

  const effectiveSelisihDateKey = useMemo(() => {
    if (selisihDateFilter === "all") return "all"
    if (comparison.allDates.includes(selisihDateFilter)) return selisihDateFilter
    return "all"
  }, [comparison.allDates, selisihDateFilter])

  const selisihDetailsByDate = useMemo(() => {
    if (effectiveSelisihDateKey === "all") return comparison.detailsByDate
    return { [effectiveSelisihDateKey]: comparison.detailsByDate[effectiveSelisihDateKey] ?? [] }
  }, [comparison.detailsByDate, effectiveSelisihDateKey])

  const employeeSelisihRows = useMemo(
    () => buildEmployeeSelisihSummary(selisihDetailsByDate),
    [selisihDetailsByDate],
  )

  const filteredEmployeeSelisihRows = useMemo(() => {
    const query = selisihSearch.trim().toLowerCase()
    if (!query) return employeeSelisihRows
    return employeeSelisihRows.filter((row) => {
      const haystack = [
        row.employeeId,
        row.employeeName,
        row.workGroup,
        row.manualSection,
        row.manualRegu,
        row.manualLine,
      ]
        .join(" ")
        .toLowerCase()
      return haystack.includes(query)
    })
  }, [employeeSelisihRows, selisihSearch])

  const sortedEmployeeSelisihRows = useMemo(() => {
    const rows = [...filteredEmployeeSelisihRows]
    rows.sort((left, right) => {
      switch (selisihSortBy) {
        case "selisih-asc":
          if (left.selisihDays !== right.selisihDays) return left.selisihDays - right.selisihDays
          break
        case "name":
          return left.employeeName.localeCompare(right.employeeName, "id-ID")
        case "system-days":
          if (right.systemPresentDays !== left.systemPresentDays) return right.systemPresentDays - left.systemPresentDays
          break
        case "manual-days":
          if (right.manualPresentDays !== left.manualPresentDays) return right.manualPresentDays - left.manualPresentDays
          break
        default:
          if (right.selisihDays !== left.selisihDays) return right.selisihDays - left.selisihDays
          break
      }
      if (right.systemPresentDays !== left.systemPresentDays) return right.systemPresentDays - left.systemPresentDays
      return left.employeeName.localeCompare(right.employeeName, "id-ID")
    })
    return rows
  }, [filteredEmployeeSelisihRows, selisihSortBy])

  const selectedSelisihSummaryRow = useMemo(
    () => sortedEmployeeSelisihRows.find((row) => row.employeeId === selectedSelisihEmployeeId) ?? null,
    [selectedSelisihEmployeeId, sortedEmployeeSelisihRows],
  )

  const selectedSelisihDetailRows = useMemo(() => {
    if (!selectedSelisihEmployeeId) return []
    const dateKeys = effectiveSelisihDateKey === "all" ? comparison.allDates : [effectiveSelisihDateKey]
    return dateKeys
      .flatMap((dateKey) => comparison.detailsByDate[dateKey] ?? [])
      .filter((row) => row.employeeId === selectedSelisihEmployeeId && hasPresentStatus(row))
      .sort((left, right) => left.dateKey.localeCompare(right.dateKey))
  }, [comparison.allDates, comparison.detailsByDate, effectiveSelisihDateKey, selectedSelisihEmployeeId])

  const employeeSelisihTotals = useMemo(() => {
    return sortedEmployeeSelisihRows.reduce(
      (acc, row) => {
        acc.employeeCount += 1
        acc.systemPresentDays += row.systemPresentDays
        acc.manualPresentDays += row.manualPresentDays
        acc.selisihDays += row.selisihDays
        return acc
      },
      {
        employeeCount: 0,
        systemPresentDays: 0,
        manualPresentDays: 0,
        selisihDays: 0,
      },
    )
  }, [sortedEmployeeSelisihRows])

  const effectiveRawCompareDateKey = useMemo(() => {
    if (rawCompareDateFilter === "all") return "all"
    if (rawComparison.allDates.includes(rawCompareDateFilter)) return rawCompareDateFilter
    return "all"
  }, [rawCompareDateFilter, rawComparison.allDates])

  const filteredRawCompareSummaryRows = useMemo(() => {
    return rawComparison.summaryRows.filter((row) => {
      if (effectiveRawCompareDateKey !== "all" && row.dateKey !== effectiveRawCompareDateKey) return false
      return true
    })
  }, [effectiveRawCompareDateKey, rawComparison.summaryRows])

  const rawCompareDetailsByDate = useMemo(() => {
    if (effectiveRawCompareDateKey === "all") return rawComparison.detailsByDate
    return { [effectiveRawCompareDateKey]: rawComparison.detailsByDate[effectiveRawCompareDateKey] ?? [] }
  }, [effectiveRawCompareDateKey, rawComparison.detailsByDate])

  const rawCompareEmployeeRows = useMemo(
    () => buildRawCompareEmployeeSummary(rawCompareDetailsByDate),
    [rawCompareDetailsByDate],
  )
  const excludedDirectCompareRows = useMemo(
    () => buildExcludedDirectCompareEmployeeSummary(scopedAttendance?.aoa ?? null),
    [scopedAttendance?.aoa],
  )

  const filteredRawCompareEmployeeRows = useMemo(() => {
    const query = rawCompareSearch.trim().toLowerCase()
    if (!query) return rawCompareEmployeeRows
    return rawCompareEmployeeRows.filter((row) => {
      const haystack = [
        row.employeeId,
        row.employeeName,
        row.systemWorkGroupName,
        row.systemEmploymentStatus,
        row.manualSection,
        row.manualRegu,
        row.manualLine,
      ]
        .join(" ")
        .toLowerCase()
      return haystack.includes(query)
    })
  }, [rawCompareEmployeeRows, rawCompareSearch])

  const sortedRawCompareEmployeeRows = useMemo(() => {
    const rows = [...filteredRawCompareEmployeeRows]
    rows.sort((left, right) => {
      switch (rawCompareSortBy) {
        case "selisih-asc":
          if (left.selisihDays !== right.selisihDays) return left.selisihDays - right.selisihDays
          break
        case "name":
          return left.employeeName.localeCompare(right.employeeName, "id-ID")
        case "system-days":
          if (right.systemPresentDays !== left.systemPresentDays) return right.systemPresentDays - left.systemPresentDays
          break
        case "manual-days":
          if (right.manualPresentDays !== left.manualPresentDays) return right.manualPresentDays - left.manualPresentDays
          break
        default:
          if (right.selisihDays !== left.selisihDays) return right.selisihDays - left.selisihDays
          break
      }
      if (right.systemPresentDays !== left.systemPresentDays) return right.systemPresentDays - left.systemPresentDays
      return left.employeeName.localeCompare(right.employeeName, "id-ID")
    })
    return rows
  }, [filteredRawCompareEmployeeRows, rawCompareSortBy])

  const filteredExcludedDirectCompareRows = useMemo(() => {
    const query = excludedDirectCompareSearch.trim().toLowerCase()
    if (!query) return excludedDirectCompareRows
    return excludedDirectCompareRows.filter((row) => {
      return [
        row.employeeId,
        row.employeeName,
        row.jobTitleName,
        row.workGroupName,
        row.employmentStatus,
      ].some((value) => value.toLowerCase().includes(query))
    })
  }, [excludedDirectCompareRows, excludedDirectCompareSearch])

  const selectedRawCompareEmployeeRow = useMemo(
    () => sortedRawCompareEmployeeRows.find((row) => row.rowKey === selectedRawCompareRowKey) ?? null,
    [selectedRawCompareRowKey, sortedRawCompareEmployeeRows],
  )

  const selectedRawCompareDetailRows = useMemo(() => {
    if (!selectedRawCompareRowKey) return []
    const dateKeys = effectiveRawCompareDateKey === "all" ? rawComparison.allDates : [effectiveRawCompareDateKey]
    return dateKeys
      .flatMap((dateKey) => rawComparison.detailsByDate[dateKey] ?? [])
      .filter((row) => row.rowKey === selectedRawCompareRowKey)
      .sort((left, right) => left.dateKey.localeCompare(right.dateKey))
  }, [effectiveRawCompareDateKey, rawComparison.allDates, rawComparison.detailsByDate, selectedRawCompareRowKey])

  const rawCompareSummaryTotals = useMemo(() => {
    return filteredRawCompareSummaryRows.reduce(
      (acc, row) => {
        acc.systemPresentCount += row.systemPresentCount
        acc.manualPresentCount += row.manualPresentCount
        acc.systemNonPresentCount += row.systemNonPresentCount
        acc.presentBothCount += row.presentBothCount
        acc.presentSystemOnlyCount += row.presentSystemOnlyCount
        acc.presentManualOnlyCount += row.presentManualOnlyCount
        acc.presentGapCount += row.systemPresentCount - row.manualPresentCount
        return acc
      },
      {
        systemPresentCount: 0,
        manualPresentCount: 0,
        systemNonPresentCount: 0,
        presentBothCount: 0,
        presentSystemOnlyCount: 0,
        presentManualOnlyCount: 0,
        presentGapCount: 0,
      },
    )
  }, [filteredRawCompareSummaryRows])

  const rawCompareEmployeeTotals = useMemo(() => {
    return sortedRawCompareEmployeeRows.reduce(
      (acc, row) => {
        acc.employeeCount += 1
        acc.systemPresentDays += row.systemPresentDays
        acc.manualPresentDays += row.manualPresentDays
        acc.systemNonPresentDays += row.systemNonPresentDays
        acc.selisihDays += row.selisihDays
        return acc
      },
      {
        employeeCount: 0,
        systemPresentDays: 0,
        manualPresentDays: 0,
        systemNonPresentDays: 0,
        selisihDays: 0,
      },
    )
  }, [sortedRawCompareEmployeeRows])

  const excludedDirectCompareTotals = useMemo(() => {
    return filteredExcludedDirectCompareRows.reduce(
      (acc, row) => {
        acc.employeeCount += 1
        acc.totalRecords += row.totalRecords
        acc.presentRecords += row.presentRecords
        return acc
      },
      { employeeCount: 0, totalRecords: 0, presentRecords: 0 },
    )
  }, [filteredExcludedDirectCompareRows])

  const hlSystemRosterMap = useMemo(
    () => new Map(hlIdMappingRosters.systemEmployees.map((row) => [row.employeeId, row])),
    [hlIdMappingRosters.systemEmployees],
  )
  const hlManualRosterMap = useMemo(
    () => new Map(hlIdMappingRosters.manualEmployees.map((row) => [row.employeeId, row])),
    [hlIdMappingRosters.manualEmployees],
  )

  const filteredHlIdMappings = useMemo(() => {
    const query = hlMappingSearch.trim().toLowerCase()
    if (!query) return hlIdMappings
    return hlIdMappings.filter((row) => {
      return [row.systemId, row.systemName, row.manualId, row.manualName]
        .some((value) => value.toLowerCase().includes(query))
    })
  }, [hlIdMappings, hlMappingSearch])

  const visibleHlMappingKeys = useMemo(
    () => filteredHlIdMappings.map((row) => row.systemId),
    [filteredHlIdMappings],
  )

  const selectedHlMappingCount = useMemo(
    () => selectedHlMappingKeys.filter((key) => visibleHlMappingKeys.includes(key)).length,
    [selectedHlMappingKeys, visibleHlMappingKeys],
  )

  const allVisibleHlMappingsSelected = useMemo(
    () => visibleHlMappingKeys.length > 0 && visibleHlMappingKeys.every((key) => selectedHlMappingKeys.includes(key)),
    [selectedHlMappingKeys, visibleHlMappingKeys],
  )

  const filteredHlIdMappingSuggestions = useMemo(() => {
    const query = hlSuggestionSearch.trim().toLowerCase()
    if (!query) return hlIdMappingSuggestions
    return hlIdMappingSuggestions.filter((row) => {
      return [row.systemId, row.systemName, row.manualId, row.manualName, row.systemWorkGroupName, row.manualSection, row.manualRegu, row.manualLine]
        .some((value) => value.toLowerCase().includes(query))
    })
  }, [hlIdMappingSuggestions, hlSuggestionSearch])

  const visibleHlSuggestionKeys = useMemo(
    () => filteredHlIdMappingSuggestions.map((row) => getHlSuggestionKey(row)),
    [filteredHlIdMappingSuggestions],
  )

  const selectedHlSuggestionCount = useMemo(
    () => selectedHlSuggestionKeys.filter((key) => visibleHlSuggestionKeys.includes(key)).length,
    [selectedHlSuggestionKeys, visibleHlSuggestionKeys],
  )

  const allVisibleHlSuggestionsSelected = useMemo(
    () => visibleHlSuggestionKeys.length > 0 && visibleHlSuggestionKeys.every((key) => selectedHlSuggestionKeys.includes(key)),
    [selectedHlSuggestionKeys, visibleHlSuggestionKeys],
  )

  const hlIdMappingTotals = useMemo(() => {
    const mappedSystemIds = new Set(hlIdMappings.map((row) => row.systemId))
    return {
      mappedCount: hlIdMappings.length,
      suggestionCount: hlIdMappingSuggestions.length,
      systemHlCount: hlIdMappingRosters.systemEmployees.length,
      manualHlCount: hlIdMappingRosters.manualEmployees.length,
      unmappedSystemCount: hlIdMappingRosters.systemEmployees.filter((row) => !mappedSystemIds.has(row.employeeId)).length,
    }
  }, [hlIdMappingRosters.manualEmployees.length, hlIdMappingRosters.systemEmployees, hlIdMappingSuggestions.length, hlIdMappings])

  const systemNotInMasterRows = useMemo(
    () => buildSystemNotInMasterSummary(employeeDbData?.aoa ?? null, scopedAttendance?.aoa ?? null),
    [employeeDbData?.aoa, scopedAttendance?.aoa],
  )

  const filteredSystemNotInMasterRows = useMemo(() => {
    if (!systemNotInMasterSearch.trim()) return systemNotInMasterRows
    const query = systemNotInMasterSearch.toLowerCase()
    return systemNotInMasterRows.filter((row) => {
      return (
        row.employeeId.toLowerCase().includes(query) ||
        row.employeeName.toLowerCase().includes(query) ||
        row.workGroupName.toLowerCase().includes(query)
      )
    })
  }, [systemNotInMasterRows, systemNotInMasterSearch])

  const selectedNotInMasterRow = useMemo(
    () => filteredSystemNotInMasterRows.find((row) => row.employeeId === selectedNotInMasterId) ?? null,
    [filteredSystemNotInMasterRows, selectedNotInMasterId],
  )

  const selectedNotInMasterDetailRows = useMemo(() => {
    if (!selectedNotInMasterId) return []
    return buildSystemNotInMasterDetailRows(employeeDbData?.aoa ?? null, scopedAttendance?.aoa ?? null, selectedNotInMasterId)
  }, [employeeDbData?.aoa, scopedAttendance?.aoa, selectedNotInMasterId])

  const systemNotInMasterTotals = useMemo(() => {
    return filteredSystemNotInMasterRows.reduce(
      (acc, row) => {
        acc.employeeCount += 1
        acc.totalDates += row.totalDates
        acc.presentDates += row.presentDates
        return acc
      },
      { employeeCount: 0, totalDates: 0, presentDates: 0 },
    )
  }, [filteredSystemNotInMasterRows])

  const selisihExportAoa = useMemo<CellValue[][]>(() => {
    const header: CellValue[] = [
      "Employee ID", "Employee Name", "Source Type", "Employment Status",
      "Work Group", "Section", "Regu", "Line",
      "System Present", "Manual Present", "Selisih",
    ]
    const rows = sortedEmployeeSelisihRows.map((row) => [
      row.employeeId, row.employeeName, row.sourceType, row.employmentStatus,
      row.workGroup,
      row.manualSection || "-", row.manualRegu || "-", row.manualLine || "-",
      row.systemPresentDays, row.manualPresentDays, row.selisihDays,
    ])
    return [header, ...rows]
  }, [sortedEmployeeSelisihRows])

  const rawCompareSummaryExportAoa = useMemo<CellValue[][]>(() => {
    const header: CellValue[] = [
      "Tanggal",
      "System Present",
      "Manual Present",
      "Selisih",
      "System Non Present",
      "Present Both",
      "Present System Only",
      "Present Manual Only",
    ]
    const rows = filteredRawCompareSummaryRows.map((row) => [
      row.dateKey,
      row.systemPresentCount,
      row.manualPresentCount,
      row.systemPresentCount - row.manualPresentCount,
      row.systemNonPresentCount,
      row.presentBothCount,
      row.presentSystemOnlyCount,
      row.presentManualOnlyCount,
    ])
    return [header, ...rows]
  }, [filteredRawCompareSummaryRows])

  const rawCompareEmployeeExportAoa = useMemo<CellValue[][]>(() => {
    const header: CellValue[] = [
      "Employee ID",
      "Employee Name",
      "System Work Group",
      "System Employment Status",
      "Manual Section",
      "Manual Regu",
      "Manual Line",
      "System Present",
      "Manual Present",
      "System Non Present",
      "Selisih",
      "Total Days",
    ]
    const rows = sortedRawCompareEmployeeRows.map((row) => [
      row.employeeId || "-",
      row.employeeName,
      row.systemWorkGroupName || "-",
      row.systemEmploymentStatus || "-",
      row.manualSection || "-",
      row.manualRegu || "-",
      row.manualLine || "-",
      row.systemPresentDays,
      row.manualPresentDays,
      row.systemNonPresentDays,
      row.selisihDays,
      row.totalDays,
    ])
    return [header, ...rows]
  }, [sortedRawCompareEmployeeRows])

  const systemNotInMasterExportAoa = useMemo<CellValue[][]>(() => {
    const header: CellValue[] = [
      "Employee ID", "Employee Name", "Work Group", "Employment Status",
      "Shift", "Total Records", "Present Records", "Earliest Date", "Latest Date",
    ]
    const rows = filteredSystemNotInMasterRows.map((row) => [
      row.employeeId, row.employeeName, row.workGroupName, row.employmentStatus,
      row.shiftName, row.totalDates, row.presentDates, row.earliestDate, row.latestDate,
    ])
    return [header, ...rows]
  }, [filteredSystemNotInMasterRows])

  const hlMappingExportAoa = useMemo<CellValue[][]>(() => {
    const header: CellValue[] = [
      "System ID",
      "System Name",
      "Manual ID",
      "Manual Name",
      "Similarity Score",
    ]
    const rows = filteredHlIdMappings.map((row) => [
      row.systemId,
      row.systemName || "-",
      row.manualId,
      row.manualName || "-",
      row.similarityScore === null ? "-" : Number((row.similarityScore * 100).toFixed(0)),
    ])
    return [header, ...rows]
  }, [filteredHlIdMappings])

  const hlSuggestionExportAoa = useMemo<CellValue[][]>(() => {
    const header: CellValue[] = [
      "System ID",
      "System Name",
      "System Work Group",
      "Manual ID",
      "Manual Name",
      "Manual Section",
      "Manual Regu",
      "Manual Line",
      "Similarity Score",
      "Confidence",
    ]
    const rows = filteredHlIdMappingSuggestions.map((row) => [
      row.systemId,
      row.systemName,
      row.systemWorkGroupName || "-",
      row.manualId,
      row.manualName,
      row.manualSection || "-",
      row.manualRegu || "-",
      row.manualLine || "-",
      Number((row.similarityScore * 100).toFixed(0)),
      row.confidence,
    ])
    return [header, ...rows]
  }, [filteredHlIdMappingSuggestions])

  async function handleExportSelisihCsv() {
    if (selisihExportAoa.length <= 1 || isExportingSelisihCsv) return
    setIsExportingSelisihCsv(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportCsv(selisihExportAoa, buildExportBaseFilename(exportSourceFileName, "Selisih Karyawan"))
    setIsExportingSelisihCsv(false)
    toast.success("CSV Selisih Karyawan berhasil di-export")
  }

  async function handleExportSelisihExcel() {
    if (selisihExportAoa.length <= 1 || isExportingSelisihExcel) return
    setIsExportingSelisihExcel(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportExcel(selisihExportAoa, buildExportBaseFilename(exportSourceFileName, "Selisih Karyawan"), "Selisih Karyawan")
    setIsExportingSelisihExcel(false)
    toast.success("Excel Selisih Karyawan berhasil di-export")
  }

  async function handleExportSystemNotInMasterCsv() {
    if (systemNotInMasterExportAoa.length <= 1 || isExportingSystemNotInMasterCsv) return
    setIsExportingSystemNotInMasterCsv(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportCsv(systemNotInMasterExportAoa, buildExportBaseFilename(exportSourceFileName, "System Belum Terdaftar"))
    setIsExportingSystemNotInMasterCsv(false)
    toast.success("CSV System Belum Terdaftar berhasil di-export")
  }

  async function handleExportSystemNotInMasterExcel() {
    if (systemNotInMasterExportAoa.length <= 1 || isExportingSystemNotInMasterExcel) return
    setIsExportingSystemNotInMasterExcel(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportExcel(systemNotInMasterExportAoa, buildExportBaseFilename(exportSourceFileName, "System Belum Terdaftar"), "System Belum Terdaftar")
    setIsExportingSystemNotInMasterExcel(false)
    toast.success("Excel System Belum Terdaftar berhasil di-export")
  }

  async function handleExportHlMappingCsv() {
    if (hlMappingExportAoa.length <= 1 || isExportingHlMappingCsv) return
    setIsExportingHlMappingCsv(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportCsv(hlMappingExportAoa, buildExportBaseFilename(exportSourceFileName, "HL Mapping Tersimpan"))
    setIsExportingHlMappingCsv(false)
    toast.success("CSV Mapping Tersimpan berhasil di-export")
  }

  async function handleExportHlMappingExcel() {
    if (hlMappingExportAoa.length <= 1 || isExportingHlMappingExcel) return
    setIsExportingHlMappingExcel(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportExcel(hlMappingExportAoa, buildExportBaseFilename(exportSourceFileName, "HL Mapping Tersimpan"), "HL Mapping Tersimpan")
    setIsExportingHlMappingExcel(false)
    toast.success("Excel Mapping Tersimpan berhasil di-export")
  }

  async function handleExportHlSuggestionCsv() {
    if (hlSuggestionExportAoa.length <= 1 || isExportingHlSuggestionCsv) return
    setIsExportingHlSuggestionCsv(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportCsv(hlSuggestionExportAoa, buildExportBaseFilename(exportSourceFileName, "HL Mapping Suggestion"))
    setIsExportingHlSuggestionCsv(false)
    toast.success("CSV Saran Pemetaan Otomatis berhasil di-export")
  }

  async function handleExportHlSuggestionExcel() {
    if (hlSuggestionExportAoa.length <= 1 || isExportingHlSuggestionExcel) return
    setIsExportingHlSuggestionExcel(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportExcel(hlSuggestionExportAoa, buildExportBaseFilename(exportSourceFileName, "HL Mapping Suggestion"), "HL Mapping Suggestion")
    setIsExportingHlSuggestionExcel(false)
    toast.success("Excel Saran Pemetaan Otomatis berhasil di-export")
  }

  async function handleExportRawCompareSummaryCsv() {
    if (rawCompareSummaryExportAoa.length <= 1 || isExportingRawCompareSummaryCsv) return
    setIsExportingRawCompareSummaryCsv(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportCsv(rawCompareSummaryExportAoa, buildExportBaseFilename(exportSourceFileName, "Perbandingan Langsung Summary"))
    setIsExportingRawCompareSummaryCsv(false)
    toast.success("CSV Perbandingan Langsung Summary berhasil di-export")
  }

  async function handleExportRawCompareSummaryExcel() {
    if (rawCompareSummaryExportAoa.length <= 1 || isExportingRawCompareSummaryExcel) return
    setIsExportingRawCompareSummaryExcel(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportExcel(rawCompareSummaryExportAoa, buildExportBaseFilename(exportSourceFileName, "Perbandingan Langsung Summary"), "Perbandingan Langsung Summary")
    setIsExportingRawCompareSummaryExcel(false)
    toast.success("Excel Perbandingan Langsung Summary berhasil di-export")
  }

  async function handleExportRawCompareEmployeeCsv() {
    if (rawCompareEmployeeExportAoa.length <= 1 || isExportingRawCompareEmployeeCsv) return
    setIsExportingRawCompareEmployeeCsv(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportCsv(rawCompareEmployeeExportAoa, buildExportBaseFilename(exportSourceFileName, "Perbandingan Langsung Rekap"))
    setIsExportingRawCompareEmployeeCsv(false)
    toast.success("CSV Perbandingan Langsung Rekap berhasil di-export")
  }

  async function handleExportRawCompareEmployeeExcel() {
    if (rawCompareEmployeeExportAoa.length <= 1 || isExportingRawCompareEmployeeExcel) return
    setIsExportingRawCompareEmployeeExcel(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportExcel(rawCompareEmployeeExportAoa, buildExportBaseFilename(exportSourceFileName, "Perbandingan Langsung Rekap"), "Perbandingan Langsung Rekap")
    setIsExportingRawCompareEmployeeExcel(false)
    toast.success("Excel Perbandingan Langsung Rekap berhasil di-export")
  }

  async function handleExportSummaryCsv() {
    if (summaryExportAoa.length <= 1 || isExportingSummaryCsv) return
    setIsExportingSummaryCsv(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportCsv(summaryExportAoa, buildExportBaseFilename(exportSourceFileName, "Attendance Compare Summary"))
    setIsExportingSummaryCsv(false)
    toast.success("CSV Ringkasan Harian berhasil di-export")
  }

  async function handleExportSummaryExcel() {
    if (summaryExportAoa.length <= 1 || isExportingSummaryExcel) return
    setIsExportingSummaryExcel(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportExcel(summaryExportAoa, buildExportBaseFilename(exportSourceFileName, "Attendance Compare Summary"), "Attendance Compare Summary")
    setIsExportingSummaryExcel(false)
    toast.success("Excel Ringkasan Harian berhasil di-export")
  }

  async function handleExportDetailCsv() {
    if (detailExportAoa.length <= 1 || isExportingDetailCsv) return
    setIsExportingDetailCsv(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportCsv(detailExportAoa, buildExportBaseFilename(exportSourceFileName, "Attendance Compare Detail"))
    setIsExportingDetailCsv(false)
    toast.success("CSV Detail Compare berhasil di-export")
  }

  async function handleExportDetailExcel() {
    if (detailExportAoa.length <= 1 || isExportingDetailExcel) return
    setIsExportingDetailExcel(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportExcel(detailExportAoa, buildExportBaseFilename(exportSourceFileName, "Attendance Compare Detail"), "Attendance Compare Detail")
    setIsExportingDetailExcel(false)
    toast.success("Excel Detail Compare berhasil di-export")
  }

  async function handleSaveHlMapping(params: {
    systemId: string
    manualId: string
    systemName?: string
    manualName?: string
    similarityScore?: number | null
    silent?: boolean
  }): Promise<boolean> {
    if (!user) {
      toast.error("User login tidak ditemukan.")
      return false
    }

    const systemId = params.systemId.trim()
    const manualId = params.manualId.trim()
    if (!systemId || !manualId) {
      toast.error("System ID dan Manual ID wajib diisi.")
      return false
    }

    const duplicateManual = hlIdMappings.find((row) => row.manualId === manualId && row.systemId !== systemId)
    if (duplicateManual) {
      toast.error(`Manual ID ${manualId} sudah dipakai untuk ${duplicateManual.systemId}.`)
      return false
    }

    const systemRoster = hlSystemRosterMap.get(systemId)
    const manualRoster = hlManualRosterMap.get(manualId)
    const result = await saveAttendanceHlIdMapping(projectId, {
      systemId,
      systemName: params.systemName?.trim() || systemRoster?.employeeName || "",
      manualId,
      manualName: params.manualName?.trim() || manualRoster?.employeeName || "",
      similarityScore: params.similarityScore ?? null,
      createdBy: {
        uid: user.uid,
        fullName: userProfile?.fullName ?? undefined,
      },
    })

    if (result.error) {
      if (!params.silent) toast.error(result.error)
      return false
    }

    if (!params.silent) {
      toast.success(`Mapping HL ${systemId} -> ${manualId} berhasil disimpan.`)
    }
    setManualSystemId("")
    setManualManualId("")
    return true
  }

  async function handleSaveManualHlMapping() {
    if (isSavingHlMapping) return
    setIsSavingHlMapping(true)
    await handleSaveHlMapping({ systemId: manualSystemId, manualId: manualManualId })
    setIsSavingHlMapping(false)
  }

  function handleToggleHlSuggestionSelection(key: string, checked: boolean) {
    setSelectedHlSuggestionKeys((current) => {
      if (checked) {
        return current.includes(key) ? current : [...current, key]
      }
      return current.filter((value) => value !== key)
    })
  }

  function handleToggleHlMappingSelection(systemId: string, checked: boolean) {
    setSelectedHlMappingKeys((current) => {
      if (checked) {
        return current.includes(systemId) ? current : [...current, systemId]
      }
      return current.filter((value) => value !== systemId)
    })
  }

  function handleToggleAllVisibleHlMappings(checked: boolean) {
    setSelectedHlMappingKeys((current) => {
      if (checked) {
        const next = new Set(current)
        for (const key of visibleHlMappingKeys) next.add(key)
        return Array.from(next)
      }
      return current.filter((key) => !visibleHlMappingKeys.includes(key))
    })
  }

  function handleToggleAllVisibleHlSuggestions(checked: boolean) {
    setSelectedHlSuggestionKeys((current) => {
      if (checked) {
        const next = new Set(current)
        for (const key of visibleHlSuggestionKeys) next.add(key)
        return Array.from(next)
      }
      return current.filter((key) => !visibleHlSuggestionKeys.includes(key))
    })
  }

  async function handleAcceptSelectedHlSuggestions() {
    if (isSavingHlMapping || selectedHlSuggestionCount === 0) return
    if (!user) {
      toast.error("User login tidak ditemukan.")
      return
    }

    const selectedRows = filteredHlIdMappingSuggestions.filter((row) => selectedHlSuggestionKeys.includes(getHlSuggestionKey(row)))
    if (selectedRows.length === 0) return

    const nextManualToSystem = new Map<string, string>()
    for (const row of hlIdMappings) {
      nextManualToSystem.set(row.manualId, row.systemId)
    }

    for (const row of selectedRows) {
      const duplicateSystemId = nextManualToSystem.get(row.manualId)
      if (duplicateSystemId && duplicateSystemId !== row.systemId) {
        toast.error(`Manual ID ${row.manualId} sudah dipakai untuk ${duplicateSystemId}.`)
        return
      }
      nextManualToSystem.set(row.manualId, row.systemId)
    }

    const batchInputs = selectedRows.map((row) => ({
      systemId: row.systemId,
      manualId: row.manualId,
      systemName: row.systemName,
      manualName: row.manualName,
      similarityScore: row.similarityScore,
      createdBy: {
        uid: user.uid,
        fullName: userProfile?.fullName ?? undefined,
      },
    }))

    setIsSavingHlMapping(true)
    const result = await saveAttendanceHlIdMappingsBatch(projectId, batchInputs)
    setIsSavingHlMapping(false)
    if (result.error) {
      toast.error(result.error)
      return
    }

    setSelectedHlSuggestionKeys((current) => current.filter((key) => !selectedRows.some((row) => getHlSuggestionKey(row) === key)))
    toast.success(`${result.count} mapping HL berhasil disimpan.`)
  }

  async function handleDeleteHlMapping(systemId: string) {
    if (!systemId || deletingHlMappingId || isDeletingHlMappings) return
    setDeletingHlMappingId(systemId)
    const result = await deleteAttendanceHlIdMapping(projectId, systemId)
    setDeletingHlMappingId("")

    if (result.error) {
      toast.error(result.error)
      return
    }

    toast.success(`Mapping HL ${systemId} berhasil dihapus.`)
  }

  async function handleDeleteSelectedHlMappings() {
    if (selectedHlMappingCount === 0 || isDeletingHlMappings || deletingHlMappingId) return

    const selectedSystemIds = filteredHlIdMappings
      .filter((row) => selectedHlMappingKeys.includes(row.systemId))
      .map((row) => row.systemId)

    if (selectedSystemIds.length === 0) return

    setIsDeletingHlMappings(true)
    const result = await deleteAttendanceHlIdMappingsBatch(projectId, selectedSystemIds)
    setIsDeletingHlMappings(false)

    if (result.error) {
      toast.error(result.error)
      return
    }

    setSelectedHlMappingKeys((current) => current.filter((key) => !selectedSystemIds.includes(key)))
    toast.success(`${result.count} mapping HL berhasil dihapus.`)
  }

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Memuat data attendance...</span>
        </CardContent>
      </Card>
    )
  }

  if (!scopedAttendance && !scopedManual) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Attendance Compare</CardTitle>
          <CardDescription>Belum ada data Attendance maupun Attendance Manual pada bulan ini.</CardDescription>
        </CardHeader>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                <GitCompareArrows className="h-4 w-4 sm:h-5 sm:w-5" />
                Attendance Compare
              </CardTitle>
              <CardDescription>
                Validasi kehadiran harian berdasarkan baseline Master Employee dengan strict matching by Employee ID.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Badge variant="secondary">Dates: {comparison.allDates.length}</Badge>
              <Badge variant="outline">Master Employee: {employeeDbData ? 741 : 0}</Badge>
              <Badge variant="outline">Strict ID Match</Badge>
            </div>
          </div>
        </CardHeader>
      </Card>

      <Tabs defaultValue="compare" className="space-y-4">
        <TabsList className="h-9 w-full justify-start overflow-x-auto sm:w-auto">
          <TabsTrigger value="compare" className="gap-1.5 text-xs sm:text-sm">
            <GitCompareArrows className="h-3.5 w-3.5" /> Compare
          </TabsTrigger>
          <TabsTrigger value="pemetaan-id-hl" className="gap-1.5 text-xs sm:text-sm">
            <Link2 className="h-3.5 w-3.5" /> Pemetaan ID HL
          </TabsTrigger>
          <TabsTrigger value="perbandingan-langsung" className="gap-1.5 text-xs sm:text-sm">
            <ArrowLeftRight className="h-3.5 w-3.5" /> Perbandingan Langsung
          </TabsTrigger>
          <TabsTrigger value="selisih-karyawan" className="gap-1.5 text-xs sm:text-sm">
            <ArrowLeftRight className="h-3.5 w-3.5" /> Selisih Karyawan
          </TabsTrigger>
          <TabsTrigger value="system-not-in-master" className="gap-1.5 text-xs sm:text-sm">
            <UserX className="h-3.5 w-3.5" /> System Belum Terdaftar
          </TabsTrigger>
          <TabsTrigger value="employee-database" className="gap-1.5 text-xs sm:text-sm">
            <Users className="h-3.5 w-3.5" /> Employee Database
          </TabsTrigger>
        </TabsList>

        <TabsContent value="compare" className="mt-0 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <Users className="h-5 w-5 text-sky-600" />
                <div>
                  <p className="text-xs text-muted-foreground">Eligible</p>
                  <p className="text-lg font-semibold">{summaryTotals.eligibleCount}</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <Users className="h-5 w-5 text-violet-600" />
                <div>
                  <p className="text-xs text-muted-foreground">Present Both</p>
                  <p className="text-lg font-semibold">{summaryTotals.presentBothCount}</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <div>
                  <p className="text-xs text-muted-foreground">System Only</p>
                  <p className="text-lg font-semibold">{summaryTotals.presentSystemOnlyCount}</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <GitCompareArrows className="h-5 w-5 text-indigo-600" />
                <div>
                  <p className="text-xs text-muted-foreground">Selisih</p>
                  <p className={cn("text-lg font-semibold", getDeltaTextClassName(summaryTotals.presentGapCount))}>
                    {formatSignedDelta(summaryTotals.presentGapCount)}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    System {summaryTotals.systemPresentCount} • Manual {summaryTotals.manualPresentCount}
                  </p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <AlertTriangle className="h-5 w-5 text-amber-600" />
                <div>
                  <p className="text-xs text-muted-foreground">No Record</p>
                  <p className="text-lg font-semibold">{summaryTotals.noRecordBothCount}</p>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Filter</CardTitle>
              <CardDescription>Pilih cakupan tanggal dan detail mismatch yang ingin ditinjau.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1">
                  <Label className="text-xs">Tanggal</Label>
                  <Select value={effectiveSelectedDateKey} onValueChange={setSelectedDateKey}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua tanggal</SelectItem>
                      {allDateOptions.map((dateKey) => (
                        <SelectItem key={dateKey} value={dateKey}>{formatDateLabel(dateKey)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Result</Label>
                  <Select value={detailFilter} onValueChange={(value) => setDetailFilter(value as typeof detailFilter)}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua</SelectItem>
                      <SelectItem value="present-both">Present Both</SelectItem>
                      <SelectItem value="present-system-only">System Only</SelectItem>
                      <SelectItem value="present-manual-only">Manual Only</SelectItem>
                      <SelectItem value="status-mismatch">Mismatch</SelectItem>
                      <SelectItem value="no-record-both">No Record</SelectItem>
                      <SelectItem value="excluded">Excluded</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Needs Review</Label>
                  <Select value={needsReviewFilter} onValueChange={setNeedsReviewFilter}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua</SelectItem>
                      <SelectItem value="Yes">Yes</SelectItem>
                      <SelectItem value="No">No</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Section</Label>
                  <Select value={sectionFilter} onValueChange={setSectionFilter}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua</SelectItem>
                      {sectionOptions.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Regu</Label>
                  <Select value={reguFilter} onValueChange={setReguFilter}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua</SelectItem>
                      {reguOptions.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Line</Label>
                  <Select value={lineFilter} onValueChange={setLineFilter}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua</SelectItem>
                      {lineOptions.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <CardTitle className="text-base">Ringkasan Harian</CardTitle>
              <CardDescription>Klik tanggal untuk fokus ke detail mismatch hari tersebut.</CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={handleExportSummaryCsv} disabled={isExportingSummaryCsv || summaryExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                {isExportingSummaryCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">CSV</span>
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={handleExportSummaryExcel} disabled={isExportingSummaryExcel || summaryExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                {isExportingSummaryExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">Excel</span>
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <p className="mb-3 text-xs text-muted-foreground sm:hidden">
            Geser tabel ke samping untuk melihat kolom System, Manual, dan Selisih lengkap.
          </p>
          <div className="overflow-x-auto rounded-md border bg-background">
            <div style={{ minWidth: "1380px" }}>
              <div className="grid border-b bg-background shadow-sm text-xs font-medium text-muted-foreground" style={{ gridTemplateColumns: "120px repeat(14, 90px)" }}>
                <div className="sticky left-0 z-10 bg-background px-3 py-2">Tanggal</div>
                <div className="px-3 py-2 text-right">Eligible</div>
                <div className="px-3 py-2 text-right">System</div>
                <div className="px-3 py-2 text-right">Manual</div>
                <div className="px-3 py-2 text-right">Selisih</div>
                <div className="px-3 py-2 text-right">Both</div>
                <div className="px-3 py-2 text-right">System Only</div>
                <div className="px-3 py-2 text-right">Manual Only</div>
                <div className="px-3 py-2 text-right">Off</div>
                <div className="px-3 py-2 text-right">Leave</div>
                <div className="px-3 py-2 text-right">Mismatch</div>
                <div className="px-3 py-2 text-right">No Record</div>
                <div className="px-3 py-2 text-right">Excluded</div>
                <div className="px-3 py-2 text-right">Unknown Sys</div>
                <div className="px-3 py-2 text-right">Unknown Man</div>
              </div>
              {filteredSummaryRows.map((row) => (
                <div
                  key={row.dateKey}
                  className={cn("grid cursor-pointer border-b text-xs transition-colors hover:bg-muted/50", effectiveSelectedDateKey === row.dateKey ? "bg-muted/60" : "")}
                  style={{ gridTemplateColumns: "120px repeat(14, 90px)" }}
                  onClick={() => setSelectedDateKey(row.dateKey)}
                >
                  <div className="sticky left-0 z-10 border-r bg-background px-3 py-2 font-medium whitespace-nowrap">{formatDateLabel(row.dateKey)}</div>
                  <div className="px-3 py-2 text-right tabular-nums">{row.eligibleCount}</div>
                  <div className="px-3 py-2 text-right tabular-nums">{row.systemPresentCount}</div>
                  <div className="px-3 py-2 text-right tabular-nums">{row.manualPresentCount}</div>
                  <div className={cn("px-3 py-2 text-right tabular-nums font-medium", getDeltaTextClassName(row.systemPresentCount - row.manualPresentCount))}>
                    {formatSignedDelta(row.systemPresentCount - row.manualPresentCount)}
                  </div>
                  <div className="px-3 py-2 text-right tabular-nums">{row.presentBothCount}</div>
                  <div className="px-3 py-2 text-right tabular-nums">{row.presentSystemOnlyCount}</div>
                  <div className="px-3 py-2 text-right tabular-nums">{row.presentManualOnlyCount}</div>
                  <div className="px-3 py-2 text-right tabular-nums">{row.offBothCount}</div>
                  <div className="px-3 py-2 text-right tabular-nums">{row.leaveBothCount}</div>
                  <div className="px-3 py-2 text-right tabular-nums">{row.statusMismatchCount}</div>
                  <div className="px-3 py-2 text-right tabular-nums">{row.noRecordBothCount}</div>
                  <div className="px-3 py-2 text-right tabular-nums">{row.excludedCount}</div>
                  <div className="px-3 py-2 text-right tabular-nums">{row.unknownSystemCount}</div>
                  <div className="px-3 py-2 text-right tabular-nums">{row.unknownManualCount}</div>
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <CardTitle className="text-base">Detail Compare</CardTitle>
                  <CardDescription>
                    Menampilkan {visibleDetailRows.length} row detail untuk {effectiveSelectedDateKey === "all" ? "semua tanggal terfilter" : formatDateLabel(effectiveSelectedDateKey)}.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={handleExportDetailCsv} disabled={isExportingDetailCsv || detailExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingDetailCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">CSV</span>
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={handleExportDetailExcel} disabled={isExportingDetailExcel || detailExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingDetailExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">Excel</span>
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-hidden rounded-md border bg-background h-[56vh] min-h-[320px] max-h-[680px] sm:h-[58vh] lg:h-[540px]">
                <Tabs value={detailViewTab} onValueChange={(value) => setDetailViewTab(value as typeof detailViewTab)} className="flex h-full min-h-0 flex-col gap-4 p-3">
                  <TabsList className="flex h-auto w-full shrink-0 justify-start gap-2 overflow-x-auto rounded-lg bg-muted/60 p-1">
                    <TabsTrigger value="all" className="text-xs">Semua</TabsTrigger>
                    <TabsTrigger value="present-both" className="text-xs">Present Both</TabsTrigger>
                    <TabsTrigger value="present-system-only" className="text-xs">System Only</TabsTrigger>
                    <TabsTrigger value="present-manual-only" className="text-xs">Manual Only</TabsTrigger>
                    <TabsTrigger value="status-mismatch" className="text-xs">Mismatch</TabsTrigger>
                    <TabsTrigger value="no-record-both" className="text-xs">No Record</TabsTrigger>
                    <TabsTrigger value="excluded" className="text-xs">Excluded</TabsTrigger>
                  </TabsList>
                  <TabsContent value="all" className="mt-0 min-h-0 flex-1">
                    <AttendanceComparisonDetailTable rows={visibleDetailRows} />
                  </TabsContent>
                  <TabsContent value="present-both" className="mt-0 min-h-0 flex-1">
                    <AttendanceComparisonDetailTable rows={visibleDetailRows} />
                  </TabsContent>
                  <TabsContent value="present-system-only" className="mt-0 min-h-0 flex-1">
                    <AttendanceComparisonDetailTable rows={visibleDetailRows} />
                  </TabsContent>
                  <TabsContent value="present-manual-only" className="mt-0 min-h-0 flex-1">
                    <AttendanceComparisonDetailTable rows={visibleDetailRows} />
                  </TabsContent>
                  <TabsContent value="status-mismatch" className="mt-0 min-h-0 flex-1">
                    <AttendanceComparisonDetailTable rows={visibleDetailRows} />
                  </TabsContent>
                  <TabsContent value="no-record-both" className="mt-0 min-h-0 flex-1">
                    <AttendanceComparisonDetailTable rows={visibleDetailRows} />
                  </TabsContent>
                  <TabsContent value="excluded" className="mt-0 min-h-0 flex-1">
                    <AttendanceComparisonDetailTable rows={visibleDetailRows} />
                  </TabsContent>
                </Tabs>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="pemetaan-id-hl" className="mt-0 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <Link2 className="h-5 w-5 text-sky-600" />
                <div>
                  <p className="text-xs text-muted-foreground">Mapping Tersimpan</p>
                  <p className="text-lg font-semibold">{hlIdMappingTotals.mappedCount}</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <div>
                  <p className="text-xs text-muted-foreground">Saran Otomatis</p>
                  <p className="text-lg font-semibold">{hlIdMappingTotals.suggestionCount}</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <Users className="h-5 w-5 text-violet-600" />
                <div>
                  <p className="text-xs text-muted-foreground">HL System</p>
                  <p className="text-lg font-semibold">{hlIdMappingTotals.systemHlCount}</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <Users className="h-5 w-5 text-amber-600" />
                <div>
                  <p className="text-xs text-muted-foreground">HL Manual</p>
                  <p className="text-lg font-semibold">{hlIdMappingTotals.manualHlCount}</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <AlertTriangle className="h-5 w-5 text-rose-600" />
                <div>
                  <p className="text-xs text-muted-foreground">Belum Dipetakan</p>
                  <p className="text-lg font-semibold">{hlIdMappingTotals.unmappedSystemCount}</p>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Tentang Pemetaan ID HL</CardTitle>
              <CardDescription>
                Fitur ini menjembatani NIK HL system `826...` dengan NIK manual foreman `824...`. Setelah dipetakan, compare baseline dan perbandingan langsung akan memakai alias yang sama.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">System ID HL (826...)</Label>
                <Input value={manualSystemId} onChange={(event) => setManualSystemId(event.target.value)} placeholder="826003757" className="h-9 text-xs" />
                <p className="text-[11px] text-muted-foreground">{hlSystemRosterMap.get(manualSystemId.trim())?.employeeName || "Nama dari data system akan muncul otomatis bila ID ditemukan."}</p>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Manual ID HL (824...)</Label>
                <Input value={manualManualId} onChange={(event) => setManualManualId(event.target.value)} placeholder="824012748" className="h-9 text-xs" />
                <p className="text-[11px] text-muted-foreground">{hlManualRosterMap.get(manualManualId.trim())?.employeeName || "Nama dari data manual akan muncul otomatis bila ID ditemukan."}</p>
              </div>
              <div className="lg:col-span-2 flex justify-end">
                <Button type="button" size="sm" className="h-9" disabled={isSavingHlMapping} onClick={handleSaveManualHlMapping}>
                  {isSavingHlMapping ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Link2 className="mr-2 h-4 w-4" />}
                  Simpan Mapping Manual
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <CardTitle className="text-base">Mapping Tersimpan</CardTitle>
                  <CardDescription>Cari dan hapus mapping HL yang sudah dikonfirmasi.</CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={handleExportHlMappingCsv} disabled={isExportingHlMappingCsv || hlMappingExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingHlMappingCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">CSV</span>
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={handleExportHlMappingExcel} disabled={isExportingHlMappingExcel || hlMappingExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingHlMappingExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">Excel</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1.5 self-start text-rose-600 hover:text-rose-700"
                    disabled={selectedHlMappingCount === 0 || isDeletingHlMappings || Boolean(deletingHlMappingId)}
                    onClick={handleDeleteSelectedHlMappings}
                  >
                    {isDeletingHlMappings ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                    <span className="text-xs">Hapus Terpilih</span>
                    {selectedHlMappingCount > 0 ? <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-[10px]">{selectedHlMappingCount}</Badge> : null}
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">Cari Mapping</Label>
                <div className="relative max-w-xl">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input value={hlMappingSearch} onChange={(event) => setHlMappingSearch(event.target.value)} placeholder="Cari system ID, manual ID, atau nama..." className="h-9 pl-8 text-xs" />
                </div>
              </div>
              <div className="overflow-hidden rounded-md border bg-background h-[42vh] min-h-[280px] max-h-[520px] sm:h-[44vh] lg:h-[360px]">
                <HlIdMappingTable
                  rows={filteredHlIdMappings}
                  selectedKeys={selectedHlMappingKeys}
                  allVisibleSelected={allVisibleHlMappingsSelected}
                  isDeletingId={deletingHlMappingId}
                  isDeletingMany={isDeletingHlMappings}
                  onToggle={handleToggleHlMappingSelection}
                  onToggleAll={handleToggleAllVisibleHlMappings}
                  onDelete={handleDeleteHlMapping}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <CardTitle className="text-base">Saran Pemetaan Otomatis</CardTitle>
                  <CardDescription>
                    Saran dibuat dari fuzzy matching nama HL dengan threshold minimal 0.70 untuk menangani typo ringan seperti `Risqi/Riski` atau `Fa&apos;ik/Faik`.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={handleExportHlSuggestionCsv} disabled={isExportingHlSuggestionCsv || hlSuggestionExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingHlSuggestionCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">CSV</span>
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={handleExportHlSuggestionExcel} disabled={isExportingHlSuggestionExcel || hlSuggestionExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingHlSuggestionExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">Excel</span>
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">Cari Saran</Label>
                <div className="relative max-w-xl">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input value={hlSuggestionSearch} onChange={(event) => setHlSuggestionSearch(event.target.value)} placeholder="Cari system/manual ID, nama, atau line..." className="h-9 pl-8 text-xs" />
                </div>
              </div>
              <div className="overflow-hidden rounded-md border bg-background h-[42vh] min-h-[280px] max-h-[520px] sm:h-[44vh] lg:h-[360px]">
                <HlIdMappingSuggestionTable
                  rows={filteredHlIdMappingSuggestions}
                  selectedKeys={selectedHlSuggestionKeys}
                  allVisibleSelected={allVisibleHlSuggestionsSelected}
                  onToggle={(key, checked) => handleToggleHlSuggestionSelection(key, checked)}
                  onToggleAll={handleToggleAllVisibleHlSuggestions}
                  onAccept={handleSaveHlMapping}
                />
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-muted-foreground">
                  {selectedHlSuggestionCount > 0
                    ? `${selectedHlSuggestionCount} saran dipilih.`
                    : "Pilih beberapa saran, lalu klik pakai di bawah."}
                </p>
                <Button type="button" size="sm" className="h-9" disabled={selectedHlSuggestionCount === 0 || isSavingHlMapping} onClick={handleAcceptSelectedHlSuggestions}>
                  {isSavingHlMapping ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Link2 className="mr-2 h-4 w-4" />}
                  Pakai {selectedHlSuggestionCount > 0 ? `(${selectedHlSuggestionCount}) ` : ""}Terpilih
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="perbandingan-langsung" className="mt-0 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <Users className="h-5 w-5 text-sky-600" />
                <div>
                  <p className="text-xs text-muted-foreground">Karyawan Terlihat</p>
                  <p className="text-lg font-semibold">{rawCompareEmployeeTotals.employeeCount}</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <div>
                  <p className="text-xs text-muted-foreground">System Present</p>
                  <p className="text-lg font-semibold">{rawCompareSummaryTotals.systemPresentCount}</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <Users className="h-5 w-5 text-violet-600" />
                <div>
                  <p className="text-xs text-muted-foreground">Manual Present</p>
                  <p className="text-lg font-semibold">{rawCompareSummaryTotals.manualPresentCount}</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <AlertTriangle className="h-5 w-5 text-amber-600" />
                <div>
                  <p className="text-xs text-muted-foreground">System Non Present</p>
                  <p className="text-lg font-semibold">{rawCompareSummaryTotals.systemNonPresentCount}</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <GitCompareArrows className="h-5 w-5 text-indigo-600" />
                <div>
                  <p className="text-xs text-muted-foreground">Selisih</p>
                  <p className={cn("text-lg font-semibold", getDeltaTextClassName(rawCompareSummaryTotals.presentGapCount))}>
                    {formatSignedDelta(rawCompareSummaryTotals.presentGapCount)}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    System {rawCompareSummaryTotals.systemPresentCount} • Manual {rawCompareSummaryTotals.manualPresentCount}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <CardTitle className="text-base">Karyawan Yang Dikecualikan</CardTitle>
                  <CardDescription>
                    Daftar karyawan system yang tidak ikut `Perbandingan Langsung` karena `Job Title Name` masuk daftar pengecualian.
                  </CardDescription>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs sm:min-w-[280px]">
                  <div className="rounded-md border bg-muted/30 px-3 py-2">
                    <p className="text-muted-foreground">Karyawan</p>
                    <p className="font-semibold tabular-nums">{excludedDirectCompareTotals.employeeCount}</p>
                  </div>
                  <div className="rounded-md border bg-muted/30 px-3 py-2">
                    <p className="text-muted-foreground">Total Record</p>
                    <p className="font-semibold tabular-nums">{excludedDirectCompareTotals.totalRecords}</p>
                  </div>
                  <div className="rounded-md border bg-muted/30 px-3 py-2">
                    <p className="text-muted-foreground">Present</p>
                    <p className="font-semibold tabular-nums">{excludedDirectCompareTotals.presentRecords}</p>
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">Cari Karyawan Yang Dikecualikan</Label>
                <div className="relative max-w-xl">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={excludedDirectCompareSearch}
                    onChange={(event) => setExcludedDirectCompareSearch(event.target.value)}
                    placeholder="Cari nama, ID, job title, atau status kerja..."
                    className="h-9 pl-8 text-xs"
                  />
                </div>
              </div>
              <div className="overflow-hidden rounded-md border bg-background h-[42vh] min-h-[280px] max-h-[520px] sm:h-[44vh] lg:h-[360px]">
                <ExcludedDirectCompareTable rows={filteredExcludedDirectCompareRows} isMobile={isMobile} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Filter Perbandingan Langsung</CardTitle>
              <CardDescription>
                Bandingkan Attendance System dan Attendance Manual langsung tanpa filter eligibility WGM.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                <div className="space-y-1">
                  <Label className="text-xs">Tanggal</Label>
                  <Select value={effectiveRawCompareDateKey} onValueChange={setRawCompareDateFilter}>
                    <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua tanggal</SelectItem>
                      {rawComparison.allDates.map((dateKey) => (
                        <SelectItem key={dateKey} value={dateKey}>{formatDateLabel(dateKey)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Cari Karyawan</Label>
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={rawCompareSearch}
                      onChange={(event) => setRawCompareSearch(event.target.value)}
                      placeholder="Cari nama, ID, work group..."
                      className="h-9 pl-8 text-xs"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Urutkan</Label>
                  <Select value={rawCompareSortBy} onValueChange={(value) => setRawCompareSortBy(value as SelisihSortOption)}>
                    <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="selisih-desc">Selisih terbesar</SelectItem>
                      <SelectItem value="selisih-asc">Selisih terkecil</SelectItem>
                      <SelectItem value="system-days">System hadir terbanyak</SelectItem>
                      <SelectItem value="manual-days">Manual hadir terbanyak</SelectItem>
                      <SelectItem value="name">Nama A-Z</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <CardTitle className="text-base">Ringkasan Harian</CardTitle>
                  <CardDescription>
                    Ringkasan raw compare per tanggal tanpa penyaringan master employee. Staff/admin system dengan `Job Title Name` yang dikecualikan tidak ikut dihitung.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={handleExportRawCompareSummaryCsv} disabled={isExportingRawCompareSummaryCsv || rawCompareSummaryExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingRawCompareSummaryCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">CSV</span>
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={handleExportRawCompareSummaryExcel} disabled={isExportingRawCompareSummaryExcel || rawCompareSummaryExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingRawCompareSummaryExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">Excel</span>
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <p className="mb-3 text-xs text-muted-foreground sm:hidden">
                Geser tabel ke samping untuk melihat semua metrik raw compare.
              </p>
              <div className="overflow-x-auto rounded-md border bg-background">
                <div style={{ minWidth: "860px" }}>
                  <div className="grid border-b bg-background text-xs font-medium text-muted-foreground shadow-sm" style={{ gridTemplateColumns: "140px repeat(7, 100px)" }}>
                    <div className="sticky left-0 z-10 bg-background px-3 py-2">Tanggal</div>
                    <div className="px-3 py-2 text-right">System</div>
                    <div className="px-3 py-2 text-right">Manual</div>
                    <div className="px-3 py-2 text-right">Selisih</div>
                    <div className="px-3 py-2 text-right">Non Present</div>
                    <div className="px-3 py-2 text-right">Both</div>
                    <div className="px-3 py-2 text-right">System Only</div>
                    <div className="px-3 py-2 text-right">Manual Only</div>
                  </div>
                  {filteredRawCompareSummaryRows.map((row) => (
                    <div key={row.dateKey} className="grid border-b text-xs" style={{ gridTemplateColumns: "140px repeat(7, 100px)" }}>
                      <div className="sticky left-0 bg-background px-3 py-2 font-medium whitespace-nowrap">{formatDateLabel(row.dateKey)}</div>
                      <div className="px-3 py-2 text-right tabular-nums">{row.systemPresentCount}</div>
                      <div className="px-3 py-2 text-right tabular-nums">{row.manualPresentCount}</div>
                      <div className={cn("px-3 py-2 text-right font-medium tabular-nums", getDeltaTextClassName(row.systemPresentCount - row.manualPresentCount))}>{formatSignedDelta(row.systemPresentCount - row.manualPresentCount)}</div>
                      <div className="px-3 py-2 text-right tabular-nums">{row.systemNonPresentCount}</div>
                      <div className="px-3 py-2 text-right tabular-nums">{row.presentBothCount}</div>
                      <div className="px-3 py-2 text-right tabular-nums">{row.presentSystemOnlyCount}</div>
                      <div className="px-3 py-2 text-right tabular-nums">{row.presentManualOnlyCount}</div>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <CardTitle className="text-base">Rekap Per Employee</CardTitle>
                  <CardDescription>
                    {sortedRawCompareEmployeeRows.length} karyawan pada {effectiveRawCompareDateKey === "all" ? "semua tanggal" : formatDateLabel(effectiveRawCompareDateKey)} setelah Job Title yang dikecualikan dikeluarkan.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={handleExportRawCompareEmployeeCsv} disabled={isExportingRawCompareEmployeeCsv || rawCompareEmployeeExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingRawCompareEmployeeCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">CSV</span>
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={handleExportRawCompareEmployeeExcel} disabled={isExportingRawCompareEmployeeExcel || rawCompareEmployeeExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingRawCompareEmployeeExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">Excel</span>
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-hidden rounded-md border bg-background h-[56vh] min-h-[320px] max-h-[680px] sm:h-[58vh] lg:h-[540px]">
                <RawCompareEmployeeTable
                  rows={sortedRawCompareEmployeeRows}
                  selectedRowKey={selectedRawCompareRowKey}
                  isMobile={isMobile}
                  onSelect={setSelectedRawCompareRowKey}
                />
              </div>
            </CardContent>
          </Card>

          {!isMobile && selectedRawCompareEmployeeRow ? (
            <Card>
              <CardHeader>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <CardTitle className="text-base">Detail Per Tanggal</CardTitle>
                    <CardDescription>
                      {selectedRawCompareEmployeeRow.employeeName} ({selectedRawCompareEmployeeRow.employeeId || "Tanpa ID"}) pada {effectiveRawCompareDateKey === "all" ? "semua tanggal" : formatDateLabel(effectiveRawCompareDateKey)}.
                    </CardDescription>
                  </div>
                  <Button type="button" variant="outline" size="sm" onClick={() => setSelectedRawCompareRowKey("")}>Tutup detail</Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
                  <Card>
                    <CardContent className="space-y-1 p-4 text-sm">
                      <p className="text-xs text-muted-foreground">Karyawan</p>
                      <p className="font-medium">{selectedRawCompareEmployeeRow.employeeName}</p>
                      <p className="text-xs text-muted-foreground">{selectedRawCompareEmployeeRow.employeeId || "Tanpa ID"}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="space-y-1 p-4 text-sm">
                      <p className="text-xs text-muted-foreground">System Meta</p>
                      <p className="font-medium">{selectedRawCompareEmployeeRow.systemWorkGroupName || "-"}</p>
                      <p className="text-xs text-muted-foreground">{selectedRawCompareEmployeeRow.systemEmploymentStatus || "-"}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="space-y-1 p-4 text-sm">
                      <p className="text-xs text-muted-foreground">Manual Meta</p>
                      <p className="font-medium">{getManualLocationLabel(selectedRawCompareEmployeeRow.manualSection, selectedRawCompareEmployeeRow.manualRegu, selectedRawCompareEmployeeRow.manualLine) || "-"}</p>
                      <p className="text-xs text-muted-foreground">Needs review lihat detail per tanggal</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="space-y-1 p-4 text-sm">
                      <p className="text-xs text-muted-foreground">Ringkasan</p>
                      <p className="font-medium">{selectedRawCompareEmployeeRow.systemPresentDays} vs {selectedRawCompareEmployeeRow.manualPresentDays}</p>
                      <p className={cn("text-xs font-medium", getDeltaTextClassName(selectedRawCompareEmployeeRow.selisihDays))}>{formatSignedDelta(selectedRawCompareEmployeeRow.selisihDays)}</p>
                    </CardContent>
                  </Card>
                </div>
                <RawCompareDetailTable rows={selectedRawCompareDetailRows} />
              </CardContent>
            </Card>
          ) : null}
        </TabsContent>

        <TabsContent value="selisih-karyawan" className="mt-0 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <Users className="h-5 w-5 text-sky-600" />
                <div>
                  <p className="text-xs text-muted-foreground">Karyawan Terlihat</p>
                  <p className="text-lg font-semibold">{employeeSelisihTotals.employeeCount}</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <div>
                  <p className="text-xs text-muted-foreground">System Present</p>
                  <p className="text-lg font-semibold">{employeeSelisihTotals.systemPresentDays}</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <Users className="h-5 w-5 text-violet-600" />
                <div>
                  <p className="text-xs text-muted-foreground">Manual Present</p>
                  <p className="text-lg font-semibold">{employeeSelisihTotals.manualPresentDays}</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <ArrowLeftRight className="h-5 w-5 text-indigo-600" />
                <div>
                  <p className="text-xs text-muted-foreground">Selisih</p>
                  <p className={cn("text-lg font-semibold", getDeltaTextClassName(employeeSelisihTotals.selisihDays))}>
                    {formatSignedDelta(employeeSelisihTotals.selisihDays)}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Filter Selisih Karyawan</CardTitle>
              <CardDescription>Rekap per karyawan untuk kehadiran present di system vs manual.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                <div className="space-y-1">
                  <Label className="text-xs">Tanggal</Label>
                  <Select value={effectiveSelisihDateKey} onValueChange={setSelisihDateFilter}>
                    <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua tanggal</SelectItem>
                      {comparison.allDates.map((dateKey) => (
                        <SelectItem key={dateKey} value={dateKey}>{formatDateLabel(dateKey)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Cari Karyawan</Label>
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={selisihSearch}
                      onChange={(event) => setSelisihSearch(event.target.value)}
                      placeholder="Cari nama, ID, work group..."
                      className="h-9 pl-8 text-xs"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Urutkan</Label>
                  <Select value={selisihSortBy} onValueChange={(value) => setSelisihSortBy(value as SelisihSortOption)}>
                    <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="selisih-desc">Selisih terbesar</SelectItem>
                      <SelectItem value="selisih-asc">Selisih terkecil</SelectItem>
                      <SelectItem value="system-days">System hadir terbanyak</SelectItem>
                      <SelectItem value="manual-days">Manual hadir terbanyak</SelectItem>
                      <SelectItem value="name">Nama A-Z</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Rekap Per Employee</CardTitle>
              <CardDescription>
                {sortedEmployeeSelisihRows.length} karyawan dengan minimal satu status present pada {effectiveSelisihDateKey === "all" ? "semua tanggal" : formatDateLabel(effectiveSelisihDateKey)}.
              </CardDescription>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" onClick={handleExportSelisihCsv} disabled={isExportingSelisihCsv || selisihExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                  {isExportingSelisihCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                  <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">CSV</span>
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={handleExportSelisihExcel} disabled={isExportingSelisihExcel || selisihExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                  {isExportingSelisihExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                  <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">Excel</span>
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-hidden rounded-md border bg-background h-[56vh] min-h-[320px] max-h-[680px] sm:h-[58vh] lg:h-[540px]">
                <AttendanceEmployeeSelisihTable
                  rows={sortedEmployeeSelisihRows}
                  selectedEmployeeId={selectedSelisihEmployeeId}
                  isMobile={isMobile}
                  onSelect={setSelectedSelisihEmployeeId}
                />
              </div>
            </CardContent>
          </Card>

          {!isMobile && selectedSelisihSummaryRow ? (
            <Card>
              <CardHeader>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <CardTitle className="text-base">Detail Per Tanggal</CardTitle>
                    <CardDescription>
                      {selectedSelisihSummaryRow.employeeName} ({selectedSelisihSummaryRow.employeeId}) pada {effectiveSelisihDateKey === "all" ? "semua tanggal" : formatDateLabel(effectiveSelisihDateKey)}.
                    </CardDescription>
                  </div>
                  <Button type="button" variant="outline" size="sm" onClick={() => setSelectedSelisihEmployeeId("")}>Tutup detail</Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
                  <Card>
                    <CardContent className="space-y-1 p-4 text-sm">
                      <p className="text-xs text-muted-foreground">Karyawan</p>
                      <p className="font-medium">{selectedSelisihSummaryRow.employeeName}</p>
                      <p className="text-xs text-muted-foreground">{selectedSelisihSummaryRow.employeeId}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="space-y-1 p-4 text-sm">
                      <p className="text-xs text-muted-foreground">Work Group</p>
                      <p className="font-medium">{selectedSelisihSummaryRow.workGroup || "-"}</p>
                      <p className="text-xs text-muted-foreground">{getManualLocationLabel(selectedSelisihSummaryRow.manualSection, selectedSelisihSummaryRow.manualRegu, selectedSelisihSummaryRow.manualLine) || "-"}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="space-y-1 p-4 text-sm">
                      <p className="text-xs text-muted-foreground">System vs Manual</p>
                      <p className="font-medium">{selectedSelisihSummaryRow.systemPresentDays} vs {selectedSelisihSummaryRow.manualPresentDays}</p>
                      <p className={cn("text-xs font-medium", getDeltaTextClassName(selectedSelisihSummaryRow.selisihDays))}>{formatSignedDelta(selectedSelisihSummaryRow.selisihDays)}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="space-y-1 p-4 text-sm">
                      <p className="text-xs text-muted-foreground">Status</p>
                      <p className="font-medium">{selectedSelisihSummaryRow.sourceType || "-"}</p>
                      <p className="text-xs text-muted-foreground">{selectedSelisihSummaryRow.employmentStatus || "-"}</p>
                    </CardContent>
                  </Card>
                </div>
                <AttendanceEmployeeSelisihDetailTable rows={selectedSelisihDetailRows} />
              </CardContent>
            </Card>
          ) : null}
        </TabsContent>

        <TabsContent value="system-not-in-master" className="mt-0 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <UserX className="h-5 w-5 text-amber-600" />
                <div>
                  <p className="text-xs text-muted-foreground">Karyawan Belum Terdaftar</p>
                  <p className="text-lg font-semibold">{systemNotInMasterTotals.employeeCount}</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <FileSpreadsheet className="h-5 w-5 text-sky-600" />
                <div>
                  <p className="text-xs text-muted-foreground">Total System Records</p>
                  <p className="text-lg font-semibold">{systemNotInMasterTotals.totalDates}</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <div>
                  <p className="text-xs text-muted-foreground">Present Records</p>
                  <p className="text-lg font-semibold">{systemNotInMasterTotals.presentDates}</p>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Cari Karyawan</CardTitle>
              <CardDescription>
                Karyawan yang tercatat di absen fingerprint (System) tetapi belum masuk di Work Group Members (Master).
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="relative max-w-md">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={systemNotInMasterSearch}
                  onChange={(event) => setSystemNotInMasterSearch(event.target.value)}
                  placeholder="Cari ID, nama, atau work group..."
                  className="h-9 pl-8 text-xs"
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Daftar Karyawan</CardTitle>
              <CardDescription>
                {filteredSystemNotInMasterRows.length} karyawan dari {systemNotInMasterRows.length} total.
              </CardDescription>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" onClick={handleExportSystemNotInMasterCsv} disabled={isExportingSystemNotInMasterCsv || systemNotInMasterExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                  {isExportingSystemNotInMasterCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                  <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">CSV</span>
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={handleExportSystemNotInMasterExcel} disabled={isExportingSystemNotInMasterExcel || systemNotInMasterExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                  {isExportingSystemNotInMasterExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                  <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">Excel</span>
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-hidden rounded-md border bg-background h-[56vh] min-h-[320px] max-h-[680px] sm:h-[58vh] lg:h-[540px]">
                <SystemNotInMasterTable
                  rows={filteredSystemNotInMasterRows}
                  selectedEmployeeId={selectedNotInMasterId}
                  isMobile={isMobile}
                  onSelect={setSelectedNotInMasterId}
                />
              </div>
            </CardContent>
          </Card>

          {!isMobile && selectedNotInMasterRow ? (
            <Card>
              <CardHeader>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <CardTitle className="text-base">Detail Per Tanggal</CardTitle>
                    <CardDescription>
                      {selectedNotInMasterRow.employeeName} ({selectedNotInMasterRow.employeeId})
                    </CardDescription>
                  </div>
                  <Button type="button" variant="outline" size="sm" onClick={() => setSelectedNotInMasterId("")}>Tutup detail</Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
                  <Card>
                    <CardContent className="space-y-1 p-4 text-sm">
                      <p className="text-xs text-muted-foreground">Karyawan</p>
                      <p className="font-medium">{selectedNotInMasterRow.employeeName}</p>
                      <p className="text-xs text-muted-foreground">{selectedNotInMasterRow.employeeId}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="space-y-1 p-4 text-sm">
                      <p className="text-xs text-muted-foreground">Work Group</p>
                      <p className="font-medium">{selectedNotInMasterRow.workGroupName || "-"}</p>
                      <p className="text-xs text-muted-foreground">{selectedNotInMasterRow.employmentStatus || "-"}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="space-y-1 p-4 text-sm">
                      <p className="text-xs text-muted-foreground">Total Records</p>
                      <p className="font-medium">{selectedNotInMasterRow.totalDates} hari</p>
                      <p className="text-xs text-muted-foreground">{selectedNotInMasterRow.presentDates} present</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="space-y-1 p-4 text-sm">
                      <p className="text-xs text-muted-foreground">Rentang</p>
                      <p className="font-medium">{formatDateLabel(selectedNotInMasterRow.earliestDate)}</p>
                      <p className="text-xs text-muted-foreground">s/d {formatDateLabel(selectedNotInMasterRow.latestDate)}</p>
                    </CardContent>
                  </Card>
                </div>
                <SystemNotInMasterDetailTable rows={selectedNotInMasterDetailRows} />
              </CardContent>
            </Card>
          ) : null}
        </TabsContent>

        <TabsContent value="employee-database" className="mt-0 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Employee Database</CardTitle>
              <CardDescription>Master data karyawan dari file Work Group Members HKHT & HL.</CardDescription>
            </CardHeader>
          </Card>

          {employeeDbData ? (
            <EmployeeDatabaseTable aoa={employeeDbData.aoa} fileName={employeeDbData.metadata.fileName} />
          ) : (
            <Card>
              <CardContent className="flex items-center justify-center py-12 text-sm text-muted-foreground">
                Belum ada data Employee Database. Upload file Work Group Members HKHT & HL terlebih dahulu.
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      <EmployeeDetailModal
        employee={selectedEmployee}
        open={selectedEmployee !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedEmployee(null)
        }}
      />
      <EmployeeSelisihDetailSheet
        employee={selectedSelisihSummaryRow}
        rows={selectedSelisihDetailRows}
        open={isMobile && selectedSelisihSummaryRow !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedSelisihEmployeeId("")
        }}
      />
      <RawCompareDetailSheet
        employee={selectedRawCompareEmployeeRow}
        rows={selectedRawCompareDetailRows}
        open={isMobile && selectedRawCompareEmployeeRow !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedRawCompareRowKey("")
        }}
      />
      <SystemNotInMasterDetailSheet
        row={selectedNotInMasterRow}
        rows={selectedNotInMasterDetailRows}
        open={isMobile && selectedNotInMasterRow !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedNotInMasterId("")
        }}
      />
    </div>
  )
}

function AttendanceEmployeeSelisihTable({
  rows,
  selectedEmployeeId,
  isMobile,
  onSelect,
}: {
  rows: AttendanceEmployeeSelisihRow[]
  selectedEmployeeId: string
  isMobile: boolean
  onSelect: (employeeId: string) => void
}) {
  const parentRef = useRef<HTMLDivElement | null>(null)
  const widthOwnerStyle = useMemo(
    () => ({
      width: "max-content",
      minWidth: "max(100%, 1150px)",
    }),
    [],
  )
  const sharedGridStyle = useMemo(
    () => ({
      gridTemplateColumns: "120px 220px 240px 220px 90px 90px 90px",
      width: "100%",
    }),
    [],
  )
  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => (isMobile ? 112 : 56),
    overscan: 8,
  })
  const virtualRows = rowVirtualizer.getVirtualItems()

  if (rows.length === 0) {
    return (
      <div className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-2"><Search className="h-4 w-4" /> Tidak ada karyawan yang cocok dengan filter ini.</span>
      </div>
    )
  }

  return (
    <div ref={parentRef} className="h-full overflow-auto" style={{ contain: "strict" }}>
      {isMobile ? (
        <div className="relative px-3 py-3" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
          {virtualRows.map((virtualRow) => {
            const row = rows[virtualRow.index]
            return (
              <button
                key={row.employeeId}
                type="button"
                className={cn(
                  "absolute left-3 right-3 top-0 rounded-lg border bg-card p-3 text-left transition-colors hover:bg-muted/50",
                  selectedEmployeeId === row.employeeId ? "border-primary bg-primary/5" : "border-border",
                )}
                style={{
                  transform: `translateY(${virtualRow.start}px)`,
                  height: `${virtualRow.size - 8}px`,
                }}
                onClick={() => onSelect(row.employeeId)}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="truncate text-sm font-medium">{row.employeeName}</p>
                    <p className="text-xs text-muted-foreground">{row.employeeId}</p>
                    <p className="text-xs text-muted-foreground">{row.workGroup || "-"}</p>
                    <p className="text-xs text-muted-foreground">{getManualLocationLabel(row.manualSection, row.manualRegu, row.manualLine) || "-"}</p>
                  </div>
                  <div className="text-right">
                    <p className={cn("text-sm font-semibold", getDeltaTextClassName(row.selisihDays))}>{formatSignedDelta(row.selisihDays)}</p>
                    <p className="text-[11px] text-muted-foreground">Selisih</p>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-md bg-muted/60 px-2 py-1.5">
                    <p className="text-muted-foreground">System</p>
                    <p className="font-medium">{row.systemPresentDays} hari</p>
                  </div>
                  <div className="rounded-md bg-muted/60 px-2 py-1.5">
                    <p className="text-muted-foreground">Manual</p>
                    <p className="font-medium">{row.manualPresentDays} hari</p>
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      ) : (
        <div style={widthOwnerStyle}>
          <div className="sticky top-0 z-10 grid border-b bg-background text-xs font-medium text-muted-foreground shadow-sm" style={sharedGridStyle}>
            <div className="border-r px-3 py-2">Employee ID</div>
            <div className="border-r px-3 py-2">Employee</div>
            <div className="border-r px-3 py-2">Work Group</div>
            <div className="border-r px-3 py-2">Manual Meta</div>
            <div className="border-r px-3 py-2 text-right">System</div>
            <div className="border-r px-3 py-2 text-right">Manual</div>
            <div className="px-3 py-2 text-right">Selisih</div>
          </div>
          <div className="relative" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
            {virtualRows.map((virtualRow) => {
              const row = rows[virtualRow.index]
              return (
                <button
                  key={row.employeeId}
                  type="button"
                  className={cn(
                    "absolute left-0 right-0 top-0 grid border-b text-left text-xs transition-colors hover:bg-muted/50",
                    selectedEmployeeId === row.employeeId ? "bg-primary/5" : "bg-background",
                  )}
                  style={{
                    ...sharedGridStyle,
                    transform: `translateY(${virtualRow.start}px)`,
                    height: `${virtualRow.size}px`,
                  }}
                  onClick={() => onSelect(row.employeeId)}
                >
                  <div className="border-r px-3 py-2 font-medium whitespace-nowrap">{row.employeeId}</div>
                  <div className="border-r px-3 py-2">
                    <p className="truncate font-medium">{row.employeeName}</p>
                    <p className="truncate text-[11px] text-muted-foreground">{row.sourceType || "-"} • {row.employmentStatus || "-"}</p>
                  </div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.workGroup || "-"}</div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{getManualLocationLabel(row.manualSection, row.manualRegu, row.manualLine) || "-"}</div>
                  <div className="border-r px-3 py-2 text-right tabular-nums">{row.systemPresentDays}</div>
                  <div className="border-r px-3 py-2 text-right tabular-nums">{row.manualPresentDays}</div>
                  <div className={cn("px-3 py-2 text-right font-medium tabular-nums", getDeltaTextClassName(row.selisihDays))}>{formatSignedDelta(row.selisihDays)}</div>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function AttendanceEmployeeSelisihDetailTable({ rows }: { rows: AttendanceBaselineDetailRow[] }) {
  if (rows.length === 0) {
    return (
      <div className="rounded-md border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
        Tidak ada detail present untuk karyawan ini pada filter tanggal yang dipilih.
      </div>
    )
  }

  return (
    <div className="overflow-x-auto rounded-md border bg-background">
      <div style={{ minWidth: "900px" }}>
        <div className="grid border-b bg-background text-xs font-medium text-muted-foreground shadow-sm" style={{ gridTemplateColumns: "140px 280px 280px 100px" }}>
          <div className="border-r px-3 py-2">Tanggal</div>
          <div className="border-r px-3 py-2">System</div>
          <div className="border-r px-3 py-2">Manual</div>
          <div className="px-3 py-2 text-right">Selisih</div>
        </div>
        {rows.map((row) => {
          const dailyDelta = (row.systemStatusClass === "present" ? 1 : 0) - (row.manualStatusClass === "present" ? 1 : 0)
          return (
            <div key={row.id} className="grid border-b text-xs" style={{ gridTemplateColumns: "140px 280px 280px 100px" }}>
              <div className="border-r px-3 py-2 font-medium whitespace-nowrap">{formatDateLabel(row.dateKey)}</div>
              <div className="border-r px-3 py-2">
                <div className="space-y-1">
                  <Badge variant="outline" className={cn("text-[10px]", getPresenceBadgeClassName(row.systemStatusClass))}>
                    {getStatusClassLabel(row.systemStatusClass)}
                  </Badge>
                  <p className="text-muted-foreground">{row.systemStatusRaw || "-"}</p>
                  {row.systemShiftName ? <p className="text-muted-foreground">{row.systemShiftName}</p> : null}
                </div>
              </div>
              <div className="border-r px-3 py-2">
                <div className="space-y-1">
                  <Badge variant="outline" className={cn("text-[10px]", getPresenceBadgeClassName(row.manualStatusClass))}>
                    {getStatusClassLabel(row.manualStatusClass)}
                  </Badge>
                  <p className="text-muted-foreground">{row.manualStatusRaw || "-"}</p>
                  {row.manualWorkHours ? <p className="text-muted-foreground">{row.manualWorkHours} jam</p> : null}
                </div>
              </div>
              <div className={cn("px-3 py-2 text-right font-medium tabular-nums", getDeltaTextClassName(dailyDelta))}>{formatSignedDelta(dailyDelta)}</div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function EmployeeSelisihDetailSheet({
  employee,
  rows,
  open,
  onOpenChange,
}: {
  employee: AttendanceEmployeeSelisihRow | null
  rows: AttendanceBaselineDetailRow[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  if (!employee) return null

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="h-[82vh] rounded-t-2xl px-0">
        <SheetHeader className="px-4 text-left">
          <SheetTitle>Detail Per Tanggal</SheetTitle>
          <SheetDescription>
            {employee.employeeName} ({employee.employeeId})
          </SheetDescription>
        </SheetHeader>
        <div className="mt-4 space-y-4 overflow-y-auto px-4 pb-6">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg border bg-muted/40 p-3">
              <p className="text-xs text-muted-foreground">System</p>
              <p className="font-medium">{employee.systemPresentDays} hari</p>
            </div>
            <div className="rounded-lg border bg-muted/40 p-3">
              <p className="text-xs text-muted-foreground">Manual</p>
              <p className="font-medium">{employee.manualPresentDays} hari</p>
            </div>
          </div>
          <div className="space-y-3">
            {rows.length === 0 ? (
              <div className="rounded-md border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
                Tidak ada detail present untuk karyawan ini.
              </div>
            ) : (
              rows.map((row) => {
                const dailyDelta = (row.systemStatusClass === "present" ? 1 : 0) - (row.manualStatusClass === "present" ? 1 : 0)
                return (
                  <div key={row.id} className="rounded-lg border p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium">{formatDateLabel(row.dateKey)}</p>
                        <p className="text-xs text-muted-foreground">{row.systemShiftName || row.workGroup || "-"}</p>
                      </div>
                      <p className={cn("text-sm font-semibold", getDeltaTextClassName(dailyDelta))}>{formatSignedDelta(dailyDelta)}</p>
                    </div>
                    <div className="mt-3 grid grid-cols-1 gap-3">
                      <div className="rounded-md bg-muted/40 p-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs text-muted-foreground">System</p>
                          <Badge variant="outline" className={cn("text-[10px]", getPresenceBadgeClassName(row.systemStatusClass))}>{getStatusClassLabel(row.systemStatusClass)}</Badge>
                        </div>
                        <p className="mt-1 text-sm">{row.systemStatusRaw || "-"}</p>
                      </div>
                      <div className="rounded-md bg-muted/40 p-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs text-muted-foreground">Manual</p>
                          <Badge variant="outline" className={cn("text-[10px]", getPresenceBadgeClassName(row.manualStatusClass))}>{getStatusClassLabel(row.manualStatusClass)}</Badge>
                        </div>
                        <p className="mt-1 text-sm">{row.manualStatusRaw || "-"}</p>
                        {row.manualWorkHours ? <p className="text-xs text-muted-foreground">{row.manualWorkHours} jam</p> : null}
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}

function getHlSuggestionBadgeClassName(confidence: HlIdMappingSuggestionRow["confidence"]): string {
  switch (confidence) {
    case "high":
      return "border-emerald-200 bg-emerald-50 text-emerald-700"
    case "medium":
      return "border-sky-200 bg-sky-50 text-sky-700"
    default:
      return "border-amber-200 bg-amber-50 text-amber-700"
  }
}

function getHlSuggestionKey(row: Pick<HlIdMappingSuggestionRow, "systemId" | "manualId">): string {
  return `${row.systemId}::${row.manualId}`
}

function HlIdMappingTable({
  rows,
  selectedKeys,
  allVisibleSelected,
  isDeletingId,
  isDeletingMany,
  onToggle,
  onToggleAll,
  onDelete,
}: {
  rows: AttendanceHlIdMappingRecord[]
  selectedKeys: string[]
  allVisibleSelected: boolean
  isDeletingId: string
  isDeletingMany: boolean
  onToggle: (systemId: string, checked: boolean) => void
  onToggleAll: (checked: boolean) => void
  onDelete: (systemId: string) => void
}) {
  const parentRef = useRef<HTMLDivElement | null>(null)
  const widthOwnerStyle = useMemo(
    () => ({
      width: "max-content",
      minWidth: "max(100%, 760px)",
    }),
    [],
  )
  const sharedGridStyle = useMemo(
    () => ({
      gridTemplateColumns: "48px 140px 220px 140px 220px 100px",
      width: "100%",
    }),
    [],
  )
  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 44,
    overscan: 8,
  })
  const virtualRows = rowVirtualizer.getVirtualItems()

  if (rows.length === 0) {
    return <div className="px-4 py-8 text-center text-sm text-muted-foreground">Belum ada mapping HL yang tersimpan.</div>
  }

  return (
    <div ref={parentRef} className="h-full overflow-auto" style={{ contain: "strict" }}>
      <div style={widthOwnerStyle}>
        <div className="sticky top-0 z-10 grid border-b bg-background text-xs font-medium text-muted-foreground shadow-sm" style={sharedGridStyle}>
          <div className="flex items-center justify-center border-r px-2 py-2">
            <Checkbox
              checked={allVisibleSelected}
              onCheckedChange={(checked) => onToggleAll(Boolean(checked))}
              aria-label="Pilih semua mapping yang terlihat"
            />
          </div>
          <div className="border-r px-3 py-2">System</div>
          <div className="border-r px-3 py-2">System Name</div>
          <div className="border-r px-3 py-2">Manual</div>
          <div className="border-r px-3 py-2">Manual Name</div>
          <div className="px-3 py-2 text-right">Aksi</div>
        </div>
        <div className="relative" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
          {virtualRows.map((virtualRow) => {
            const row = rows[virtualRow.index]
            const checked = selectedKeys.includes(row.systemId)
            return (
              <div
                key={row.id}
                className="absolute left-0 right-0 top-0 grid border-b bg-background text-xs"
                style={{
                  ...sharedGridStyle,
                  transform: `translateY(${virtualRow.start}px)`,
                  height: `${virtualRow.size}px`,
                }}
              >
                <div className="flex items-center justify-center border-r px-2 py-2">
                  <Checkbox
                    checked={checked}
                    onCheckedChange={(nextChecked) => onToggle(row.systemId, Boolean(nextChecked))}
                    aria-label={`Pilih mapping ${row.systemName || row.systemId}`}
                  />
                </div>
                <div className="border-r px-3 py-2 font-medium whitespace-nowrap">{row.systemId}</div>
                <div className="border-r px-3 py-2">{row.systemName || "-"}</div>
                <div className="border-r px-3 py-2 font-medium whitespace-nowrap">{row.manualId}</div>
                <div className="border-r px-3 py-2">{row.manualName || "-"}</div>
                <div className="flex items-center justify-end px-3 py-2">
                  <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-rose-600 hover:text-rose-700" disabled={isDeletingMany || isDeletingId === row.systemId} onClick={() => onDelete(row.systemId)}>
                    {isDeletingId === row.systemId ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function HlIdMappingSuggestionTable({
  rows,
  selectedKeys,
  allVisibleSelected,
  onToggle,
  onToggleAll,
  onAccept,
}: {
  rows: HlIdMappingSuggestionRow[]
  selectedKeys: string[]
  allVisibleSelected: boolean
  onToggle: (key: string, checked: boolean) => void
  onToggleAll: (checked: boolean) => void
  onAccept: (params: {
    systemId: string
    manualId: string
    systemName?: string
    manualName?: string
    similarityScore?: number | null
    silent?: boolean
  }) => Promise<boolean>
}) {
  const parentRef = useRef<HTMLDivElement | null>(null)
  const widthOwnerStyle = useMemo(
    () => ({
      width: "max-content",
      minWidth: "max(100%, 1030px)",
    }),
    [],
  )
  const sharedGridStyle = useMemo(
    () => ({
      gridTemplateColumns: "48px 140px 220px 140px 220px 120px 110px",
      width: "100%",
    }),
    [],
  )
  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 56,
    overscan: 8,
  })
  const virtualRows = rowVirtualizer.getVirtualItems()

  if (rows.length === 0) {
    return <div className="px-4 py-8 text-center text-sm text-muted-foreground">Belum ada saran mapping HL baru di atas threshold.</div>
  }

  return (
    <div ref={parentRef} className="h-full overflow-auto" style={{ contain: "strict" }}>
      <div style={widthOwnerStyle}>
        <div className="sticky top-0 z-10 grid border-b bg-background text-xs font-medium text-muted-foreground shadow-sm" style={sharedGridStyle}>
          <div className="flex items-center justify-center border-r px-2 py-2">
            <Checkbox checked={allVisibleSelected} onCheckedChange={(checked) => onToggleAll(Boolean(checked))} aria-label="Pilih semua saran yang terlihat" />
          </div>
          <div className="border-r px-3 py-2">System</div>
          <div className="border-r px-3 py-2">System Name</div>
          <div className="border-r px-3 py-2">Manual</div>
          <div className="border-r px-3 py-2">Manual Name</div>
          <div className="border-r px-3 py-2 text-right">Skor</div>
          <div className="px-3 py-2 text-right">Aksi</div>
        </div>
        <div className="relative" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
          {virtualRows.map((virtualRow) => {
            const row = rows[virtualRow.index]
            const suggestionKey = getHlSuggestionKey(row)
            const checked = selectedKeys.includes(suggestionKey)
            return (
              <div
                key={suggestionKey}
                className="absolute left-0 right-0 top-0 grid border-b bg-background text-xs"
                style={{
                  ...sharedGridStyle,
                  transform: `translateY(${virtualRow.start}px)`,
                  height: `${virtualRow.size}px`,
                }}
              >
                <div className="flex items-center justify-center border-r px-2 py-2">
                  <Checkbox checked={checked} onCheckedChange={(nextChecked) => onToggle(suggestionKey, Boolean(nextChecked))} aria-label={`Pilih saran ${row.systemName}`} />
                </div>
                <div className="border-r px-3 py-2 font-medium whitespace-nowrap">{row.systemId}</div>
                <div className="border-r px-3 py-2">
                  <p className="font-medium">{row.systemName}</p>
                  <p className="text-[11px] text-muted-foreground">{row.systemWorkGroupName || "-"}</p>
                </div>
                <div className="border-r px-3 py-2 font-medium whitespace-nowrap">{row.manualId}</div>
                <div className="border-r px-3 py-2">
                  <p className="font-medium">{row.manualName}</p>
                  <p className="text-[11px] text-muted-foreground">{getManualLocationLabel(row.manualSection, row.manualRegu, row.manualLine) || row.manualSection || "-"}</p>
                </div>
                <div className="border-r px-3 py-2 text-right">
                  <Badge variant="outline" className={cn("text-[10px]", getHlSuggestionBadgeClassName(row.confidence))}>
                    {(row.similarityScore * 100).toFixed(0)}%
                  </Badge>
                </div>
                <div className="flex items-center justify-end px-3 py-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    onClick={() => void onAccept({
                      systemId: row.systemId,
                      manualId: row.manualId,
                      systemName: row.systemName,
                      manualName: row.manualName,
                      similarityScore: row.similarityScore,
                    })}
                  >
                    Pakai
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function RawCompareEmployeeTable({
  rows,
  selectedRowKey,
  isMobile,
  onSelect,
}: {
  rows: RawCompareEmployeeRow[]
  selectedRowKey: string
  isMobile: boolean
  onSelect: (rowKey: string) => void
}) {
  const parentRef = useRef<HTMLDivElement | null>(null)
  const widthOwnerStyle = useMemo(
    () => ({
      width: "max-content",
      minWidth: "max(100%, 1220px)",
    }),
    [],
  )
  const sharedGridStyle = useMemo(
    () => ({
      gridTemplateColumns: "140px 220px 220px 220px 90px 90px 110px 90px",
      width: "100%",
    }),
    [],
  )
  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => (isMobile ? 128 : 56),
    overscan: 8,
  })
  const virtualRows = rowVirtualizer.getVirtualItems()

  if (rows.length === 0) {
    return (
      <div className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-2"><Search className="h-4 w-4" /> Tidak ada karyawan yang cocok dengan filter ini.</span>
      </div>
    )
  }

  return (
    <div ref={parentRef} className="h-full overflow-auto" style={{ contain: "strict" }}>
      {isMobile ? (
        <div className="relative px-3 py-3" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
          {virtualRows.map((virtualRow) => {
            const row = rows[virtualRow.index]
            return (
              <button
                key={row.rowKey}
                type="button"
                className={cn(
                  "absolute left-3 right-3 top-0 rounded-lg border bg-card p-3 text-left transition-colors hover:bg-muted/50",
                  selectedRowKey === row.rowKey ? "border-primary bg-primary/5" : "border-border",
                )}
                style={{
                  transform: `translateY(${virtualRow.start}px)`,
                  height: `${virtualRow.size - 8}px`,
                }}
                onClick={() => onSelect(row.rowKey)}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="truncate text-sm font-medium">{row.employeeName}</p>
                    <p className="text-xs text-muted-foreground">{row.employeeId || "Tanpa ID"}</p>
                    <p className="text-xs text-muted-foreground">{row.systemWorkGroupName || "-"}</p>
                    <p className="text-xs text-muted-foreground">{getManualLocationLabel(row.manualSection, row.manualRegu, row.manualLine) || "-"}</p>
                  </div>
                  <div className="text-right">
                    <p className={cn("text-sm font-semibold", getDeltaTextClassName(row.selisihDays))}>{formatSignedDelta(row.selisihDays)}</p>
                    <p className="text-[11px] text-muted-foreground">Selisih</p>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-md bg-muted/60 px-2 py-1.5">
                    <p className="text-muted-foreground">System</p>
                    <p className="font-medium">{row.systemPresentDays}</p>
                  </div>
                  <div className="rounded-md bg-muted/60 px-2 py-1.5">
                    <p className="text-muted-foreground">Manual</p>
                    <p className="font-medium">{row.manualPresentDays}</p>
                  </div>
                  <div className="rounded-md bg-muted/60 px-2 py-1.5">
                    <p className="text-muted-foreground">Non Present</p>
                    <p className="font-medium">{row.systemNonPresentDays}</p>
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      ) : (
        <div style={widthOwnerStyle}>
          <div className="sticky top-0 z-10 grid border-b bg-background text-xs font-medium text-muted-foreground shadow-sm" style={sharedGridStyle}>
            <div className="border-r px-3 py-2">Employee ID</div>
            <div className="border-r px-3 py-2">Employee</div>
            <div className="border-r px-3 py-2">System Meta</div>
            <div className="border-r px-3 py-2">Manual Meta</div>
            <div className="border-r px-3 py-2 text-right">System</div>
            <div className="border-r px-3 py-2 text-right">Manual</div>
            <div className="border-r px-3 py-2 text-right">Non Present</div>
            <div className="px-3 py-2 text-right">Selisih</div>
          </div>
          <div className="relative" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
            {virtualRows.map((virtualRow) => {
              const row = rows[virtualRow.index]
              return (
                <button
                  key={row.rowKey}
                  type="button"
                  className={cn(
                    "absolute left-0 right-0 top-0 grid border-b text-left text-xs transition-colors hover:bg-muted/50",
                    selectedRowKey === row.rowKey ? "bg-primary/5" : "bg-background",
                  )}
                  style={{
                    ...sharedGridStyle,
                    transform: `translateY(${virtualRow.start}px)`,
                    height: `${virtualRow.size}px`,
                  }}
                  onClick={() => onSelect(row.rowKey)}
                >
                  <div className="border-r px-3 py-2 font-medium whitespace-nowrap">{row.employeeId || "Tanpa ID"}</div>
                  <div className="border-r px-3 py-2">
                    <p className="truncate font-medium">{row.employeeName}</p>
                    <p className="truncate text-[11px] text-muted-foreground">{row.systemEmploymentStatus || "-"}</p>
                  </div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.systemWorkGroupName || "-"}</div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{getManualLocationLabel(row.manualSection, row.manualRegu, row.manualLine) || "-"}</div>
                  <div className="border-r px-3 py-2 text-right tabular-nums">{row.systemPresentDays}</div>
                  <div className="border-r px-3 py-2 text-right tabular-nums">{row.manualPresentDays}</div>
                  <div className="border-r px-3 py-2 text-right tabular-nums">{row.systemNonPresentDays}</div>
                  <div className={cn("px-3 py-2 text-right font-medium tabular-nums", getDeltaTextClassName(row.selisihDays))}>{formatSignedDelta(row.selisihDays)}</div>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function ExcludedDirectCompareTable({
  rows,
  isMobile,
}: {
  rows: ExcludedDirectCompareEmployeeRow[]
  isMobile: boolean
}) {
  const parentRef = useRef<HTMLDivElement | null>(null)
  const widthOwnerStyle = useMemo(
    () => ({
      width: "max-content",
      minWidth: "max(100%, 780px)",
    }),
    [],
  )
  const sharedGridStyle = useMemo(
    () => ({
      gridTemplateColumns: "140px 220px 240px 150px 90px 90px",
      width: "100%",
    }),
    [],
  )
  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => (isMobile ? 120 : 56),
    overscan: 8,
  })
  const virtualRows = rowVirtualizer.getVirtualItems()

  if (rows.length === 0) {
    return (
      <div className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-2"><Search className="h-4 w-4" /> Tidak ada karyawan yang cocok dengan filter ini.</span>
      </div>
    )
  }

  return (
    <div ref={parentRef} className="h-full overflow-auto" style={{ contain: "strict" }}>
      {isMobile ? (
        <div className="relative px-3 py-3" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
          {virtualRows.map((virtualRow) => {
            const row = rows[virtualRow.index]
            return (
              <div
                key={`${row.employeeId}:${row.employeeName}`}
                className="absolute left-3 right-3 top-0 rounded-lg border bg-card p-3"
                style={{
                  transform: `translateY(${virtualRow.start}px)`,
                  height: `${virtualRow.size - 8}px`,
                }}
              >
                <div className="space-y-1">
                  <p className="truncate text-sm font-medium">{row.employeeName}</p>
                  <p className="text-xs text-muted-foreground">{row.employeeId || "Tanpa ID"}</p>
                  <p className="text-xs text-muted-foreground">{row.jobTitleName || "-"}</p>
                  <p className="text-xs text-muted-foreground">{row.employmentStatus || "-"}</p>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-md bg-muted/60 px-2 py-1.5">
                    <p className="text-muted-foreground">Total Record</p>
                    <p className="font-medium">{row.totalRecords}</p>
                  </div>
                  <div className="rounded-md bg-muted/60 px-2 py-1.5">
                    <p className="text-muted-foreground">Present</p>
                    <p className="font-medium">{row.presentRecords}</p>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div style={widthOwnerStyle}>
          <div className="sticky top-0 z-10 grid border-b bg-background text-xs font-medium text-muted-foreground shadow-sm" style={sharedGridStyle}>
            <div className="border-r px-3 py-2">Employee ID</div>
            <div className="border-r px-3 py-2">Employee</div>
            <div className="border-r px-3 py-2">Job Title</div>
            <div className="border-r px-3 py-2">Employment</div>
            <div className="border-r px-3 py-2 text-right">Total</div>
            <div className="px-3 py-2 text-right">Present</div>
          </div>
          <div className="relative" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
            {virtualRows.map((virtualRow) => {
              const row = rows[virtualRow.index]
              return (
                <div
                  key={`${row.employeeId}:${row.employeeName}`}
                  className="absolute left-0 right-0 top-0 grid border-b bg-background text-left text-xs"
                  style={{
                    ...sharedGridStyle,
                    transform: `translateY(${virtualRow.start}px)`,
                    height: `${virtualRow.size}px`,
                  }}
                >
                  <div className="border-r px-3 py-2 font-medium whitespace-nowrap">{row.employeeId || "Tanpa ID"}</div>
                  <div className="border-r px-3 py-2">
                    <p className="truncate font-medium">{row.employeeName}</p>
                  </div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.jobTitleName || "-"}</div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.employmentStatus || "-"}</div>
                  <div className="border-r px-3 py-2 text-right tabular-nums">{row.totalRecords}</div>
                  <div className="px-3 py-2 text-right tabular-nums">{row.presentRecords}</div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function RawCompareDetailTable({ rows }: { rows: RawCompareDetailRow[] }) {
  if (rows.length === 0) {
    return (
      <div className="rounded-md border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
        Tidak ada detail per tanggal untuk karyawan ini pada filter yang dipilih.
      </div>
    )
  }

  return (
    <div className="overflow-x-auto rounded-md border bg-background">
      <div style={{ minWidth: "1000px" }}>
        <div className="grid border-b bg-background text-xs font-medium text-muted-foreground shadow-sm" style={{ gridTemplateColumns: "140px 150px 280px 280px 100px" }}>
          <div className="border-r px-3 py-2">Tanggal</div>
          <div className="border-r px-3 py-2">Result</div>
          <div className="border-r px-3 py-2">System</div>
          <div className="border-r px-3 py-2">Manual</div>
          <div className="px-3 py-2 text-right">Selisih</div>
        </div>
        {rows.map((row) => (
          <div key={row.id} className="grid border-b text-xs" style={{ gridTemplateColumns: "140px 150px 280px 280px 100px" }}>
            <div className="border-r px-3 py-2 font-medium whitespace-nowrap">{formatDateLabel(row.dateKey)}</div>
            <div className="border-r px-3 py-2">
              <Badge variant="outline" className={cn("text-[10px]", getRawCompareResultBadgeClassName(row.resultType))}>
                {getRawCompareResultLabel(row.resultType)}
              </Badge>
            </div>
            <div className="border-r px-3 py-2">
              <div className="space-y-1">
                <Badge variant="outline" className={cn("text-[10px]", getPresenceBadgeClassName(row.systemStatusClass))}>
                  {getStatusClassLabel(row.systemStatusClass)}
                </Badge>
                <p className="text-muted-foreground">{row.systemStatusRaw || "-"}</p>
                {row.systemShiftName ? <p className="text-muted-foreground">{row.systemShiftName}</p> : null}
                {row.systemWorkHours ? <p className="text-muted-foreground">{row.systemWorkHours}</p> : null}
              </div>
            </div>
            <div className="border-r px-3 py-2">
              <div className="space-y-1">
                <Badge variant="outline" className={cn("text-[10px]", getPresenceBadgeClassName(row.manualStatusClass))}>
                  {getStatusClassLabel(row.manualStatusClass)}
                </Badge>
                <p className="text-muted-foreground">{row.manualStatusRaw || "-"}</p>
                {row.manualWorkHours ? <p className="text-muted-foreground">{row.manualWorkHours} jam</p> : null}
                {row.manualNeedsReview === "Yes" ? <Badge variant="outline" className="text-[10px]">Needs Review</Badge> : null}
              </div>
            </div>
            <div className={cn("px-3 py-2 text-right font-medium tabular-nums", getDeltaTextClassName(getRawCompareDailyDelta(row)))}>{formatSignedDelta(getRawCompareDailyDelta(row))}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

function RawCompareDetailSheet({
  employee,
  rows,
  open,
  onOpenChange,
}: {
  employee: RawCompareEmployeeRow | null
  rows: RawCompareDetailRow[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  if (!employee) return null

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="h-[82vh] rounded-t-2xl px-0">
        <SheetHeader className="px-4 text-left">
          <SheetTitle>Detail Per Tanggal</SheetTitle>
          <SheetDescription>
            {employee.employeeName} ({employee.employeeId || "Tanpa ID"})
          </SheetDescription>
        </SheetHeader>
        <div className="mt-4 space-y-4 overflow-y-auto px-4 pb-6">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg border bg-muted/40 p-3">
              <p className="text-xs text-muted-foreground">System</p>
              <p className="font-medium">{employee.systemPresentDays} hari</p>
            </div>
            <div className="rounded-lg border bg-muted/40 p-3">
              <p className="text-xs text-muted-foreground">Manual</p>
              <p className="font-medium">{employee.manualPresentDays} hari</p>
            </div>
            <div className="rounded-lg border bg-muted/40 p-3">
              <p className="text-xs text-muted-foreground">System Non Present</p>
              <p className="font-medium">{employee.systemNonPresentDays} hari</p>
            </div>
            <div className="rounded-lg border bg-muted/40 p-3">
              <p className="text-xs text-muted-foreground">Work Group</p>
              <p className="font-medium">{employee.systemWorkGroupName || "-"}</p>
            </div>
          </div>
          <div className="space-y-3">
            {rows.length === 0 ? (
              <div className="rounded-md border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
                Tidak ada detail per tanggal untuk karyawan ini.
              </div>
            ) : (
              rows.map((row) => (
                <div key={row.id} className="rounded-lg border p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium">{formatDateLabel(row.dateKey)}</p>
                      <p className="text-xs text-muted-foreground">{row.systemShiftName || getManualLocationLabel(row.manualSection, row.manualRegu, row.manualLine) || "-"}</p>
                    </div>
                    <p className={cn("text-sm font-semibold", getDeltaTextClassName(getRawCompareDailyDelta(row)))}>{formatSignedDelta(getRawCompareDailyDelta(row))}</p>
                  </div>
                  <div className="mt-2">
                    <Badge variant="outline" className={cn("text-[10px]", getRawCompareResultBadgeClassName(row.resultType))}>
                      {getRawCompareResultLabel(row.resultType)}
                    </Badge>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-3">
                    <div className="rounded-md bg-muted/40 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs text-muted-foreground">System</p>
                        <Badge variant="outline" className={cn("text-[10px]", getPresenceBadgeClassName(row.systemStatusClass))}>{getStatusClassLabel(row.systemStatusClass)}</Badge>
                      </div>
                      <p className="mt-1 text-sm">{row.systemStatusRaw || "-"}</p>
                    </div>
                    <div className="rounded-md bg-muted/40 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs text-muted-foreground">Manual</p>
                        <Badge variant="outline" className={cn("text-[10px]", getPresenceBadgeClassName(row.manualStatusClass))}>{getStatusClassLabel(row.manualStatusClass)}</Badge>
                      </div>
                      <p className="mt-1 text-sm">{row.manualStatusRaw || "-"}</p>
                      {row.manualWorkHours ? <p className="text-xs text-muted-foreground">{row.manualWorkHours} jam</p> : null}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}

function getEmployeeStatusBadgeClassName(matchStatus: AttendanceEmployeeRegistryRow["matchStatus"]): string {
  switch (matchStatus) {
    case "matched":
      return "border-emerald-200 bg-emerald-50 text-emerald-700"
    case "possible":
      return "border-amber-200 bg-amber-50 text-amber-700"
    case "system-only":
      return "border-sky-200 bg-sky-50 text-sky-700"
    case "manual-only":
      return "border-rose-200 bg-rose-50 text-rose-700"
    default:
      return ""
  }
}

function EmployeeDetailContent({ employee }: { employee: AttendanceEmployeeRegistryRow }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Attendance System</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div>
              <p className="text-xs text-muted-foreground">Nama</p>
              <p className="font-medium">{employee.systemName}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">ID</p>
              <p>{employee.systemId}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Work Group</p>
              <p>{employee.systemWorkGroupName || "-"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Shift</p>
              <p>{employee.systemShiftName || "-"}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Attendance Manual</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div>
              <p className="text-xs text-muted-foreground">Nama</p>
              <p className="font-medium">{employee.manualName}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">ID</p>
              <p>{employee.manualId}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Section</p>
              <p>{employee.manualSection || "-"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Regu</p>
              <p>{employee.manualRegu || "-"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Line</p>
              <p>{employee.manualLine || "-"}</p>
            </div>
            <div className="flex items-center gap-2">
              <p className="text-xs text-muted-foreground">Needs Review</p>
              <Badge variant="outline" className="text-[10px]">{employee.manualNeedsReview}</Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Summary</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-xs text-muted-foreground">Total Dates</p>
            <p className="font-medium">{employee.dateCount}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Matched Dates</p>
            <p className="font-medium">{employee.matchedDateCount}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Possible Dates</p>
            <p className="font-medium">{employee.possibleDateCount}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Match Status</p>
            <Badge variant="outline" className={cn("mt-1 text-[10px] sm:text-xs", getEmployeeStatusBadgeClassName(employee.matchStatus))}>
              {employee.matchStatus}
            </Badge>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function EmployeeDetailModal({
  employee,
  open,
  onOpenChange,
}: {
  employee: AttendanceEmployeeRegistryRow | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const isMobile = useIsMobile()

  if (!employee) return null

  const systemName = employee.systemName !== "-" ? employee.systemName : "Tanpa pasangan system"
  const manualName = employee.manualName !== "-" ? employee.manualName : "Tanpa pasangan manual"
  const title = `${systemName} ↔ ${manualName}`

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="bottom" className="h-[90svh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="pr-8 text-left text-sm sm:text-base">{title}</SheetTitle>
            <SheetDescription className="text-left">
              <Badge variant="outline" className={cn("text-[10px] sm:text-xs", getEmployeeStatusBadgeClassName(employee.matchStatus))}>
                {employee.matchStatus}
              </Badge>
            </SheetDescription>
          </SheetHeader>
          <div className="mt-4">
            <EmployeeDetailContent employee={employee} />
          </div>
        </SheetContent>
      </Sheet>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-3xl lg:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="pr-8 text-left">{title}</DialogTitle>
          <DialogDescription className="text-left">
            <Badge variant="outline" className={cn("text-[10px] sm:text-xs", getEmployeeStatusBadgeClassName(employee.matchStatus))}>
              {employee.matchStatus}
            </Badge>
          </DialogDescription>
        </DialogHeader>
        <ScrollArea className="max-h-[70svh] pr-3">
          <EmployeeDetailContent employee={employee} />
        </ScrollArea>
      </DialogContent>
    </Dialog>
  )
}

function AttendanceComparisonDetailTable({ rows }: { rows: AttendanceBaselineDetailRow[] }) {
  const parentRef = useRef<HTMLDivElement | null>(null)
  const widthOwnerStyle = useMemo(
    () => ({
      width: "max-content",
      minWidth: "max(100%, 1880px)",
    }),
    [],
  )
  const sharedGridStyle = useMemo(
    () => ({
      gridTemplateColumns: "140px 140px 220px 150px 150px 280px 180px 180px 160px 220px",
      width: "100%",
    }),
    [],
  )
  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 120,
    overscan: 8,
  })
  const virtualRows = rowVirtualizer.getVirtualItems()

  return (
    <div ref={parentRef} className="h-full overflow-auto" style={{ contain: "strict" }}>
      <div style={widthOwnerStyle}>
        <div
          className="sticky top-0 z-10 grid border-b bg-background shadow-sm text-xs font-medium text-muted-foreground"
          style={sharedGridStyle}
        >
          <div className="border-r px-3 py-2">Tanggal</div>
          <div className="border-r px-3 py-2">Result</div>
          <div className="border-r px-3 py-2">Employee</div>
          <div className="border-r px-3 py-2">Source Type</div>
          <div className="border-r px-3 py-2">Employment</div>
          <div className="border-r px-3 py-2">Work Group</div>
          <div className="border-r px-3 py-2">System</div>
          <div className="border-r px-3 py-2">Manual</div>
          <div className="border-r px-3 py-2">Manual Meta</div>
          <div className="px-3 py-2">Reason</div>
        </div>

        {rows.length === 0 ? (
          <div className="px-4 py-8 text-center text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-2"><Search className="h-4 w-4" /> Tidak ada data untuk filter ini.</span>
          </div>
        ) : (
          <div className="relative" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
            {virtualRows.map((virtualRow) => {
              const row = rows[virtualRow.index]
              return (
                <div
                  key={row.id}
                  className="absolute left-0 right-0 top-0 grid border-b text-xs"
                  style={{
                    ...sharedGridStyle,
                    transform: `translateY(${virtualRow.start}px)`,
                    height: `${virtualRow.size}px`,
                  }}
                >
                  <div className="border-r px-3 py-2 whitespace-nowrap text-xs sm:text-sm">{formatDateLabel(row.dateKey)}</div>
                  <div className="border-r px-3 py-2">
                    <Badge variant="outline" className={cn("text-[10px] sm:text-xs", getBaselineResultBadgeClassName(row.resultType))}>
                      {getBaselineResultLabel(row.resultType)}
                    </Badge>
                  </div>
                  <div className="border-r px-3 py-2 text-xs sm:text-sm">
                    <div className="max-h-[100px] space-y-1 overflow-y-auto pr-1">
                      <p className="font-medium">{row.employeeName || "-"}</p>
                      <p className="text-muted-foreground">{row.employeeId || "Tanpa ID"}</p>
                    </div>
                  </div>
                  <div className="border-r px-3 py-2 text-xs text-muted-foreground sm:text-sm">{row.sourceType || "-"}</div>
                  <div className="border-r px-3 py-2 text-xs text-muted-foreground sm:text-sm">{row.employmentStatus || "-"}</div>
                  <div className="border-r px-3 py-2 text-xs text-muted-foreground sm:text-sm">
                    <div className="max-h-[100px] overflow-y-auto pr-1">{row.workGroup || "-"}</div>
                  </div>
                  <div className="border-r px-3 py-2 text-xs sm:text-sm">
                    <div className="max-h-[100px] space-y-1 overflow-y-auto pr-1">
                      <p className="font-medium">{getStatusClassLabel(row.systemStatusClass)}</p>
                      <p className="text-muted-foreground">{row.systemStatusRaw || "-"}</p>
                      {row.systemShiftName ? <p className="text-muted-foreground">{row.systemShiftName}</p> : null}
                      {row.systemWorkHours ? <p className="text-muted-foreground">{row.systemWorkHours}</p> : null}
                    </div>
                  </div>
                  <div className="border-r px-3 py-2 text-xs sm:text-sm">
                    <div className="max-h-[100px] space-y-1 overflow-y-auto pr-1">
                      <p className="font-medium">{getStatusClassLabel(row.manualStatusClass)}</p>
                      <p className="text-muted-foreground">{row.manualStatusRaw || "-"}</p>
                      {row.manualWorkHours ? <p className="text-muted-foreground">{row.manualWorkHours} jam</p> : null}
                      {row.manualNeedsReview === "Yes" ? <Badge variant="outline" className="text-[10px]">Needs Review</Badge> : null}
                    </div>
                  </div>
                  <div className="border-r px-3 py-2 text-xs text-muted-foreground sm:text-sm">
                    <div className="max-h-[100px] space-y-1 overflow-y-auto pr-1">
                      <p>{row.manualSection || "-"}</p>
                      <p>Regu: {row.manualRegu || "-"}</p>
                      <p>Line: {row.manualLine || "-"}</p>
                    </div>
                  </div>
                  <div className="px-3 py-2 text-xs text-muted-foreground sm:text-sm">
                    <div className="max-h-[100px] overflow-y-auto pr-1">
                      {row.reason}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

interface EmployeeDatabaseTableRow {
  name: string
  id: string
  sourceType: string
  employmentStatus: string
  workGroup: string
  positionName: string
  jobLevelName: string
  organizationName: string
  locationName: string
  companyName: string
  startDate: string
  sourceTypeValues: string[]
  employmentStatusValues: string[]
  workGroupValues: string[]
  positionNameValues: string[]
  jobLevelNameValues: string[]
  organizationNameValues: string[]
  locationNameValues: string[]
  companyNameValues: string[]
  startDateValues: string[]
  nameValues: string[]
}

type EmployeeColumnFilterKey =
  | "name"
  | "id"
  | "sourceType"
  | "employmentStatus"
  | "workGroup"
  | "positionName"
  | "jobLevelName"
  | "organizationName"
  | "locationName"
  | "companyName"
  | "startDate"

const EMPLOYEE_DATABASE_COLUMNS: Array<{ key: EmployeeColumnFilterKey; label: string }> = [
  { key: "name", label: "Employee Name" },
  { key: "id", label: "Employee ID" },
  { key: "sourceType", label: "Source Type" },
  { key: "employmentStatus", label: "Employment Status" },
  { key: "workGroup", label: "Work Group" },
  { key: "positionName", label: "Position" },
  { key: "jobLevelName", label: "Job Level" },
  { key: "organizationName", label: "Organization" },
  { key: "locationName", label: "Location" },
  { key: "companyName", label: "Company" },
  { key: "startDate", label: "Start Date" },
]

function createEmptyEmployeeColumnFilters(): Record<EmployeeColumnFilterKey, Set<string>> {
  return {
    name: new Set(),
    id: new Set(),
    sourceType: new Set(),
    employmentStatus: new Set(),
    workGroup: new Set(),
    positionName: new Set(),
    jobLevelName: new Set(),
    organizationName: new Set(),
    locationName: new Set(),
    companyName: new Set(),
    startDate: new Set(),
  }
}

function normalizeEmployeeValue(value: string): string {
  return value.trim()
}

function mergeUniqueEmployeeValues(current: string[], nextValue: string): string[] {
  const normalized = normalizeEmployeeValue(nextValue)
  if (!normalized || normalized === "-") return current
  return current.includes(normalized) ? current : [...current, normalized]
}

function formatMergedEmployeeValues(values: string[], fallback = "-"): string {
  return values.length > 0 ? values.join(" | ") : fallback
}

function EmployeeDatabaseTable({ aoa, fileName }: { aoa: (string | number | null)[][]; fileName: string }) {
  const rows = useMemo<EmployeeDatabaseTableRow[]>(() => {
    if (!aoa || aoa.length <= 1) return []
    const headers = aoa[0]
    const nameIdx = headers.indexOf("Employee Name")
    const idIdx = headers.indexOf("Employee ID")
    const sourceTypeIdx = headers.indexOf("Source Type")
    const employmentStatusIdx = headers.indexOf("Employment Status")
    const workGroupIdx = headers.indexOf("Work Group")
    const positionNameIdx = headers.indexOf("Position Name")
    const jobLevelNameIdx = headers.indexOf("Job Level Name")
    const organizationNameIdx = headers.indexOf("Organization Name")
    const locationNameIdx = headers.indexOf("Location Name")
    const companyNameIdx = headers.indexOf("Company Name")
    const startDateIdx = headers.indexOf("Start Date")

    const rowsById = new Map<string, EmployeeDatabaseTableRow>()

    for (const row of aoa.slice(1)) {
      const id = String(row[idIdx] ?? "-").trim()
      if (!id || id === "-") continue

      const nextName = String(row[nameIdx] ?? "-")
      const nextSourceType = String(row[sourceTypeIdx] ?? "-")
      const nextEmploymentStatus = String(row[employmentStatusIdx] ?? "-")
      const nextWorkGroup = String(row[workGroupIdx] ?? "-")
      const nextPositionName = String(row[positionNameIdx] ?? "-")
      const nextJobLevelName = String(row[jobLevelNameIdx] ?? "-")
      const nextOrganizationName = String(row[organizationNameIdx] ?? "-")
      const nextLocationName = String(row[locationNameIdx] ?? "-")
      const nextCompanyName = String(row[companyNameIdx] ?? "-")
      const nextStartDate = String(row[startDateIdx] ?? "-")

      const existing = rowsById.get(id)
      if (!existing) {
        const nameValues = mergeUniqueEmployeeValues([], nextName)
        const sourceTypeValues = mergeUniqueEmployeeValues([], nextSourceType)
        const employmentStatusValues = mergeUniqueEmployeeValues([], nextEmploymentStatus)
        const workGroupValues = mergeUniqueEmployeeValues([], nextWorkGroup)
        const positionNameValues = mergeUniqueEmployeeValues([], nextPositionName)
        const jobLevelNameValues = mergeUniqueEmployeeValues([], nextJobLevelName)
        const organizationNameValues = mergeUniqueEmployeeValues([], nextOrganizationName)
        const locationNameValues = mergeUniqueEmployeeValues([], nextLocationName)
        const companyNameValues = mergeUniqueEmployeeValues([], nextCompanyName)
        const startDateValues = mergeUniqueEmployeeValues([], nextStartDate)

        rowsById.set(id, {
          id,
          name: formatMergedEmployeeValues(nameValues),
          sourceType: formatMergedEmployeeValues(sourceTypeValues),
          employmentStatus: formatMergedEmployeeValues(employmentStatusValues),
          workGroup: formatMergedEmployeeValues(workGroupValues),
          positionName: formatMergedEmployeeValues(positionNameValues),
          jobLevelName: formatMergedEmployeeValues(jobLevelNameValues),
          organizationName: formatMergedEmployeeValues(organizationNameValues),
          locationName: formatMergedEmployeeValues(locationNameValues),
          companyName: formatMergedEmployeeValues(companyNameValues),
          startDate: formatMergedEmployeeValues(startDateValues),
          nameValues,
          sourceTypeValues,
          employmentStatusValues,
          workGroupValues,
          positionNameValues,
          jobLevelNameValues,
          organizationNameValues,
          locationNameValues,
          companyNameValues,
          startDateValues,
        })
        continue
      }

      existing.nameValues = mergeUniqueEmployeeValues(existing.nameValues, nextName)
      existing.sourceTypeValues = mergeUniqueEmployeeValues(existing.sourceTypeValues, nextSourceType)
      existing.employmentStatusValues = mergeUniqueEmployeeValues(existing.employmentStatusValues, nextEmploymentStatus)
      existing.workGroupValues = mergeUniqueEmployeeValues(existing.workGroupValues, nextWorkGroup)
      existing.positionNameValues = mergeUniqueEmployeeValues(existing.positionNameValues, nextPositionName)
      existing.jobLevelNameValues = mergeUniqueEmployeeValues(existing.jobLevelNameValues, nextJobLevelName)
      existing.organizationNameValues = mergeUniqueEmployeeValues(existing.organizationNameValues, nextOrganizationName)
      existing.locationNameValues = mergeUniqueEmployeeValues(existing.locationNameValues, nextLocationName)
      existing.companyNameValues = mergeUniqueEmployeeValues(existing.companyNameValues, nextCompanyName)
      existing.startDateValues = mergeUniqueEmployeeValues(existing.startDateValues, nextStartDate)

      existing.name = formatMergedEmployeeValues(existing.nameValues)
      existing.sourceType = formatMergedEmployeeValues(existing.sourceTypeValues)
      existing.employmentStatus = formatMergedEmployeeValues(existing.employmentStatusValues)
      existing.workGroup = formatMergedEmployeeValues(existing.workGroupValues)
      existing.positionName = formatMergedEmployeeValues(existing.positionNameValues)
      existing.jobLevelName = formatMergedEmployeeValues(existing.jobLevelNameValues)
      existing.organizationName = formatMergedEmployeeValues(existing.organizationNameValues)
      existing.locationName = formatMergedEmployeeValues(existing.locationNameValues)
      existing.companyName = formatMergedEmployeeValues(existing.companyNameValues)
      existing.startDate = formatMergedEmployeeValues(existing.startDateValues)
    }

    return Array.from(rowsById.values()).sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
  }, [aoa])

  const [searchQuery, setSearchQuery] = useState("")
  const [selectedRow, setSelectedRow] = useState<typeof rows[number] | null>(null)
  const [isExportingCsv, setIsExportingCsv] = useState(false)
  const [isExportingExcel, setIsExportingExcel] = useState(false)
  const [columnFilters, setColumnFilters] = useState<Record<EmployeeColumnFilterKey, Set<string>>>(createEmptyEmployeeColumnFilters)

  const uniqueValues = useMemo<Record<EmployeeColumnFilterKey, string[]>>(() => {
    const values: Record<EmployeeColumnFilterKey, Set<string>> = {
      name: new Set(),
      id: new Set(),
      sourceType: new Set(),
      employmentStatus: new Set(),
      workGroup: new Set(),
      positionName: new Set(),
      jobLevelName: new Set(),
      organizationName: new Set(),
      locationName: new Set(),
      companyName: new Set(),
      startDate: new Set(),
    }

    for (const row of rows) {
      row.nameValues.forEach((value) => values.name.add(value))
      values.id.add(row.id)
      row.sourceTypeValues.forEach((value) => values.sourceType.add(value))
      row.employmentStatusValues.forEach((value) => values.employmentStatus.add(value))
      row.workGroupValues.forEach((value) => values.workGroup.add(value))
      row.positionNameValues.forEach((value) => values.positionName.add(value))
      row.jobLevelNameValues.forEach((value) => values.jobLevelName.add(value))
      row.organizationNameValues.forEach((value) => values.organizationName.add(value))
      row.locationNameValues.forEach((value) => values.locationName.add(value))
      row.companyNameValues.forEach((value) => values.companyName.add(value))
      row.startDateValues.forEach((value) => values.startDate.add(value))
    }

    return {
      name: Array.from(values.name).sort(),
      id: Array.from(values.id).sort(),
      sourceType: Array.from(values.sourceType).sort(),
      employmentStatus: Array.from(values.employmentStatus).sort(),
      workGroup: Array.from(values.workGroup).sort(),
      positionName: Array.from(values.positionName).sort(),
      jobLevelName: Array.from(values.jobLevelName).sort(),
      organizationName: Array.from(values.organizationName).sort(),
      locationName: Array.from(values.locationName).sort(),
      companyName: Array.from(values.companyName).sort(),
      startDate: Array.from(values.startDate).sort(),
    }
  }, [rows])

  const filteredRows = useMemo(() => {
    const columnFilteredRows = rows.filter((row) => {
      if (columnFilters.name.size > 0 && !row.nameValues.some((value) => columnFilters.name.has(value))) return false
      if (columnFilters.id.size > 0 && !columnFilters.id.has(row.id)) return false
      if (columnFilters.sourceType.size > 0 && !row.sourceTypeValues.some((value) => columnFilters.sourceType.has(value))) return false
      if (columnFilters.employmentStatus.size > 0 && !row.employmentStatusValues.some((value) => columnFilters.employmentStatus.has(value))) return false
      if (columnFilters.workGroup.size > 0 && !row.workGroupValues.some((value) => columnFilters.workGroup.has(value))) return false
      if (columnFilters.positionName.size > 0 && !row.positionNameValues.some((value) => columnFilters.positionName.has(value))) return false
      if (columnFilters.jobLevelName.size > 0 && !row.jobLevelNameValues.some((value) => columnFilters.jobLevelName.has(value))) return false
      if (columnFilters.organizationName.size > 0 && !row.organizationNameValues.some((value) => columnFilters.organizationName.has(value))) return false
      if (columnFilters.locationName.size > 0 && !row.locationNameValues.some((value) => columnFilters.locationName.has(value))) return false
      if (columnFilters.companyName.size > 0 && !row.companyNameValues.some((value) => columnFilters.companyName.has(value))) return false
      if (columnFilters.startDate.size > 0 && !row.startDateValues.some((value) => columnFilters.startDate.has(value))) return false
      return true
    })

    if (!searchQuery) return columnFilteredRows

    const q = searchQuery.toLowerCase()
    return columnFilteredRows.filter(
      (row) =>
        row.name.toLowerCase().includes(q) ||
        row.id.toLowerCase().includes(q) ||
        row.workGroup.toLowerCase().includes(q) ||
        row.positionName.toLowerCase().includes(q) ||
        row.jobLevelName.toLowerCase().includes(q) ||
        row.organizationName.toLowerCase().includes(q) ||
        row.locationName.toLowerCase().includes(q) ||
        row.companyName.toLowerCase().includes(q) ||
        row.startDate.toLowerCase().includes(q) ||
        row.sourceType.toLowerCase().includes(q) ||
        row.employmentStatus.toLowerCase().includes(q),
    )
  }, [columnFilters, rows, searchQuery])

  const parentRef = useRef<HTMLDivElement | null>(null)
  const widthOwnerStyle = useMemo(
    () => ({
      width: "max-content",
      minWidth: "max(100%, 1800px)",
    }),
    [],
  )
  const sharedGridStyle = useMemo(
    () => ({
      gridTemplateColumns: "220px 140px 120px 180px 280px 220px 140px 220px 160px 180px 120px",
      width: "100%",
    }),
    [],
  )
  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: filteredRows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 44,
    overscan: 8,
  })
  const virtualRows = rowVirtualizer.getVirtualItems()

  const exportAoa = useMemo<CellValue[][]>(() => {
    const header: CellValue[] = [
      "Employee Name",
      "Employee ID",
      "Source Type",
      "Employment Status",
      "Work Group",
      "Position",
      "Job Level",
      "Organization",
      "Location",
      "Company",
      "Start Date",
    ]

    const body: CellValue[][] = filteredRows.map((row) => [
      row.name,
      row.id,
      row.sourceType,
      row.employmentStatus,
      row.workGroup,
      row.positionName,
      row.jobLevelName,
      row.organizationName,
      row.locationName,
      row.companyName,
      row.startDate,
    ])

    return [header, ...body]
  }, [filteredRows])

  async function handleExportCsv() {
    if (exportAoa.length <= 1 || isExportingCsv) return
    setIsExportingCsv(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportCsv(exportAoa, buildExportBaseFilename(fileName || "employee-database.xlsx", "Employee Database"))
    setIsExportingCsv(false)
    toast.success("CSV Employee Database berhasil di-export")
  }

  async function handleExportExcel() {
    if (exportAoa.length <= 1 || isExportingExcel) return
    setIsExportingExcel(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportExcel(exportAoa, buildExportBaseFilename(fileName || "employee-database.xlsx", "Employee Database"), "Employee Database")
    setIsExportingExcel(false)
    toast.success("Excel Employee Database berhasil di-export")
  }

  const hasActiveColumnFilters = useMemo(
    () => EMPLOYEE_DATABASE_COLUMNS.some((column) => columnFilters[column.key].size > 0),
    [columnFilters],
  )

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <CardTitle className="text-base">Master Employee</CardTitle>
            <CardDescription>{filteredRows.length} / {rows.length} karyawan</CardDescription>
          </div>
          <div className="flex w-full flex-col gap-2 sm:flex-row lg:w-auto">
            <div className="w-full sm:flex-1 lg:w-72">
              <input
                type="text"
                placeholder="Cari nama, ID, work group..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="flex h-8 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {hasActiveColumnFilters ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setColumnFilters(createEmptyEmployeeColumnFilters())}
                  className="h-8 gap-1.5 px-2 sm:px-3"
                >
                  <X className="h-3.5 w-3.5" />
                  <span className="hidden text-xs sm:inline">Clear</span> <span className="text-xs">Filters</span>
                </Button>
              ) : null}
              <Button type="button" variant="outline" size="sm" onClick={handleExportCsv} disabled={isExportingCsv || exportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                {isExportingCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">CSV</span>
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={handleExportExcel} disabled={isExportingExcel || exportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                {isExportingExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">Excel</span>
              </Button>
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="overflow-hidden rounded-md border bg-background h-[56vh] min-h-[320px] max-h-[680px] sm:h-[58vh] lg:h-[540px]">
          <div ref={parentRef} className="h-full overflow-auto" style={{ contain: "strict" }}>
            <div style={widthOwnerStyle}>
              <div
                className="sticky top-0 z-10 grid border-b bg-background shadow-sm text-xs font-medium text-muted-foreground"
                style={sharedGridStyle}
              >
                {EMPLOYEE_DATABASE_COLUMNS.map((column) => (
                  <FilterableHeaderCell
                    key={column.key}
                    label={column.label}
                    options={uniqueValues[column.key]}
                    activeFilter={columnFilters[column.key]}
                    onChange={(filter) => setColumnFilters((prev) => ({ ...prev, [column.key]: filter }))}
                  />
                ))}
              </div>

              {filteredRows.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-2"><Search className="h-4 w-4" /> Tidak ada employee untuk pencarian ini.</span>
                </div>
              ) : (
                <div className="relative" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
                  {virtualRows.map((virtualRow) => {
                    const row = filteredRows[virtualRow.index]
                    return (
                      <div
                        key={`${row.id}-${row.name}-${virtualRow.index}`}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedRow(row)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault()
                            setSelectedRow(row)
                          }
                        }}
                        className="absolute left-0 right-0 top-0 grid cursor-pointer border-b text-xs transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
                        style={{
                          ...sharedGridStyle,
                          transform: `translateY(${virtualRow.start}px)`,
                          minHeight: `${virtualRow.size}px`,
                        }}
                      >
                        <div className="border-r px-3 py-2 font-medium truncate text-xs sm:text-sm">{row.name}</div>
                        <div className="border-r px-3 py-2 truncate text-xs sm:text-sm">{row.id}</div>
                        <div className="border-r px-3 py-2 truncate text-xs sm:text-sm">
                          <Badge variant="outline" className={cn("text-[10px]", row.sourceType === "HKHT" ? "border-sky-200 bg-sky-50 text-sky-700" : "border-violet-200 bg-violet-50 text-violet-700")}>
                            {row.sourceType}
                          </Badge>
                        </div>
                        <div className="border-r px-3 py-2 truncate text-xs text-muted-foreground sm:text-sm">{row.employmentStatus}</div>
                        <div className="border-r px-3 py-2 truncate text-xs text-muted-foreground sm:text-sm">{row.workGroup}</div>
                        <div className="border-r px-3 py-2 truncate text-xs text-muted-foreground sm:text-sm">{row.positionName}</div>
                        <div className="border-r px-3 py-2 truncate text-xs text-muted-foreground sm:text-sm">{row.jobLevelName}</div>
                        <div className="border-r px-3 py-2 truncate text-xs text-muted-foreground sm:text-sm">{row.organizationName}</div>
                        <div className="border-r px-3 py-2 truncate text-xs text-muted-foreground sm:text-sm">{row.locationName}</div>
                        <div className="border-r px-3 py-2 truncate text-xs text-muted-foreground sm:text-sm">{row.companyName}</div>
                        <div className="px-3 py-2 truncate text-xs text-muted-foreground sm:text-sm">{row.startDate}</div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </CardContent>

      <EmployeeDatabaseDetailModal
        row={selectedRow}
        open={selectedRow !== null}
        onOpenChange={(open) => { if (!open) setSelectedRow(null) }}
      />
    </Card>
  )
}

function EmployeeDatabaseDetailModal({
  row,
  open,
  onOpenChange,
}: {
  row: EmployeeDatabaseTableRow | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const isMobile = useIsMobile()

  if (!row) return null

  const content = (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Employee Info</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              <p className="text-xs text-muted-foreground">Nama</p>
              <p className="font-medium">{row.name}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">ID</p>
              <p>{row.id}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Source Type</p>
              <Badge variant="outline" className={cn("mt-1 text-[10px]", row.sourceType === "HKHT" ? "border-sky-200 bg-sky-50 text-sky-700" : "border-violet-200 bg-violet-50 text-violet-700")}>
                {row.sourceType}
              </Badge>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Start Date</p>
              <p>{row.startDate}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Position & Organization</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              <p className="text-xs text-muted-foreground">Position</p>
              <p>{row.positionName}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Job Level</p>
              <p>{row.jobLevelName}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Organization</p>
              <p>{row.organizationName}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Employment Status</p>
              <p>{row.employmentStatus}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Work Assignment</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div>
            <p className="text-xs text-muted-foreground">Work Group</p>
            <p>{row.workGroup}</p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <p className="text-xs text-muted-foreground">Location</p>
              <p>{row.locationName}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Company</p>
              <p>{row.companyName}</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="bottom" className="h-[90svh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="pr-8 text-left text-sm sm:text-base">{row.name}</SheetTitle>
            <SheetDescription className="text-left">{row.id} — {row.sourceType}</SheetDescription>
          </SheetHeader>
          <div className="mt-4">{content}</div>
        </SheetContent>
      </Sheet>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-3xl lg:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="pr-8 text-left">{row.name}</DialogTitle>
          <DialogDescription className="text-left">{row.id} — {row.sourceType}</DialogDescription>
        </DialogHeader>
        <ScrollArea className="max-h-[70svh] pr-3">{content}</ScrollArea>
      </DialogContent>
    </Dialog>
  )
}

function SystemNotInMasterTable({
  rows,
  selectedEmployeeId,
  isMobile,
  onSelect,
}: {
  rows: SystemNotInMasterRow[]
  selectedEmployeeId: string
  isMobile: boolean
  onSelect: (employeeId: string) => void
}) {
  const parentRef = useRef<HTMLDivElement | null>(null)
  const widthOwnerStyle = useMemo(
    () => ({ width: "max-content", minWidth: "max(100%, 980px)" }),
    [],
  )
  const sharedGridStyle = useMemo(
    () => ({ gridTemplateColumns: "120px 220px 200px 160px 90px 90px", width: "100%" }),
    [],
  )
  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => (isMobile ? 96 : 56),
    overscan: 8,
  })

  if (rows.length === 0) {
    return (
      <div className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-500" /> Semua karyawan system sudah terdaftar di Master.</span>
      </div>
    )
  }

  return (
    <div ref={parentRef} className="h-full overflow-auto" style={{ contain: "strict" }}>
      {isMobile ? (
        <div className="relative px-3 py-3" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
          {rowVirtualizer.getVirtualItems().map((virtualRow) => {
            const row = rows[virtualRow.index]
            return (
              <button
                key={row.employeeId}
                type="button"
                className={cn(
                  "absolute left-3 right-3 top-0 rounded-lg border bg-card p-3 text-left transition-colors hover:bg-muted/50",
                  selectedEmployeeId === row.employeeId ? "border-amber-300 bg-amber-50/60" : "border-border",
                )}
                style={{ transform: `translateY(${virtualRow.start}px)`, height: `${virtualRow.size - 8}px` }}
                onClick={() => onSelect(row.employeeId)}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="truncate text-sm font-medium">{row.employeeName}</p>
                    <p className="text-xs text-muted-foreground">{row.employeeId}</p>
                    <p className="text-xs text-muted-foreground">{row.workGroupName || "-"}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-semibold tabular-nums">{row.totalDates}</p>
                    <p className="text-[11px] text-muted-foreground">records</p>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-md bg-muted/60 px-2 py-1.5">
                    <p className="text-muted-foreground">Present</p>
                    <p className="font-medium">{row.presentDates} hari</p>
                  </div>
                  <div className="rounded-md bg-muted/60 px-2 py-1.5">
                    <p className="text-muted-foreground">Rentang</p>
                    <p className="font-medium">{row.earliestDate} - {row.latestDate}</p>
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      ) : (
        <div style={widthOwnerStyle}>
          <div className="sticky top-0 z-10 grid border-b bg-background text-xs font-medium text-muted-foreground shadow-sm" style={sharedGridStyle}>
            <div className="border-r px-3 py-2">Employee ID</div>
            <div className="border-r px-3 py-2">Employee</div>
            <div className="border-r px-3 py-2">Work Group</div>
            <div className="border-r px-3 py-2">Employment</div>
            <div className="border-r px-3 py-2 text-right">Total</div>
            <div className="px-3 py-2 text-right">Present</div>
          </div>
          <div className="relative" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
            {rowVirtualizer.getVirtualItems().map((virtualRow) => {
              const row = rows[virtualRow.index]
              return (
                <button
                  key={row.employeeId}
                  type="button"
                  className={cn(
                    "absolute left-0 right-0 top-0 grid border-b text-left text-xs transition-colors hover:bg-muted/50",
                    selectedEmployeeId === row.employeeId ? "bg-amber-50/60" : "bg-background",
                  )}
                  style={{ ...sharedGridStyle, transform: `translateY(${virtualRow.start}px)`, height: `${virtualRow.size}px` }}
                  onClick={() => onSelect(row.employeeId)}
                >
                  <div className="border-r px-3 py-2 font-medium whitespace-nowrap">{row.employeeId}</div>
                  <div className="border-r px-3 py-2">
                    <p className="truncate font-medium">{row.employeeName}</p>
                    <p className="truncate text-[11px] text-muted-foreground">{row.shiftName || "-"}</p>
                  </div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.workGroupName || "-"}</div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.employmentStatus || "-"}</div>
                  <div className="border-r px-3 py-2 text-right tabular-nums">{row.totalDates}</div>
                  <div className="px-3 py-2 text-right tabular-nums">{row.presentDates}</div>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function SystemNotInMasterDetailTable({ rows }: { rows: AttendanceBaselineSystemRow[] }) {
  if (rows.length === 0) {
    return (
      <div className="rounded-md border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
        Tidak ada record system untuk karyawan ini.
      </div>
    )
  }

  return (
    <div className="overflow-x-auto rounded-md border bg-background">
      <div style={{ minWidth: "700px" }}>
        <div className="grid border-b bg-background text-xs font-medium text-muted-foreground shadow-sm" style={{ gridTemplateColumns: "140px 120px 140px 100px 100px 100px" }}>
          <div className="border-r px-3 py-2">Tanggal</div>
          <div className="border-r px-3 py-2">Status</div>
          <div className="border-r px-3 py-2">Shift</div>
          <div className="border-r px-3 py-2 text-right">Clock In</div>
          <div className="border-r px-3 py-2 text-right">Clock Out</div>
          <div className="px-3 py-2 text-right">Total Jam</div>
        </div>
        {rows.map((row) => (
          <div key={`${row.dateKey}:${row.employeeId}`} className="grid border-b text-xs" style={{ gridTemplateColumns: "140px 120px 140px 100px 100px 100px" }}>
            <div className="border-r px-3 py-2 font-medium whitespace-nowrap">{formatDateLabel(row.dateKey)}</div>
            <div className="border-r px-3 py-2">
              <Badge variant="outline" className={cn("text-[10px]", getPresenceBadgeClassName(row.statusClass))}>
                {getStatusClassLabel(row.statusClass)}
              </Badge>
            </div>
            <div className="border-r px-3 py-2 text-muted-foreground">{row.shiftName || "-"}</div>
            <div className="border-r px-3 py-2 text-right tabular-nums text-muted-foreground">-</div>
            <div className="border-r px-3 py-2 text-right tabular-nums text-muted-foreground">-</div>
            <div className="px-3 py-2 text-right tabular-nums">{row.totalWorkHours || "-"}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

function SystemNotInMasterDetailSheet({
  row,
  rows,
  open,
  onOpenChange,
}: {
  row: SystemNotInMasterRow | null
  rows: AttendanceBaselineSystemRow[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  if (!row) return null

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="h-[82vh] rounded-t-2xl px-0">
        <SheetHeader className="px-4 text-left">
          <SheetTitle>Detail System Record</SheetTitle>
          <SheetDescription>
            {row.employeeName} ({row.employeeId})
          </SheetDescription>
        </SheetHeader>
        <div className="mt-4 space-y-4 overflow-y-auto px-4 pb-6">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg border bg-muted/40 p-3">
              <p className="text-xs text-muted-foreground">Total Records</p>
              <p className="font-medium">{row.totalDates} hari</p>
            </div>
            <div className="rounded-lg border bg-muted/40 p-3">
              <p className="text-xs text-muted-foreground">Present</p>
              <p className="font-medium">{row.presentDates} hari</p>
            </div>
            <div className="rounded-lg border bg-muted/40 p-3">
              <p className="text-xs text-muted-foreground">Work Group</p>
              <p className="font-medium">{row.workGroupName || "-"}</p>
            </div>
            <div className="rounded-lg border bg-muted/40 p-3">
              <p className="text-xs text-muted-foreground">Status</p>
              <p className="font-medium">{row.employmentStatus || "-"}</p>
            </div>
          </div>
          <div className="space-y-3">
            {rows.length === 0 ? (
              <div className="rounded-md border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
                Tidak ada record system untuk karyawan ini.
              </div>
            ) : (
              rows.map((detail) => (
                <div key={`${detail.dateKey}:${detail.employeeId}`} className="rounded-lg border p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium">{formatDateLabel(detail.dateKey)}</p>
                      <p className="text-xs text-muted-foreground">{detail.shiftName || detail.workGroupName || "-"}</p>
                    </div>
                    <Badge variant="outline" className={cn("text-[10px]", getPresenceBadgeClassName(detail.statusClass))}>
                      {getStatusClassLabel(detail.statusClass)}
                    </Badge>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded-md bg-muted/40 p-2">
                      <p className="text-muted-foreground">Status</p>
                      <p className="font-medium">{detail.attendanceStatus || "-"}</p>
                    </div>
                    <div className="rounded-md bg-muted/40 p-2">
                      <p className="text-muted-foreground">Shift</p>
                      <p className="font-medium">{detail.shiftName || "-"}</p>
                    </div>
                    <div className="rounded-md bg-muted/40 p-2">
                      <p className="text-muted-foreground">Total Jam</p>
                      <p className="font-medium">{detail.totalWorkHours || "-"}</p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
