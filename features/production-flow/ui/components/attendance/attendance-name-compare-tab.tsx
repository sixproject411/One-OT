"use client"

import * as XLSX from "xlsx-js-style"
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { useVirtualizer } from "@tanstack/react-virtual"
import { AlertTriangle, Check, Database, FileSpreadsheet, GitCompareArrows, Link2, Loader2, RefreshCcw, Search, UserX, Users, X } from "lucide-react"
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
  buildAttendanceNameMappingId,
  deleteAttendanceNameMapping,
  deleteAttendanceNameMappingsBatch,
  saveAttendanceNameMapping,
  saveAttendanceNameMappingsBatch,
  subscribeAttendanceNameMappings,
  type AttendanceNameMappingRecord,
  type AttendanceNameMappingSavedBy,
} from "@/features/production-flow/data/attendance/attendance-name-mapping-firestore"
import { subscribeAttendanceByMonth, type AttendanceSavedDocument } from "@/features/production-flow/data/attendance/attendance-firestore"
import {
  deleteAttendanceHlIdMapping,
  deleteAttendanceHlIdMappingsBatch,
  saveAttendanceHlIdMapping,
  subscribeAttendanceHlIdMappings,
  type AttendanceHlIdMappingRecord,
} from "@/features/production-flow/data/attendance/attendance-hl-id-mapping-firestore"
import { subscribeAttendanceManualByMonth, type AttendanceManualSavedDocument } from "@/features/production-flow/data/attendance/attendance-manual-firestore"
import {
  buildDateFormattedAoA,
  buildExportBaseFilename,
  buildSanitizedCsv,
  downloadTextFile,
  sanitizeSheetNameForExcel,
  type CellValue,
} from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import {
  type NameMappingPair,
  buildCategoryAnomalies,
  buildDuplicateNikRecords,
  buildFuzzyMatchCandidates,
  buildManualOnlyNames,
  mergeSystemNameRowsByNormalizedName,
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
} from "@/features/production-flow/ui/lib/attendance/attendance-name-compare"
import {
  buildExcludedDirectCompareEmployeeSummary,
  type ExcludedDirectCompareEmployeeRow,
} from "@/features/production-flow/ui/lib/attendance/attendance-raw-compare"
import { useIsMobile } from "@/hooks/use-mobile"
import { useAuth } from "@/lib/firebase/auth-context"
import { cn } from "@/lib/utils"

interface AttendanceNameCompareTabProps {
  projectId: string
  reportMonthKey: string
}

type SelisihDetailFilter = "all" | SelisihAttendanceDetailRow["resultType"]

type NameMappingFocusSide = "system" | "manual"

function getNameSuggestionTypeLabel(matchType: FuzzyMatchCandidate["matchType"]): string {
  return matchType === "same-id" ? "NIK Sama" : "Fuzzy"
}

function getNameSuggestionTypeBadgeClassName(matchType: FuzzyMatchCandidate["matchType"]): string {
  return matchType === "same-id"
    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
    : "border-violet-200 bg-violet-50 text-violet-700"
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
  const [nameMappings, setNameMappings] = useState<AttendanceNameMappingRecord[]>([])
  const [hlIdMappings, setHlIdMappings] = useState<AttendanceHlIdMappingRecord[]>([])
  const [systemSearch, setSystemSearch] = useState("")
  const [manualSearch, setManualSearch] = useState("")
  const [mappingSystemSearch, setMappingSystemSearch] = useState("")
  const [mappingManualSearch, setMappingManualSearch] = useState("")
  const [mappingSavedSearch, setMappingSavedSearch] = useState("")
  const [mappingSuggestionSearch, setMappingSuggestionSearch] = useState("")
  const [selectedMappingSystemId, setSelectedMappingSystemId] = useState("")
  const [selectedMappingManualName, setSelectedMappingManualName] = useState("")
  const [mappingFocusSide, setMappingFocusSide] = useState<NameMappingFocusSide>("system")
  const [autoMapSameIdEnabled, setAutoMapSameIdEnabled] = useState(false)
  const [selisihSearch, setSelisihSearch] = useState("")
  const [selectedSelisihDate, setSelectedSelisihDate] = useState("")
  const [selisihDetailFilter, setSelisihDetailFilter] = useState<SelisihDetailFilter>("all")
  const [systemOnlySearch, setSystemOnlySearch] = useState("")
  const [manualOnlySearch, setManualOnlySearch] = useState("")
  const [excludedSearch, setExcludedSearch] = useState("")
  const [duplicateSearch, setDuplicateSearch] = useState("")
  const [isSavingNameMapping, setIsSavingNameMapping] = useState(false)
  const [isResettingNameMappings, setIsResettingNameMappings] = useState(false)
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
  const [isExportingNameMappingsCsv, setIsExportingNameMappingsCsv] = useState(false)
  const [isExportingNameMappingsExcel, setIsExportingNameMappingsExcel] = useState(false)
  const [isExportingMappingSuggestionsCsv, setIsExportingMappingSuggestionsCsv] = useState(false)
  const [isExportingMappingSuggestionsExcel, setIsExportingMappingSuggestionsExcel] = useState(false)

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
    return subscribeAttendanceNameMappings(projectId, setNameMappings)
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
  const mergedSystemNames = useMemo(() => mergeSystemNameRowsByNormalizedName(systemNames), [systemNames])
  const manualNames = useMemo(() => buildUniqueManualNames(scopedManual?.aoa ?? null), [scopedManual?.aoa])
  const excludedRows = useMemo(
    () => buildExcludedDirectCompareEmployeeSummary(scopedAttendance?.aoa ?? null),
    [scopedAttendance?.aoa],
  )
  const duplicateNikRows = useMemo(() => buildDuplicateNikRecords(scopedAttendance?.aoa ?? null), [scopedAttendance?.aoa])
  const mappedPairs = useMemo<NameMappingPair[]>(() => {
    return nameMappings.map((row) => ({
      systemNormalizedName: row.systemNormalizedName,
      manualNormalizedName: row.manualNormalizedName,
    }))
  }, [nameMappings])
  const stats = useMemo(
    () => buildNameCompareStats(mergedSystemNames, manualNames, mappedPairs),
    [manualNames, mappedPairs, mergedSystemNames],
  )
  const systemOnlyRows = useMemo(
    () => buildSystemOnlyNames(mergedSystemNames, manualNames, mappedPairs),
    [manualNames, mappedPairs, mergedSystemNames],
  )
  const manualOnlyRows = useMemo(
    () => buildManualOnlyNames(systemNames, manualNames, mappedPairs),
    [manualNames, mappedPairs, systemNames],
  )
  const categoryAnomalies = useMemo(() => buildCategoryAnomalies(scopedManual?.aoa ?? null), [scopedManual?.aoa])
  const selisihAttendance = useMemo(
    () => buildSelisihAttendance(scopedAttendance?.aoa ?? null, scopedManual?.aoa ?? null, mappedPairs),
    [mappedPairs, scopedAttendance?.aoa, scopedManual?.aoa],
  )
  const effectiveSelectedSelisihDate = useMemo(() => {
    if (selectedSelisihDate && selisihAttendance.allDates.includes(selectedSelisihDate)) return selectedSelisihDate
    return ""
  }, [selectedSelisihDate, selisihAttendance.allDates])

  const filteredSystemNames = useMemo(() => {
    const query = systemSearch.trim().toLowerCase()
    if (!query) return mergedSystemNames
    return mergedSystemNames.filter((row) => {
      return [row.employeeId, row.employeeName, row.workGroupName, row.employmentStatus, row.jobTitleName]
        .join(" ")
        .toLowerCase()
        .includes(query)
    })
  }, [mergedSystemNames, systemSearch])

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

  const mergedMappingSystemRows = useMemo(() => mergeSystemNameRowsByNormalizedName(systemOnlyRows), [systemOnlyRows])

  const filteredMappingSystemRows = useMemo(() => {
    const query = mappingSystemSearch.trim().toLowerCase()
    if (!query) return mergedMappingSystemRows
    return mergedMappingSystemRows.filter((row) => {
      return [row.employeeId, row.employeeName, row.normalizedName, row.workGroupName, row.employmentStatus, row.jobTitleName]
        .join(" ")
        .toLowerCase()
        .includes(query)
    })
  }, [mappingSystemSearch, mergedMappingSystemRows])

  const filteredMappingManualRows = useMemo(() => {
    const query = mappingManualSearch.trim().toLowerCase()
    if (!query) return manualOnlyRows
    return manualOnlyRows.filter((row) => {
      return [row.employeeId, row.employeeName, row.normalizedName, row.category, row.section, row.regu, row.line]
        .join(" ")
        .toLowerCase()
        .includes(query)
    })
  }, [manualOnlyRows, mappingManualSearch])

  const selectedMappingSystemRow = useMemo(
    () => mergedMappingSystemRows.find((row) => row.normalizedName === selectedMappingSystemId) ?? null,
    [mergedMappingSystemRows, selectedMappingSystemId],
  )

  const selectedMappingManualRow = useMemo(
    () => manualOnlyRows.find((row) => row.normalizedName === selectedMappingManualName) ?? null,
    [manualOnlyRows, selectedMappingManualName],
  )

  const mappingSuggestions = useMemo(() => buildFuzzyMatchCandidates(mergedMappingSystemRows, manualOnlyRows, 0.4), [manualOnlyRows, mergedMappingSystemRows])

  const focusedSuggestionRows = useMemo(() => {
    const sourceRows = mappingFocusSide === "system"
      ? selectedMappingSystemRow
        ? mappingSuggestions.filter((row) => row.systemNormalizedName === selectedMappingSystemRow.normalizedName)
        : []
      : selectedMappingManualRow
        ? mappingSuggestions.filter((row) => row.manualNormalizedName === selectedMappingManualRow.normalizedName)
        : []

    const query = mappingSuggestionSearch.trim().toLowerCase()
    if (!query) return sourceRows
    return sourceRows.filter((row) => {
      return [row.systemName, row.systemId, row.manualName, row.manualId, row.reason]
        .join(" ")
        .toLowerCase()
        .includes(query)
    })
  }, [mappingFocusSide, mappingSuggestionSearch, mappingSuggestions, selectedMappingManualRow, selectedMappingSystemRow])

  const filteredNameMappings = useMemo(() => {
    const query = mappingSavedSearch.trim().toLowerCase()
    if (!query) return nameMappings
    return nameMappings.filter((row) => {
      return [
        row.systemId,
        row.systemName,
        row.systemNormalizedName,
        row.manualId,
        row.manualName,
        row.manualNormalizedName,
        row.createdBy?.fullName ?? "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(query)
    })
  }, [mappingSavedSearch, nameMappings])

  const sameIdSuggestionCount = useMemo(
    () => mappingSuggestions.filter((row) => row.matchType === "same-id").length,
    [mappingSuggestions],
  )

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

  const nameMappingsExportAoa = useMemo<CellValue[][]>(() => {
    const header: CellValue[] = [
      "System Name",
      "System Normalized Name",
      "System ID",
      "Manual Name",
      "Manual Normalized Name",
      "Manual ID",
      "Similarity",
      "Created By",
      "Created At",
    ]
    const rows = filteredNameMappings.map((row) => [
      row.systemName,
      row.systemNormalizedName,
      row.systemId || "-",
      row.manualName,
      row.manualNormalizedName,
      row.manualId || "-",
      row.similarityScore === null ? "-" : Number((row.similarityScore * 100).toFixed(0)),
      row.createdBy?.fullName || row.createdBy?.uid || "-",
      row.createdAt ?? null,
    ])
    return [header, ...rows]
  }, [filteredNameMappings])

  const mappingSuggestionsExportAoa = useMemo<CellValue[][]>(() => {
    const header: CellValue[] = ["System Name", "System ID", "Manual Name", "Manual ID", "Similarity", "Type", "Reason"]
    const rows = focusedSuggestionRows.map((row) => [
      row.systemName,
      row.systemId || "-",
      row.manualName,
      row.manualId || "-",
      Number((row.similarity * 100).toFixed(0)),
      getNameSuggestionTypeLabel(row.matchType),
      row.reason,
    ])
    return [header, ...rows]
  }, [focusedSuggestionRows])

  const nameMappingSavedBy = useMemo<AttendanceNameMappingSavedBy | null>(() => {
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
    return candidate.systemId
      .split("|")
      .map((value) => value.trim())
      .filter(Boolean)[0] ?? ""
  }

  function getPrimarySystemIdFromValue(systemId: string): string {
    return systemId
      .split("|")
      .map((value) => value.trim())
      .filter(Boolean)[0] ?? ""
  }

  async function syncHlMappingForNameMapping(params: {
    systemId: string
    systemName: string
    manualId: string
    manualName: string
    similarityScore: number | null
  }): Promise<boolean> {
    const systemId = getPrimarySystemIdFromValue(params.systemId)
    const manualId = params.manualId.trim()
    if (!systemId || !manualId || manualId === "-") return true

    const existingSystemMapping = hlIdMappings.find((row) => row.systemId === systemId)
    if (existingSystemMapping && existingSystemMapping.manualId !== manualId) {
      toast.warning(`System ID ${systemId} sudah punya mapping HL ke ${existingSystemMapping.manualId}. Auto-sync dilewati.`)
      return false
    }

    const existingManualMapping = hlIdMappings.find((row) => row.manualId === manualId && row.systemId !== systemId)
    if (existingManualMapping) {
      toast.warning(`Manual ID ${manualId} sudah dipakai oleh ${existingManualMapping.systemId}. Auto-sync dilewati.`)
      return false
    }

    if (existingSystemMapping && existingSystemMapping.manualId === manualId) return true

    const result = await saveAttendanceHlIdMapping(projectId, {
      systemId,
      systemName: params.systemName,
      manualId,
      manualName: params.manualName,
      similarityScore: params.similarityScore,
      createdBy: nameMappingSavedBy,
    })
    if (result.error) {
      toast.error(result.error)
      return false
    }
    return true
  }

  async function syncHlMappingRemovalForRecord(record: AttendanceNameMappingRecord): Promise<void> {
    const systemId = getPrimarySystemIdFromValue(record.systemId)
    const manualId = record.manualId.trim()
    if (!systemId || !manualId || manualId === "-") return

    const existingSystemMapping = hlIdMappings.find((row) => row.systemId === systemId)
    if (!existingSystemMapping || existingSystemMapping.manualId !== manualId) return

    const result = await deleteAttendanceHlIdMapping(projectId, systemId)
    if (result.error) toast.error(result.error)
  }

  useEffect(() => {
    if (!autoMapSameIdEnabled || !user) return

    const missingAutoMappings = mappingSuggestions
      .filter((row) => row.matchType === "same-id")
      .filter((row) => !nameMappings.some((mapping) => mapping.id === buildAttendanceNameMappingId(row.systemNormalizedName, row.manualNormalizedName)))

    if (missingAutoMappings.length === 0) return

    void saveAttendanceNameMappingsBatch(
      projectId,
      missingAutoMappings.map((row) => ({
        systemNormalizedName: row.systemNormalizedName,
        systemName: row.systemName,
        systemId: getPrimarySystemId(row),
        manualNormalizedName: row.manualNormalizedName,
        manualName: row.manualName,
        manualId: row.manualId,
        similarityScore: row.similarity,
        createdBy: nameMappingSavedBy,
      })),
    ).then((result) => {
      if (result.error) toast.error(result.error)
    })
  }, [autoMapSameIdEnabled, mappingSuggestions, nameMappingSavedBy, nameMappings, projectId, user])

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

  async function handleExportNameMappingsCsv() {
    if (nameMappingsExportAoa.length <= 1 || isExportingNameMappingsCsv) return
    setIsExportingNameMappingsCsv(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportCsv(nameMappingsExportAoa, buildExportBaseFilename(exportSourceFileName, "Nama Mapping Tersimpan"))
    setIsExportingNameMappingsCsv(false)
    toast.success("CSV Mapping Tersimpan berhasil di-export")
  }

  async function handleExportNameMappingsExcel() {
    if (nameMappingsExportAoa.length <= 1 || isExportingNameMappingsExcel) return
    setIsExportingNameMappingsExcel(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportExcel(nameMappingsExportAoa, buildExportBaseFilename(exportSourceFileName, "Nama Mapping Tersimpan"), "Nama Mapping Tersimpan")
    setIsExportingNameMappingsExcel(false)
    toast.success("Excel Mapping Tersimpan berhasil di-export")
  }

  async function handleExportMappingSuggestionsCsv() {
    if (mappingSuggestionsExportAoa.length <= 1 || isExportingMappingSuggestionsCsv) return
    setIsExportingMappingSuggestionsCsv(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportCsv(mappingSuggestionsExportAoa, buildExportBaseFilename(exportSourceFileName, "Nama Kandidat Mapping"))
    setIsExportingMappingSuggestionsCsv(false)
    toast.success("CSV Kandidat Mapping berhasil di-export")
  }

  async function handleExportMappingSuggestionsExcel() {
    if (mappingSuggestionsExportAoa.length <= 1 || isExportingMappingSuggestionsExcel) return
    setIsExportingMappingSuggestionsExcel(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportExcel(mappingSuggestionsExportAoa, buildExportBaseFilename(exportSourceFileName, "Nama Kandidat Mapping"), "Nama Kandidat Mapping")
    setIsExportingMappingSuggestionsExcel(false)
    toast.success("Excel Kandidat Mapping berhasil di-export")
  }

  async function handleSaveNameMapping(params?: {
    systemRow?: SystemNameRecord | null
    manualRow?: ManualNameRecord | null
    similarityScore?: number | null
  }) {
    if (!user) {
      toast.error("User login tidak ditemukan.")
      return
    }
    const systemRow = params?.systemRow ?? selectedMappingSystemRow
    const manualRow = params?.manualRow ?? selectedMappingManualRow
    if (!systemRow || !manualRow) {
      toast.error("Pilih 1 nama system dan 1 nama manual terlebih dahulu.")
      return
    }

    setIsSavingNameMapping(true)
    try {
      const conflictingIds = Array.from(
        new Set(
          nameMappings
            .filter((row) => {
              const sameSystem = row.systemNormalizedName === systemRow.normalizedName && row.manualNormalizedName !== manualRow.normalizedName
              const sameManual = row.manualNormalizedName === manualRow.normalizedName && row.systemNormalizedName !== systemRow.normalizedName
              return sameSystem || sameManual
            })
            .map((row) => row.id),
        ),
      )

      if (conflictingIds.length > 0) {
        const deleteResult = await deleteAttendanceNameMappingsBatch(projectId, conflictingIds)
        if (deleteResult.error) {
          toast.error(deleteResult.error)
          return
        }
      }

      const saveResult = await saveAttendanceNameMapping(projectId, {
        systemNormalizedName: systemRow.normalizedName,
        systemName: systemRow.employeeName,
        systemId: systemRow.employeeId,
        manualNormalizedName: manualRow.normalizedName,
        manualName: manualRow.employeeName,
        manualId: manualRow.employeeId || "-",
        similarityScore: params?.similarityScore ?? null,
        createdBy: nameMappingSavedBy,
      })

      if (saveResult.error) {
        toast.error(saveResult.error)
        return
      }

      await syncHlMappingForNameMapping({
        systemId: getPrimarySystemIdFromValue(systemRow.employeeId),
        systemName: systemRow.employeeName,
        manualId: manualRow.employeeId || "-",
        manualName: manualRow.employeeName,
        similarityScore: params?.similarityScore ?? null,
      })

      setSelectedMappingSystemId("")
      setSelectedMappingManualName("")
      setMappingSuggestionSearch("")
      toast.success(`Mapping nama ${systemRow.employeeName} ↔ ${manualRow.employeeName} berhasil disimpan.`)
    } finally {
      setIsSavingNameMapping(false)
    }
  }

  async function handleDeleteNameMapping(record: AttendanceNameMappingRecord) {
    const result = await deleteAttendanceNameMapping(projectId, record.systemNormalizedName, record.manualNormalizedName)
    if (result.error) {
      toast.error(result.error)
      return
    }
    await syncHlMappingRemovalForRecord(record)
    toast.success(`Mapping ${record.systemName} ↔ ${record.manualName} dihapus.`)
  }

  async function handleResetAllNameMappings() {
    if (nameMappings.length === 0) return
    setIsResettingNameMappings(true)
    try {
      const deleteMappingsResult = await deleteAttendanceNameMappingsBatch(projectId, nameMappings.map((row) => row.id))
      if (deleteMappingsResult.error) {
        toast.error(deleteMappingsResult.error)
        return
      }

      const removableHlSystemIds = Array.from(
        new Set(
          nameMappings
            .filter((row) => {
              return hlIdMappings.some((hlRow) => hlRow.systemId === row.systemId && hlRow.manualId === row.manualId)
            })
            .map((row) => row.systemId)
            .filter(Boolean),
        ),
      )

      if (removableHlSystemIds.length > 0) {
        const deleteHlResult = await deleteAttendanceHlIdMappingsBatch(projectId, removableHlSystemIds)
        if (deleteHlResult.error) {
          toast.error(deleteHlResult.error)
          return
        }
      }

      setSelectedMappingSystemId("")
      setSelectedMappingManualName("")
      toast.success("Semua mapping nama berhasil di-reset.")
    } finally {
      setIsResettingNameMappings(false)
    }
  }

  function handleSelectMappingSystem(normalizedName: string) {
    setMappingFocusSide("system")
    setSelectedMappingSystemId((current) => current === normalizedName ? "" : normalizedName)
  }

  function handleSelectMappingManual(normalizedName: string) {
    setMappingFocusSide("manual")
    setSelectedMappingManualName((current) => current === normalizedName ? "" : normalizedName)
  }

  async function handleMapFromSuggestion(candidate: FuzzyMatchCandidate) {
    const systemRow = systemOnlyRows.find((row) => row.normalizedName === candidate.systemNormalizedName) ?? null
    const manualRow = manualOnlyRows.find((row) => row.normalizedName === candidate.manualNormalizedName) ?? null
    await handleSaveNameMapping({ systemRow, manualRow, similarityScore: candidate.similarity })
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
                Database nama karyawan yang sudah disanitasi dari source system dan manual, lengkap dengan area unresolved, duplikat NIK, dan mapping manual dua arah.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Badge variant="secondary">System: {mergedSystemNames.length}</Badge>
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

      <Tabs defaultValue="system" className="space-y-4">
        <TabsList className="flex h-auto w-full justify-start gap-2 overflow-x-auto rounded-lg bg-muted/60 p-1 sm:w-auto">
          <TabsTrigger value="system" className="gap-1.5 text-xs sm:text-sm">
            <Database className="h-3.5 w-3.5" /> Database System
          </TabsTrigger>
          <TabsTrigger value="manual" className="gap-1.5 text-xs sm:text-sm">
            <Database className="h-3.5 w-3.5" /> Database Manual
            {categoryAnomalies.length > 0 ? <Badge variant="destructive" className="ml-1 px-1.5 py-0 text-[10px]">{categoryAnomalies.length}</Badge> : null}
          </TabsTrigger>
          <TabsTrigger value="excluded" className="gap-1.5 text-xs sm:text-sm">
            <UserX className="h-3.5 w-3.5" /> Excluded
            {excludedRows.length > 0 ? <Badge variant="destructive" className="ml-1 px-1.5 py-0 text-[10px]">{excludedRows.length}</Badge> : null}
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
                  <CardDescription>Nama unik dari fingerprint/system attendance yang sudah dinormalisasi dan dideduplikasi per nama.</CardDescription>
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

        <TabsContent value="excluded" className="mt-0">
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

        <TabsContent value="fuzzy-match" className="mt-0 space-y-4">
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <CardTitle className="text-base">Pencocokan Nama Manual</CardTitle>
                  <CardDescription>
                    Pilih nama dari tabel system dan manual, lalu simpan mapping secara manual. Fuzzy hanya dipakai sebagai bantuan rekomendasi untuk nama yang sedang dipilih.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="outline">Mapped: {nameMappings.length}</Badge>
                  <Badge variant="secondary">System Belum Match: {systemOnlyRows.length}</Badge>
                  <Badge variant="secondary">Manual Belum Match: {manualOnlyRows.length}</Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                <div className="rounded-lg border bg-muted/20 p-3">
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="auto-map-same-id"
                      checked={autoMapSameIdEnabled}
                      onCheckedChange={(checked) => setAutoMapSameIdEnabled(Boolean(checked))}
                    />
                    <Label htmlFor="auto-map-same-id" className="cursor-pointer text-sm font-medium">
                      Auto-map jika NIK system dan manual sama
                    </Label>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Jika aktif, pasangan unresolved dengan NIK yang identik akan langsung dibuatkan mapping. Saat nonaktif, semua mapping tetap manual.
                  </p>
                  {sameIdSuggestionCount > 0 ? (
                    <p className="mt-2 text-xs text-emerald-700">Terdeteksi {sameIdSuggestionCount} kandidat NIK sama.</p>
                  ) : null}
                </div>
                <div className="rounded-lg border bg-muted/20 p-3">
                  <p className="text-sm font-medium">Aksi Cepat</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      className="h-8 gap-1.5"
                      disabled={!selectedMappingSystemRow || !selectedMappingManualRow || isSavingNameMapping}
                      onClick={() => void handleSaveNameMapping()}
                    >
                      {isSavingNameMapping ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
                      Simpan Mapping Terpilih
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1.5"
                      disabled={nameMappings.length === 0 || isResettingNameMappings}
                      onClick={() => void handleResetAllNameMappings()}
                    >
                      {isResettingNameMappings ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCcw className="h-3.5 w-3.5" />}
                      Reset Semua Mapping
                    </Button>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {selectedMappingSystemRow || selectedMappingManualRow
                      ? `${selectedMappingSystemRow ? `System: ${selectedMappingSystemRow.employeeName}` : "System belum dipilih"} • ${selectedMappingManualRow ? `Manual: ${selectedMappingManualRow.employeeName}` : "Manual belum dipilih"}`
                      : "Belum ada nama yang dipilih."}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Database System Belum Match</CardTitle>
                <CardDescription>Pilih nama system yang ingin dipetakan ke manual.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-1">
                  <Label className="text-xs">Cari System Unresolved</Label>
                  <div className="relative max-w-xl">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input value={mappingSystemSearch} onChange={(event) => setMappingSystemSearch(event.target.value)} placeholder="Cari ID, nama, work group, job title..." className="h-9 pl-8 text-xs" />
                  </div>
                </div>
                <div className="overflow-hidden rounded-md border bg-background h-[42vh] min-h-[280px] max-h-[520px] sm:h-[44vh] lg:h-[360px]">
                  <SelectableSystemNameTable
                    rows={filteredMappingSystemRows}
                    isMobile={isMobile}
                    selectedEmployeeId={selectedMappingSystemId}
                    onSelect={handleSelectMappingSystem}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Database Manual Belum Match</CardTitle>
                <CardDescription>Pilih nama manual yang ingin dipetakan ke system.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-1">
                  <Label className="text-xs">Cari Manual Unresolved</Label>
                  <div className="relative max-w-xl">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input value={mappingManualSearch} onChange={(event) => setMappingManualSearch(event.target.value)} placeholder="Cari ID, nama, section, regu, line..." className="h-9 pl-8 text-xs" />
                  </div>
                </div>
                <div className="overflow-hidden rounded-md border bg-background h-[42vh] min-h-[280px] max-h-[520px] sm:h-[44vh] lg:h-[360px]">
                  <SelectableManualNameTable
                    rows={filteredMappingManualRows}
                    isMobile={isMobile}
                    selectedNormalizedName={selectedMappingManualName}
                    onSelect={handleSelectMappingManual}
                  />
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <CardTitle className="text-base">Bantuan Kandidat</CardTitle>
                  <CardDescription>
                    Menampilkan rekomendasi fuzzy untuk nama yang sedang dipilih dari sisi {mappingFocusSide === "system" ? "system" : "manual"}.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={handleExportMappingSuggestionsCsv} disabled={isExportingMappingSuggestionsCsv || mappingSuggestionsExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingMappingSuggestionsCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">CSV</span>
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={handleExportMappingSuggestionsExcel} disabled={isExportingMappingSuggestionsExcel || mappingSuggestionsExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingMappingSuggestionsExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">Excel</span>
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">Cari Kandidat Bantuan</Label>
                <div className="relative max-w-xl">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input value={mappingSuggestionSearch} onChange={(event) => setMappingSuggestionSearch(event.target.value)} placeholder="Cari nama system, manual, alasan, atau NIK..." className="h-9 pl-8 text-xs" />
                </div>
              </div>
              <div className="overflow-hidden rounded-md border bg-background h-[42vh] min-h-[280px] max-h-[520px] sm:h-[44vh] lg:h-[360px]">
                <NameMappingSuggestionTable rows={focusedSuggestionRows} isMobile={isMobile} onMap={handleMapFromSuggestion} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <CardTitle className="text-base">Mapping Tersimpan</CardTitle>
                  <CardDescription>
                    Database mapping nama yang sudah dipilih manual. Mapping ini akan tetap dipakai lagi saat data bulan ini di-refresh atau di-upload ulang.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={handleExportNameMappingsCsv} disabled={isExportingNameMappingsCsv || nameMappingsExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingNameMappingsCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">CSV</span>
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={handleExportNameMappingsExcel} disabled={isExportingNameMappingsExcel || nameMappingsExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingNameMappingsExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">Excel</span>
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">Cari Mapping Tersimpan</Label>
                <div className="relative max-w-xl">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input value={mappingSavedSearch} onChange={(event) => setMappingSavedSearch(event.target.value)} placeholder="Cari nama system, manual, NIK, atau pembuat..." className="h-9 pl-8 text-xs" />
                </div>
              </div>
              <div className="overflow-hidden rounded-md border bg-background h-[42vh] min-h-[280px] max-h-[520px] sm:h-[44vh] lg:h-[360px]">
                <SavedNameMappingTable rows={filteredNameMappings} isMobile={isMobile} onDelete={handleDeleteNameMapping} />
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

function SelectableSystemNameTable({
  rows,
  isMobile,
  selectedEmployeeId,
  onSelect,
}: {
  rows: SystemNameRecord[]
  isMobile: boolean
  selectedEmployeeId: string
  onSelect: (normalizedName: string) => void
}) {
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
    return <div className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground">Tidak ada nama system yang perlu dipetakan.</div>
  }

  return (
    <div ref={parentRef} className="h-full overflow-auto" style={{ contain: "strict" }}>
      {isMobile ? (
        <div className="relative px-3 py-3" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
          {virtualRows.map((virtualRow) => {
            const row = rows[virtualRow.index]
            const active = selectedEmployeeId === row.normalizedName
            return (
              <button
                key={row.normalizedName}
                type="button"
                onClick={() => onSelect(row.normalizedName)}
                className={cn(
                  "absolute left-3 right-3 top-0 rounded-lg border bg-card p-3 text-left transition-colors hover:bg-muted/50",
                  active && "border-primary bg-primary/5",
                )}
                style={{ transform: `translateY(${virtualRow.start}px)`, height: `${virtualRow.size - 8}px` }}
              >
                <p className="truncate text-sm font-medium">{row.employeeName}</p>
                <p className="text-xs text-muted-foreground">{row.employeeId}</p>
                <p className="mt-1 text-xs text-muted-foreground">{row.workGroupName || "-"}</p>
                <p className="text-xs text-muted-foreground">{row.employmentStatus || "-"} • {row.jobTitleName || "-"}</p>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-md bg-muted/60 px-2 py-1.5"><p className="text-muted-foreground">Present</p><p className="font-medium">{row.presentCount}</p></div>
                  <div className="rounded-md bg-muted/60 px-2 py-1.5"><p className="text-muted-foreground">Total</p><p className="font-medium">{row.totalRecords}</p></div>
                </div>
              </button>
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
              const active = selectedEmployeeId === row.normalizedName
              return (
                <button
                  key={row.normalizedName}
                  type="button"
                  onClick={() => onSelect(row.normalizedName)}
                  className={cn(
                    "absolute left-0 right-0 top-0 grid border-b text-left text-xs transition-colors hover:bg-muted/50",
                    active ? "bg-primary/5" : "bg-background",
                  )}
                  style={{ ...sharedGridStyle, transform: `translateY(${virtualRow.start}px)`, height: `${virtualRow.size}px` }}
                >
                  <div className="border-r px-3 py-2 font-medium whitespace-nowrap">{row.employeeId}</div>
                  <div className="border-r px-3 py-2">{row.employeeName}</div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.workGroupName || "-"}</div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.employmentStatus || "-"}</div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.jobTitleName || "-"}</div>
                  <div className="border-r px-3 py-2 text-right tabular-nums">{row.presentCount}</div>
                  <div className="px-3 py-2 text-right tabular-nums">{row.totalRecords}</div>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function SelectableManualNameTable({
  rows,
  isMobile,
  selectedNormalizedName,
  onSelect,
}: {
  rows: ManualNameRecord[]
  isMobile: boolean
  selectedNormalizedName: string
  onSelect: (normalizedName: string) => void
}) {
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
    return <div className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground">Tidak ada nama manual yang perlu dipetakan.</div>
  }

  return (
    <div ref={parentRef} className="h-full overflow-auto" style={{ contain: "strict" }}>
      {isMobile ? (
        <div className="relative px-3 py-3" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
          {virtualRows.map((virtualRow) => {
            const row = rows[virtualRow.index]
            const active = selectedNormalizedName === row.normalizedName
            return (
              <button
                key={row.normalizedName}
                type="button"
                onClick={() => onSelect(row.normalizedName)}
                className={cn(
                  "absolute left-3 right-3 top-0 rounded-lg border bg-card p-3 text-left transition-colors hover:bg-muted/50",
                  active && "border-primary bg-primary/5",
                )}
                style={{ transform: `translateY(${virtualRow.start}px)`, height: `${virtualRow.size - 8}px` }}
              >
                <p className="truncate text-sm font-medium">{row.employeeName}</p>
                <p className="text-xs text-muted-foreground">{row.employeeId || "Tanpa ID"}</p>
                <p className="mt-1 text-xs text-muted-foreground">{row.section || "-"} • {row.regu || "-"} • {row.line || "-"}</p>
                <p className="text-xs text-muted-foreground">{row.category || "-"}</p>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-md bg-muted/60 px-2 py-1.5"><p className="text-muted-foreground">Needs Review</p><p className="font-medium">{row.needsReviewCount}</p></div>
                  <div className="rounded-md bg-muted/60 px-2 py-1.5"><p className="text-muted-foreground">Total</p><p className="font-medium">{row.totalRecords}</p></div>
                </div>
              </button>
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
              const active = selectedNormalizedName === row.normalizedName
              return (
                <button
                  key={row.normalizedName}
                  type="button"
                  onClick={() => onSelect(row.normalizedName)}
                  className={cn(
                    "absolute left-0 right-0 top-0 grid border-b text-left text-xs transition-colors hover:bg-muted/50",
                    active ? "bg-primary/5" : "bg-background",
                  )}
                  style={{ ...sharedGridStyle, transform: `translateY(${virtualRow.start}px)`, height: `${virtualRow.size}px` }}
                >
                  <div className="border-r px-3 py-2 font-medium whitespace-nowrap">{row.employeeId || "-"}</div>
                  <div className="border-r px-3 py-2">{row.employeeName}</div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.category || "-"}</div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.section || "-"}</div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.regu || "-"}</div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.line || "-"}</div>
                  <div className="border-r px-3 py-2 text-right tabular-nums">{row.needsReviewCount}</div>
                  <div className="px-3 py-2 text-right tabular-nums">{row.totalRecords}</div>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function NameMappingSuggestionTable({
  rows,
  isMobile,
  onMap,
}: {
  rows: FuzzyMatchCandidate[]
  isMobile: boolean
  onMap: (candidate: FuzzyMatchCandidate) => void
}) {
  const parentRef = useRef<HTMLDivElement | null>(null)
  const widthOwnerStyle = useMemo(() => ({ width: "max-content", minWidth: "max(100%, 1120px)" }), [])
  const sharedGridStyle = useMemo(
    () => ({
      gridTemplateColumns: "220px 150px 220px 150px 100px 120px 140px",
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
    return <div className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground">Pilih salah satu nama system atau manual untuk melihat kandidat bantuan.</div>
  }

  return (
    <div ref={parentRef} className="h-full overflow-auto" style={{ contain: "strict" }}>
      {isMobile ? (
        <div className="relative px-3 py-3" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
          {virtualRows.map((virtualRow) => {
            const row = rows[virtualRow.index]
            return (
              <div key={row.id} className="absolute left-3 right-3 top-0 rounded-lg border bg-card p-3" style={{ transform: `translateY(${virtualRow.start}px)`, height: `${virtualRow.size - 8}px` }}>
                <p className="truncate text-sm font-medium">{row.systemName} <span className="text-muted-foreground">↔</span> {row.manualName}</p>
                <p className="text-xs text-muted-foreground">{row.systemId || "-"} • {row.manualId || "-"}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Badge variant="secondary">{Math.round(row.similarity * 100)}%</Badge>
                  <Badge variant="outline" className={cn("text-[10px]", getNameSuggestionTypeBadgeClassName(row.matchType))}>
                    {getNameSuggestionTypeLabel(row.matchType)}
                  </Badge>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">{row.reason}</p>
                <Button type="button" size="sm" className="mt-3 h-8 gap-1.5 text-xs" onClick={() => void onMap(row)}>
                  <Link2 className="h-3.5 w-3.5" /> Pakai Mapping Ini
                </Button>
              </div>
            )
          })}
        </div>
      ) : (
        <div style={widthOwnerStyle}>
          <div className="sticky top-0 z-10 grid border-b bg-background text-xs font-medium text-muted-foreground shadow-sm" style={sharedGridStyle}>
            <div className="border-r px-3 py-2">System</div>
            <div className="border-r px-3 py-2">System ID</div>
            <div className="border-r px-3 py-2">Manual</div>
            <div className="border-r px-3 py-2">Manual ID</div>
            <div className="border-r px-3 py-2 text-right">Similarity</div>
            <div className="border-r px-3 py-2">Type</div>
            <div className="px-3 py-2 text-right">Aksi</div>
          </div>
          <div className="relative" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
            {virtualRows.map((virtualRow) => {
              const row = rows[virtualRow.index]
              return (
                <div key={row.id} className="absolute left-0 right-0 top-0 grid border-b bg-background text-xs" style={{ ...sharedGridStyle, transform: `translateY(${virtualRow.start}px)`, height: `${virtualRow.size}px` }}>
                  <div className="border-r px-3 py-2">{row.systemName}</div>
                  <div className="border-r px-3 py-2 font-medium whitespace-nowrap">{row.systemId || "-"}</div>
                  <div className="border-r px-3 py-2">{row.manualName}</div>
                  <div className="border-r px-3 py-2 font-medium whitespace-nowrap">{row.manualId || "-"}</div>
                  <div className="border-r px-3 py-2 text-right tabular-nums">{Math.round(row.similarity * 100)}%</div>
                  <div className="border-r px-3 py-2">
                    <Badge variant="outline" className={cn("text-[10px]", getNameSuggestionTypeBadgeClassName(row.matchType))}>
                      {getNameSuggestionTypeLabel(row.matchType)}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-end px-3 py-2">
                    <Button type="button" size="sm" className="h-7 gap-1 px-2 text-[11px]" onClick={() => void onMap(row)}>
                      <Link2 className="h-3 w-3" /> Pakai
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

function SavedNameMappingTable({
  rows,
  isMobile,
  onDelete,
}: {
  rows: AttendanceNameMappingRecord[]
  isMobile: boolean
  onDelete: (record: AttendanceNameMappingRecord) => void
}) {
  const parentRef = useRef<HTMLDivElement | null>(null)
  const widthOwnerStyle = useMemo(() => ({ width: "max-content", minWidth: "max(100%, 1260px)" }), [])
  const sharedGridStyle = useMemo(
    () => ({
      gridTemplateColumns: "220px 140px 220px 140px 100px 180px 120px",
      width: "100%",
    }),
    [],
  )
  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => (isMobile ? 176 : 56),
    overscan: 8,
  })
  const virtualRows = rowVirtualizer.getVirtualItems()

  if (rows.length === 0) {
    return <div className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground">Belum ada mapping nama yang tersimpan.</div>
  }

  return (
    <div ref={parentRef} className="h-full overflow-auto" style={{ contain: "strict" }}>
      {isMobile ? (
        <div className="relative px-3 py-3" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
          {virtualRows.map((virtualRow) => {
            const row = rows[virtualRow.index]
            return (
              <div key={row.id} className="absolute left-3 right-3 top-0 rounded-lg border bg-card p-3" style={{ transform: `translateY(${virtualRow.start}px)`, height: `${virtualRow.size - 8}px` }}>
                <p className="truncate text-sm font-medium">{row.systemName} <span className="text-muted-foreground">↔</span> {row.manualName}</p>
                <p className="text-xs text-muted-foreground">{row.systemId || "-"} • {row.manualId || "-"}</p>
                <p className="mt-1 text-xs text-muted-foreground">{row.createdBy?.fullName || row.createdBy?.uid || "-"}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Badge variant="secondary">{row.similarityScore === null ? "-" : `${Math.round(row.similarityScore * 100)}%`}</Badge>
                </div>
                <Button type="button" size="sm" variant="outline" className="mt-3 h-8 gap-1.5 text-xs" onClick={() => void onDelete(row)}>
                  <X className="h-3.5 w-3.5" /> Hapus Mapping
                </Button>
              </div>
            )
          })}
        </div>
      ) : (
        <div style={widthOwnerStyle}>
          <div className="sticky top-0 z-10 grid border-b bg-background text-xs font-medium text-muted-foreground shadow-sm" style={sharedGridStyle}>
            <div className="border-r px-3 py-2">System</div>
            <div className="border-r px-3 py-2">System ID</div>
            <div className="border-r px-3 py-2">Manual</div>
            <div className="border-r px-3 py-2">Manual ID</div>
            <div className="border-r px-3 py-2 text-right">Similarity</div>
            <div className="border-r px-3 py-2">Created By</div>
            <div className="px-3 py-2 text-right">Aksi</div>
          </div>
          <div className="relative" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
            {virtualRows.map((virtualRow) => {
              const row = rows[virtualRow.index]
              return (
                <div key={row.id} className="absolute left-0 right-0 top-0 grid border-b bg-background text-xs" style={{ ...sharedGridStyle, transform: `translateY(${virtualRow.start}px)`, height: `${virtualRow.size}px` }}>
                  <div className="border-r px-3 py-2">{row.systemName}</div>
                  <div className="border-r px-3 py-2 font-medium whitespace-nowrap">{row.systemId || "-"}</div>
                  <div className="border-r px-3 py-2">{row.manualName}</div>
                  <div className="border-r px-3 py-2 font-medium whitespace-nowrap">{row.manualId || "-"}</div>
                  <div className="border-r px-3 py-2 text-right tabular-nums">{row.similarityScore === null ? "-" : `${Math.round(row.similarityScore * 100)}%`}</div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.createdBy?.fullName || row.createdBy?.uid || "-"}</div>
                  <div className="flex items-center justify-end px-3 py-2">
                    <Button type="button" size="sm" variant="outline" className="h-7 gap-1 px-2 text-[11px]" onClick={() => void onDelete(row)}>
                      <X className="h-3 w-3" /> Hapus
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
