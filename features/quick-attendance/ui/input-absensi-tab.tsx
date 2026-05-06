"use client"

import { useEffect, useMemo, useState } from "react"
import {
  AlertCircle,
  Check,
  FileCheck2,
  Filter,
  Loader2,
  Pencil,
  RefreshCw,
  Save,
  Search,
  Users,
} from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import {
  subscribeAllocationTypes,
  type AllocationType,
} from "@/features/quick-attendance/data/allocation-type-firestore"
import {
  type DailyAttendanceDetail,
  saveDailyAttendanceDetailsBulk,
  subscribeDailyAttendanceDetailsByHeaderKey,
  type DailyAttendanceDetailFormData,
} from "@/features/quick-attendance/data/daily-attendance-detail-firestore"
import {
  buildDailyAttendanceHeaderId,
  getDailyAttendanceHeader,
  saveDailyAttendanceHeader,
  subscribeDailyAttendanceHeader,
  type DailyAttendanceHeader,
} from "@/features/quick-attendance/data/daily-attendance-header-firestore"
import {
  subscribeAttendanceShifts,
  type AttendanceShift,
} from "@/features/quick-attendance/data/attendance-shift-firestore"
import {
  subscribeAttendanceStatuses,
  type AttendanceStatus,
} from "@/features/quick-attendance/data/attendance-status-firestore"
import {
  subscribeAttendanceTeams,
  type AttendanceTeam,
} from "@/features/quick-attendance/data/attendance-team-firestore"
import {
  subscribeProductionLines,
  type ProductionLine,
} from "@/features/quick-attendance/data/production-line-firestore"
import {
  buildAttendanceRuleMaps,
  calculateAttendanceSummary,
  isExceptionRow,
  recalculateAttendanceDetail,
  validateAttendanceSubmit,
} from "@/features/quick-attendance/lib/attendance-rules"
import { generateDefaultAttendanceData } from "@/features/quick-attendance/lib/generate-attendance-data"
import { useAuth } from "@/lib/firebase/auth-context"
import { useIsMobile } from "@/hooks/use-mobile"
import { cn } from "@/lib/utils"

interface InputAbsensiTabProps {
  projectId: string
}

type BulkDraft = {
  attendanceStatusCode: string
  allocationCode: string
  targetLineCode: string
  note: string
}

const INITIAL_BULK: BulkDraft = {
  attendanceStatusCode: "",
  allocationCode: "",
  targetLineCode: "",
  note: "",
}

const QUICK_STATUS_OPTIONS = [
  { code: "HADIR", label: "Hadir" },
  { code: "S", label: "Sakit" },
  { code: "IJT", label: "IJT" },
  { code: "C", label: "Cuti" },
  { code: "OFF", label: "Off" },
] as const

function formatStatusLabel(code: string, statuses: AttendanceStatus[]): string {
  return statuses.find((item) => item.code === code)?.label ?? code
}

function formatAllocationLabel(code: string | null, allocationTypes: AllocationType[]): string {
  if (!code) return "-"
  return allocationTypes.find((item) => item.code === code)?.label ?? code
}

function formatLineLabel(code: string | null, lines: ProductionLine[]): string {
  if (!code) return "-"
  return lines.find((item) => item.lineCode === code)?.lineName ?? code
}

function formatHeaderStatusLabel(status: DailyAttendanceHeader["status"] | null): string {
  return status === "SUBMITTED" ? "Submitted" : "Draft"
}

function mapDetailToDraft(detail: DailyAttendanceDetail): DailyAttendanceDetailFormData {
  return {
    headerKey: detail.headerKey,
    employeeNo: detail.employeeNo,
    employeeName: detail.employeeName,
    employeeType: detail.employeeType,
    homeLineCode: detail.homeLineCode,
    attendanceStatusCode: detail.attendanceStatusCode,
    workingHours: detail.workingHours,
    allocationCode: detail.allocationCode,
    targetLineCode: detail.targetLineCode,
    note: detail.note,
    isException: detail.isException,
  }
}

function matchesDraftSearch(query: string, detail: DailyAttendanceDetailFormData): boolean {
  if (!query) return true
  const lower = query.toLowerCase()
  return [detail.employeeNo, detail.employeeName, detail.employeeType].some((value) =>
    value.toLowerCase().includes(lower),
  )
}

function buildGeneratedBy(userId: string | undefined, fullName: string | undefined) {
  if (!userId) return null
  return { uid: userId, fullName }
}

function SummaryCard({ label, value }: { label: string; value: number }) {
  return (
    <Card className="gap-2 py-3">
      <CardHeader className="px-4 pb-0">
        <CardDescription className="text-[11px] uppercase tracking-wide">{label}</CardDescription>
      </CardHeader>
      <CardContent className="px-4 pt-0">
        <div className="text-xl font-semibold tabular-nums">{value}</div>
      </CardContent>
    </Card>
  )
}

export function InputAbsensiTab({ projectId }: InputAbsensiTabProps) {
  const isMobile = useIsMobile()
  const { user, userProfile } = useAuth()

  const [lines, setLines] = useState<ProductionLine[]>([])
  const [teams, setTeams] = useState<AttendanceTeam[]>([])
  const [shifts, setShifts] = useState<AttendanceShift[]>([])
  const [statuses, setStatuses] = useState<AttendanceStatus[]>([])
  const [allocationTypes, setAllocationTypes] = useState<AllocationType[]>([])

  const [attendanceDate, setAttendanceDate] = useState(new Date().toISOString().slice(0, 10))
  const [shiftCode, setShiftCode] = useState("")
  const [teamCode, setTeamCode] = useState("")
  const [lineCode, setLineCode] = useState("")

  const [currentHeaderId, setCurrentHeaderId] = useState<string | null>(null)
  const [currentHeader, setCurrentHeader] = useState<DailyAttendanceHeader | null>(null)
  const [persistedDetails, setPersistedDetails] = useState<DailyAttendanceDetailFormData[]>([])
  const [draftDetails, setDraftDetails] = useState<DailyAttendanceDetailFormData[]>([])

  const [loadingMasters, setLoadingMasters] = useState(true)
  const [loadingHeader, setLoadingHeader] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [savingDraft, setSavingDraft] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const [searchQuery, setSearchQuery] = useState("")
  const [exceptionsOnly, setExceptionsOnly] = useState(false)
  const [statusFilters, setStatusFilters] = useState<Set<string>>(new Set())
  const [selectedEmployeeNos, setSelectedEmployeeNos] = useState<Set<string>>(new Set())
  const [bulkDraft, setBulkDraft] = useState<BulkDraft>(INITIAL_BULK)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const [isDirty, setIsDirty] = useState(false)

  const [editingEmployeeNo, setEditingEmployeeNo] = useState<string | null>(null)
  const [mobileEditOpen, setMobileEditOpen] = useState(false)
  const [mobileEditDraft, setMobileEditDraft] = useState<DailyAttendanceDetailFormData | null>(null)

  useEffect(() => {
    const unsubLines = subscribeProductionLines(projectId, (items) => {
      setLines(items.filter((item) => item.isActive))
      setLoadingMasters(false)
    })
    const unsubTeams = subscribeAttendanceTeams(projectId, (items) => setTeams(items.filter((item) => item.isActive)))
    const unsubShifts = subscribeAttendanceShifts(projectId, (items) => setShifts(items.filter((item) => item.isActive)))
    const unsubStatuses = subscribeAttendanceStatuses(projectId, (items) => setStatuses(items.filter((item) => item.isActive)))
    const unsubAllocations = subscribeAllocationTypes(projectId, (items) => setAllocationTypes(items.filter((item) => item.isActive)))

    return () => {
      unsubLines()
      unsubTeams()
      unsubShifts()
      unsubStatuses()
      unsubAllocations()
    }
  }, [projectId])

  useEffect(() => {
    if (!currentHeaderId) return

    setLoadingHeader(true)
    const unsubHeader = subscribeDailyAttendanceHeader(
      projectId,
      currentHeaderId,
      (header) => {
        setCurrentHeader(header)
        setLoadingHeader(false)
      },
      () => setLoadingHeader(false),
    )

    const unsubDetails = subscribeDailyAttendanceDetailsByHeaderKey(projectId, currentHeaderId, (details) => {
      const nextDraft = details.map(mapDetailToDraft)
      setPersistedDetails(nextDraft)
      setDraftDetails((current) => {
        if (!isDirty || current.length === 0 || current[0]?.headerKey !== currentHeaderId) {
          return nextDraft
        }
        return current
      })
    })

    return () => {
      unsubHeader()
      unsubDetails()
    }
  }, [currentHeaderId, isDirty, projectId])

  useEffect(() => {
    if (!currentHeaderId) return
    setSelectedEmployeeNos(new Set())
    setBulkDraft(INITIAL_BULK)
  }, [currentHeaderId])

  const selectedShift = useMemo(
    () => shifts.find((item) => item.shiftCode === shiftCode) ?? null,
    [shiftCode, shifts],
  )

  const ruleMaps = useMemo(
    () => buildAttendanceRuleMaps(statuses, allocationTypes),
    [allocationTypes, statuses],
  )

  const shiftDefaultHours = selectedShift?.defaultWorkingHours ?? 7

  const normalizedDraftDetails = useMemo(
    () =>
      draftDetails.map((detail) => {
        const recalculated = recalculateAttendanceDetail(detail, ruleMaps, shiftDefaultHours)
        return {
          ...recalculated,
          isException: isExceptionRow(recalculated, shiftDefaultHours),
        }
      }),
    [draftDetails, ruleMaps, shiftDefaultHours],
  )

  const summary = useMemo(
    () => calculateAttendanceSummary(normalizedDraftDetails, ruleMaps),
    [normalizedDraftDetails, ruleMaps],
  )

  const validationState = useMemo(
    () => validateAttendanceSubmit(normalizedDraftDetails, ruleMaps),
    [normalizedDraftDetails, ruleMaps],
  )

  const activeStatusFilters = useMemo(() => new Set(statusFilters), [statusFilters])

  const visibleDetails = useMemo(
    () =>
      normalizedDraftDetails.filter((detail) => {
        if (!matchesDraftSearch(searchQuery, detail)) return false
        if (exceptionsOnly && !detail.isException) return false
        if (activeStatusFilters.size > 0 && !activeStatusFilters.has(detail.attendanceStatusCode)) return false
        return true
      }),
    [activeStatusFilters, exceptionsOnly, normalizedDraftDetails, searchQuery],
  )

  const allVisibleSelected = useMemo(() => {
    if (visibleDetails.length === 0) return false
    return visibleDetails.every((detail) => selectedEmployeeNos.has(detail.employeeNo))
  }, [selectedEmployeeNos, visibleDetails])

  const someVisibleSelected = useMemo(
    () => visibleDetails.some((detail) => selectedEmployeeNos.has(detail.employeeNo)),
    [selectedEmployeeNos, visibleDetails],
  )

  const isSubmitted = currentHeader?.status === "SUBMITTED"

  function syncDraftDetails(nextDetails: DailyAttendanceDetailFormData[]) {
    setDraftDetails(nextDetails)
    setIsDirty(true)
  }

  function updateDetail(employeeNo: string, updater: (detail: DailyAttendanceDetailFormData) => DailyAttendanceDetailFormData) {
    syncDraftDetails(
      normalizedDraftDetails.map((detail) => {
        if (detail.employeeNo !== employeeNo) return detail
        const updated = updater(detail)
        const recalculated = recalculateAttendanceDetail(updated, ruleMaps, shiftDefaultHours)
        return {
          ...recalculated,
          isException: isExceptionRow(recalculated, shiftDefaultHours),
        }
      }),
    )
  }

  function toggleEmployeeSelection(employeeNo: string, checked: boolean) {
    setSelectedEmployeeNos((current) => {
      const next = new Set(current)
      if (checked) {
        next.add(employeeNo)
      } else {
        next.delete(employeeNo)
      }
      return next
    })
  }

  function toggleSelectAllVisible(checked: boolean) {
    setSelectedEmployeeNos((current) => {
      const next = new Set(current)
      visibleDetails.forEach((detail) => {
        if (checked) {
          next.add(detail.employeeNo)
        } else {
          next.delete(detail.employeeNo)
        }
      })
      return next
    })
  }

  function applyQuickStatus(employeeNo: string, statusCode: string) {
    updateDetail(employeeNo, (detail) => ({ ...detail, attendanceStatusCode: statusCode }))
  }

  function toggleStatusFilter(code: string) {
    setStatusFilters((current) => {
      const next = new Set(current)
      if (next.has(code)) {
        next.delete(code)
      } else {
        next.add(code)
      }
      return next
    })
  }

  function clearStatusFilters() {
    setStatusFilters(new Set())
  }

  function openMobileEditor(detail: DailyAttendanceDetailFormData) {
    setEditingEmployeeNo(detail.employeeNo)
    setMobileEditDraft(detail)
    setMobileEditOpen(true)
  }

  function updateMobileEditDraft(
    updater: (detail: DailyAttendanceDetailFormData) => DailyAttendanceDetailFormData,
  ) {
    setMobileEditDraft((current) => {
      if (!current) return current
      const updated = updater(current)
      const recalculated = recalculateAttendanceDetail(updated, ruleMaps, shiftDefaultHours)
      return {
        ...recalculated,
        isException: isExceptionRow(recalculated, shiftDefaultHours),
      }
    })
  }

  function commitMobileEdit() {
    if (!editingEmployeeNo || !mobileEditDraft) return
    updateDetail(editingEmployeeNo, () => mobileEditDraft)
    setMobileEditOpen(false)
    setEditingEmployeeNo(null)
    setMobileEditDraft(null)
  }

  function resetBulkDraft() {
    setBulkDraft(INITIAL_BULK)
  }

  function applyBulkUpdates() {
    if (selectedEmployeeNos.size === 0) {
      toast.error("Pilih minimal satu TK untuk aksi massal.")
      return
    }

    const nextDetails = normalizedDraftDetails.map((detail) => {
      if (!selectedEmployeeNos.has(detail.employeeNo)) return detail

      const nextDetail: DailyAttendanceDetailFormData = { ...detail }
      if (bulkDraft.attendanceStatusCode) {
        nextDetail.attendanceStatusCode = bulkDraft.attendanceStatusCode
      }
      if (bulkDraft.allocationCode) {
        nextDetail.allocationCode = bulkDraft.allocationCode
      }
      if (bulkDraft.targetLineCode) {
        nextDetail.targetLineCode = bulkDraft.targetLineCode
      }
      if (bulkDraft.note.trim()) {
        nextDetail.note = bulkDraft.note.trim()
      }

      const recalculated = recalculateAttendanceDetail(nextDetail, ruleMaps, shiftDefaultHours)
      return {
        ...recalculated,
        isException: isExceptionRow(recalculated, shiftDefaultHours),
      }
    })

    syncDraftDetails(nextDetails)
    setBulkOpen(false)
    resetBulkDraft()
    toast.success("Aksi massal berhasil diterapkan.")
  }

  async function handleGenerateData() {
    if (!attendanceDate || !shiftCode || !teamCode || !lineCode || !selectedShift) {
      toast.error("Lengkapi tanggal, shift, regu, dan line terlebih dahulu.")
      return
    }

    const headerId = buildDailyAttendanceHeaderId({ attendanceDate, shiftCode, teamCode, lineCode })

    setGenerating(true)
    try {
      const existingHeader = await getDailyAttendanceHeader(projectId, headerId)
      if (existingHeader) {
        setCurrentHeaderId(headerId)
        setIsDirty(false)
        toast.success("Draft absensi yang sudah ada berhasil dimuat.")
        return
      }

      const generated = await generateDefaultAttendanceData(projectId, {
        attendanceDate,
        shiftCode,
        teamCode,
        lineCode,
        shiftDefaultHours: selectedShift.defaultWorkingHours,
        statuses,
        allocations: allocationTypes,
      })

      if (generated.details.length === 0) {
        toast.error("Tidak ada TK aktif untuk line dan regu yang dipilih.")
        return
      }

      const actor = buildGeneratedBy(user?.uid, userProfile?.fullName)
      const headerResult = await saveDailyAttendanceHeader(projectId, {
        ...generated.header,
        createdBy: actor,
      })
      if (headerResult.error) {
        toast.error(headerResult.error)
        return
      }

      const detailsResult = await saveDailyAttendanceDetailsBulk(projectId, generated.details)
      if (detailsResult.error) {
        toast.error(detailsResult.error)
        return
      }

      setCurrentHeaderId(generated.headerId)
      setIsDirty(false)
      toast.success(`Data TK berhasil digenerate (${generated.details.length} TK).`)
    } catch (error) {
      console.error(error)
      toast.error("Gagal generate data TK.")
    } finally {
      setGenerating(false)
    }
  }

  async function persistHeader(status: DailyAttendanceHeader["status"]) {
    if (!attendanceDate || !shiftCode || !teamCode || !lineCode) {
      return { error: "Header absensi belum lengkap." }
    }

    const result = await saveDailyAttendanceHeader(projectId, {
      attendanceDate,
      shiftCode,
      teamCode,
      lineCode,
      status,
      createdBy: buildGeneratedBy(user?.uid, userProfile?.fullName),
      submittedBy: status === "SUBMITTED" ? buildGeneratedBy(user?.uid, userProfile?.fullName) : null,
    })

    if (!result.error && result.id) {
      setCurrentHeaderId(result.id)
    }

    return result
  }

  async function handleSaveDraft() {
    if (normalizedDraftDetails.length === 0) {
      toast.error("Belum ada detail absensi untuk disimpan.")
      return
    }

    setSavingDraft(true)
    try {
      const headerResult = await persistHeader("DRAFT")
      if (headerResult.error) {
        toast.error(headerResult.error)
        return
      }

      const detailResult = await saveDailyAttendanceDetailsBulk(projectId, normalizedDraftDetails)
      if (detailResult.error) {
        toast.error(detailResult.error)
        return
      }

      setIsDirty(false)
      toast.success("Draft berhasil disimpan.")
    } finally {
      setSavingDraft(false)
    }
  }

  async function handleSubmit() {
    setSubmitAttempted(true)
    if (!validationState.valid) {
      toast.error("Beberapa data belum lengkap. Mohon cek row yang bertanda error.")
      return
    }

    setSubmitting(true)
    try {
      const headerResult = await persistHeader("SUBMITTED")
      if (headerResult.error) {
        toast.error(headerResult.error)
        return
      }

      const detailResult = await saveDailyAttendanceDetailsBulk(projectId, normalizedDraftDetails)
      if (detailResult.error) {
        toast.error(detailResult.error)
        return
      }

      setIsDirty(false)
      toast.success("Laporan berhasil disubmit.")
    } finally {
      setSubmitting(false)
    }
  }

  const hasDefaultsReady = statuses.some((item) => item.code === "HADIR") && allocationTypes.some((item) => item.code === "IN_LINE")

  return (
    <div className="space-y-4 sm:space-y-6">
      <Card>
        <CardHeader className="gap-2">
          <CardTitle className="text-base sm:text-lg">Generate Data TK</CardTitle>
          <CardDescription>
            Pilih tanggal, shift, regu, dan line. Sistem akan memuat TK aktif dengan default Hadir + In Line.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <div className="space-y-2">
              <Label htmlFor="attendance-date">Tanggal</Label>
              <Input id="attendance-date" type="date" value={attendanceDate} onChange={(event) => setAttendanceDate(event.target.value)} className="min-h-11" />
            </div>
            <div className="space-y-2">
              <Label>Shift</Label>
              <Select value={shiftCode} onValueChange={setShiftCode}>
                <SelectTrigger className="min-h-11"><SelectValue placeholder="Pilih shift" /></SelectTrigger>
                <SelectContent>
                  {shifts.map((shift) => (
                    <SelectItem key={shift.shiftCode} value={shift.shiftCode}>{shift.shiftName}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Regu</Label>
              <Select value={teamCode} onValueChange={setTeamCode}>
                <SelectTrigger className="min-h-11"><SelectValue placeholder="Pilih regu" /></SelectTrigger>
                <SelectContent>
                  {teams.map((team) => (
                    <SelectItem key={team.teamCode} value={team.teamCode}>{team.teamName}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Line</Label>
              <Select value={lineCode} onValueChange={setLineCode}>
                <SelectTrigger className="min-h-11"><SelectValue placeholder="Pilih line" /></SelectTrigger>
                <SelectContent>
                  {lines.map((line) => (
                    <SelectItem key={line.lineCode} value={line.lineCode}>{line.lineName}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end">
              <Button type="button" className="min-h-11 w-full gap-2" onClick={handleGenerateData} disabled={loadingMasters || generating || !hasDefaultsReady}>
                {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                Generate Data TK
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {currentHeader ? (
              <>
                <Badge variant={currentHeader.status === "SUBMITTED" ? "default" : "secondary"}>{formatHeaderStatusLabel(currentHeader.status)}</Badge>
                <span>Header: {currentHeader.id}</span>
              </>
            ) : (
              <span>Belum ada header aktif. Klik Generate Data TK untuk mulai input.</span>
            )}
          </div>

          {!hasDefaultsReady ? (
            <div className="rounded-lg border border-dashed border-amber-300 bg-amber-50 p-3 text-sm text-amber-700">
              Seed status HADIR atau alokasi IN_LINE belum tersedia. Jalankan seed terlebih dahulu.
            </div>
          ) : null}
        </CardContent>
      </Card>

       {currentHeaderId ? (
         <div className="sticky top-0 z-10 -mx-4 bg-background/95 px-4 pb-2 pt-1 backdrop-blur sm:mx-0 sm:px-0">
           <div className="grid grid-cols-2 gap-px rounded-lg border bg-border sm:hidden">
             {[
               { label: "Total TK", value: summary.totalTk },
               { label: "Hadir", value: summary.totalHadir },
               { label: "Tidak Hadir", value: summary.totalTidakHadir },
               { label: "HK Hadir", value: summary.totalHkHadir },
               { label: "HL Hadir", value: summary.totalHlHadir },
               { label: "HT Hadir", value: summary.totalHtHadir },
               { label: "In Line", value: summary.totalInLine },
               { label: "Alokasi Lain", value: summary.totalAlokasiLain },
             ].map((item) => (
               <div key={item.label} className="flex flex-col gap-0.5 bg-card px-2.5 py-2">
                 <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                   {item.label}
                 </span>
                 <span className="text-sm font-semibold tabular-nums">{item.value}</span>
               </div>
             ))}
           </div>
           <div className="hidden gap-3 sm:grid sm:grid-cols-4 xl:grid-cols-8">
             <SummaryCard label="Total TK" value={summary.totalTk} />
             <SummaryCard label="Hadir" value={summary.totalHadir} />
             <SummaryCard label="Tidak Hadir" value={summary.totalTidakHadir} />
             <SummaryCard label="HK Hadir" value={summary.totalHkHadir} />
             <SummaryCard label="HL Hadir" value={summary.totalHlHadir} />
             <SummaryCard label="HT Hadir" value={summary.totalHtHadir} />
             <SummaryCard label="In Line" value={summary.totalInLine} />
             <SummaryCard label="Alokasi Lain" value={summary.totalAlokasiLain} />
           </div>
         </div>
       ) : null}

      {currentHeaderId ? (
        <Card>
          <CardHeader className="gap-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base sm:text-lg">Input Absensi Cepat</CardTitle>
                <CardDescription>
                  Default semua TK adalah Hadir + In Line. Ubah hanya yang exception.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={isDirty ? "secondary" : "outline"}>{isDirty ? "Belum disimpan" : "Sinkron"}</Badge>
                <Badge variant={isSubmitted ? "default" : "secondary"}>{formatHeaderStatusLabel(currentHeader?.status ?? null)}</Badge>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative w-full sm:max-w-sm">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Cari No TK / Nama / Tipe" className="min-h-11 pl-9" />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant={exceptionsOnly ? "default" : "outline"} size="sm" className="min-h-11 gap-2" onClick={() => setExceptionsOnly((current) => !current)}>
                  <Filter className="h-4 w-4" />
                  Exception Only
                </Button>
                <div className="hidden items-center gap-2 md:flex">
                  <Button type="button" variant={statusFilters.size === 0 ? "default" : "outline"} size="sm" className="min-h-11" onClick={clearStatusFilters}>
                    All Status
                  </Button>
                  {statuses.map((status) => (
                    <Button
                      key={status.code}
                      type="button"
                      variant={statusFilters.has(status.code) ? "default" : "outline"}
                      size="sm"
                      className="min-h-11"
                      onClick={() => toggleStatusFilter(status.code)}
                    >
                      {status.label}
                    </Button>
                  ))}
                </div>
                <Button type="button" variant="outline" size="sm" className="min-h-11 gap-2" onClick={() => setDraftDetails(persistedDetails)} disabled={!isDirty}>
                  <RefreshCw className="h-4 w-4" />
                  Reset Draft
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 md:hidden">
              <Button type="button" variant={statusFilters.size === 0 ? "default" : "outline"} size="sm" className="min-h-11" onClick={clearStatusFilters}>
                Semua Status
              </Button>
              {statuses.map((status) => (
                <Button
                  key={status.code}
                  type="button"
                  variant={statusFilters.has(status.code) ? "default" : "outline"}
                  size="sm"
                  className="min-h-11"
                  onClick={() => toggleStatusFilter(status.code)}
                >
                  {status.label}
                </Button>
              ))}
            </div>
            {selectedEmployeeNos.size > 0 ? (
              <Card className="border-primary/30 bg-primary/5">
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end sm:justify-between">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      <Users className="h-4 w-4" />
                      {selectedEmployeeNos.size} TK terpilih
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                      <div className="space-y-2">
                        <Label>Status</Label>
                        <Select value={bulkDraft.attendanceStatusCode} onValueChange={(value) => setBulkDraft((current) => ({ ...current, attendanceStatusCode: value }))}>
                          <SelectTrigger className="min-h-11 bg-background"><SelectValue placeholder="Set status" /></SelectTrigger>
                          <SelectContent>
                            {statuses.map((status) => (
                              <SelectItem key={status.code} value={status.code}>{status.label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Kegiatan</Label>
                        <Select value={bulkDraft.allocationCode} onValueChange={(value) => setBulkDraft((current) => ({ ...current, allocationCode: value }))}>
                          <SelectTrigger className="min-h-11 bg-background"><SelectValue placeholder="Set kegiatan" /></SelectTrigger>
                          <SelectContent>
                            {allocationTypes.map((allocation) => (
                              <SelectItem key={allocation.code} value={allocation.code}>{allocation.label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Line Tujuan</Label>
                        <Select value={bulkDraft.targetLineCode} onValueChange={(value) => setBulkDraft((current) => ({ ...current, targetLineCode: value }))}>
                          <SelectTrigger className="min-h-11 bg-background"><SelectValue placeholder="Set line tujuan" /></SelectTrigger>
                          <SelectContent>
                            {lines.map((line) => (
                              <SelectItem key={line.lineCode} value={line.lineCode}>{line.lineName}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Keterangan</Label>
                        <Input value={bulkDraft.note} onChange={(event) => setBulkDraft((current) => ({ ...current, note: event.target.value }))} placeholder="Opsional" className="min-h-11 bg-background" />
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" className="min-h-11" onClick={() => { resetBulkDraft(); setSelectedEmployeeNos(new Set()) }}>
                      Clear
                    </Button>
                    <Button type="button" className="min-h-11 gap-2" onClick={isMobile ? () => setBulkOpen(true) : applyBulkUpdates}>
                      <Check className="h-4 w-4" />
                      {isMobile ? "Aksi Massal" : "Terapkan"}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : null}

            {loadingHeader ? (
              <div className="flex min-h-40 items-center justify-center text-sm text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Memuat detail absensi...
              </div>
            ) : visibleDetails.length === 0 ? (
              <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                {normalizedDraftDetails.length === 0
                  ? "Belum ada detail absensi. Generate data TK terlebih dahulu."
                  : "Tidak ada TK yang cocok dengan filter saat ini."}
              </div>
            ) : (
              <>
                <div className="hidden md:block overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-12">
                          <Checkbox checked={allVisibleSelected || (someVisibleSelected ? "indeterminate" : false)} onCheckedChange={(checked) => toggleSelectAllVisible(Boolean(checked))} aria-label="Pilih semua row yang tampil" disabled={isSubmitted} />
                        </TableHead>
                        <TableHead>No</TableHead>
                        <TableHead>Nama TK</TableHead>
                        <TableHead>Tipe</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Kegiatan</TableHead>
                        <TableHead>Line Tujuan</TableHead>
                        <TableHead>Keterangan</TableHead>
                        <TableHead className="w-[220px]">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visibleDetails.map((detail) => {
                        const rowErrors = validationState.errorsByEmployeeNo[detail.employeeNo] ?? []
                        const isPresent = detail.attendanceStatusCode === "HADIR" || statuses.find((item) => item.code === detail.attendanceStatusCode)?.countsAsPresent
                        return (
                          <TableRow key={detail.employeeNo} data-state={selectedEmployeeNos.has(detail.employeeNo) ? "selected" : undefined} className={cn(detail.isException ? "bg-amber-50/60" : undefined, rowErrors.length > 0 && submitAttempted ? "border-l-4 border-l-destructive" : undefined)}>
                            <TableCell>
                              <Checkbox checked={selectedEmployeeNos.has(detail.employeeNo)} onCheckedChange={(checked) => toggleEmployeeSelection(detail.employeeNo, Boolean(checked))} aria-label={`Pilih ${detail.employeeName}`} disabled={isSubmitted} />
                            </TableCell>
                            <TableCell className="font-medium">{detail.employeeNo}</TableCell>
                            <TableCell>
                              <div className="space-y-1">
                                <div>{detail.employeeName}</div>
                                {rowErrors.length > 0 && submitAttempted ? (
                                  <div className="text-xs text-destructive">{rowErrors[0]}</div>
                                ) : null}
                              </div>
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline">{detail.employeeType}</Badge>
                            </TableCell>
                            <TableCell>
                              <Select value={detail.attendanceStatusCode} onValueChange={(value) => updateDetail(detail.employeeNo, (current) => ({ ...current, attendanceStatusCode: value }))} disabled={isSubmitted}>
                                <SelectTrigger className="min-h-10 w-[150px]"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  {statuses.map((status) => (
                                    <SelectItem key={status.code} value={status.code}>{status.label}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </TableCell>
                            <TableCell>
                              <Select value={detail.allocationCode ?? undefined} onValueChange={(value) => updateDetail(detail.employeeNo, (current) => ({ ...current, allocationCode: value }))} disabled={!isPresent || isSubmitted}>
                                <SelectTrigger className="min-h-10 w-[170px]"><SelectValue placeholder="Pilih kegiatan" /></SelectTrigger>
                                <SelectContent>
                                  {allocationTypes.map((allocation) => (
                                    <SelectItem key={allocation.code} value={allocation.code}>{allocation.label}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </TableCell>
                            <TableCell>
                              <Select value={detail.targetLineCode ?? undefined} onValueChange={(value) => updateDetail(detail.employeeNo, (current) => ({ ...current, targetLineCode: value }))} disabled={!isPresent || isSubmitted}>
                                <SelectTrigger className="min-h-10 w-[150px]"><SelectValue placeholder="Pilih line" /></SelectTrigger>
                                <SelectContent>
                                  {lines.map((line) => (
                                    <SelectItem key={line.lineCode} value={line.lineCode}>{line.lineName}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </TableCell>
                            <TableCell>
                              <Input value={detail.note} onChange={(event) => updateDetail(detail.employeeNo, (current) => ({ ...current, note: event.target.value }))} placeholder={isPresent ? "Opsional" : "Isi jika perlu"} className="min-h-10 w-[180px]" disabled={isSubmitted} />
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-wrap gap-1.5">
                                {QUICK_STATUS_OPTIONS.map((option) => (
                                  <Button key={option.code} type="button" variant={detail.attendanceStatusCode === option.code ? "default" : "outline"} size="sm" className="h-8 px-2 text-[11px]" onClick={() => applyQuickStatus(detail.employeeNo, option.code)} disabled={isSubmitted}>
                                    {option.label}
                                  </Button>
                                ))}
                                <Button type="button" variant="outline" size="sm" className="h-8 px-2 text-[11px]" onClick={() => openMobileEditor(detail)} disabled={isSubmitted}>
                                  <Pencil className="mr-1 h-3.5 w-3.5" />
                                  Edit
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </div>

                <div className="space-y-3 md:hidden">
                  {visibleDetails.map((detail) => {
                    const rowErrors = validationState.errorsByEmployeeNo[detail.employeeNo] ?? []
                    const statusLabel = formatStatusLabel(detail.attendanceStatusCode, statuses)
                    const allocationLabel = formatAllocationLabel(detail.allocationCode, allocationTypes)
                    const lineLabel = formatLineLabel(detail.targetLineCode, lines)
                    return (
                      <Card key={detail.employeeNo} className={cn(detail.isException ? "border-amber-300 bg-amber-50/60" : undefined, rowErrors.length > 0 && submitAttempted ? "border-destructive" : undefined)}>
                        <CardContent className="space-y-3 p-4">
                          <div className="flex items-start justify-between gap-3">
                            <div className="space-y-1">
                              <div className="font-medium">{detail.employeeName}</div>
                              <div className="text-xs text-muted-foreground">{detail.employeeNo}</div>
                            </div>
                            <div className="flex items-center gap-2">
                              <Badge variant="outline">{detail.employeeType}</Badge>
                              <Checkbox checked={selectedEmployeeNos.has(detail.employeeNo)} onCheckedChange={(checked) => toggleEmployeeSelection(detail.employeeNo, Boolean(checked))} aria-label={`Pilih ${detail.employeeName}`} disabled={isSubmitted} />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <Badge>{statusLabel}</Badge>
                            <Badge variant="secondary">{allocationLabel}</Badge>
                            {lineLabel !== "-" ? <Badge variant="outline">{lineLabel}</Badge> : null}
                            <span className="text-xs text-muted-foreground">{detail.workingHours} jam</span>
                          </div>

                          {rowErrors.length > 0 && submitAttempted ? (
                            <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                              <div>{rowErrors[0]}</div>
                            </div>
                          ) : null}

                          <div>
                            <Button type="button" variant="outline" size="sm" className="min-h-11 px-3" onClick={() => openMobileEditor(detail)} disabled={isSubmitted}>
                              <Pencil className="mr-1.5 h-4 w-4" />
                              Edit Exception
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    )
                  })}
                </div>
              </>
            )}

            <Separator />

            <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" className="min-h-11 gap-2" onClick={handleSaveDraft} disabled={savingDraft || submitting || normalizedDraftDetails.length === 0 || isSubmitted}>
                {savingDraft ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Simpan Draft
              </Button>
              <Button type="button" className="min-h-11 gap-2" onClick={handleSubmit} disabled={savingDraft || submitting || normalizedDraftDetails.length === 0 || isSubmitted}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileCheck2 className="h-4 w-4" />}
                Submit Laporan
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Sheet open={mobileEditOpen} onOpenChange={setMobileEditOpen}>
        <SheetContent side="bottom" className="max-h-[90vh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Edit Exception</SheetTitle>
            <SheetDescription>Ubah hanya data yang berbeda dari kondisi normal.</SheetDescription>
          </SheetHeader>

          {mobileEditDraft ? (
            <div className="space-y-4 px-4 pb-4">
              <div className="rounded-lg bg-muted/50 p-3">
                <div className="font-medium">{mobileEditDraft.employeeName}</div>
                <div className="text-xs text-muted-foreground">{mobileEditDraft.employeeNo} · {mobileEditDraft.employeeType}</div>
              </div>

              <div className="space-y-2">
                <Label>Status</Label>
                <Select value={mobileEditDraft.attendanceStatusCode} onValueChange={(value) => updateMobileEditDraft((current) => ({ ...current, attendanceStatusCode: value }))}>
                  <SelectTrigger className="min-h-11"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {statuses.map((status) => (
                      <SelectItem key={status.code} value={status.code}>{status.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-wrap gap-2">
                {QUICK_STATUS_OPTIONS.map((option) => (
                  <Button key={option.code} type="button" variant={mobileEditDraft.attendanceStatusCode === option.code ? "default" : "outline"} size="sm" className="min-h-11 px-3" onClick={() => updateMobileEditDraft((current) => ({ ...current, attendanceStatusCode: option.code }))}>
                    {option.label}
                  </Button>
                ))}
              </div>

              {(statuses.find((item) => item.code === mobileEditDraft.attendanceStatusCode)?.countsAsPresent ?? mobileEditDraft.attendanceStatusCode === "HADIR") ? (
                <>
                  <div className="space-y-2">
                    <Label>Kegiatan</Label>
                    <Select value={mobileEditDraft.allocationCode ?? undefined} onValueChange={(value) => updateMobileEditDraft((current) => ({ ...current, allocationCode: value }))}>
                      <SelectTrigger className="min-h-11"><SelectValue placeholder="Pilih kegiatan" /></SelectTrigger>
                      <SelectContent>
                        {allocationTypes.map((allocation) => (
                          <SelectItem key={allocation.code} value={allocation.code}>{allocation.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Line Tujuan</Label>
                    <Select value={mobileEditDraft.targetLineCode ?? undefined} onValueChange={(value) => updateMobileEditDraft((current) => ({ ...current, targetLineCode: value }))}>
                      <SelectTrigger className="min-h-11"><SelectValue placeholder="Pilih line tujuan" /></SelectTrigger>
                      <SelectContent>
                        {lines.map((line) => (
                          <SelectItem key={line.lineCode} value={line.lineCode}>{line.lineName}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </>
              ) : null}

              <div className="space-y-2">
                <Label>Keterangan</Label>
                <Textarea value={mobileEditDraft.note} onChange={(event) => updateMobileEditDraft((current) => ({ ...current, note: event.target.value }))} placeholder="Isi jika perlu" className="min-h-24" />
              </div>
            </div>
          ) : null}

          <SheetFooter className="flex-row gap-2 sm:justify-end">
            <Button type="button" variant="outline" className="min-h-11 flex-1 sm:flex-none" onClick={() => {
              setMobileEditOpen(false)
              setEditingEmployeeNo(null)
              setMobileEditDraft(null)
            }}>
              Batal
            </Button>
            <Button type="button" className="min-h-11 flex-1 gap-2 sm:flex-none" onClick={commitMobileEdit}>
              <Check className="h-4 w-4" />
              Simpan
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Sheet open={bulkOpen} onOpenChange={setBulkOpen}>
        <SheetContent side="bottom" className="max-h-[90vh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Aksi Massal</SheetTitle>
            <SheetDescription>Terapkan perubahan ke {selectedEmployeeNos.size} TK terpilih.</SheetDescription>
          </SheetHeader>

          <div className="space-y-4 px-4 pb-4">
            <div className="space-y-2">
              <Label>Status</Label>
              <Select value={bulkDraft.attendanceStatusCode} onValueChange={(value) => setBulkDraft((current) => ({ ...current, attendanceStatusCode: value }))}>
                <SelectTrigger className="min-h-11"><SelectValue placeholder="Set status" /></SelectTrigger>
                <SelectContent>
                  {statuses.map((status) => (
                    <SelectItem key={status.code} value={status.code}>{status.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Kegiatan</Label>
              <Select value={bulkDraft.allocationCode} onValueChange={(value) => setBulkDraft((current) => ({ ...current, allocationCode: value }))}>
                <SelectTrigger className="min-h-11"><SelectValue placeholder="Set kegiatan" /></SelectTrigger>
                <SelectContent>
                  {allocationTypes.map((allocation) => (
                    <SelectItem key={allocation.code} value={allocation.code}>{allocation.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Line Tujuan</Label>
              <Select value={bulkDraft.targetLineCode} onValueChange={(value) => setBulkDraft((current) => ({ ...current, targetLineCode: value }))}>
                <SelectTrigger className="min-h-11"><SelectValue placeholder="Set line tujuan" /></SelectTrigger>
                <SelectContent>
                  {lines.map((line) => (
                    <SelectItem key={line.lineCode} value={line.lineCode}>{line.lineName}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Keterangan</Label>
              <Textarea value={bulkDraft.note} onChange={(event) => setBulkDraft((current) => ({ ...current, note: event.target.value }))} placeholder="Akan diterapkan jika diisi" className="min-h-24" />
            </div>
          </div>

          <SheetFooter className="flex-row gap-2 sm:justify-end">
            <SheetClose asChild>
              <Button type="button" variant="outline" className="min-h-11 flex-1 sm:flex-none">Batal</Button>
            </SheetClose>
            <Button type="button" className="min-h-11 flex-1 gap-2 sm:flex-none" onClick={applyBulkUpdates}>
              <Check className="h-4 w-4" />
              Terapkan
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  )
}
