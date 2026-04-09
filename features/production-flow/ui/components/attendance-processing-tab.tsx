"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useVirtualizer } from "@tanstack/react-virtual"
import { AlertTriangle, CheckCircle2, Filter, GitCompareArrows, Loader2, Search, Users, X } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { subscribeAttendanceByMonth, type AttendanceSavedDocument } from "@/features/production-flow/data/attendance-firestore"
import { subscribeAttendanceManualByMonth, type AttendanceManualSavedDocument } from "@/features/production-flow/data/attendance-manual-firestore"
import {
  buildAttendanceComparison,
  buildFullEmployeeRegistry,
  type AttendanceCompareDetailRow,
  type AttendanceCoverageType,
  type AttendanceEmployeeRegistryRow,
  type AttendanceMatchType,
} from "@/features/production-flow/ui/lib/attendance-comparison"
import { useIsMobile } from "@/hooks/use-mobile"
import { cn } from "@/lib/utils"

interface AttendanceProcessingTabProps {
  projectId: string
  reportMonthKey: string
}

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

function getCoverageLabel(coverage: AttendanceCoverageType): string {
  switch (coverage) {
    case "shared":
      return "Shared"
    case "system-only":
      return "System Only"
    case "manual-only":
      return "Manual Only"
    default:
      return coverage
  }
}

function getCoverageBadgeVariant(coverage: AttendanceCoverageType): "secondary" | "outline" | "destructive" {
  switch (coverage) {
    case "shared":
      return "secondary"
    case "system-only":
    case "manual-only":
      return "outline"
    default:
      return "outline"
  }
}

function getMatchTypeLabel(matchType: AttendanceMatchType): string {
  switch (matchType) {
    case "id-exact":
      return "Match by ID"
    case "name-exact":
      return "Match by Name"
    case "possible-match":
      return "Possible Match"
    case "system-only":
      return "Only in System"
    case "manual-only":
      return "Only in Manual"
    default:
      return matchType
  }
}

function getMatchBadgeClassName(matchType: AttendanceMatchType): string {
  switch (matchType) {
    case "id-exact":
    case "name-exact":
      return "border-emerald-200 bg-emerald-50 text-emerald-700"
    case "possible-match":
      return "border-amber-200 bg-amber-50 text-amber-700"
    case "system-only":
      return "border-sky-200 bg-sky-50 text-sky-700"
    case "manual-only":
      return "border-rose-200 bg-rose-50 text-rose-700"
    default:
      return ""
  }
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
              <div className="mt-2 max-h-[240px] space-y-0.5 overflow-y-auto">
                {options.map((option) => (
                  <label key={option} className="flex cursor-pointer items-center gap-2 rounded-sm px-1.5 py-1 hover:bg-accent">
                    <Checkbox checked={activeFilter.has(option)} onCheckedChange={() => toggleOption(option)} className="h-3.5 w-3.5" />
                    <span className="text-xs">{option}</span>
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

function EmployeeVirtualTable({
  rows,
  columns,
  gridTemplate,
  uniqueValues,
  columnFilters,
  onColumnFilterChange,
  onRowClick,
}: {
  rows: AttendanceEmployeeRegistryRow[]
  columns: Array<{ key: string; label: string }>
  gridTemplate: string
  uniqueValues: Record<string, string[]>
  columnFilters: Record<string, Set<string>>
  onColumnFilterChange: (filters: Record<string, Set<string>>) => void
  onRowClick: (row: AttendanceEmployeeRegistryRow) => void
}) {
  const parentRef = useRef<HTMLDivElement | null>(null)
  const widthOwnerStyle = useMemo(() => ({ width: "max-content", minWidth: "max(100%, 1400px)" }), [])
  const sharedGridStyle = useMemo(() => ({ gridTemplateColumns: gridTemplate, width: "100%" }), [gridTemplate])
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 44,
    overscan: 8,
  })
  const virtualRows = rowVirtualizer.getVirtualItems()

  function getMatchStatusLabelClassName(matchStatus: AttendanceEmployeeRegistryRow["matchStatus"]): string {
    switch (matchStatus) {
      case "matched": return "border-emerald-200 bg-emerald-50 text-emerald-700"
      case "possible": return "border-amber-200 bg-amber-50 text-amber-700"
      case "system-only": return "border-sky-200 bg-sky-50 text-sky-700"
      case "manual-only": return "border-rose-200 bg-rose-50 text-rose-700"
      default: return ""
    }
  }

  return (
    <div ref={parentRef} className="h-[60vh] overflow-auto" style={{ contain: "strict" }}>
      <div style={widthOwnerStyle}>
        {/* Sticky Header */}
        <div className="sticky top-0 z-10 grid border-b bg-background shadow-sm text-xs font-medium text-muted-foreground" style={sharedGridStyle}>
          {columns.map((column) => {
            const filterOptions = uniqueValues[column.key] ?? []
            const activeFilter = columnFilters[column.key] ?? new Set()
            return (
              <FilterableHeaderCell
                key={column.key}
                label={column.label}
                options={filterOptions}
                activeFilter={activeFilter}
                onChange={(filter) => onColumnFilterChange({ ...columnFilters, [column.key]: filter })}
              />
            )
          })}
        </div>

        {/* Body */}
        {rows.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-2"><Search className="h-4 w-4" /> Tidak ada employee untuk filter ini.</span>
          </div>
        ) : (
          <div className="relative" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
            {virtualRows.map((virtualRow) => {
              const row = rows[virtualRow.index]
              return (
                <div
                  key={row.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onRowClick(row)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onRowClick(row) } }}
                  className="absolute left-0 right-0 top-0 grid cursor-pointer border-b text-xs transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
                  style={{
                    ...sharedGridStyle,
                    transform: `translateY(${virtualRow.start}px)`,
                    minHeight: `${virtualRow.size}px`,
                  }}
                >
                  <div className="border-r px-3 py-2 truncate text-xs sm:text-sm">
                    {row.systemName !== "-" ? row.systemName : <span className="text-muted-foreground">-</span>}
                  </div>
                  <div className="border-r px-3 py-2 truncate text-xs sm:text-sm">
                    {row.manualName !== "-" ? row.manualName : <span className="text-muted-foreground">-</span>}
                  </div>
                  <div className="border-r px-3 py-2 truncate text-xs sm:text-sm">
                    {row.systemId !== "-" ? row.systemId : <span className="text-muted-foreground">-</span>}
                  </div>
                  <div className="border-r px-3 py-2 truncate text-xs sm:text-sm">
                    {row.manualId !== "-" ? row.manualId : <span className="text-muted-foreground">-</span>}
                  </div>
                  <div className="border-r px-3 py-2">
                    <Badge variant="outline" className={cn("text-[10px]", getMatchStatusLabelClassName(row.matchStatus))}>
                      {row.matchStatus}
                    </Badge>
                  </div>
                  <div className="border-r px-3 py-2 truncate text-xs text-muted-foreground sm:text-sm">
                    {row.manualSection || "-"}
                  </div>
                  <div className="border-r px-3 py-2 truncate text-xs text-muted-foreground sm:text-sm">
                    {row.manualRegu || "-"}
                  </div>
                  <div className="border-r px-3 py-2 truncate text-xs text-muted-foreground sm:text-sm">
                    {row.manualLine || "-"}
                  </div>
                  <div className="border-r px-3 py-2 truncate text-xs text-muted-foreground sm:text-sm">
                    {row.systemWorkGroupName || "-"}
                  </div>
                  <div className="border-r px-3 py-2 truncate text-xs text-muted-foreground sm:text-sm">
                    {row.systemShiftName || "-"}
                  </div>
                  <div className="px-3 py-2 text-right text-xs sm:text-sm tabular-nums">
                    D:{row.dateCount} M:{row.matchedDateCount} P:{row.possibleDateCount}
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

export function AttendanceProcessingTab({ projectId, reportMonthKey }: AttendanceProcessingTabProps) {
  const snapshotKey = reportMonthKey ? `${projectId}:${reportMonthKey}` : ""
  const [attendanceData, setAttendanceData] = useState<AttendanceSavedDocument | null>(null)
  const [attendanceSnapshotKey, setAttendanceSnapshotKey] = useState("")
  const [manualData, setManualData] = useState<AttendanceManualSavedDocument | null>(null)
  const [manualSnapshotKey, setManualSnapshotKey] = useState("")
  const [selectedDateKey, setSelectedDateKey] = useState("")
  const [coverageFilter, setCoverageFilter] = useState<"all" | AttendanceCoverageType>("shared")
  const [detailFilter, setDetailFilter] = useState<"all" | AttendanceMatchType>("all")
  const [sectionFilter, setSectionFilter] = useState("all")
  const [reguFilter, setReguFilter] = useState("all")
  const [lineFilter, setLineFilter] = useState("all")
  const [needsReviewFilter, setNeedsReviewFilter] = useState("all")
  const [employeeStatusFilter, setEmployeeStatusFilter] = useState<"all" | AttendanceEmployeeRegistryRow["matchStatus"]>("all")
  const [employeeSectionFilter, setEmployeeSectionFilter] = useState("all")
  const [employeeReguFilter, setEmployeeReguFilter] = useState("all")
  const [employeeLineFilter, setEmployeeLineFilter] = useState("all")
  const [employeeNeedsReviewFilter, setEmployeeNeedsReviewFilter] = useState("all")
  const [selectedEmployee, setSelectedEmployee] = useState<AttendanceEmployeeRegistryRow | null>(null)
  const [columnFilters, setColumnFilters] = useState<Record<string, Set<string>>>({})

  const EMPLOYEE_COLUMNS = useMemo(() => [
    { key: "systemName", label: "Nama System" },
    { key: "manualName", label: "Nama Manual" },
    { key: "systemId", label: "ID System" },
    { key: "manualId", label: "ID Manual" },
    { key: "matchStatus", label: "Status" },
    { key: "section", label: "Section" },
    { key: "regu", label: "Regu" },
    { key: "line", label: "Line" },
    { key: "workGroup", label: "Work Group" },
    { key: "shift", label: "Shift" },
    { key: "dates", label: "Dates" },
  ], [])

  const EMPLOYEE_GRID_TEMPLATE = "180px 180px 140px 140px 120px 120px 80px 80px 180px 160px 120px"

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
    if (!reportMonthKey) return () => {}

    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    const unsubscribe = subscribeAttendanceManualByMonth(projectId, reportMonthKey, (data) => {
      setManualData(data)
      setManualSnapshotKey(currentSnapshotKey)
    })
    return unsubscribe
  }, [projectId, reportMonthKey])

  const isAttendanceLoading = Boolean(snapshotKey) && attendanceSnapshotKey !== snapshotKey
  const isManualLoading = Boolean(snapshotKey) && manualSnapshotKey !== snapshotKey
  const isLoading = isAttendanceLoading || isManualLoading

  const scopedAttendance = reportMonthKey && attendanceSnapshotKey === snapshotKey ? attendanceData : null
  const scopedManual = reportMonthKey && manualSnapshotKey === snapshotKey ? manualData : null

  const comparison = useMemo(
    () => buildAttendanceComparison({ attendanceAoa: scopedAttendance?.aoa ?? null, manualAoa: scopedManual?.aoa ?? null }),
    [scopedAttendance?.aoa, scopedManual?.aoa],
  )

  const allDateOptions = useMemo(() => comparison.summaryRows.map((row) => row.dateKey), [comparison.summaryRows])
  const employeeRegistry = useMemo(() => buildFullEmployeeRegistry(scopedAttendance?.aoa ?? null, scopedManual?.aoa ?? null, comparison.detailsByDate), [scopedAttendance?.aoa, scopedManual?.aoa, comparison.detailsByDate])

  const employeeUniqueValues = useMemo(() => {
    const vals: Record<string, string[]> = {}
    vals.systemName = Array.from(new Set(employeeRegistry.map((r) => r.systemName).filter((n) => n && n !== "-"))).sort()
    vals.manualName = Array.from(new Set(employeeRegistry.map((r) => r.manualName).filter((n) => n && n !== "-"))).sort()
    vals.systemId = Array.from(new Set(employeeRegistry.map((r) => r.systemId).filter((n) => n && n !== "-"))).sort()
    vals.manualId = Array.from(new Set(employeeRegistry.map((r) => r.manualId).filter((n) => n && n !== "-"))).sort()
    vals.matchStatus = Array.from(new Set(employeeRegistry.map((r) => r.matchStatus))).sort()
    vals.section = Array.from(new Set(employeeRegistry.map((r) => r.manualSection).filter(Boolean))).sort()
    vals.regu = Array.from(new Set(employeeRegistry.map((r) => r.manualRegu).filter(Boolean))).sort()
    vals.line = Array.from(new Set(employeeRegistry.map((r) => r.manualLine).filter(Boolean))).sort()
    vals.workGroup = Array.from(new Set(employeeRegistry.map((r) => r.systemWorkGroupName).filter(Boolean))).sort()
    vals.shift = Array.from(new Set(employeeRegistry.map((r) => r.systemShiftName).filter(Boolean))).sort()
    vals.dates = Array.from(new Set(employeeRegistry.map((r) => `D:${r.dateCount}`))).sort((a, b) => Number(a.split(":")[1]) - Number(b.split(":")[1]))
    return vals
  }, [employeeRegistry])

  const effectiveSelectedDateKey = useMemo(() => {
    if (selectedDateKey === "all") return "all"
    if (selectedDateKey && allDateOptions.includes(selectedDateKey)) return selectedDateKey
    if (comparison.sharedDates.length > 0) return comparison.sharedDates[0]
    if (allDateOptions.length > 0) return allDateOptions[0]
    return "all"
  }, [allDateOptions, comparison.sharedDates, selectedDateKey])

  const filteredSummaryRows = useMemo(() => {
    return comparison.summaryRows.filter((row) => {
      if (coverageFilter !== "all" && row.coverage !== coverageFilter) return false
      if (effectiveSelectedDateKey !== "all" && row.dateKey !== effectiveSelectedDateKey) return false
      return true
    })
  }, [comparison.summaryRows, coverageFilter, effectiveSelectedDateKey])

  const activeDetailRows = useMemo(() => {
    const targetDateKeys = effectiveSelectedDateKey === "all"
      ? filteredSummaryRows.map((row) => row.dateKey)
      : [effectiveSelectedDateKey]

    const rows = targetDateKeys.flatMap((dateKey) => comparison.detailsByDate[dateKey] ?? [])
    return rows.filter((row) => {
      if (detailFilter !== "all" && row.matchType !== detailFilter) return false
      if (sectionFilter !== "all" && row.manualSection !== sectionFilter) return false
      if (reguFilter !== "all" && row.manualRegu !== reguFilter) return false
      if (lineFilter !== "all" && row.manualLine !== lineFilter) return false
      if (needsReviewFilter !== "all" && row.manualNeedsReview !== needsReviewFilter) return false
      return true
    })
  }, [comparison.detailsByDate, detailFilter, effectiveSelectedDateKey, filteredSummaryRows, lineFilter, needsReviewFilter, reguFilter, sectionFilter])

  const summaryTotals = useMemo(() => {
    return filteredSummaryRows.reduce(
      (acc, row) => {
        acc.systemPresentCount += row.systemPresentCount
        acc.manualPresentCount += row.manualPresentCount
        acc.matchedCount += row.matchedCount
        acc.possibleMatchCount += row.possibleMatchCount
        acc.systemOnlyCount += row.systemOnlyCount
        acc.manualOnlyCount += row.manualOnlyCount
        return acc
      },
      {
        systemPresentCount: 0,
        manualPresentCount: 0,
        matchedCount: 0,
        possibleMatchCount: 0,
        systemOnlyCount: 0,
        manualOnlyCount: 0,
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

  const employeeSectionOptions = useMemo(
    () => Array.from(new Set(employeeRegistry.map((row) => row.manualSection).filter(Boolean))).sort(),
    [employeeRegistry],
  )
  const employeeReguOptions = useMemo(
    () => Array.from(new Set(employeeRegistry.map((row) => row.manualRegu).filter(Boolean))).sort(),
    [employeeRegistry],
  )
  const employeeLineOptions = useMemo(
    () => Array.from(new Set(employeeRegistry.map((row) => row.manualLine).filter(Boolean))).sort(),
    [employeeRegistry],
  )

  const filteredEmployeeRows = useMemo(() => {
    return employeeRegistry.filter((row) => {
      if (employeeStatusFilter !== "all" && row.matchStatus !== employeeStatusFilter) return false
      if (employeeSectionFilter !== "all" && row.manualSection !== employeeSectionFilter) return false
      if (employeeReguFilter !== "all" && row.manualRegu !== employeeReguFilter) return false
      if (employeeLineFilter !== "all" && row.manualLine !== employeeLineFilter) return false
      if (employeeNeedsReviewFilter !== "all" && row.manualNeedsReview !== employeeNeedsReviewFilter) return false
      // Column header filters
      for (const [key, filterSet] of Object.entries(columnFilters)) {
        if (filterSet.size === 0) continue
        let cellValue = ""
        switch (key) {
          case "systemName": cellValue = row.systemName; break
          case "manualName": cellValue = row.manualName; break
          case "systemId": cellValue = row.systemId; break
          case "manualId": cellValue = row.manualId; break
          case "matchStatus": cellValue = row.matchStatus; break
          case "section": cellValue = row.manualSection; break
          case "regu": cellValue = row.manualRegu; break
          case "line": cellValue = row.manualLine; break
          case "workGroup": cellValue = row.systemWorkGroupName; break
          case "shift": cellValue = row.systemShiftName; break
          case "dates": cellValue = `D:${row.dateCount}`; break
        }
        if (!filterSet.has(cellValue)) return false
      }
      return true
    })
  }, [columnFilters, employeeLineFilter, employeeNeedsReviewFilter, employeeReguFilter, employeeRegistry, employeeSectionFilter, employeeStatusFilter])

  const employeeSummary = useMemo(() => ({
    systemTotal: filteredEmployeeRows.filter((row) => row.systemName !== "-" || row.systemId !== "-").length,
    manualTotal: filteredEmployeeRows.filter((row) => row.manualName !== "-" || row.manualId !== "-").length,
    matched: filteredEmployeeRows.filter((row) => row.matchStatus === "matched").length,
    possible: filteredEmployeeRows.filter((row) => row.matchStatus === "possible").length,
    needsReview: filteredEmployeeRows.filter((row) => row.manualNeedsReview === "Yes").length,
  }), [filteredEmployeeRows])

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
                Bandingkan kehadiran antara Attendance system dan Attendance Manual per hari. Possible Match ditampilkan terpisah dan tidak otomatis mengurangi mismatch final.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Badge variant="secondary">Shared Dates: {comparison.sharedDates.length}</Badge>
              <Badge variant="outline">System Only Dates: {comparison.systemOnlyDates.length}</Badge>
              <Badge variant="outline">Manual Only Dates: {comparison.manualOnlyDates.length}</Badge>
            </div>
          </div>
        </CardHeader>
      </Card>

      <Tabs defaultValue="compare" className="space-y-4">
        <TabsList className="h-9 w-full justify-start overflow-x-auto sm:w-auto">
          <TabsTrigger value="compare" className="gap-1.5 text-xs sm:text-sm">
            <GitCompareArrows className="h-3.5 w-3.5" /> Compare
          </TabsTrigger>
          <TabsTrigger value="employee-database" className="gap-1.5 text-xs sm:text-sm">
            <Users className="h-3.5 w-3.5" /> Employee Database
          </TabsTrigger>
        </TabsList>

        <TabsContent value="compare" className="mt-0 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <Users className="h-5 w-5 text-sky-600" />
                <div>
                  <p className="text-xs text-muted-foreground">System Present</p>
                  <p className="text-lg font-semibold">{summaryTotals.systemPresentCount}</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <Users className="h-5 w-5 text-violet-600" />
                <div>
                  <p className="text-xs text-muted-foreground">Manual Present</p>
                  <p className="text-lg font-semibold">{summaryTotals.manualPresentCount}</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <div>
                  <p className="text-xs text-muted-foreground">Matched</p>
                  <p className="text-lg font-semibold">{summaryTotals.matchedCount}</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <AlertTriangle className="h-5 w-5 text-amber-600" />
                <div>
                  <p className="text-xs text-muted-foreground">Possible Match</p>
                  <p className="text-lg font-semibold">{summaryTotals.possibleMatchCount}</p>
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
                  <Label className="text-xs">Coverage</Label>
                  <Select value={coverageFilter} onValueChange={(value) => setCoverageFilter(value as typeof coverageFilter)}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua</SelectItem>
                      <SelectItem value="shared">Shared</SelectItem>
                      <SelectItem value="system-only">System Only</SelectItem>
                      <SelectItem value="manual-only">Manual Only</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Detail</Label>
                  <Select value={detailFilter} onValueChange={(value) => setDetailFilter(value as typeof detailFilter)}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua</SelectItem>
                      <SelectItem value="id-exact">Match by ID</SelectItem>
                      <SelectItem value="name-exact">Match by Name</SelectItem>
                      <SelectItem value="possible-match">Possible Match</SelectItem>
                      <SelectItem value="system-only">Only in System</SelectItem>
                      <SelectItem value="manual-only">Only in Manual</SelectItem>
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
              <CardTitle className="text-base">Ringkasan Harian</CardTitle>
              <CardDescription>Klik tanggal untuk fokus ke detail mismatch hari tersebut.</CardDescription>
            </CardHeader>
            <CardContent>
              <ScrollArea className="max-h-[40svh] rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tanggal</TableHead>
                      <TableHead>Coverage</TableHead>
                      <TableHead className="text-right">System</TableHead>
                      <TableHead className="text-right">Manual</TableHead>
                      <TableHead className="text-right">Matched</TableHead>
                      <TableHead className="text-right">Possible</TableHead>
                      <TableHead className="text-right">System Only</TableHead>
                      <TableHead className="text-right">Manual Only</TableHead>
                      <TableHead className="text-right">Gap</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredSummaryRows.map((row) => (
                      <TableRow
                        key={row.dateKey}
                        className={cn("cursor-pointer", effectiveSelectedDateKey === row.dateKey ? "bg-muted/60" : "")}
                        onClick={() => setSelectedDateKey(row.dateKey)}
                      >
                        <TableCell className="font-medium">{formatDateLabel(row.dateKey)}</TableCell>
                        <TableCell>
                          <Badge variant={getCoverageBadgeVariant(row.coverage)}>{getCoverageLabel(row.coverage)}</Badge>
                        </TableCell>
                        <TableCell className="text-right">{row.systemPresentCount}</TableCell>
                        <TableCell className="text-right">{row.manualPresentCount}</TableCell>
                        <TableCell className="text-right">{row.matchedCount}</TableCell>
                        <TableCell className="text-right">{row.possibleMatchCount}</TableCell>
                        <TableCell className="text-right">{row.systemOnlyCount}</TableCell>
                        <TableCell className="text-right">{row.manualOnlyCount}</TableCell>
                        <TableCell className={cn("text-right font-medium", row.gapCount === 0 ? "text-foreground" : row.gapCount > 0 ? "text-emerald-700" : "text-rose-700")}>
                          {row.gapCount > 0 ? `+${row.gapCount}` : row.gapCount}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Detail Compare</CardTitle>
              <CardDescription>
                Menampilkan {activeDetailRows.length} row detail untuk {effectiveSelectedDateKey === "all" ? "semua tanggal terfilter" : formatDateLabel(effectiveSelectedDateKey)}.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-hidden rounded-md border bg-background h-[56vh] min-h-[320px] max-h-[680px] sm:h-[58vh] lg:h-[540px]">
                <Tabs defaultValue="all" className="flex h-full min-h-0 flex-col gap-4 p-3">
                  <TabsList className="flex h-auto w-full shrink-0 justify-start gap-2 overflow-x-auto rounded-lg bg-muted/60 p-1">
                    <TabsTrigger value="all" className="text-xs">Semua</TabsTrigger>
                    <TabsTrigger value="possible" className="text-xs">Possible</TabsTrigger>
                    <TabsTrigger value="system-only" className="text-xs">System Only</TabsTrigger>
                    <TabsTrigger value="manual-only" className="text-xs">Manual Only</TabsTrigger>
                  </TabsList>
                  <TabsContent value="all" className="mt-0 min-h-0 flex-1">
                    <AttendanceComparisonDetailTable rows={activeDetailRows} />
                  </TabsContent>
                  <TabsContent value="possible" className="mt-0 min-h-0 flex-1">
                    <AttendanceComparisonDetailTable rows={activeDetailRows.filter((row) => row.matchType === "possible-match")} />
                  </TabsContent>
                  <TabsContent value="system-only" className="mt-0 min-h-0 flex-1">
                    <AttendanceComparisonDetailTable rows={activeDetailRows.filter((row) => row.matchType === "system-only")} />
                  </TabsContent>
                  <TabsContent value="manual-only" className="mt-0 min-h-0 flex-1">
                    <AttendanceComparisonDetailTable rows={activeDetailRows.filter((row) => row.matchType === "manual-only")} />
                  </TabsContent>
                </Tabs>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="employee-database" className="mt-0 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Employee Database</CardTitle>
              <CardDescription>Daftar employee unik dari Attendance system dan Attendance Manual berdasarkan bulan aktif.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
                <Card>
                  <CardContent className="flex items-center gap-3 p-4">
                    <Users className="h-5 w-5 text-sky-600" />
                    <div>
                      <p className="text-xs text-muted-foreground">Total Employee System</p>
                      <p className="text-lg font-semibold">{employeeSummary.systemTotal}</p>
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="flex items-center gap-3 p-4">
                    <Users className="h-5 w-5 text-violet-600" />
                    <div>
                      <p className="text-xs text-muted-foreground">Total Employee Manual</p>
                      <p className="text-lg font-semibold">{employeeSummary.manualTotal}</p>
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="flex items-center gap-3 p-4">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    <div>
                      <p className="text-xs text-muted-foreground">Matched</p>
                      <p className="text-lg font-semibold">{employeeSummary.matched}</p>
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="flex items-center gap-3 p-4">
                    <AlertTriangle className="h-5 w-5 text-amber-600" />
                    <div>
                      <p className="text-xs text-muted-foreground">Possible</p>
                      <p className="text-lg font-semibold">{employeeSummary.possible}</p>
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="flex items-center gap-3 p-4">
                    <Search className="h-5 w-5 text-rose-600" />
                    <div>
                      <p className="text-xs text-muted-foreground">Needs Review</p>
                      <p className="text-lg font-semibold">{employeeSummary.needsReview}</p>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Filter Employee</CardTitle>
              <CardDescription>Filter employee berdasarkan status match dan metadata manual attendance.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1">
                  <Label className="text-xs">Match Status</Label>
                  <Select value={employeeStatusFilter} onValueChange={(value) => setEmployeeStatusFilter(value as typeof employeeStatusFilter)}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua</SelectItem>
                      <SelectItem value="matched">Matched</SelectItem>
                      <SelectItem value="possible">Possible</SelectItem>
                      <SelectItem value="system-only">System Only</SelectItem>
                      <SelectItem value="manual-only">Manual Only</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Needs Review</Label>
                  <Select value={employeeNeedsReviewFilter} onValueChange={setEmployeeNeedsReviewFilter}>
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
                  <Select value={employeeSectionFilter} onValueChange={setEmployeeSectionFilter}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua</SelectItem>
                      {employeeSectionOptions.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Regu</Label>
                  <Select value={employeeReguFilter} onValueChange={setEmployeeReguFilter}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua</SelectItem>
                      {employeeReguOptions.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Line</Label>
                  <Select value={employeeLineFilter} onValueChange={setEmployeeLineFilter}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua</SelectItem>
                      {employeeLineOptions.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <CardTitle className="text-base">Daftar Employee</CardTitle>
                  <CardDescription>Employee unik yang terdeteksi dari kedua sumber data pada bulan aktif.</CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-[10px]">
                    {filteredEmployeeRows.length} / {employeeRegistry.length}
                  </Badge>
                  {Object.values(columnFilters).some((s) => s.size > 0) && (
                    <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={() => setColumnFilters({})}>
                      <X className="h-3 w-3" /> Clear Filters
                    </Button>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <EmployeeVirtualTable
                rows={filteredEmployeeRows}
                columns={EMPLOYEE_COLUMNS}
                gridTemplate={EMPLOYEE_GRID_TEMPLATE}
                uniqueValues={employeeUniqueValues}
                columnFilters={columnFilters}
                onColumnFilterChange={setColumnFilters}
                onRowClick={setSelectedEmployee}
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <EmployeeDetailModal
        employee={selectedEmployee}
        open={selectedEmployee !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedEmployee(null)
        }}
      />
    </div>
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

function AttendanceComparisonDetailTable({ rows }: { rows: AttendanceCompareDetailRow[] }) {
  return (
    <ScrollArea className="h-full">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Tanggal</TableHead>
            <TableHead>Type</TableHead>
            <TableHead>Confidence</TableHead>
            <TableHead>System</TableHead>
            <TableHead>Manual</TableHead>
            <TableHead>Manual Meta</TableHead>
            <TableHead>Reason</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={7} className="py-8 text-center text-sm text-muted-foreground">
                <span className="inline-flex items-center gap-2"><Search className="h-4 w-4" /> Tidak ada data untuk filter ini.</span>
              </TableCell>
            </TableRow>
          ) : rows.map((row) => (
            <TableRow key={row.id}>
              <TableCell className="whitespace-nowrap text-xs sm:text-sm">{formatDateLabel(row.dateKey)}</TableCell>
              <TableCell>
                <Badge variant="outline" className={cn("text-[10px] sm:text-xs", getMatchBadgeClassName(row.matchType))}>
                  {getMatchTypeLabel(row.matchType)}
                </Badge>
              </TableCell>
              <TableCell className="text-xs sm:text-sm">{row.confidence}</TableCell>
              <TableCell className="min-w-[180px] text-xs sm:text-sm">
                <div className="space-y-1">
                  <p className="font-medium">{row.systemName || "-"}</p>
                  <p className="text-muted-foreground">{row.systemId || "Tanpa ID"}</p>
                  {row.systemStatus ? <p className="text-muted-foreground">{row.systemStatus}</p> : null}
                  {row.systemWorkGroupName ? <p className="text-muted-foreground">{row.systemWorkGroupName}</p> : null}
                </div>
              </TableCell>
              <TableCell className="min-w-[180px] text-xs sm:text-sm">
                <div className="space-y-1">
                  <p className="font-medium">{row.manualName || "-"}</p>
                  <p className="text-muted-foreground">{row.manualId || "Tanpa ID"}</p>
                  {row.manualStatus ? <p className="text-muted-foreground">{row.manualStatus}</p> : null}
                  {row.manualNeedsReview === "Yes" ? <Badge variant="outline" className="text-[10px]">Needs Review</Badge> : null}
                </div>
              </TableCell>
              <TableCell className="min-w-[140px] text-xs text-muted-foreground sm:text-sm">
                <div className="space-y-1">
                  <p>{row.manualSection || "-"}</p>
                  <p>Regu: {row.manualRegu || "-"}</p>
                  <p>Line: {row.manualLine || "-"}</p>
                </div>
              </TableCell>
              <TableCell className="min-w-[220px] text-xs text-muted-foreground sm:text-sm">{row.reason}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </ScrollArea>
  )
}
