"use client"

import * as XLSX from "xlsx-js-style"
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { useVirtualizer } from "@tanstack/react-virtual"
import { AlertTriangle, Check, Database, FileSpreadsheet, GitCompareArrows, Loader2, Search, Users, X } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  saveAttendanceFuzzyDecision,
  saveAttendanceFuzzyDecisionsBatch,
  subscribeAttendanceFuzzyDecisions,
  type AttendanceFuzzyDecisionRecord,
  type AttendanceFuzzyDecisionSavedBy,
} from "@/features/production-flow/data/attendance-fuzzy-decision-firestore"
import { subscribeAttendanceByMonth, type AttendanceSavedDocument } from "@/features/production-flow/data/attendance-firestore"
import {
  deleteAttendanceHlIdMapping,
  saveAttendanceHlIdMapping,
  saveAttendanceHlIdMappingsBatch,
  subscribeAttendanceHlIdMappings,
  type AttendanceHlIdMappingRecord,
} from "@/features/production-flow/data/attendance-hl-id-mapping-firestore"
import { subscribeAttendanceManualByMonth, type AttendanceManualSavedDocument } from "@/features/production-flow/data/attendance-manual-firestore"
import {
  buildDateFormattedAoA,
  buildExportBaseFilename,
  buildSanitizedCsv,
  downloadTextFile,
  sanitizeSheetNameForExcel,
  type CellValue,
} from "@/features/production-flow/ui/lib/dashboard-utils"
import {
  type AcceptedFuzzyPair,
  buildCategoryAnomalies,
  buildDuplicateNikRecords,
  buildFuzzyMatchCandidates,
  buildManualOnlyNames,
  buildNameCompareStats,
  buildSelisihAttendance,
  buildSystemOnlyNames,
  buildUniqueManualNames,
  buildUniqueSystemNames,
  type DuplicateNikRecord,
  type FuzzyMatchCandidate,
  type ManualNameRecord,
  type SelisihAttendanceDetailRow,
  type SelisihAttendanceEmployeeRow,
  type SystemNameRecord,
} from "@/features/production-flow/ui/lib/attendance-name-compare"
import {
  buildExcludedDirectCompareEmployeeSummary,
  type ExcludedDirectCompareEmployeeRow,
} from "@/features/production-flow/ui/lib/attendance-raw-compare"
import { useIsMobile } from "@/hooks/use-mobile"
import { useAuth } from "@/lib/firebase/auth-context"
import { cn } from "@/lib/utils"

interface AttendanceNameCompareTabProps {
  projectId: string
  reportMonthKey: string
}

type FuzzyReviewStatus = "matched-auto" | "matched" | "skipped" | "pending"
type SelisihDetailFilter = "all" | SelisihAttendanceDetailRow["resultType"]

function getFuzzyReviewStatus(id: string, acceptedIds: string[], skippedIds: string[], autoAcceptedIds: string[]): FuzzyReviewStatus {
  if (skippedIds.includes(id)) return "skipped"
  if (autoAcceptedIds.includes(id)) return "matched-auto"
  if (acceptedIds.includes(id)) return "matched"
  return "pending"
}

function getFuzzyReviewStatusLabel(status: FuzzyReviewStatus): string {
  switch (status) {
    case "matched-auto":
      return "Matched (Auto)"
    case "matched":
      return "Matched"
    case "skipped":
      return "Skipped"
    case "pending":
      return "Pending"
  }
}

function getFuzzyReviewStatusBadgeClassName(status: FuzzyReviewStatus): string {
  switch (status) {
    case "matched-auto":
      return "border-emerald-200 bg-emerald-50 text-emerald-700"
    case "matched":
      return "border-emerald-200 bg-emerald-50 text-emerald-700"
    case "skipped":
      return "border-rose-200 bg-rose-50 text-rose-700"
    case "pending":
      return "border-slate-200 bg-slate-50 text-slate-700"
  }
}

function getFuzzyReviewRowClassName(status: FuzzyReviewStatus): string {
  switch (status) {
    case "matched-auto":
      return "bg-emerald-50/40"
    case "matched":
      return "bg-emerald-50/40"
    case "skipped":
      return "bg-rose-50/30"
    case "pending":
      return "bg-background"
  }
}

function formatSignedDelta(value: number): string {
  if (value > 0) return `+${value}`
  return String(value)
}

function formatDateLabel(value: string): string {
  const parts = value.split("-")
  if (parts.length !== 3) return value
  const [year, month, day] = parts
  const parsed = new Date(Number(year), Number(month) - 1, Number(day))
  if (Number.isNaN(parsed.getTime())) return value
  return parsed.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" })
}

function getSelisihStatusLabel(status: string): string {
  switch (status) {
    case "present":
      return "Present"
    case "off":
      return "Off"
    case "leave":
      return "Leave"
    case "excluded":
      return "Excluded"
    case "unknown":
      return "Unknown"
    default:
      return "None"
  }
}

function getSelisihStatusBadgeClassName(status: string): string {
  switch (status) {
    case "present":
      return "border-emerald-200 bg-emerald-50 text-emerald-700"
    case "off":
      return "border-slate-200 bg-slate-50 text-slate-700"
    case "leave":
      return "border-amber-200 bg-amber-50 text-amber-700"
    case "excluded":
      return "border-rose-200 bg-rose-50 text-rose-700"
    case "unknown":
      return "border-violet-200 bg-violet-50 text-violet-700"
    default:
      return "border-slate-200 bg-slate-50 text-slate-700"
  }
}

function getSelisihResultLabel(resultType: SelisihAttendanceDetailRow["resultType"]): string {
  switch (resultType) {
    case "present-both":
      return "Both Present"
    case "system-only":
      return "System Only"
    case "manual-only":
      return "Manual Only"
  }
}

function getSelisihResultBadgeClassName(resultType: SelisihAttendanceDetailRow["resultType"]): string {
  switch (resultType) {
    case "present-both":
      return "border-emerald-200 bg-emerald-50 text-emerald-700"
    case "system-only":
      return "border-sky-200 bg-sky-50 text-sky-700"
    case "manual-only":
      return "border-amber-200 bg-amber-50 text-amber-700"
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

export function AttendanceNameCompareTab({ projectId, reportMonthKey }: AttendanceNameCompareTabProps) {
  const snapshotKey = reportMonthKey ? `${projectId}:${reportMonthKey}` : ""
  const isMobile = useIsMobile()
  const { user, userProfile } = useAuth()
  const [attendanceData, setAttendanceData] = useState<AttendanceSavedDocument | null>(null)
  const [attendanceSnapshotKey, setAttendanceSnapshotKey] = useState("")
  const [manualData, setManualData] = useState<AttendanceManualSavedDocument | null>(null)
  const [manualSnapshotKey, setManualSnapshotKey] = useState("")
  const [fuzzyDecisions, setFuzzyDecisions] = useState<AttendanceFuzzyDecisionRecord[]>([])
  const [hlIdMappings, setHlIdMappings] = useState<AttendanceHlIdMappingRecord[]>([])
  const [systemSearch, setSystemSearch] = useState("")
  const [manualSearch, setManualSearch] = useState("")
  const [selisihSearch, setSelisihSearch] = useState("")
  const [selectedSelisihDate, setSelectedSelisihDate] = useState("")
  const [selisihDetailFilter, setSelisihDetailFilter] = useState<SelisihDetailFilter>("all")
  const [systemOnlySearch, setSystemOnlySearch] = useState("")
  const [manualOnlySearch, setManualOnlySearch] = useState("")
  const [excludedSearch, setExcludedSearch] = useState("")
  const [duplicateSearch, setDuplicateSearch] = useState("")
  const [fuzzySearch, setFuzzySearch] = useState("")
  const [selectedFuzzyIds, setSelectedFuzzyIds] = useState<string[]>([])
  const [isExportingSystemCsv, setIsExportingSystemCsv] = useState(false)
  const [isExportingSystemExcel, setIsExportingSystemExcel] = useState(false)
  const [isExportingManualCsv, setIsExportingManualCsv] = useState(false)
  const [isExportingManualExcel, setIsExportingManualExcel] = useState(false)
  const [isExportingSelisihSummaryCsv, setIsExportingSelisihSummaryCsv] = useState(false)
  const [isExportingSelisihSummaryExcel, setIsExportingSelisihSummaryExcel] = useState(false)
  const [isExportingSelisihEmployeeCsv, setIsExportingSelisihEmployeeCsv] = useState(false)
  const [isExportingSelisihEmployeeExcel, setIsExportingSelisihEmployeeExcel] = useState(false)
  const [isExportingSystemOnlyCsv, setIsExportingSystemOnlyCsv] = useState(false)
  const [isExportingSystemOnlyExcel, setIsExportingSystemOnlyExcel] = useState(false)
  const [isExportingManualOnlyCsv, setIsExportingManualOnlyCsv] = useState(false)
  const [isExportingManualOnlyExcel, setIsExportingManualOnlyExcel] = useState(false)
  const [isExportingExcludedCsv, setIsExportingExcludedCsv] = useState(false)
  const [isExportingExcludedExcel, setIsExportingExcludedExcel] = useState(false)
  const [isExportingDuplicateCsv, setIsExportingDuplicateCsv] = useState(false)
  const [isExportingDuplicateExcel, setIsExportingDuplicateExcel] = useState(false)
  const [isExportingFuzzyCsv, setIsExportingFuzzyCsv] = useState(false)
  const [isExportingFuzzyExcel, setIsExportingFuzzyExcel] = useState(false)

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
    return subscribeAttendanceFuzzyDecisions(projectId, setFuzzyDecisions)
  }, [projectId])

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

  const isAttendanceLoading = Boolean(snapshotKey) && attendanceSnapshotKey !== snapshotKey
  const isManualLoading = Boolean(snapshotKey) && manualSnapshotKey !== snapshotKey
  const isLoading = isAttendanceLoading || isManualLoading

  const scopedAttendance = reportMonthKey && attendanceSnapshotKey === snapshotKey ? attendanceData : null
  const scopedManual = reportMonthKey && manualSnapshotKey === snapshotKey ? manualData : null

  const systemNames = useMemo(() => buildUniqueSystemNames(scopedAttendance?.aoa ?? null), [scopedAttendance?.aoa])
  const manualNames = useMemo(() => buildUniqueManualNames(scopedManual?.aoa ?? null), [scopedManual?.aoa])
  const excludedRows = useMemo(
    () => buildExcludedDirectCompareEmployeeSummary(scopedAttendance?.aoa ?? null),
    [scopedAttendance?.aoa],
  )
  const duplicateNikRows = useMemo(() => buildDuplicateNikRecords(scopedAttendance?.aoa ?? null), [scopedAttendance?.aoa])
  const fuzzyCandidates = useMemo(() => buildFuzzyMatchCandidates(systemNames, manualNames, 0.7), [manualNames, systemNames])
  const fuzzyDecisionStatusById = useMemo(() => {
    const next = new Map<string, "accepted" | "skipped">()
    for (const row of fuzzyDecisions) {
      next.set(row.id, row.status)
    }
    return next
  }, [fuzzyDecisions])
  const autoAcceptedFuzzyIds = useMemo(
    () => fuzzyCandidates.filter((row) => row.matchType === "auto-id").map((row) => row.id),
    [fuzzyCandidates],
  )
  const persistedAcceptedFuzzyIds = useMemo(
    () => fuzzyDecisions.filter((row) => row.status === "accepted").map((row) => row.id),
    [fuzzyDecisions],
  )
  const persistedSkippedFuzzyIds = useMemo(
    () => fuzzyDecisions.filter((row) => row.status === "skipped").map((row) => row.id),
    [fuzzyDecisions],
  )
  const effectiveAcceptedFuzzyIds = useMemo(
    () => Array.from(new Set([...persistedAcceptedFuzzyIds, ...autoAcceptedFuzzyIds])).filter((id) => !persistedSkippedFuzzyIds.includes(id)),
    [autoAcceptedFuzzyIds, persistedAcceptedFuzzyIds, persistedSkippedFuzzyIds],
  )
  const acceptedFuzzyPairs = useMemo<AcceptedFuzzyPair[]>(() => {
    return fuzzyCandidates
      .filter((row) => effectiveAcceptedFuzzyIds.includes(row.id))
      .map((row) => ({
        systemNormalizedName: row.systemNormalizedName,
        manualNormalizedName: row.manualNormalizedName,
      }))
  }, [effectiveAcceptedFuzzyIds, fuzzyCandidates])
  const stats = useMemo(
    () => buildNameCompareStats(systemNames, manualNames, acceptedFuzzyPairs),
    [acceptedFuzzyPairs, manualNames, systemNames],
  )
  const systemOnlyRows = useMemo(
    () => buildSystemOnlyNames(systemNames, manualNames, acceptedFuzzyPairs),
    [acceptedFuzzyPairs, manualNames, systemNames],
  )
  const manualOnlyRows = useMemo(
    () => buildManualOnlyNames(systemNames, manualNames, acceptedFuzzyPairs),
    [acceptedFuzzyPairs, manualNames, systemNames],
  )
  const categoryAnomalies = useMemo(() => buildCategoryAnomalies(scopedManual?.aoa ?? null), [scopedManual?.aoa])
  const selisihAttendance = useMemo(
    () => buildSelisihAttendance(scopedAttendance?.aoa ?? null, scopedManual?.aoa ?? null),
    [scopedAttendance?.aoa, scopedManual?.aoa],
  )
  const effectiveSelectedSelisihDate = useMemo(() => {
    if (selectedSelisihDate && selisihAttendance.allDates.includes(selectedSelisihDate)) return selectedSelisihDate
    return ""
  }, [selectedSelisihDate, selisihAttendance.allDates])

  const filteredSystemNames = useMemo(() => {
    const query = systemSearch.trim().toLowerCase()
    if (!query) return systemNames
    return systemNames.filter((row) => {
      return [row.employeeId, row.employeeName, row.workGroupName, row.employmentStatus, row.jobTitleName]
        .join(" ")
        .toLowerCase()
        .includes(query)
    })
  }, [systemNames, systemSearch])

  const filteredManualNames = useMemo(() => {
    const query = manualSearch.trim().toLowerCase()
    if (!query) return manualNames
    return manualNames.filter((row) => {
      return [row.employeeId, row.employeeName, row.category, row.section, row.regu, row.line]
        .join(" ")
        .toLowerCase()
        .includes(query)
    })
  }, [manualNames, manualSearch])

  const filteredSelisihEmployeeRows = useMemo(() => {
    const query = selisihSearch.trim().toLowerCase()
    if (!query) return selisihAttendance.employeeRows
    return selisihAttendance.employeeRows.filter((row) => {
      return [row.systemEmployeeId, row.manualEmployeeId, row.employeeName, row.systemWorkGroupName, row.manualSection, row.manualRegu, row.manualLine]
        .join(" ")
        .toLowerCase()
        .includes(query)
    })
  }, [selisihAttendance.employeeRows, selisihSearch])
  const selectedSelisihDailyRow = useMemo(
    () => selisihAttendance.dailyRows.find((row) => row.dateKey === effectiveSelectedSelisihDate) ?? null,
    [effectiveSelectedSelisihDate, selisihAttendance.dailyRows],
  )
  const selectedSelisihDetailRows = useMemo(() => {
    if (!effectiveSelectedSelisihDate) return []
    const rows = selisihAttendance.detailsByDate[effectiveSelectedSelisihDate] ?? []
    if (selisihDetailFilter === "all") return rows
    return rows.filter((row) => row.resultType === selisihDetailFilter)
  }, [effectiveSelectedSelisihDate, selisihAttendance.detailsByDate, selisihDetailFilter])

  const filteredSystemOnlyRows = useMemo(() => {
    const query = systemOnlySearch.trim().toLowerCase()
    if (!query) return systemOnlyRows
    return systemOnlyRows.filter((row) => {
      return [row.employeeId, row.employeeName, row.workGroupName, row.employmentStatus, row.jobTitleName]
        .join(" ")
        .toLowerCase()
        .includes(query)
    })
  }, [systemOnlyRows, systemOnlySearch])

  const filteredManualOnlyRows = useMemo(() => {
    const query = manualOnlySearch.trim().toLowerCase()
    if (!query) return manualOnlyRows
    return manualOnlyRows.filter((row) => {
      return [row.employeeId, row.employeeName, row.category, row.section, row.regu, row.line]
        .join(" ")
        .toLowerCase()
        .includes(query)
    })
  }, [manualOnlyRows, manualOnlySearch])

  const filteredExcludedRows = useMemo(() => {
    const query = excludedSearch.trim().toLowerCase()
    if (!query) return excludedRows
    return excludedRows.filter((row) => {
      return [row.employeeId, row.employeeName, row.jobTitleName, row.workGroupName, row.employmentStatus]
        .join(" ")
        .toLowerCase()
        .includes(query)
    })
  }, [excludedRows, excludedSearch])

  const filteredDuplicateNikRows = useMemo(() => {
    const query = duplicateSearch.trim().toLowerCase()
    if (!query) return duplicateNikRows
    return duplicateNikRows.filter((row) => {
      return [
        row.employeeName,
        row.normalizedName,
        ...row.records.flatMap((record) => [record.employeeId, record.workGroupName, record.jobTitleName]),
      ]
        .join(" ")
        .toLowerCase()
        .includes(query)
    })
  }, [duplicateNikRows, duplicateSearch])

  const filteredFuzzyCandidates = useMemo(() => {
    const query = fuzzySearch.trim().toLowerCase()
    if (!query) return fuzzyCandidates
    return fuzzyCandidates.filter((row) => {
      return [row.systemName, row.systemId, row.manualName, row.manualId, row.reason]
        .join(" ")
        .toLowerCase()
        .includes(query)
    })
  }, [fuzzyCandidates, fuzzySearch])

  const allVisibleFuzzySelected = useMemo(() => {
    if (filteredFuzzyCandidates.length === 0) return false
    return filteredFuzzyCandidates.every((row) => selectedFuzzyIds.includes(row.id))
  }, [filteredFuzzyCandidates, selectedFuzzyIds])

  const fuzzyStatusTotals = useMemo(() => {
    return {
      accepted: fuzzyCandidates.filter((row) => effectiveAcceptedFuzzyIds.includes(row.id)).length,
      skipped: fuzzyCandidates.filter((row) => persistedSkippedFuzzyIds.includes(row.id)).length,
      pending: fuzzyCandidates.filter((row) => !effectiveAcceptedFuzzyIds.includes(row.id) && !persistedSkippedFuzzyIds.includes(row.id)).length,
    }
  }, [effectiveAcceptedFuzzyIds, fuzzyCandidates, persistedSkippedFuzzyIds])

  const exportSourceFileName = scopedAttendance?.metadata.fileName ?? scopedManual?.metadata.fileName ?? `attendance-name-compare-${reportMonthKey}.xlsx`

  const systemExportAoa = useMemo<CellValue[][]>(() => {
    const header: CellValue[] = [
      "Employee ID",
      "Employee Name",
      "Normalized Name",
      "Work Group",
      "Employment Status",
      "Job Title",
      "Present Count",
      "Total Records",
    ]
    const rows = filteredSystemNames.map((row) => [
      row.employeeId,
      row.employeeName,
      row.normalizedName,
      row.workGroupName || "-",
      row.employmentStatus || "-",
      row.jobTitleName || "-",
      row.presentCount,
      row.totalRecords,
    ])
    return [header, ...rows]
  }, [filteredSystemNames])

  const selisihSummaryExportAoa = useMemo<CellValue[][]>(() => {
    const header: CellValue[] = [
      "Tanggal",
      "System Present",
      "Manual Present",
      "Selisih",
      "Both Present",
      "System Only",
      "Manual Only",
    ]
    const rows = selisihAttendance.dailyRows.map((row) => [
      row.dateKey,
      row.systemPresentCount,
      row.manualPresentCount,
      row.selisihCount,
      row.bothPresentCount,
      row.systemOnlyCount,
      row.manualOnlyCount,
    ])
    return [header, ...rows]
  }, [selisihAttendance.dailyRows])

  const selisihEmployeeExportAoa = useMemo<CellValue[][]>(() => {
    const header: CellValue[] = [
      "Employee Name",
      "Normalized Name",
      "System Employee ID",
      "Manual Employee ID",
      "System Work Group",
      "Manual Section",
      "Manual Regu",
      "Manual Line",
      "System Present Days",
      "Manual Present Days",
      "Both Present Days",
      "System Only Days",
      "Manual Only Days",
      "Selisih Days",
      "Total Compared Days",
    ]
    const rows = filteredSelisihEmployeeRows.map((row) => [
      row.employeeName,
      row.normalizedName,
      row.systemEmployeeId || "-",
      row.manualEmployeeId || "-",
      row.systemWorkGroupName || "-",
      row.manualSection || "-",
      row.manualRegu || "-",
      row.manualLine || "-",
      row.systemPresentDays,
      row.manualPresentDays,
      row.bothPresentDays,
      row.systemOnlyDays,
      row.manualOnlyDays,
      row.selisihDays,
      row.totalComparedDays,
    ])
    return [header, ...rows]
  }, [filteredSelisihEmployeeRows])

  const manualExportAoa = useMemo<CellValue[][]>(() => {
    const header: CellValue[] = [
      "Employee ID",
      "Employee Name",
      "Normalized Name",
      "Category",
      "Section",
      "Regu",
      "Line",
      "Needs Review Count",
      "Total Records",
    ]
    const rows = filteredManualNames.map((row) => [
      row.employeeId || "-",
      row.employeeName,
      row.normalizedName,
      row.category || "-",
      row.section || "-",
      row.regu || "-",
      row.line || "-",
      row.needsReviewCount,
      row.totalRecords,
    ])
    return [header, ...rows]
  }, [filteredManualNames])

  const systemOnlyExportAoa = useMemo<CellValue[][]>(() => {
    const header: CellValue[] = [
      "Employee ID",
      "Employee Name",
      "Normalized Name",
      "Work Group",
      "Employment Status",
      "Job Title",
      "Present Count",
      "Total Records",
    ]
    const rows = filteredSystemOnlyRows.map((row) => [
      row.employeeId,
      row.employeeName,
      row.normalizedName,
      row.workGroupName || "-",
      row.employmentStatus || "-",
      row.jobTitleName || "-",
      row.presentCount,
      row.totalRecords,
    ])
    return [header, ...rows]
  }, [filteredSystemOnlyRows])

  const manualOnlyExportAoa = useMemo<CellValue[][]>(() => {
    const header: CellValue[] = [
      "Employee ID",
      "Employee Name",
      "Normalized Name",
      "Category",
      "Section",
      "Regu",
      "Line",
      "Needs Review Count",
      "Total Records",
    ]
    const rows = filteredManualOnlyRows.map((row) => [
      row.employeeId || "-",
      row.employeeName,
      row.normalizedName,
      row.category || "-",
      row.section || "-",
      row.regu || "-",
      row.line || "-",
      row.needsReviewCount,
      row.totalRecords,
    ])
    return [header, ...rows]
  }, [filteredManualOnlyRows])

  const excludedExportAoa = useMemo<CellValue[][]>(() => {
    const header: CellValue[] = ["Employee ID", "Employee Name", "Job Title", "Work Group", "Employment Status", "Present Records", "Total Records"]
    const rows = filteredExcludedRows.map((row) => [
      row.employeeId || "-",
      row.employeeName,
      row.jobTitleName || "-",
      row.workGroupName || "-",
      row.employmentStatus || "-",
      row.presentRecords,
      row.totalRecords,
    ])
    return [header, ...rows]
  }, [filteredExcludedRows])

  const duplicateExportAoa = useMemo<CellValue[][]>(() => {
    const header: CellValue[] = [
      "Employee Name",
      "Normalized Name",
      "Employee ID 1",
      "Present 1",
      "Total 1",
      "Employee ID 2",
      "Present 2",
      "Total 2",
      "Sisa NIK",
    ]
    const rows = filteredDuplicateNikRows.map((row) => {
      const first = row.records[0]
      const second = row.records[1]
      const rest = row.records.slice(2).map((record) => `${record.employeeId} (${record.presentCount}/${record.totalRecords})`).join(" | ")
      return [
        row.employeeName,
        row.normalizedName,
        first?.employeeId ?? "-",
        first?.presentCount ?? 0,
        first?.totalRecords ?? 0,
        second?.employeeId ?? "-",
        second?.presentCount ?? 0,
        second?.totalRecords ?? 0,
        rest || "-",
      ]
    })
    return [header, ...rows]
  }, [filteredDuplicateNikRows])

  const fuzzyExportAoa = useMemo<CellValue[][]>(() => {
    const header: CellValue[] = ["System Name", "System ID", "Manual Name", "Manual ID", "Similarity", "Reason", "Status"]
    const rows = filteredFuzzyCandidates.map((row) => [
      row.systemName,
      row.systemId || "-",
      row.manualName,
      row.manualId || "-",
      Number((row.similarity * 100).toFixed(0)),
      row.reason,
      persistedSkippedFuzzyIds.includes(row.id)
        ? "Skipped"
        : row.matchType === "auto-id" || effectiveAcceptedFuzzyIds.includes(row.id)
          ? row.matchType === "auto-id"
            ? "Matched (Auto)"
            : "Matched"
          : "Pending",
    ])
    return [header, ...rows]
  }, [effectiveAcceptedFuzzyIds, filteredFuzzyCandidates, persistedSkippedFuzzyIds])

  const fuzzyDecisionSavedBy = useMemo<AttendanceFuzzyDecisionSavedBy | null>(() => {
    if (!user) return null
    return {
      uid: user.uid,
      fullName: userProfile?.fullName ?? undefined,
    }
  }, [user, userProfile?.fullName])

  const selisihTotals = useMemo(() => {
    return selisihAttendance.dailyRows.reduce(
      (acc, row) => {
        acc.systemPresent += row.systemPresentCount
        acc.manualPresent += row.manualPresentCount
        acc.bothPresent += row.bothPresentCount
        acc.systemOnly += row.systemOnlyCount
        acc.manualOnly += row.manualOnlyCount
        return acc
      },
      {
        systemPresent: 0,
        manualPresent: 0,
        bothPresent: 0,
        systemOnly: 0,
        manualOnly: 0,
      },
    )
  }, [selisihAttendance.dailyRows])

  function getPrimarySystemId(candidate: FuzzyMatchCandidate): string {
    const systemIds = candidate.systemId
      .split("|")
      .map((value) => value.trim())
      .filter(Boolean)
    return systemIds[0] ?? ""
  }

  function canSyncHlMapping(candidate: FuzzyMatchCandidate): boolean {
    return candidate.matchType === "fuzzy-name" && candidate.manualId.trim() !== "" && candidate.manualId !== "-"
  }

  async function syncHlMappingForAcceptedCandidate(candidate: FuzzyMatchCandidate): Promise<void> {
    if (!canSyncHlMapping(candidate)) return

    const systemId = getPrimarySystemId(candidate)
    if (!systemId) return

    const existingSystemMapping = hlIdMappings.find((row) => row.systemId === systemId)
    if (existingSystemMapping && existingSystemMapping.manualId !== candidate.manualId) {
      toast.warning(`System ID ${systemId} sudah punya mapping ke ${existingSystemMapping.manualId}. Auto-sync dilewati.`)
      return
    }

    const existingManualMapping = hlIdMappings.find((row) => row.manualId === candidate.manualId && row.systemId !== systemId)
    if (existingManualMapping) {
      toast.warning(`Manual ID ${candidate.manualId} sudah dipakai oleh ${existingManualMapping.systemId}. Auto-sync dilewati.`)
      return
    }

    if (existingSystemMapping && existingSystemMapping.manualId === candidate.manualId) return

    const result = await saveAttendanceHlIdMapping(projectId, {
      systemId,
      systemName: candidate.systemName,
      manualId: candidate.manualId,
      manualName: candidate.manualName,
      similarityScore: candidate.similarity,
      createdBy: fuzzyDecisionSavedBy,
    })

    if (result.error) {
      toast.error(result.error)
    }
  }

  async function syncHlMappingRemovalForCandidate(candidate: FuzzyMatchCandidate): Promise<void> {
    if (!canSyncHlMapping(candidate)) return

    const systemId = getPrimarySystemId(candidate)
    if (!systemId) return

    const existingSystemMapping = hlIdMappings.find((row) => row.systemId === systemId)
    if (!existingSystemMapping || existingSystemMapping.manualId !== candidate.manualId) return

    const result = await deleteAttendanceHlIdMapping(projectId, systemId)
    if (result.error) {
      toast.error(result.error)
    }
  }

  useEffect(() => {
    if (!user) return

    const missingAutoAccepts = fuzzyCandidates
      .filter((row) => row.matchType === "auto-id")
      .filter((row) => !fuzzyDecisionStatusById.has(row.id))

    if (missingAutoAccepts.length === 0) return

    void saveAttendanceFuzzyDecisionsBatch(
      projectId,
      missingAutoAccepts.map((row) => ({
        systemNormalizedName: row.systemNormalizedName,
        manualNormalizedName: row.manualNormalizedName,
        status: "accepted",
        createdBy: fuzzyDecisionSavedBy,
      })),
    ).then((result) => {
      if (result.error) {
        toast.error(result.error)
      }
    })
  }, [fuzzyCandidates, fuzzyDecisionSavedBy, fuzzyDecisionStatusById, projectId, user])

  async function handleExportSystemCsv() {
    if (systemExportAoa.length <= 1 || isExportingSystemCsv) return
    setIsExportingSystemCsv(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportCsv(systemExportAoa, buildExportBaseFilename(exportSourceFileName, "Nama Database System"))
    setIsExportingSystemCsv(false)
    toast.success("CSV Database System berhasil di-export")
  }

  async function handleExportSystemExcel() {
    if (systemExportAoa.length <= 1 || isExportingSystemExcel) return
    setIsExportingSystemExcel(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportExcel(systemExportAoa, buildExportBaseFilename(exportSourceFileName, "Nama Database System"), "Nama Database System")
    setIsExportingSystemExcel(false)
    toast.success("Excel Database System berhasil di-export")
  }

  async function handleExportManualCsv() {
    if (manualExportAoa.length <= 1 || isExportingManualCsv) return
    setIsExportingManualCsv(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportCsv(manualExportAoa, buildExportBaseFilename(exportSourceFileName, "Nama Database Manual"))
    setIsExportingManualCsv(false)
    toast.success("CSV Database Manual berhasil di-export")
  }

  async function handleExportManualExcel() {
    if (manualExportAoa.length <= 1 || isExportingManualExcel) return
    setIsExportingManualExcel(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportExcel(manualExportAoa, buildExportBaseFilename(exportSourceFileName, "Nama Database Manual"), "Nama Database Manual")
    setIsExportingManualExcel(false)
    toast.success("Excel Database Manual berhasil di-export")
  }

  async function handleExportSelisihSummaryCsv() {
    if (selisihSummaryExportAoa.length <= 1 || isExportingSelisihSummaryCsv) return
    setIsExportingSelisihSummaryCsv(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportCsv(selisihSummaryExportAoa, buildExportBaseFilename(exportSourceFileName, "Nama Selisih Attendance Summary"))
    setIsExportingSelisihSummaryCsv(false)
    toast.success("CSV Ringkasan Harian Selisih berhasil di-export")
  }

  async function handleExportSelisihSummaryExcel() {
    if (selisihSummaryExportAoa.length <= 1 || isExportingSelisihSummaryExcel) return
    setIsExportingSelisihSummaryExcel(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportExcel(selisihSummaryExportAoa, buildExportBaseFilename(exportSourceFileName, "Nama Selisih Attendance Summary"), "Nama Selisih Summary")
    setIsExportingSelisihSummaryExcel(false)
    toast.success("Excel Ringkasan Harian Selisih berhasil di-export")
  }

  async function handleExportSelisihEmployeeCsv() {
    if (selisihEmployeeExportAoa.length <= 1 || isExportingSelisihEmployeeCsv) return
    setIsExportingSelisihEmployeeCsv(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportCsv(selisihEmployeeExportAoa, buildExportBaseFilename(exportSourceFileName, "Nama Selisih Attendance Employee"))
    setIsExportingSelisihEmployeeCsv(false)
    toast.success("CSV Rekap Employee Selisih berhasil di-export")
  }

  async function handleExportSelisihEmployeeExcel() {
    if (selisihEmployeeExportAoa.length <= 1 || isExportingSelisihEmployeeExcel) return
    setIsExportingSelisihEmployeeExcel(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportExcel(selisihEmployeeExportAoa, buildExportBaseFilename(exportSourceFileName, "Nama Selisih Attendance Employee"), "Nama Selisih Employee")
    setIsExportingSelisihEmployeeExcel(false)
    toast.success("Excel Rekap Employee Selisih berhasil di-export")
  }

  async function handleExportSystemOnlyCsv() {
    if (systemOnlyExportAoa.length <= 1 || isExportingSystemOnlyCsv) return
    setIsExportingSystemOnlyCsv(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportCsv(systemOnlyExportAoa, buildExportBaseFilename(exportSourceFileName, "Nama System Only"))
    setIsExportingSystemOnlyCsv(false)
    toast.success("CSV System Only berhasil di-export")
  }

  async function handleExportSystemOnlyExcel() {
    if (systemOnlyExportAoa.length <= 1 || isExportingSystemOnlyExcel) return
    setIsExportingSystemOnlyExcel(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportExcel(systemOnlyExportAoa, buildExportBaseFilename(exportSourceFileName, "Nama System Only"), "Nama System Only")
    setIsExportingSystemOnlyExcel(false)
    toast.success("Excel System Only berhasil di-export")
  }

  async function handleExportManualOnlyCsv() {
    if (manualOnlyExportAoa.length <= 1 || isExportingManualOnlyCsv) return
    setIsExportingManualOnlyCsv(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportCsv(manualOnlyExportAoa, buildExportBaseFilename(exportSourceFileName, "Nama Manual Only"))
    setIsExportingManualOnlyCsv(false)
    toast.success("CSV Manual Only berhasil di-export")
  }

  async function handleExportManualOnlyExcel() {
    if (manualOnlyExportAoa.length <= 1 || isExportingManualOnlyExcel) return
    setIsExportingManualOnlyExcel(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportExcel(manualOnlyExportAoa, buildExportBaseFilename(exportSourceFileName, "Nama Manual Only"), "Nama Manual Only")
    setIsExportingManualOnlyExcel(false)
    toast.success("Excel Manual Only berhasil di-export")
  }

  async function handleExportExcludedCsv() {
    if (excludedExportAoa.length <= 1 || isExportingExcludedCsv) return
    setIsExportingExcludedCsv(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportCsv(excludedExportAoa, buildExportBaseFilename(exportSourceFileName, "Nama Excluded System"))
    setIsExportingExcludedCsv(false)
    toast.success("CSV Karyawan Dikecualikan berhasil di-export")
  }

  async function handleExportExcludedExcel() {
    if (excludedExportAoa.length <= 1 || isExportingExcludedExcel) return
    setIsExportingExcludedExcel(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportExcel(excludedExportAoa, buildExportBaseFilename(exportSourceFileName, "Nama Excluded System"), "Nama Excluded System")
    setIsExportingExcludedExcel(false)
    toast.success("Excel Karyawan Dikecualikan berhasil di-export")
  }

  async function handleExportDuplicateCsv() {
    if (duplicateExportAoa.length <= 1 || isExportingDuplicateCsv) return
    setIsExportingDuplicateCsv(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportCsv(duplicateExportAoa, buildExportBaseFilename(exportSourceFileName, "Nama Duplikat NIK"))
    setIsExportingDuplicateCsv(false)
    toast.success("CSV Duplikat NIK berhasil di-export")
  }

  async function handleExportDuplicateExcel() {
    if (duplicateExportAoa.length <= 1 || isExportingDuplicateExcel) return
    setIsExportingDuplicateExcel(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportExcel(duplicateExportAoa, buildExportBaseFilename(exportSourceFileName, "Nama Duplikat NIK"), "Nama Duplikat NIK")
    setIsExportingDuplicateExcel(false)
    toast.success("Excel Duplikat NIK berhasil di-export")
  }

  async function handleExportFuzzyCsv() {
    if (fuzzyExportAoa.length <= 1 || isExportingFuzzyCsv) return
    setIsExportingFuzzyCsv(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportCsv(fuzzyExportAoa, buildExportBaseFilename(exportSourceFileName, "Nama Fuzzy Match"))
    setIsExportingFuzzyCsv(false)
    toast.success("CSV Pencocokan Nama berhasil di-export")
  }

  async function handleExportFuzzyExcel() {
    if (fuzzyExportAoa.length <= 1 || isExportingFuzzyExcel) return
    setIsExportingFuzzyExcel(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportExcel(fuzzyExportAoa, buildExportBaseFilename(exportSourceFileName, "Nama Fuzzy Match"), "Nama Fuzzy Match")
    setIsExportingFuzzyExcel(false)
    toast.success("Excel Pencocokan Nama berhasil di-export")
  }

  async function handleAcceptFuzzy(id: string) {
    if (!user) {
      toast.error("User login tidak ditemukan.")
      return
    }

    const candidate = fuzzyCandidates.find((row) => row.id === id)
    if (!candidate) return

    const result = await saveAttendanceFuzzyDecision(projectId, {
      systemNormalizedName: candidate.systemNormalizedName,
      manualNormalizedName: candidate.manualNormalizedName,
      status: "accepted",
      createdBy: fuzzyDecisionSavedBy,
    })
    if (result.error) {
      toast.error(result.error)
      return
    }

    await syncHlMappingForAcceptedCandidate(candidate)
  }

  async function handleSkipFuzzy(id: string) {
    if (!user) {
      toast.error("User login tidak ditemukan.")
      return
    }

    const candidate = fuzzyCandidates.find((row) => row.id === id)
    if (!candidate) return

    const result = await saveAttendanceFuzzyDecision(projectId, {
      systemNormalizedName: candidate.systemNormalizedName,
      manualNormalizedName: candidate.manualNormalizedName,
      status: "skipped",
      createdBy: fuzzyDecisionSavedBy,
    })
    if (result.error) {
      toast.error(result.error)
      return
    }

    await syncHlMappingRemovalForCandidate(candidate)
  }

  function handleToggleFuzzy(id: string, checked: boolean) {
    setSelectedFuzzyIds((current) => {
      if (checked) return current.includes(id) ? current : [...current, id]
      return current.filter((value) => value !== id)
    })
  }

  function handleToggleAllFuzzy(checked: boolean) {
    const visibleIds = filteredFuzzyCandidates.map((row) => row.id)
    setSelectedFuzzyIds((current) => {
      if (checked) return Array.from(new Set([...current, ...visibleIds]))
      return current.filter((value) => !visibleIds.includes(value))
    })
  }

  async function handleAcceptSelectedFuzzy() {
    if (selectedFuzzyIds.length === 0) return

    if (!user) {
      toast.error("User login tidak ditemukan.")
      return
    }

    const selectedCandidates = fuzzyCandidates.filter((row) => selectedFuzzyIds.includes(row.id))
    if (selectedCandidates.length === 0) return

    const saveResult = await saveAttendanceFuzzyDecisionsBatch(
      projectId,
      selectedCandidates.map((row) => ({
        systemNormalizedName: row.systemNormalizedName,
        manualNormalizedName: row.manualNormalizedName,
        status: "accepted",
        createdBy: fuzzyDecisionSavedBy,
      })),
    )

    if (saveResult.error) {
      toast.error(saveResult.error)
      return
    }

    const skippedAutoSyncSystemIds: string[] = []
    const hlMappingInputs = selectedCandidates
      .filter((row) => canSyncHlMapping(row))
      .map((row) => {
        const systemId = getPrimarySystemId(row)
        if (!systemId) return null

        const existingSystemMapping = hlIdMappings.find((mapping) => mapping.systemId === systemId)
        if (existingSystemMapping && existingSystemMapping.manualId !== row.manualId) {
          skippedAutoSyncSystemIds.push(systemId)
          return null
        }

        const existingManualMapping = hlIdMappings.find((mapping) => mapping.manualId === row.manualId && mapping.systemId !== systemId)
        if (existingManualMapping) {
          skippedAutoSyncSystemIds.push(systemId)
          return null
        }

        if (existingSystemMapping && existingSystemMapping.manualId === row.manualId) return null

        return {
          systemId,
          systemName: row.systemName,
          manualId: row.manualId,
          manualName: row.manualName,
          similarityScore: row.similarity,
          createdBy: fuzzyDecisionSavedBy,
        }
      })
      .filter((row): row is {
        systemId: string
        systemName: string
        manualId: string
        manualName: string
        similarityScore: number
        createdBy: AttendanceFuzzyDecisionSavedBy | null
      } => row !== null)

    if (hlMappingInputs.length > 0) {
      const mappingResult = await saveAttendanceHlIdMappingsBatch(projectId, hlMappingInputs)
      if (mappingResult.error) {
        toast.error(mappingResult.error)
        return
      }
    }

    if (skippedAutoSyncSystemIds.length > 0) {
      toast.warning(`${skippedAutoSyncSystemIds.length} auto-sync HL dilewati karena mapping bentrok.`)
    }

    setSelectedFuzzyIds([])
    toast.success(`${selectedFuzzyIds.length} kandidat fuzzy ditandai sebagai matched.`)
  }

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Memuat database nama...</span>
        </CardContent>
      </Card>
    )
  }

  if (!scopedAttendance && !scopedManual) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Perbandingan Nama</CardTitle>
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
                Perbandingan Nama
              </CardTitle>
              <CardDescription>
                Database unik nama karyawan dari source system dan manual. Fokus tahap ini hanya inventaris nama, belum ada matching detail per-row.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Badge variant="secondary">System: {systemNames.length}</Badge>
              <Badge variant="outline">Manual: {manualNames.length}</Badge>
              <Badge variant="outline">Matched: {stats.matchedByNormalizedName}</Badge>
            </div>
          </div>
        </CardHeader>
      </Card>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <SummaryCard icon={<Database className="h-5 w-5 text-sky-600" />} label="Unique System" value={stats.totalSystem} />
        <SummaryCard icon={<Database className="h-5 w-5 text-emerald-600" />} label="Unique Manual" value={stats.totalManual} />
        <SummaryCard icon={<GitCompareArrows className="h-5 w-5 text-violet-600" />} label="Matched Name" value={stats.matchedByNormalizedName} />
        <SummaryCard icon={<Users className="h-5 w-5 text-amber-600" />} label="System Only" value={stats.systemOnly} />
        <SummaryCard icon={<Users className="h-5 w-5 text-rose-600" />} label="Manual Only" value={stats.manualOnly} />
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <CardTitle className="text-base">Karyawan Yang Dikecualikan</CardTitle>
              <CardDescription>
                Karyawan system yang tidak ikut compare langsung karena `Job Title` termasuk Supervisor, Factory Administration Staff, atau Shift Leader.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={handleExportExcludedCsv} disabled={isExportingExcludedCsv || excludedExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                {isExportingExcludedCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">CSV</span>
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={handleExportExcludedExcel} disabled={isExportingExcludedExcel || excludedExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                {isExportingExcludedExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">Excel</span>
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1">
            <Label className="text-xs">Cari Karyawan Excluded</Label>
            <div className="relative max-w-xl">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input value={excludedSearch} onChange={(event) => setExcludedSearch(event.target.value)} placeholder="Cari ID, nama, job title, work group..." className="h-9 pl-8 text-xs" />
            </div>
          </div>
          <div className="overflow-hidden rounded-md border bg-background h-[34vh] min-h-[240px] max-h-[420px] sm:h-[36vh] lg:h-[300px]">
            <ExcludedNameTable rows={filteredExcludedRows} isMobile={isMobile} />
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="system" className="space-y-4">
        <TabsList className="h-9 w-full justify-start overflow-x-auto sm:w-auto">
          <TabsTrigger value="system" className="gap-1.5 text-xs sm:text-sm">
            <Database className="h-3.5 w-3.5" /> Database System
          </TabsTrigger>
          <TabsTrigger value="manual" className="gap-1.5 text-xs sm:text-sm">
            <Database className="h-3.5 w-3.5" /> Database Manual
            {categoryAnomalies.length > 0 ? <Badge variant="destructive" className="ml-1 px-1.5 py-0 text-[10px]">{categoryAnomalies.length}</Badge> : null}
          </TabsTrigger>
          <TabsTrigger value="duplicate-nik" className="gap-1.5 text-xs sm:text-sm">
            <Users className="h-3.5 w-3.5" /> Duplikat NIK
          </TabsTrigger>
          <TabsTrigger value="fuzzy-match" className="gap-1.5 text-xs sm:text-sm">
            <GitCompareArrows className="h-3.5 w-3.5" /> Pencocokan Nama
          </TabsTrigger>
          <TabsTrigger value="selisih-attendance" className="gap-1.5 text-xs sm:text-sm">
            <GitCompareArrows className="h-3.5 w-3.5" /> Selisih Attendance
          </TabsTrigger>
          <TabsTrigger value="system-only" className="gap-1.5 text-xs sm:text-sm">
            <Users className="h-3.5 w-3.5" /> System Only
            {systemOnlyRows.length > 0 ? <Badge variant="destructive" className="ml-1 px-1.5 py-0 text-[10px]">{systemOnlyRows.length}</Badge> : null}
          </TabsTrigger>
          <TabsTrigger value="manual-only" className="gap-1.5 text-xs sm:text-sm">
            <Users className="h-3.5 w-3.5" /> Manual Only
            {manualOnlyRows.length > 0 ? <Badge variant="destructive" className="ml-1 px-1.5 py-0 text-[10px]">{manualOnlyRows.length}</Badge> : null}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="system" className="mt-0">
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <CardTitle className="text-base">Database System</CardTitle>
                  <CardDescription>Nama unik dari fingerprint/system attendance, dikelompokkan per Employee ID.</CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={handleExportSystemCsv} disabled={isExportingSystemCsv || systemExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingSystemCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">CSV</span>
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={handleExportSystemExcel} disabled={isExportingSystemExcel || systemExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingSystemExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">Excel</span>
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">Cari Nama System</Label>
                <div className="relative max-w-xl">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input value={systemSearch} onChange={(event) => setSystemSearch(event.target.value)} placeholder="Cari ID, nama, work group, job title..." className="h-9 pl-8 text-xs" />
                </div>
              </div>
              <div className="overflow-hidden rounded-md border bg-background h-[42vh] min-h-[280px] max-h-[520px] sm:h-[44vh] lg:h-[360px]">
                <SystemNameTable rows={filteredSystemNames} isMobile={isMobile} />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="manual" className="mt-0">
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <CardTitle className="text-base">Database Manual</CardTitle>
                  <CardDescription>Nama unik dari attendance manual, dikelompokkan berdasarkan nama yang sudah dinormalisasi.</CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={handleExportManualCsv} disabled={isExportingManualCsv || manualExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingManualCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">CSV</span>
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={handleExportManualExcel} disabled={isExportingManualExcel || manualExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingManualExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">Excel</span>
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {categoryAnomalies.length > 0 ? (
                <div className="rounded-lg border border-amber-300 bg-amber-50/80 p-3 text-xs text-amber-950">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <div className="space-y-2">
                      <p className="font-medium">Ditemukan {categoryAnomalies.length} anomali category di manual attendance.</p>
                      <div className="space-y-1">
                        {categoryAnomalies.slice(0, 5).map((row) => (
                          <p key={row.normalizedName}>{row.employeeName} - category `{row.category || "(kosong)"}` - regu {row.regu || "-"}, line {row.line || "-"}</p>
                        ))}
                        {categoryAnomalies.length > 5 ? <p>... dan {categoryAnomalies.length - 5} lainnya.</p> : null}
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}
              <div className="space-y-1">
                <Label className="text-xs">Cari Nama Manual</Label>
                <div className="relative max-w-xl">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input value={manualSearch} onChange={(event) => setManualSearch(event.target.value)} placeholder="Cari ID, nama, section, regu, line..." className="h-9 pl-8 text-xs" />
                </div>
              </div>
              <div className="overflow-hidden rounded-md border bg-background h-[42vh] min-h-[280px] max-h-[520px] sm:h-[44vh] lg:h-[360px]">
                <ManualNameTable rows={filteredManualNames} isMobile={isMobile} />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="duplicate-nik" className="mt-0">
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <CardTitle className="text-base">Duplikat NIK System</CardTitle>
                  <CardDescription>Nama yang muncul dengan lebih dari 1 Employee ID di source system attendance.</CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={handleExportDuplicateCsv} disabled={isExportingDuplicateCsv || duplicateExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingDuplicateCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">CSV</span>
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={handleExportDuplicateExcel} disabled={isExportingDuplicateExcel || duplicateExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingDuplicateExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">Excel</span>
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">Cari Duplikat NIK</Label>
                <div className="relative max-w-xl">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input value={duplicateSearch} onChange={(event) => setDuplicateSearch(event.target.value)} placeholder="Cari nama, NIK, work group..." className="h-9 pl-8 text-xs" />
                </div>
              </div>
              <div className="overflow-hidden rounded-md border bg-background h-[42vh] min-h-[280px] max-h-[520px] sm:h-[44vh] lg:h-[360px]">
                <DuplicateNikTable rows={filteredDuplicateNikRows} isMobile={isMobile} />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="fuzzy-match" className="mt-0">
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <CardTitle className="text-base">Pencocokan Nama</CardTitle>
                  <CardDescription>Kandidat nama system-only dan manual-only yang mirip. Kamu bisa tandai sendiri mana yang memang orang yang sama.</CardDescription>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="secondary">Pending: {fuzzyStatusTotals.pending}</Badge>
                  <Badge variant="outline">Matched: {fuzzyStatusTotals.accepted}</Badge>
                  <Badge variant="outline">Skipped: {fuzzyStatusTotals.skipped}</Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                <div className="space-y-1 lg:max-w-xl lg:flex-1">
                  <Label className="text-xs">Cari Kandidat Fuzzy</Label>
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input value={fuzzySearch} onChange={(event) => setFuzzySearch(event.target.value)} placeholder="Cari nama system, nama manual, atau alasan..." className="h-9 pl-8 text-xs" />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={handleAcceptSelectedFuzzy} disabled={selectedFuzzyIds.length === 0} className="h-8 gap-1.5 px-2 sm:px-3">
                    <Check className="h-3.5 w-3.5" />
                    <span className="text-xs">Match Selected ({selectedFuzzyIds.length})</span>
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={handleExportFuzzyCsv} disabled={isExportingFuzzyCsv || fuzzyExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingFuzzyCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">CSV</span>
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={handleExportFuzzyExcel} disabled={isExportingFuzzyExcel || fuzzyExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingFuzzyExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">Excel</span>
                  </Button>
                </div>
              </div>
              <div className="overflow-hidden rounded-md border bg-background h-[42vh] min-h-[280px] max-h-[520px] sm:h-[44vh] lg:h-[360px]">
                  <FuzzyMatchTable
                    rows={filteredFuzzyCandidates}
                    isMobile={isMobile}
                    selectedKeys={selectedFuzzyIds}
                    allVisibleSelected={allVisibleFuzzySelected}
                    acceptedIds={effectiveAcceptedFuzzyIds}
                    skippedIds={persistedSkippedFuzzyIds}
                    autoAcceptedIds={autoAcceptedFuzzyIds}
                    onToggle={handleToggleFuzzy}
                    onToggleAll={handleToggleAllFuzzy}
                    onAccept={handleAcceptFuzzy}
                    onSkip={handleSkipFuzzy}
                  />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="selisih-attendance" className="mt-0 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-6">
            <SummaryCard icon={<Database className="h-5 w-5 text-sky-600" />} label="System Present" value={selisihTotals.systemPresent} />
            <SummaryCard icon={<Database className="h-5 w-5 text-emerald-600" />} label="Manual Present" value={selisihTotals.manualPresent} />
            <SummaryCard icon={<GitCompareArrows className="h-5 w-5 text-violet-600" />} label="Selisih" value={formatSignedDelta(selisihTotals.systemPresent - selisihTotals.manualPresent)} />
            <SummaryCard icon={<Check className="h-5 w-5 text-emerald-600" />} label="Both Present" value={selisihTotals.bothPresent} />
            <SummaryCard icon={<Users className="h-5 w-5 text-amber-600" />} label="System Only" value={selisihTotals.systemOnly} />
            <SummaryCard icon={<Users className="h-5 w-5 text-rose-600" />} label="Manual Only" value={selisihTotals.manualOnly} />
          </div>

          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <CardTitle className="text-base">Ringkasan Harian</CardTitle>
                  <CardDescription>Perbandingan absen masuk system vs manual per tanggal, digabung berdasarkan nama yang sudah dinormalisasi.</CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={handleExportSelisihSummaryCsv} disabled={isExportingSelisihSummaryCsv || selisihSummaryExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingSelisihSummaryCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">CSV</span>
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={handleExportSelisihSummaryExcel} disabled={isExportingSelisihSummaryExcel || selisihSummaryExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingSelisihSummaryExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">Excel</span>
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-md border bg-background">
                <div className="min-w-[900px]">
                  <div className="grid border-b bg-muted/40 text-xs font-medium text-muted-foreground" style={{ gridTemplateColumns: "140px repeat(6, 110px)" }}>
                    <div className="border-r px-3 py-2">Tanggal</div>
                    <div className="border-r px-3 py-2 text-right">System</div>
                    <div className="border-r px-3 py-2 text-right">Manual</div>
                    <div className="border-r px-3 py-2 text-right">Selisih</div>
                    <div className="border-r px-3 py-2 text-right">Both</div>
                    <div className="border-r px-3 py-2 text-right">System Only</div>
                    <div className="px-3 py-2 text-right">Manual Only</div>
                  </div>
                  {selisihAttendance.dailyRows.map((row) => (
                    <button
                      key={row.dateKey}
                      type="button"
                      className={cn(
                        "grid w-full border-b text-left text-xs transition-colors hover:bg-muted/50 last:border-b-0",
                        effectiveSelectedSelisihDate === row.dateKey && "bg-muted/60",
                      )}
                      style={{ gridTemplateColumns: "140px repeat(6, 110px)" }}
                      onClick={() => {
                        setSelectedSelisihDate(row.dateKey)
                        setSelisihDetailFilter("all")
                      }}
                    >
                      <div className="border-r px-3 py-2 font-medium">{row.dateKey}</div>
                      <div className="border-r px-3 py-2 text-right tabular-nums">{row.systemPresentCount}</div>
                      <div className="border-r px-3 py-2 text-right tabular-nums">{row.manualPresentCount}</div>
                      <div className="border-r px-3 py-2 text-right tabular-nums">{formatSignedDelta(row.selisihCount)}</div>
                      <div className="border-r px-3 py-2 text-right tabular-nums">{row.bothPresentCount}</div>
                      <div className="border-r px-3 py-2 text-right tabular-nums">{row.systemOnlyCount}</div>
                      <div className="px-3 py-2 text-right tabular-nums">{row.manualOnlyCount}</div>
                    </button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          {!isMobile && selectedSelisihDailyRow ? (
            <Card>
              <CardHeader>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <CardTitle className="text-base">Detail Selisih Per Tanggal</CardTitle>
                    <CardDescription>
                      {formatDateLabel(selectedSelisihDailyRow.dateKey)} - System {selectedSelisihDailyRow.systemPresentCount}, Manual {selectedSelisihDailyRow.manualPresentCount}, Selisih {formatSignedDelta(selectedSelisihDailyRow.selisihCount)}.
                    </CardDescription>
                  </div>
                  <Button type="button" variant="outline" size="sm" onClick={() => setSelectedSelisihDate("")}>Tutup detail</Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  {([
                    ["all", `Semua (${selectedSelisihDailyRow.bothPresentCount + selectedSelisihDailyRow.systemOnlyCount + selectedSelisihDailyRow.manualOnlyCount})`],
                    ["present-both", `Both Present (${selectedSelisihDailyRow.bothPresentCount})`],
                    ["system-only", `System Only (${selectedSelisihDailyRow.systemOnlyCount})`],
                    ["manual-only", `Manual Only (${selectedSelisihDailyRow.manualOnlyCount})`],
                  ] as const).map(([value, label]) => (
                    <Button key={value} type="button" variant={selisihDetailFilter === value ? "default" : "outline"} size="sm" className="h-8 text-xs" onClick={() => setSelisihDetailFilter(value)}>
                      {label}
                    </Button>
                  ))}
                </div>
                <SelisihAttendanceDetailTable rows={selectedSelisihDetailRows} />
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <CardTitle className="text-base">Rekap Per Employee</CardTitle>
                  <CardDescription>Total hari hadir system vs manual per nama, termasuk breakdown both/system-only/manual-only.</CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={handleExportSelisihEmployeeCsv} disabled={isExportingSelisihEmployeeCsv || selisihEmployeeExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingSelisihEmployeeCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">CSV</span>
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={handleExportSelisihEmployeeExcel} disabled={isExportingSelisihEmployeeExcel || selisihEmployeeExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingSelisihEmployeeExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">Excel</span>
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">Cari Rekap Employee</Label>
                <div className="relative max-w-xl">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input value={selisihSearch} onChange={(event) => setSelisihSearch(event.target.value)} placeholder="Cari nama, ID, work group, section, regu, line..." className="h-9 pl-8 text-xs" />
                </div>
              </div>
              <div className="overflow-hidden rounded-md border bg-background h-[42vh] min-h-[280px] max-h-[520px] sm:h-[44vh] lg:h-[360px]">
                <SelisihAttendanceEmployeeTable rows={filteredSelisihEmployeeRows} isMobile={isMobile} />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="system-only" className="mt-0">
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <CardTitle className="text-base">System Only</CardTitle>
                  <CardDescription>Nama system yang belum punya pasangan di manual setelah exact match dan fuzzy match yang sudah di-accept.</CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={handleExportSystemOnlyCsv} disabled={isExportingSystemOnlyCsv || systemOnlyExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingSystemOnlyCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">CSV</span>
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={handleExportSystemOnlyExcel} disabled={isExportingSystemOnlyExcel || systemOnlyExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingSystemOnlyExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">Excel</span>
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">Cari System Only</Label>
                <div className="relative max-w-xl">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input value={systemOnlySearch} onChange={(event) => setSystemOnlySearch(event.target.value)} placeholder="Cari ID, nama, work group, job title..." className="h-9 pl-8 text-xs" />
                </div>
              </div>
              <div className="overflow-hidden rounded-md border bg-background h-[42vh] min-h-[280px] max-h-[520px] sm:h-[44vh] lg:h-[360px]">
                <SystemNameTable rows={filteredSystemOnlyRows} isMobile={isMobile} />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="manual-only" className="mt-0">
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <CardTitle className="text-base">Manual Only</CardTitle>
                  <CardDescription>Nama manual yang belum punya pasangan di system setelah exact match dan fuzzy match yang sudah di-accept.</CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={handleExportManualOnlyCsv} disabled={isExportingManualOnlyCsv || manualOnlyExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingManualOnlyCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">CSV</span>
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={handleExportManualOnlyExcel} disabled={isExportingManualOnlyExcel || manualOnlyExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingManualOnlyExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">Excel</span>
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">Cari Manual Only</Label>
                <div className="relative max-w-xl">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input value={manualOnlySearch} onChange={(event) => setManualOnlySearch(event.target.value)} placeholder="Cari ID, nama, section, regu, line..." className="h-9 pl-8 text-xs" />
                </div>
              </div>
              <div className="overflow-hidden rounded-md border bg-background h-[42vh] min-h-[280px] max-h-[520px] sm:h-[44vh] lg:h-[360px]">
                <ManualNameTable rows={filteredManualOnlyRows} isMobile={isMobile} />
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <SelisihAttendanceDetailSheet
        row={selectedSelisihDailyRow}
        rows={selectedSelisihDetailRows}
        open={isMobile && selectedSelisihDailyRow !== null}
        filter={selisihDetailFilter}
        onFilterChange={setSelisihDetailFilter}
        onOpenChange={(open) => {
          if (!open) setSelectedSelisihDate("")
        }}
      />
    </div>
  )
}

function SummaryCard({ icon, label, value }: { icon: ReactNode; label: string; value: ReactNode }) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        {icon}
        <div>
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="text-lg font-semibold">{value}</p>
        </div>
      </CardContent>
    </Card>
  )
}

function SelisihAttendanceDetailTable({ rows }: { rows: SelisihAttendanceDetailRow[] }) {
  if (rows.length === 0) {
    return (
      <div className="rounded-md border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
        Tidak ada employee pada kategori ini untuk tanggal yang dipilih.
      </div>
    )
  }

  return (
    <div className="overflow-x-auto rounded-md border bg-background">
      <div style={{ minWidth: "1120px" }}>
        <div className="grid border-b bg-background text-xs font-medium text-muted-foreground shadow-sm" style={{ gridTemplateColumns: "220px 120px 120px 140px 220px 140px 160px" }}>
          <div className="border-r px-3 py-2">Employee</div>
          <div className="border-r px-3 py-2">System ID</div>
          <div className="border-r px-3 py-2">Manual ID</div>
          <div className="border-r px-3 py-2">Result</div>
          <div className="border-r px-3 py-2">System</div>
          <div className="border-r px-3 py-2">Manual</div>
          <div className="px-3 py-2">Area Manual</div>
        </div>
        {rows.map((row) => (
          <div key={row.id} className="grid border-b text-xs" style={{ gridTemplateColumns: "220px 120px 120px 140px 220px 140px 160px" }}>
            <div className="border-r px-3 py-2 font-medium">{row.employeeName}</div>
            <div className="border-r px-3 py-2 whitespace-nowrap">{row.systemEmployeeId || "-"}</div>
            <div className="border-r px-3 py-2 whitespace-nowrap">{row.manualEmployeeId || "-"}</div>
            <div className="border-r px-3 py-2">
              <Badge variant="outline" className={cn("text-[10px]", getSelisihResultBadgeClassName(row.resultType))}>
                {getSelisihResultLabel(row.resultType)}
              </Badge>
            </div>
            <div className="border-r px-3 py-2">
              <Badge variant="outline" className={cn("text-[10px]", getSelisihStatusBadgeClassName(row.systemStatusClass))}>
                {getSelisihStatusLabel(row.systemStatusClass)}
              </Badge>
              <p className="mt-1 text-muted-foreground">{row.systemStatusRaw || "-"}</p>
              {row.systemWorkGroupName ? <p className="text-muted-foreground">{row.systemWorkGroupName}</p> : null}
            </div>
            <div className="border-r px-3 py-2">
              <Badge variant="outline" className={cn("text-[10px]", getSelisihStatusBadgeClassName(row.manualStatusClass))}>
                {getSelisihStatusLabel(row.manualStatusClass)}
              </Badge>
              <p className="mt-1 text-muted-foreground">{row.manualStatusRaw || "-"}</p>
            </div>
            <div className="px-3 py-2 text-muted-foreground">{[row.manualSection || "-", row.manualRegu || "-", row.manualLine || "-"].join(" • ")}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

function SelisihAttendanceDetailSheet({
  row,
  rows,
  open,
  filter,
  onFilterChange,
  onOpenChange,
}: {
  row: { dateKey: string; systemPresentCount: number; manualPresentCount: number; selisihCount: number; bothPresentCount: number; systemOnlyCount: number; manualOnlyCount: number } | null
  rows: SelisihAttendanceDetailRow[]
  open: boolean
  filter: SelisihDetailFilter
  onFilterChange: (value: SelisihDetailFilter) => void
  onOpenChange: (open: boolean) => void
}) {
  if (!row) return null

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="h-[82vh] rounded-t-2xl px-0">
        <SheetHeader className="px-4 text-left">
          <SheetTitle>Detail Selisih Per Tanggal</SheetTitle>
          <SheetDescription>
            {formatDateLabel(row.dateKey)} - System {row.systemPresentCount}, Manual {row.manualPresentCount}, Selisih {formatSignedDelta(row.selisihCount)}
          </SheetDescription>
        </SheetHeader>
        <div className="mt-4 space-y-4 overflow-y-auto px-4 pb-6">
          <div className="flex flex-wrap gap-2">
            {([
              ["all", `Semua (${row.bothPresentCount + row.systemOnlyCount + row.manualOnlyCount})`],
              ["present-both", `Both (${row.bothPresentCount})`],
              ["system-only", `System Only (${row.systemOnlyCount})`],
              ["manual-only", `Manual Only (${row.manualOnlyCount})`],
            ] as const).map(([value, label]) => (
              <Button key={value} type="button" variant={filter === value ? "default" : "outline"} size="sm" className="h-8 text-xs" onClick={() => onFilterChange(value)}>
                {label}
              </Button>
            ))}
          </div>

          <div className="space-y-3">
            {rows.length === 0 ? (
              <div className="rounded-md border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
                Tidak ada employee pada kategori ini untuk tanggal yang dipilih.
              </div>
            ) : (
              rows.map((detailRow) => (
                <div key={detailRow.id} className="rounded-lg border p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium">{detailRow.employeeName}</p>
                      <p className="text-xs text-muted-foreground">{detailRow.systemEmployeeId || detailRow.manualEmployeeId || "Tanpa ID"}</p>
                    </div>
                    <Badge variant="outline" className={cn("text-[10px]", getSelisihResultBadgeClassName(detailRow.resultType))}>
                      {getSelisihResultLabel(detailRow.resultType)}
                    </Badge>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-3">
                    <div className="rounded-md bg-muted/40 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs text-muted-foreground">System</p>
                        <Badge variant="outline" className={cn("text-[10px]", getSelisihStatusBadgeClassName(detailRow.systemStatusClass))}>
                          {getSelisihStatusLabel(detailRow.systemStatusClass)}
                        </Badge>
                      </div>
                      <p className="mt-1 text-sm">{detailRow.systemStatusRaw || "-"}</p>
                      {detailRow.systemWorkGroupName ? <p className="text-xs text-muted-foreground">{detailRow.systemWorkGroupName}</p> : null}
                    </div>
                    <div className="rounded-md bg-muted/40 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs text-muted-foreground">Manual</p>
                        <Badge variant="outline" className={cn("text-[10px]", getSelisihStatusBadgeClassName(detailRow.manualStatusClass))}>
                          {getSelisihStatusLabel(detailRow.manualStatusClass)}
                        </Badge>
                      </div>
                      <p className="mt-1 text-sm">{detailRow.manualStatusRaw || "-"}</p>
                      <p className="text-xs text-muted-foreground">{[detailRow.manualSection || "-", detailRow.manualRegu || "-", detailRow.manualLine || "-"].join(" • ")}</p>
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

function SelisihAttendanceEmployeeTable({ rows, isMobile }: { rows: SelisihAttendanceEmployeeRow[]; isMobile: boolean }) {
  const parentRef = useRef<HTMLDivElement | null>(null)
  const widthOwnerStyle = useMemo(() => ({ width: "max-content", minWidth: "max(100%, 1310px)" }), [])
  const sharedGridStyle = useMemo(
    () => ({
      gridTemplateColumns: "220px 140px 140px 220px 180px 90px 90px 90px 90px 90px 90px",
      width: "100%",
    }),
    [],
  )
  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => (isMobile ? 168 : 56),
    overscan: 8,
  })
  const virtualRows = rowVirtualizer.getVirtualItems()

  if (rows.length === 0) {
    return <div className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground">Tidak ada data selisih attendance.</div>
  }

  return (
    <div ref={parentRef} className="h-full overflow-auto" style={{ contain: "strict" }}>
      {isMobile ? (
        <div className="relative px-3 py-3" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
          {virtualRows.map((virtualRow) => {
            const row = rows[virtualRow.index]
            return (
              <div key={row.normalizedName} className="absolute left-3 right-3 top-0 rounded-lg border bg-card p-3" style={{ transform: `translateY(${virtualRow.start}px)`, height: `${virtualRow.size - 8}px` }}>
                <p className="truncate text-sm font-medium">{row.employeeName}</p>
                <p className="text-xs text-muted-foreground">{row.systemEmployeeId || row.manualEmployeeId || "Tanpa ID"}</p>
                <p className="mt-1 text-xs text-muted-foreground">{row.systemWorkGroupName || "-"}</p>
                <p className="text-xs text-muted-foreground">{row.manualSection || "-"} • {row.manualRegu || "-"} • {row.manualLine || "-"}</p>
                <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-md bg-muted/60 px-2 py-1.5"><p className="text-muted-foreground">System</p><p className="font-medium">{row.systemPresentDays}</p></div>
                  <div className="rounded-md bg-muted/60 px-2 py-1.5"><p className="text-muted-foreground">Manual</p><p className="font-medium">{row.manualPresentDays}</p></div>
                  <div className="rounded-md bg-muted/60 px-2 py-1.5"><p className="text-muted-foreground">Selisih</p><p className="font-medium">{formatSignedDelta(row.selisihDays)}</p></div>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div style={widthOwnerStyle}>
          <div className="sticky top-0 z-10 grid border-b bg-background text-xs font-medium text-muted-foreground shadow-sm" style={sharedGridStyle}>
            <div className="border-r px-3 py-2">Employee Name</div>
            <div className="border-r px-3 py-2">System ID</div>
            <div className="border-r px-3 py-2">Manual ID</div>
            <div className="border-r px-3 py-2">System Work Group</div>
            <div className="border-r px-3 py-2">Manual Area</div>
            <div className="border-r px-3 py-2 text-right">System</div>
            <div className="border-r px-3 py-2 text-right">Manual</div>
            <div className="border-r px-3 py-2 text-right">Both</div>
            <div className="border-r px-3 py-2 text-right">Sys Only</div>
            <div className="border-r px-3 py-2 text-right">Man Only</div>
            <div className="px-3 py-2 text-right">Selisih</div>
          </div>
          <div className="relative" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
            {virtualRows.map((virtualRow) => {
              const row = rows[virtualRow.index]
              return (
                <div key={row.normalizedName} className="absolute left-0 right-0 top-0 grid border-b bg-background text-xs" style={{ ...sharedGridStyle, transform: `translateY(${virtualRow.start}px)`, height: `${virtualRow.size}px` }}>
                  <div className="border-r px-3 py-2">{row.employeeName}</div>
                  <div className="border-r px-3 py-2 font-medium whitespace-nowrap">{row.systemEmployeeId || "-"}</div>
                  <div className="border-r px-3 py-2 font-medium whitespace-nowrap">{row.manualEmployeeId || "-"}</div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.systemWorkGroupName || "-"}</div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{[row.manualSection || "-", row.manualRegu || "-", row.manualLine || "-"].join(" • ")}</div>
                  <div className="border-r px-3 py-2 text-right tabular-nums">{row.systemPresentDays}</div>
                  <div className="border-r px-3 py-2 text-right tabular-nums">{row.manualPresentDays}</div>
                  <div className="border-r px-3 py-2 text-right tabular-nums">{row.bothPresentDays}</div>
                  <div className="border-r px-3 py-2 text-right tabular-nums">{row.systemOnlyDays}</div>
                  <div className="border-r px-3 py-2 text-right tabular-nums">{row.manualOnlyDays}</div>
                  <div className="px-3 py-2 text-right tabular-nums">{formatSignedDelta(row.selisihDays)}</div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function SystemNameTable({ rows, isMobile }: { rows: SystemNameRecord[]; isMobile: boolean }) {
  const parentRef = useRef<HTMLDivElement | null>(null)
  const widthOwnerStyle = useMemo(() => ({ width: "max-content", minWidth: "max(100%, 1170px)" }), [])
  const sharedGridStyle = useMemo(
    () => ({
      gridTemplateColumns: "140px 220px 260px 150px 220px 90px 90px",
      width: "100%",
    }),
    [],
  )
  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => (isMobile ? 132 : 56),
    overscan: 8,
  })
  const virtualRows = rowVirtualizer.getVirtualItems()

  if (rows.length === 0) {
    return <div className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground">Tidak ada data nama system.</div>
  }

  return (
    <div ref={parentRef} className="h-full overflow-auto" style={{ contain: "strict" }}>
      {isMobile ? (
        <div className="relative px-3 py-3" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
          {virtualRows.map((virtualRow) => {
            const row = rows[virtualRow.index]
            return (
              <div key={row.employeeId} className="absolute left-3 right-3 top-0 rounded-lg border bg-card p-3" style={{ transform: `translateY(${virtualRow.start}px)`, height: `${virtualRow.size - 8}px` }}>
                <p className="truncate text-sm font-medium">{row.employeeName}</p>
                <p className="text-xs text-muted-foreground">{row.employeeId}</p>
                <p className="mt-1 text-xs text-muted-foreground">{row.workGroupName || "-"}</p>
                <p className="text-xs text-muted-foreground">{row.employmentStatus || "-"} • {row.jobTitleName || "-"}</p>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-md bg-muted/60 px-2 py-1.5"><p className="text-muted-foreground">Present</p><p className="font-medium">{row.presentCount}</p></div>
                  <div className="rounded-md bg-muted/60 px-2 py-1.5"><p className="text-muted-foreground">Total</p><p className="font-medium">{row.totalRecords}</p></div>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div style={widthOwnerStyle}>
          <div className="sticky top-0 z-10 grid border-b bg-background text-xs font-medium text-muted-foreground shadow-sm" style={sharedGridStyle}>
            <div className="border-r px-3 py-2">Employee ID</div>
            <div className="border-r px-3 py-2">Employee Name</div>
            <div className="border-r px-3 py-2">Work Group</div>
            <div className="border-r px-3 py-2">Employment</div>
            <div className="border-r px-3 py-2">Job Title</div>
            <div className="border-r px-3 py-2 text-right">Present</div>
            <div className="px-3 py-2 text-right">Total</div>
          </div>
          <div className="relative" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
            {virtualRows.map((virtualRow) => {
              const row = rows[virtualRow.index]
              return (
                <div key={row.employeeId} className="absolute left-0 right-0 top-0 grid border-b bg-background text-xs" style={{ ...sharedGridStyle, transform: `translateY(${virtualRow.start}px)`, height: `${virtualRow.size}px` }}>
                  <div className="border-r px-3 py-2 font-medium whitespace-nowrap">{row.employeeId}</div>
                  <div className="border-r px-3 py-2">{row.employeeName}</div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.workGroupName || "-"}</div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.employmentStatus || "-"}</div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.jobTitleName || "-"}</div>
                  <div className="border-r px-3 py-2 text-right tabular-nums">{row.presentCount}</div>
                  <div className="px-3 py-2 text-right tabular-nums">{row.totalRecords}</div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function ManualNameTable({ rows, isMobile }: { rows: ManualNameRecord[]; isMobile: boolean }) {
  const parentRef = useRef<HTMLDivElement | null>(null)
  const widthOwnerStyle = useMemo(() => ({ width: "max-content", minWidth: "max(100%, 1110px)" }), [])
  const sharedGridStyle = useMemo(
    () => ({
      gridTemplateColumns: "140px 220px 110px 160px 110px 160px 120px 90px",
      width: "100%",
    }),
    [],
  )
  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => (isMobile ? 148 : 56),
    overscan: 8,
  })
  const virtualRows = rowVirtualizer.getVirtualItems()

  if (rows.length === 0) {
    return <div className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground">Tidak ada data nama manual.</div>
  }

  return (
    <div ref={parentRef} className="h-full overflow-auto" style={{ contain: "strict" }}>
      {isMobile ? (
        <div className="relative px-3 py-3" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
          {virtualRows.map((virtualRow) => {
            const row = rows[virtualRow.index]
            return (
              <div key={row.normalizedName} className="absolute left-3 right-3 top-0 rounded-lg border bg-card p-3" style={{ transform: `translateY(${virtualRow.start}px)`, height: `${virtualRow.size - 8}px` }}>
                <p className="truncate text-sm font-medium">{row.employeeName}</p>
                <p className="text-xs text-muted-foreground">{row.employeeId || "Tanpa ID"}</p>
                <p className="mt-1 text-xs text-muted-foreground">{row.section || "-"} • {row.regu || "-"} • {row.line || "-"}</p>
                <p className="text-xs text-muted-foreground">{row.category || "-"}</p>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-md bg-muted/60 px-2 py-1.5"><p className="text-muted-foreground">Needs Review</p><p className="font-medium">{row.needsReviewCount}</p></div>
                  <div className="rounded-md bg-muted/60 px-2 py-1.5"><p className="text-muted-foreground">Total</p><p className="font-medium">{row.totalRecords}</p></div>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div style={widthOwnerStyle}>
          <div className="sticky top-0 z-10 grid border-b bg-background text-xs font-medium text-muted-foreground shadow-sm" style={sharedGridStyle}>
            <div className="border-r px-3 py-2">Employee ID</div>
            <div className="border-r px-3 py-2">Employee Name</div>
            <div className="border-r px-3 py-2">Category</div>
            <div className="border-r px-3 py-2">Section</div>
            <div className="border-r px-3 py-2">Regu</div>
            <div className="border-r px-3 py-2">Line</div>
            <div className="border-r px-3 py-2 text-right">Needs Review</div>
            <div className="px-3 py-2 text-right">Total</div>
          </div>
          <div className="relative" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
            {virtualRows.map((virtualRow) => {
              const row = rows[virtualRow.index]
              return (
                <div key={row.normalizedName} className="absolute left-0 right-0 top-0 grid border-b bg-background text-xs" style={{ ...sharedGridStyle, transform: `translateY(${virtualRow.start}px)`, height: `${virtualRow.size}px` }}>
                  <div className="border-r px-3 py-2 font-medium whitespace-nowrap">{row.employeeId || "-"}</div>
                  <div className="border-r px-3 py-2">{row.employeeName}</div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.category || "-"}</div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.section || "-"}</div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.regu || "-"}</div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.line || "-"}</div>
                  <div className="border-r px-3 py-2 text-right tabular-nums">{row.needsReviewCount}</div>
                  <div className="px-3 py-2 text-right tabular-nums">{row.totalRecords}</div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function ExcludedNameTable({ rows, isMobile }: { rows: ExcludedDirectCompareEmployeeRow[]; isMobile: boolean }) {
  const parentRef = useRef<HTMLDivElement | null>(null)
  const widthOwnerStyle = useMemo(() => ({ width: "max-content", minWidth: "max(100%, 920px)" }), [])
  const sharedGridStyle = useMemo(
    () => ({
      gridTemplateColumns: "140px 220px 220px 160px 90px 90px",
      width: "100%",
    }),
    [],
  )
  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => (isMobile ? 120 : 48),
    overscan: 8,
  })
  const virtualRows = rowVirtualizer.getVirtualItems()

  if (rows.length === 0) {
    return <div className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground">Tidak ada karyawan excluded.</div>
  }

  return (
    <div ref={parentRef} className="h-full overflow-auto" style={{ contain: "strict" }}>
      {isMobile ? (
        <div className="relative px-3 py-3" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
          {virtualRows.map((virtualRow) => {
            const row = rows[virtualRow.index]
            return (
              <div key={`${row.employeeId}:${row.employeeName}`} className="absolute left-3 right-3 top-0 rounded-lg border bg-card p-3" style={{ transform: `translateY(${virtualRow.start}px)`, height: `${virtualRow.size - 8}px` }}>
                <p className="truncate text-sm font-medium">{row.employeeName}</p>
                <p className="text-xs text-muted-foreground">{row.employeeId || "Tanpa ID"}</p>
                <p className="mt-1 text-xs text-muted-foreground">{row.jobTitleName || "-"}</p>
                <p className="text-xs text-muted-foreground">{row.employmentStatus || "-"}</p>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-md bg-muted/60 px-2 py-1.5"><p className="text-muted-foreground">Present</p><p className="font-medium">{row.presentRecords}</p></div>
                  <div className="rounded-md bg-muted/60 px-2 py-1.5"><p className="text-muted-foreground">Total</p><p className="font-medium">{row.totalRecords}</p></div>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div style={widthOwnerStyle}>
          <div className="sticky top-0 z-10 grid border-b bg-background text-xs font-medium text-muted-foreground shadow-sm" style={sharedGridStyle}>
            <div className="border-r px-3 py-2">Employee ID</div>
            <div className="border-r px-3 py-2">Employee Name</div>
            <div className="border-r px-3 py-2">Job Title</div>
            <div className="border-r px-3 py-2">Employment</div>
            <div className="border-r px-3 py-2 text-right">Present</div>
            <div className="px-3 py-2 text-right">Total</div>
          </div>
          <div className="relative" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
            {virtualRows.map((virtualRow) => {
              const row = rows[virtualRow.index]
              return (
                <div key={`${row.employeeId}:${row.employeeName}`} className="absolute left-0 right-0 top-0 grid border-b bg-background text-xs" style={{ ...sharedGridStyle, transform: `translateY(${virtualRow.start}px)`, height: `${virtualRow.size}px` }}>
                  <div className="border-r px-3 py-2 font-medium whitespace-nowrap">{row.employeeId || "-"}</div>
                  <div className="border-r px-3 py-2">{row.employeeName}</div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.jobTitleName || "-"}</div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.employmentStatus || "-"}</div>
                  <div className="border-r px-3 py-2 text-right tabular-nums">{row.presentRecords}</div>
                  <div className="px-3 py-2 text-right tabular-nums">{row.totalRecords}</div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function DuplicateNikTable({ rows, isMobile }: { rows: DuplicateNikRecord[]; isMobile: boolean }) {
  const parentRef = useRef<HTMLDivElement | null>(null)
  const widthOwnerStyle = useMemo(() => ({ width: "max-content", minWidth: "max(100%, 980px)" }), [])
  const sharedGridStyle = useMemo(
    () => ({
      gridTemplateColumns: "220px 140px 80px 80px 140px 80px 80px 220px",
      width: "100%",
    }),
    [],
  )
  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => (isMobile ? 164 : 56),
    overscan: 8,
  })
  const virtualRows = rowVirtualizer.getVirtualItems()

  if (rows.length === 0) {
    return <div className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground">Tidak ada nama dengan duplikat NIK.</div>
  }

  return (
    <div ref={parentRef} className="h-full overflow-auto" style={{ contain: "strict" }}>
      {isMobile ? (
        <div className="relative px-3 py-3" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
          {virtualRows.map((virtualRow) => {
            const row = rows[virtualRow.index]
            const first = row.records[0]
            const second = row.records[1]
            return (
              <div key={row.normalizedName} className="absolute left-3 right-3 top-0 rounded-lg border bg-card p-3" style={{ transform: `translateY(${virtualRow.start}px)`, height: `${virtualRow.size - 8}px` }}>
                <p className="truncate text-sm font-medium">{row.employeeName}</p>
                <div className="mt-3 space-y-2 text-xs">
                  {[first, second].filter(Boolean).map((record, index) => (
                    <div key={`${row.normalizedName}:${record?.employeeId}`} className="rounded-md bg-muted/60 px-2 py-2">
                      <p className="font-medium">NIK {index + 1}: {record?.employeeId}</p>
                      <p className="text-muted-foreground">Present {record?.presentCount} • Total {record?.totalRecords}</p>
                    </div>
                  ))}
                  {row.records.length > 2 ? <p className="text-muted-foreground">+{row.records.length - 2} NIK lainnya</p> : null}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div style={widthOwnerStyle}>
          <div className="sticky top-0 z-10 grid border-b bg-background text-xs font-medium text-muted-foreground shadow-sm" style={sharedGridStyle}>
            <div className="border-r px-3 py-2">Employee Name</div>
            <div className="border-r px-3 py-2">Employee ID 1</div>
            <div className="border-r px-3 py-2 text-right">Present 1</div>
            <div className="border-r px-3 py-2 text-right">Total 1</div>
            <div className="border-r px-3 py-2">Employee ID 2</div>
            <div className="border-r px-3 py-2 text-right">Present 2</div>
            <div className="border-r px-3 py-2 text-right">Total 2</div>
            <div className="px-3 py-2">Sisa NIK</div>
          </div>
          <div className="relative" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
            {virtualRows.map((virtualRow) => {
              const row = rows[virtualRow.index]
              const first = row.records[0]
              const second = row.records[1]
              return (
                <div key={row.normalizedName} className="absolute left-0 right-0 top-0 grid border-b bg-background text-xs" style={{ ...sharedGridStyle, transform: `translateY(${virtualRow.start}px)`, height: `${virtualRow.size}px` }}>
                  <div className="border-r px-3 py-2">{row.employeeName}</div>
                  <div className="border-r px-3 py-2 font-medium whitespace-nowrap">{first?.employeeId || "-"}</div>
                  <div className="border-r px-3 py-2 text-right tabular-nums">{first?.presentCount ?? 0}</div>
                  <div className="border-r px-3 py-2 text-right tabular-nums">{first?.totalRecords ?? 0}</div>
                  <div className="border-r px-3 py-2 font-medium whitespace-nowrap">{second?.employeeId || "-"}</div>
                  <div className="border-r px-3 py-2 text-right tabular-nums">{second?.presentCount ?? 0}</div>
                  <div className="border-r px-3 py-2 text-right tabular-nums">{second?.totalRecords ?? 0}</div>
                  <div className="px-3 py-2 text-muted-foreground">{row.records.slice(2).map((record) => record.employeeId).join(" | ") || "-"}</div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function FuzzyMatchTable({
  rows,
  isMobile,
  selectedKeys,
  allVisibleSelected,
  acceptedIds,
  skippedIds,
  autoAcceptedIds,
  onToggle,
  onToggleAll,
  onAccept,
  onSkip,
}: {
  rows: FuzzyMatchCandidate[]
  isMobile: boolean
  selectedKeys: string[]
  allVisibleSelected: boolean
  acceptedIds: string[]
  skippedIds: string[]
  autoAcceptedIds: string[]
  onToggle: (id: string, checked: boolean) => void
  onToggleAll: (checked: boolean) => void
  onAccept: (id: string) => void
  onSkip: (id: string) => void
}) {
  const parentRef = useRef<HTMLDivElement | null>(null)
  const widthOwnerStyle = useMemo(() => ({ width: "max-content", minWidth: "max(100%, 1120px)" }), [])
  const sharedGridStyle = useMemo(
    () => ({
      gridTemplateColumns: "48px 220px 160px 220px 160px 100px 180px 140px",
      width: "100%",
    }),
    [],
  )
  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => (isMobile ? 184 : 56),
    overscan: 8,
  })
  const virtualRows = rowVirtualizer.getVirtualItems()

  if (rows.length === 0) {
    return <div className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground">Tidak ada kandidat pencocokan nama.</div>
  }

  return (
    <div ref={parentRef} className="h-full overflow-auto" style={{ contain: "strict" }}>
      {isMobile ? (
        <div className="relative px-3 py-3" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
          {virtualRows.map((virtualRow) => {
            const row = rows[virtualRow.index]
            const checked = selectedKeys.includes(row.id)
            const status = getFuzzyReviewStatus(row.id, acceptedIds, skippedIds, autoAcceptedIds)
            return (
              <div
                key={row.id}
                className={cn("absolute left-3 right-3 top-0 rounded-lg border p-3", getFuzzyReviewRowClassName(status))}
                style={{ transform: `translateY(${virtualRow.start}px)`, height: `${virtualRow.size - 8}px` }}
              >
                <div className="flex items-start gap-3">
                  <Checkbox checked={checked} onCheckedChange={(nextChecked) => onToggle(row.id, Boolean(nextChecked))} aria-label={`Pilih kandidat ${row.systemName}`} />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="truncate text-sm font-medium">{row.systemName} <span className="text-muted-foreground">↔</span> {row.manualName}</p>
                    <p className="text-xs text-muted-foreground">{row.systemId || "-"} • {row.manualId || "-"}</p>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant="secondary">{Math.round(row.similarity * 100)}%</Badge>
                      <Badge variant="outline" className={cn("gap-1 text-[10px]", getFuzzyReviewStatusBadgeClassName(status))}>
                        {status === "matched" || status === "matched-auto" ? <Check className="h-3 w-3" /> : status === "skipped" ? <X className="h-3 w-3" /> : null}
                        {getFuzzyReviewStatusLabel(status)}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">{row.reason}</p>
                  </div>
                </div>
                <div className="mt-3 flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onAccept(row.id)}
                    className={cn(
                      "h-8 gap-1.5 text-xs",
                      (status === "matched" || status === "matched-auto") && "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100",
                    )}
                  >
                    <Check className="h-3.5 w-3.5" /> {status === "matched-auto" ? "Auto" : "Match"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onSkip(row.id)}
                    className={cn(
                      "h-8 gap-1.5 text-xs",
                      status === "skipped" && "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100",
                    )}
                  >
                    <X className="h-3.5 w-3.5" /> {status === "matched-auto" ? "Batal" : "Skip"}
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div style={widthOwnerStyle}>
          <div className="sticky top-0 z-10 grid border-b bg-background text-xs font-medium text-muted-foreground shadow-sm" style={sharedGridStyle}>
            <div className="flex items-center justify-center border-r px-2 py-2">
              <Checkbox checked={allVisibleSelected} onCheckedChange={(checked) => onToggleAll(Boolean(checked))} aria-label="Pilih semua kandidat yang terlihat" />
            </div>
            <div className="border-r px-3 py-2">System Name</div>
            <div className="border-r px-3 py-2">System ID</div>
            <div className="border-r px-3 py-2">Manual Name</div>
            <div className="border-r px-3 py-2">Manual ID</div>
            <div className="border-r px-3 py-2 text-right">Similarity</div>
            <div className="border-r px-3 py-2">Status</div>
            <div className="px-3 py-2 text-right">Aksi</div>
          </div>
          <div className="relative" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
            {virtualRows.map((virtualRow) => {
              const row = rows[virtualRow.index]
              const checked = selectedKeys.includes(row.id)
              const status = getFuzzyReviewStatus(row.id, acceptedIds, skippedIds, autoAcceptedIds)
              return (
                <div
                  key={row.id}
                  className={cn("absolute left-0 right-0 top-0 grid border-b text-xs", getFuzzyReviewRowClassName(status))}
                  style={{ ...sharedGridStyle, transform: `translateY(${virtualRow.start}px)`, height: `${virtualRow.size}px` }}
                >
                  <div className="flex items-center justify-center border-r px-2 py-2">
                    <Checkbox checked={checked} onCheckedChange={(nextChecked) => onToggle(row.id, Boolean(nextChecked))} aria-label={`Pilih kandidat ${row.systemName}`} />
                  </div>
                  <div className="border-r px-3 py-2">{row.systemName}</div>
                  <div className="border-r px-3 py-2 font-medium whitespace-nowrap">{row.systemId || "-"}</div>
                  <div className="border-r px-3 py-2">{row.manualName}</div>
                  <div className="border-r px-3 py-2 font-medium whitespace-nowrap">{row.manualId || "-"}</div>
                  <div className="border-r px-3 py-2 text-right tabular-nums">{Math.round(row.similarity * 100)}%</div>
                  <div className="border-r px-3 py-2">
                    <Badge variant="outline" className={cn("gap-1 text-[10px]", getFuzzyReviewStatusBadgeClassName(status))}>
                      {status === "matched" || status === "matched-auto" ? <Check className="h-3 w-3" /> : status === "skipped" ? <X className="h-3 w-3" /> : null}
                      {getFuzzyReviewStatusLabel(status)}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-end gap-2 px-3 py-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onAccept(row.id)}
                      className={cn(
                        "h-7 gap-1 px-2 text-[11px]",
                        (status === "matched" || status === "matched-auto") && "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100",
                      )}
                    >
                      <Check className="h-3 w-3" /> {status === "matched-auto" ? "Auto" : "Match"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onSkip(row.id)}
                      className={cn(
                        "h-7 gap-1 px-2 text-[11px]",
                        status === "skipped" && "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100",
                      )}
                    >
                      <X className="h-3 w-3" /> {status === "matched-auto" ? "Batal" : "Skip"}
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
