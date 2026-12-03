"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { format } from "date-fns"
import type { Timestamp } from "firebase/firestore"
import {
  Camera,
  ChevronRight,
  ClipboardList,
  Copy,
  Database,
  Droplets,
  FileSpreadsheet,
  FileText,
  FilterX,
  FolderOpen,
  Gauge,
  History,
  Inbox,
  MessageCircle,
  Pencil,
  Search,
  SlidersHorizontal,
  Wrench,
  X,
  Zap,
} from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useAuth } from "@/lib/firebase/auth-context"
import { useRole } from "@/lib/hooks/use-role"
import { cn } from "@/lib/utils"
import { copyToClipboard } from "@/lib/utils/export-helper"
import { fetchOlderReports } from "../data/reports-firestore"
import {
  displayMachineLabel,
  normalizeMachineLabel,
  reportMachineLabel,
  reportMachineNumber,
} from "../lib/machine-history"
import { buildWhatsAppReportText } from "../lib/whatsapp-export"
import { isJamKerjaValue, JAM_KERJA_OPTIONS, resolveReportJamKerja } from "../lib/jam-kerja"
import { TECHNICAL_RECORD_TYPE_LABELS } from "../model/constants"
import type { LaporanTeknik, Machine } from "../model/types"
import { AttachmentThumbnail } from "./attachment-thumbnail"
import { WhatsAppPreview } from "./whatsapp-preview"

const SYNC_META = {
  synced: { label: "Tersinkron", className: "bg-emerald-100 text-emerald-800", dot: "bg-emerald-500" },
  failed: { label: "Gagal", className: "bg-rose-100 text-rose-800", dot: "bg-rose-500" },
  not_synced: { label: "Menunggu", className: "bg-slate-100 text-slate-600", dot: "bg-slate-400" },
} as const

const RECORD_TYPE_META: Record<
  string,
  { badgeClass: string; tileClass: string; iconWrapClass: string; shortLabel: string }
> = {
  lkm: {
    badgeClass: "border-rose-200 bg-rose-50 text-rose-700",
    tileClass: "border-rose-200/80 bg-gradient-to-br from-rose-50/90 to-white text-rose-900 hover:border-rose-300",
    iconWrapClass: "bg-rose-100 text-rose-700",
    shortLabel: "LKM",
  },
  pm: {
    badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-700",
    tileClass: "border-emerald-200/80 bg-gradient-to-br from-emerald-50/90 to-white text-emerald-900 hover:border-emerald-300",
    iconWrapClass: "bg-emerald-100 text-emerald-700",
    shortLabel: "PM",
  },
  lkt: {
    badgeClass: "border-sky-200 bg-sky-50 text-sky-700",
    tileClass: "border-sky-200/80 bg-gradient-to-br from-sky-50/90 to-white text-sky-900 hover:border-sky-300",
    iconWrapClass: "bg-sky-100 text-sky-700",
    shortLabel: "LKT",
  },
  "gas-meter": {
    badgeClass: "border-orange-200 bg-orange-50 text-orange-700",
    tileClass: "border-orange-200/80 bg-gradient-to-br from-orange-50/90 to-white text-orange-900 hover:border-orange-300",
    iconWrapClass: "bg-orange-100 text-orange-700",
    shortLabel: "Meter Gas",
  },
  "electricity-meter": {
    badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
    tileClass: "border-amber-200/80 bg-gradient-to-br from-amber-50/90 to-white text-amber-900 hover:border-amber-300",
    iconWrapClass: "bg-amber-100 text-amber-800",
    shortLabel: "Meter Listrik",
  },
  "water-meter": {
    badgeClass: "border-cyan-200 bg-cyan-50 text-cyan-700",
    tileClass: "border-cyan-200/80 bg-gradient-to-br from-cyan-50/90 to-white text-cyan-900 hover:border-cyan-300",
    iconWrapClass: "bg-cyan-100 text-cyan-700",
    shortLabel: "Meter Air",
  },
}

const DEFAULT_TYPE_META = {
  badgeClass: "border-slate-200 bg-slate-50 text-slate-700",
  tileClass: "border-border bg-card text-foreground",
  iconWrapClass: "bg-muted text-muted-foreground",
  shortLabel: "Laporan",
}

const ALL = "all"
const NO_LINE = "Tanpa line"
const VISIBLE_PAGE_SIZE = 25
const HISTORY_PAGE_SIZE = 50

function uniqueSortedOptions(values: string[]): string[] {
  const byKey = new Map<string, string>()
  for (const raw of values) {
    const trimmed = raw.trim()
    if (!trimmed) continue
    const key = normalizeMachineLabel(trimmed)
    if (!byKey.has(key)) byKey.set(key, trimmed)
  }
  return [...byKey.values()].sort((a, b) => a.localeCompare(b, "id", { numeric: true }))
}

function matchesLineValue(line: string | undefined, selectedLine: string): boolean {
  if (selectedLine === ALL) return true
  const trimmed = line?.trim() ?? ""
  if (selectedLine === NO_LINE) return !trimmed
  return normalizeMachineLabel(trimmed) === normalizeMachineLabel(selectedLine)
}

function reportNumber(report: LaporanTeknik) {
  return report.recordData?.nomorLkm
    || report.recordData?.nomorPm
    || report.recordData?.nomorLkt
    || report.recordData?.nomorMeter
    || report.nomorLaporan
}

function recordCode(report: LaporanTeknik) {
  return report.recordData?.kodeDowntime
    || report.recordData?.kodePm
    || report.recordData?.kodeLkt
    || "-"
}

function editHref(report: LaporanTeknik) {
  return `/projects/input-laporan-teknik/catat/${report.recordType ?? "lkm"}?edit=${report.id}`
}

export function ReportTable({ reports, machines = [], loading, onSelectReport }: {
  reports: LaporanTeknik[]
  machines?: Machine[]
  loading: boolean
  onSelectReport: (report: LaporanTeknik) => void
}) {
  const { user } = useAuth()
  const { isAdmin } = useRole()
  const [googleLinks, setGoogleLinks] = useState<{ sheetUrl: string | null; driveUrl: string | null }>({
    sheetUrl: null,
    driveUrl: null,
  })
  const [search, setSearch] = useState("")
  const [dateFilter, setDateFilter] = useState("")
  const [teamFilter, setTeamFilter] = useState(ALL)
  const [jamKerjaFilter, setJamKerjaFilter] = useState(ALL)
  const [lineFilter, setLineFilter] = useState(ALL)
  const [machineFilter, setMachineFilter] = useState(ALL)
  const [machineNumberFilter, setMachineNumberFilter] = useState(ALL)
  const [olderReports, setOlderReports] = useState<LaporanTeknik[]>([])
  const [hasMoreHistory, setHasMoreHistory] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [visibleCount, setVisibleCount] = useState(VISIBLE_PAGE_SIZE)

  const allReports = useMemo(() => {
    const byId = new Map<string, LaporanTeknik>()
    for (const report of reports) byId.set(report.id, report)
    for (const report of olderReports) if (!byId.has(report.id)) byId.set(report.id, report)
    return [...byId.values()]
  }, [reports, olderReports])

  useEffect(() => {
    setVisibleCount(VISIBLE_PAGE_SIZE)
  }, [search, dateFilter, teamFilter, jamKerjaFilter, lineFilter, machineFilter, machineNumberFilter])

  useEffect(() => {
    if (!isAdmin || !user) {
      setGoogleLinks({ sheetUrl: null, driveUrl: null })
      return
    }
    let active = true
    user
      .getIdToken()
      .then((token) =>
        fetch("/api/laporan-teknik/google-links", {
          headers: { Authorization: `Bearer ${token}` },
        })
      )
      .then(async (response) => {
        if (!response.ok || !active) return
        const data = (await response.json()) as { sheetUrl?: string | null; driveUrl?: string | null }
        if (active) {
          setGoogleLinks({
            sheetUrl: data.sheetUrl ?? null,
            driveUrl: data.driveUrl ?? null,
          })
        }
      })
      .catch((error) => {
        console.error("Gagal memuat tautan Google Sheet/Drive:", error)
      })

    return () => {
      active = false
    }
  }, [isAdmin, user])

  const teamOptions = useMemo(
    () => Array.from(new Set(
      allReports
        .map((report) => report.recordData?.timKerja?.trim())
        .filter((value): value is string => Boolean(value) && !isJamKerjaValue(value))
    )).sort((a, b) => a.localeCompare(b)),
    [allReports]
  )

  const lineOptions = useMemo(() => {
    const options = uniqueSortedOptions([
      ...machines.map((machine) => machine.line ?? ""),
      ...allReports.map((report) => report.line ?? ""),
    ])
    if (allReports.some((report) => !report.line?.trim())) {
      options.push(NO_LINE)
    }
    return options
  }, [machines, allReports])

  const lineScopedReports = useMemo(
    () => allReports.filter((report) => matchesLineValue(report.line, lineFilter)),
    [allReports, lineFilter]
  )

  const machineOptions = useMemo(() => uniqueSortedOptions([
    ...machines
      .filter((machine) => matchesLineValue(machine.line, lineFilter))
      .map((machine) => machine.name ?? ""),
    ...lineScopedReports.map(reportMachineLabel),
  ]), [machines, lineFilter, lineScopedReports])

  const machineScopedReports = useMemo(
    () => machineFilter === ALL
      ? lineScopedReports
      : lineScopedReports.filter(
          (report) => normalizeMachineLabel(reportMachineLabel(report)) === normalizeMachineLabel(machineFilter)
        ),
    [lineScopedReports, machineFilter]
  )

  const machineNumberOptions = useMemo(() => uniqueSortedOptions([
    ...machines
      .filter((machine) => (
        matchesLineValue(machine.line, lineFilter)
        && (machineFilter === ALL || normalizeMachineLabel(machine.name) === normalizeMachineLabel(machineFilter))
      ))
      .map((machine) => machine.code ?? ""),
    ...machineScopedReports.map(reportMachineNumber),
  ]), [machines, lineFilter, machineFilter, machineScopedReports])

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase()

    return allReports.filter((report) => {
      const number = reportNumber(report).toLowerCase()
      const machineLabel = reportMachineLabel(report)
      const machineNumber = reportMachineNumber(report)
      const matchesKeyword = !keyword
        || number.includes(keyword)
        || report.nomorLaporan.toLowerCase().includes(keyword)
        || (report.line?.toLowerCase().includes(keyword) ?? false)
        || machineLabel.toLowerCase().includes(keyword)
        || machineNumber.toLowerCase().includes(keyword)
        || report.deskripsi.toLowerCase().includes(keyword)

      const matchesDate = !dateFilter
        || (report.tanggalKejadian
          ? format(report.tanggalKejadian.toDate(), "yyyy-MM-dd") === dateFilter
          : false)

      const matchesTeam = teamFilter === ALL
        || (report.recordData?.timKerja?.trim() ?? "") === teamFilter

      const matchesJamKerja = jamKerjaFilter === ALL
        || resolveReportJamKerja(report) === jamKerjaFilter

      const matchesLine = matchesLineValue(report.line, lineFilter)

      const matchesMachine = machineFilter === ALL
        || normalizeMachineLabel(machineLabel) === normalizeMachineLabel(machineFilter)

      const matchesMachineNumber = machineNumberFilter === ALL
        || normalizeMachineLabel(machineNumber) === normalizeMachineLabel(machineNumberFilter)

      return (
        matchesKeyword
        && matchesDate
        && matchesTeam
        && matchesJamKerja
        && matchesLine
        && matchesMachine
        && matchesMachineNumber
      )
    })
  }, [
    allReports,
    search,
    dateFilter,
    teamFilter,
    jamKerjaFilter,
    lineFilter,
    machineFilter,
    machineNumberFilter,
  ])

  const visibleReports = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount]
  )

  const activeFilterCount = [
    Boolean(search.trim()),
    Boolean(dateFilter),
    teamFilter !== ALL,
    jamKerjaFilter !== ALL,
    lineFilter !== ALL,
    machineFilter !== ALL,
    machineNumberFilter !== ALL,
  ].filter(Boolean).length
  const hasActiveFilter = activeFilterCount > 0
  const [whatsappPreviewOpen, setWhatsappPreviewOpen] = useState(false)

  const whatsappText = useMemo(
    () => buildWhatsAppReportText(filtered, {
      date: dateFilter,
      jamKerja: jamKerjaFilter,
      team: teamFilter,
      line: lineFilter,
      machine: machineFilter === ALL ? ALL : displayMachineLabel(machineFilter),
      machineNumber: machineNumberFilter,
      search,
    }),
    [filtered, dateFilter, jamKerjaFilter, teamFilter, lineFilter, machineFilter, machineNumberFilter, search]
  )

  async function handleCopyWhatsapp() {
    const copied = await copyToClipboard(whatsappText)
    if (!copied) {
      toast.error("Gagal menyalin teks. Silakan salin manual dari preview.")
      return
    }
    toast.success(`Teks WA tersalin — ${filtered.length} laporan.`)
    setWhatsappPreviewOpen(false)
  }

  function resetFilters() {
    setSearch("")
    setDateFilter("")
    setTeamFilter(ALL)
    setJamKerjaFilter(ALL)
    setLineFilter(ALL)
    setMachineFilter(ALL)
    setMachineNumberFilter(ALL)
  }

  async function handleLoadMore() {
    if (visibleCount < filtered.length) {
      setVisibleCount((count) => count + VISIBLE_PAGE_SIZE)
      return
    }
    if (!hasMoreHistory || loadingMore) return

    const lastReport = olderReports[olderReports.length - 1] ?? reports[reports.length - 1]
    const cursor = (lastReport?.createdAt ?? null) as Timestamp | null
    setLoadingMore(true)
    try {
      const page = await fetchOlderReports(cursor, HISTORY_PAGE_SIZE)
      const existingIds = new Set(allReports.map((report) => report.id))
      const fresh = page.reports.filter((report) => !existingIds.has(report.id))
      setOlderReports((current) => [...current, ...fresh])
      setHasMoreHistory(page.hasMore && page.reports.length > 0)
      setVisibleCount((count) => count + VISIBLE_PAGE_SIZE)
    } catch (error) {
      console.error("Gagal memuat riwayat laporan:", error)
      toast.error("Gagal memuat laporan lama. Silakan coba lagi.")
    } finally {
      setLoadingMore(false)
    }
  }

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="rounded-2xl border bg-card p-4 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="h-5 w-48 animate-pulse rounded bg-muted/60" />
            <div className="flex gap-2">
              <div className="h-9 w-36 animate-pulse rounded-xl bg-muted/50" />
              <div className="h-9 w-32 animate-pulse rounded-xl bg-muted/50" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="h-24 animate-pulse rounded-xl border bg-muted/40" />
            ))}
          </div>
        </div>
        <div className="rounded-2xl border bg-card p-4 shadow-sm space-y-3">
          <div className="h-10 animate-pulse rounded-xl bg-muted/40" />
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="h-9 animate-pulse rounded-lg bg-muted/40" />
            ))}
          </div>
        </div>
        <div className="rounded-2xl border bg-card p-6 text-sm text-muted-foreground shadow-sm">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-4 w-4 animate-pulse" />
            Memuat laporan...
          </div>
        </div>
      </div>
    )
  }

  const newReportOptions = [
    {
      type: "lkm",
      label: "Input LKM",
      description: "Kerusakan mesin & downtime",
      icon: FileText,
      href: "/projects/input-laporan-teknik/catat/lkm",
    },
    {
      type: "pm",
      label: "Input PM",
      description: "Perawatan preventif mesin",
      icon: Wrench,
      href: "/projects/input-laporan-teknik/catat/pm",
    },
    {
      type: "lkt",
      label: "Input LKT",
      description: "Temuan / teknis non-downtime",
      icon: ClipboardList,
      href: "/projects/input-laporan-teknik/catat/lkt",
    },
    {
      type: "gas-meter",
      label: "Meteran Gas",
      description: "Pencatatan ronde meter gas",
      icon: Gauge,
      href: "/projects/input-laporan-teknik/catat/gas-meter",
    },
    {
      type: "electricity-meter",
      label: "Meteran Listrik",
      description: "Pencatatan ronde KWH/SDP",
      icon: Zap,
      href: "/projects/input-laporan-teknik/catat/electricity-meter",
    },
    {
      type: "water-meter",
      label: "Meteran Air",
      description: "Pencatatan air, pH & debit",
      icon: Droplets,
      href: "/projects/input-laporan-teknik/catat/water-meter",
    },
  ] as const

  const actionCards = [
    {
      label: "Riwayat Mesin",
      subtitle: "LKM & PM per mesin",
      icon: History,
      href: "/projects/input-laporan-teknik/riwayat-mesin",
      tone: "border-sky-200 bg-sky-50/70 text-sky-800 hover:border-sky-300 hover:bg-sky-100/80",
    },
    {
      label: "Data Mesin",
      subtitle: "Master mesin produksi",
      icon: Database,
      href: "/projects/input-laporan-teknik/mesin",
      tone: "border-violet-200 bg-violet-50/70 text-violet-800 hover:border-violet-300 hover:bg-violet-100/80",
    },
  ] as const

  return (
    <div className="space-y-5">
      <section className="space-y-4 rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-foreground">Input Cepat Laporan</h2>
            <p className="text-xs text-muted-foreground">
              Pilih jenis catatan untuk langsung mulai mengisi formulir lapangan
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
            {actionCards.map((card) => {
              const Icon = card.icon
              return (
                <Link
                  key={card.label}
                  href={card.href}
                  className={cn(
                    "group flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2 shadow-2xs transition-all duration-150",
                    "hover:-translate-y-0.5 hover:shadow-sm",
                    card.tone
                  )}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon className="h-4 w-4 shrink-0" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold">{card.label}</p>
                      <p className="hidden truncate text-[10px] opacity-80 xl:block">{card.subtitle}</p>
                    </div>
                  </div>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60 transition-transform group-hover:translate-x-0.5" />
                </Link>
              )
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {newReportOptions.map((option) => {
            const Icon = option.icon
            const meta = RECORD_TYPE_META[option.type] ?? DEFAULT_TYPE_META
            return (
              <Link
                key={option.label}
                href={option.href}
                className={cn(
                  "group relative flex flex-col justify-between gap-2.5 rounded-xl border p-3.5 shadow-2xs transition-all duration-200",
                  "hover:-translate-y-0.5 hover:shadow-md",
                  meta.tileClass
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={cn("inline-flex h-8 w-8 items-center justify-center rounded-lg", meta.iconWrapClass)}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <ChevronRight className="h-4 w-4 opacity-40 transition-all group-hover:translate-x-0.5 group-hover:opacity-80" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold leading-tight">{option.label}</p>
                  <p className="mt-1 line-clamp-1 text-[11px] opacity-75">{option.description}</p>
                </div>
              </Link>
            )
          })}
        </div>
      </section>

      <div className="space-y-3.5 rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
            <h2 className="text-sm font-semibold">Daftar &amp; Filter Laporan</h2>
            {hasActiveFilter && (
              <Badge variant="secondary" className="h-5 px-2 text-[10px]">
                {activeFilterCount} aktif
              </Badge>
            )}
          </div>
          <Badge variant="outline" className="font-normal text-xs text-muted-foreground">
            Menampilkan <span className="mx-1 font-semibold text-foreground">{visibleReports.length}</span> dari{" "}
            <span className="ml-1 font-semibold text-foreground">{filtered.length}</span> laporan
          </Badge>
        </div>

        <div className="space-y-3">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari nomor, line, mesin, atau uraian kendala..."
                className="h-10 rounded-xl pl-9 pr-9 transition-colors focus-visible:ring-2"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Hapus kata kunci pencarian"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:flex-none">
              <Button
                type="button"
                onClick={() => setWhatsappPreviewOpen(true)}
                disabled={filtered.length === 0}
                className="h-10 gap-2 rounded-xl bg-emerald-600 text-white shadow-xs transition-all hover:bg-emerald-700 hover:shadow-sm"
              >
                <MessageCircle className="h-4 w-4" />
                Preview WA
              </Button>
              {isAdmin && googleLinks.sheetUrl && (
                <Button
                  type="button"
                  variant="outline"
                  asChild
                  className="h-10 gap-2 rounded-xl transition-all hover:border-emerald-300 hover:bg-emerald-50/60"
                >
                  <a href={googleLinks.sheetUrl} target="_blank" rel="noopener noreferrer">
                    <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                    Google Sheet
                  </a>
                </Button>
              )}
              {isAdmin && googleLinks.driveUrl && (
                <Button
                  type="button"
                  variant="outline"
                  asChild
                  className="h-10 gap-2 rounded-xl transition-all hover:border-amber-300 hover:bg-amber-50/60"
                >
                  <a href={googleLinks.driveUrl} target="_blank" rel="noopener noreferrer">
                    <FolderOpen className="h-4 w-4 text-amber-600" />
                    Google Drive
                  </a>
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={resetFilters}
                disabled={!hasActiveFilter}
                className="h-10 gap-2 rounded-xl transition-all hover:bg-muted"
              >
                <FilterX className="h-4 w-4" />
                Reset
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            <div>
              <span className="mb-1 block text-[11px] font-medium text-muted-foreground">Tanggal</span>
              <Input
                type="date"
                value={dateFilter}
                onChange={(event) => setDateFilter(event.target.value)}
                aria-label="Filter tanggal"
                className={cn(
                  "h-9 w-full rounded-lg",
                  dateFilter && "border-primary/40 bg-primary/[0.04] ring-1 ring-primary/15"
                )}
              />
            </div>
            <div>
              <span className="mb-1 block text-[11px] font-medium text-muted-foreground">Tim Kerja</span>
              <Select value={teamFilter} onValueChange={setTeamFilter}>
                <SelectTrigger
                  aria-label="Filter tim kerja"
                  className={cn(
                    "h-9 w-full rounded-lg",
                    teamFilter !== ALL && "border-primary/40 bg-primary/[0.04] ring-1 ring-primary/15"
                  )}
                >
                  <SelectValue placeholder="Tim kerja" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Semua tim</SelectItem>
                  {teamOptions.map((team) => (
                    <SelectItem key={team} value={team}>{team}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <span className="mb-1 block text-[11px] font-medium text-muted-foreground">Jam Kerja</span>
              <Select value={jamKerjaFilter} onValueChange={setJamKerjaFilter}>
                <SelectTrigger
                  aria-label="Filter jam kerja"
                  className={cn(
                    "h-9 w-full rounded-lg",
                    jamKerjaFilter !== ALL && "border-primary/40 bg-primary/[0.04] ring-1 ring-primary/15"
                  )}
                >
                  <SelectValue placeholder="Jam Kerja" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Semua jam kerja</SelectItem>
                  {JAM_KERJA_OPTIONS.map((jamKerja) => (
                    <SelectItem key={jamKerja} value={jamKerja}>{jamKerja}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <span className="mb-1 block text-[11px] font-medium text-muted-foreground">Line</span>
              <Select
                value={lineFilter}
                onValueChange={(value) => {
                  setLineFilter(value)
                  setMachineFilter(ALL)
                  setMachineNumberFilter(ALL)
                }}
              >
                <SelectTrigger
                  aria-label="Filter line"
                  className={cn(
                    "h-9 w-full rounded-lg",
                    lineFilter !== ALL && "border-primary/40 bg-primary/[0.04] ring-1 ring-primary/15"
                  )}
                >
                  <SelectValue placeholder="Line" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Semua line</SelectItem>
                  {lineOptions.map((line) => (
                    <SelectItem key={line} value={line}>{line}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <span className="mb-1 block text-[11px] font-medium text-muted-foreground">Mesin</span>
              <Select
                value={machineFilter}
                onValueChange={(value) => {
                  setMachineFilter(value)
                  setMachineNumberFilter(ALL)
                }}
              >
                <SelectTrigger
                  aria-label="Filter mesin"
                  className={cn(
                    "h-9 w-full rounded-lg",
                    machineFilter !== ALL && "border-primary/40 bg-primary/[0.04] ring-1 ring-primary/15"
                  )}
                >
                  <SelectValue placeholder="Mesin" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Semua mesin</SelectItem>
                  {machineOptions.map((machine) => (
                    <SelectItem key={machine} value={machine}>{displayMachineLabel(machine)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <span className="mb-1 block text-[11px] font-medium text-muted-foreground">No. Mesin</span>
              <Select value={machineNumberFilter} onValueChange={setMachineNumberFilter}>
                <SelectTrigger
                  aria-label="Filter nomor mesin"
                  className={cn(
                    "h-9 w-full rounded-lg",
                    machineNumberFilter !== ALL && "border-primary/40 bg-primary/[0.04] ring-1 ring-primary/15"
                  )}
                >
                  <SelectValue placeholder="Nomor mesin" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Semua no. mesin</SelectItem>
                  {machineNumberOptions.map((number) => (
                    <SelectItem key={number} value={number}>{number}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-3 lg:hidden">
        {visibleReports.map((report) => {
          const attachments = report.attachments ?? []
          const jamKerja = resolveReportJamKerja(report)
          const team = report.recordData?.timKerja?.trim() ?? ""
          const teamLabel = team && !isJamKerjaValue(team) ? team : "-"
          const typeMeta = RECORD_TYPE_META[report.recordType ?? "lkm"] ?? DEFAULT_TYPE_META
          const machineSummary = [
            report.line?.trim(),
            reportMachineLabel(report),
            reportMachineNumber(report),
          ]
            .filter(Boolean)
            .join(" · ")
          const driveError = report.attachments?.find((item) => item.driveError)?.driveError
          const syncMeta = driveError && report.sheetRowNumber != null
            ? { label: "Drive gagal", className: "bg-amber-100 text-amber-800", dot: "bg-amber-500" }
            : SYNC_META[report.syncStatus] ?? SYNC_META.not_synced

          return (
            <div key={report.id} className="space-y-3 rounded-2xl border bg-card p-4 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline" className={cn("text-[10px] font-semibold", typeMeta.badgeClass)}>
                      {report.recordType ? TECHNICAL_RECORD_TYPE_LABELS[report.recordType] : "Laporan Kerusakan"}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {report.tanggalKejadian ? format(report.tanggalKejadian.toDate(), "dd MMM yyyy") : "-"}
                    </span>
                  </div>
                  <p className="truncate text-sm font-semibold text-foreground">{reportNumber(report)}</p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onSelectReport(report)}
                    className="h-7 px-2.5 text-xs"
                  >
                    Detail
                  </Button>
                  <Button variant="outline" size="sm" asChild className="h-7 gap-1 px-2.5 text-xs">
                    <Link href={editHref(report)}>
                      <Pencil className="h-3 w-3" />
                      Edit
                    </Link>
                  </Button>
                  <Badge className={cn("shrink-0 gap-1.5", syncMeta.className)} title={driveError ?? report.sheetTab ?? undefined}>
                    <span className={cn("h-1.5 w-1.5 rounded-full", syncMeta.dot)} />
                    {syncMeta.label}
                  </Badge>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {machineSummary && (
                  <span className="rounded-md bg-muted px-2 py-0.5 font-medium text-foreground">
                    {machineSummary}
                  </span>
                )}
                <span className="rounded-md bg-muted/60 px-2 py-0.5 text-muted-foreground">
                  {teamLabel}{jamKerja ? ` · ${jamKerja}` : ""}
                </span>
                {recordCode(report) !== "-" && (
                  <code className="rounded-md bg-muted px-2 py-0.5 font-mono text-[11px] text-foreground/80">
                    {recordCode(report)}
                  </code>
                )}
              </div>

              {report.deskripsi && (
                <p className="line-clamp-2 text-sm leading-relaxed text-foreground/90">{report.deskripsi}</p>
              )}

              {attachments.length > 0 && (
                <div className="flex items-center gap-1.5">
                  {attachments.slice(0, 3).map((attachment, attachmentIndex) => (
                    <AttachmentThumbnail
                      key={`${attachment.path ?? attachment.name}-${attachmentIndex}`}
                      attachment={attachment}
                      className="h-10 w-10 rounded-md border object-cover"
                      linked
                      signed={false}
                    />
                  ))}
                  {attachments.length > 3 && (
                    <span className="text-xs text-muted-foreground">+{attachments.length - 3}</span>
                  )}
                  <Badge variant="outline" className="ml-auto text-[10px]">
                    {attachments.length} foto
                  </Badge>
                </div>
              )}
            </div>
          )
        })}

        {filtered.length === 0 && (
          <div className="rounded-2xl border bg-card px-4 py-12 text-center shadow-sm">
            <div className="flex flex-col items-center gap-3">
              <div className="rounded-full bg-muted p-4">
                <Inbox className="h-6 w-6 text-muted-foreground" />
              </div>
              <div>
                <p className="font-medium">Belum ada laporan yang cocok</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Coba ubah kata kunci atau atur ulang filter pencarian.
                </p>
              </div>
              {(hasActiveFilter || hasMoreHistory) && (
                <div className="flex flex-col items-center gap-2">
                  {hasActiveFilter && (
                    <Button type="button" variant="outline" size="sm" onClick={resetFilters} className="gap-2">
                      <FilterX className="h-4 w-4" />
                      Reset filter
                    </Button>
                  )}
                  {hasMoreHistory && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleLoadMore}
                      disabled={loadingMore}
                      className="gap-2"
                    >
                      {loadingMore ? "Memuat..." : "Muat riwayat lama"}
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="hidden overflow-x-auto rounded-2xl border bg-card shadow-sm lg:block">
        <Table>
          <TableHeader className="bg-muted/50">
            <TableRow className="hover:bg-muted/50">
              <TableHead className="text-xs font-semibold uppercase tracking-wide">Nomor Input</TableHead>
              <TableHead className="text-xs font-semibold uppercase tracking-wide">Tanggal</TableHead>
              <TableHead className="text-xs font-semibold uppercase tracking-wide">Jenis</TableHead>
              <TableHead className="text-xs font-semibold uppercase tracking-wide">Tim / Jam Kerja</TableHead>
              <TableHead className="text-xs font-semibold uppercase tracking-wide">Kode</TableHead>
              <TableHead className="min-w-[220px] text-xs font-semibold uppercase tracking-wide">Uraian Kendala</TableHead>
              <TableHead className="text-xs font-semibold uppercase tracking-wide">Hasil Foto</TableHead>
              <TableHead className="text-xs font-semibold uppercase tracking-wide">Sinkron Sheet</TableHead>
              <TableHead className="text-right text-xs font-semibold uppercase tracking-wide">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleReports.map((report) => {
              const attachments = report.attachments ?? []
              const jamKerja = resolveReportJamKerja(report)
              const team = report.recordData?.timKerja?.trim() ?? ""
              const teamLabel = team && !isJamKerjaValue(team) ? team : "-"
              const typeMeta = RECORD_TYPE_META[report.recordType ?? "lkm"] ?? DEFAULT_TYPE_META
              const locationSubtitle = [
                report.line?.trim(),
                reportMachineLabel(report),
                reportMachineNumber(report),
              ]
                .filter(Boolean)
                .join(" · ")

              return (
                <TableRow key={report.id} className="group transition-colors duration-150 hover:bg-muted/40">
                  <TableCell className="whitespace-nowrap transition-colors">
                    <p className="font-semibold text-foreground transition-colors group-hover:text-primary">
                      {reportNumber(report)}
                    </p>
                    {locationSubtitle && (
                      <p className="mt-0.5 max-w-[220px] truncate text-xs text-muted-foreground">
                        {locationSubtitle}
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {report.tanggalKejadian ? format(report.tanggalKejadian.toDate(), "dd MMM yyyy") : "-"}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className={cn("whitespace-nowrap font-medium", typeMeta.badgeClass)}>
                      {report.recordType ? TECHNICAL_RECORD_TYPE_LABELS[report.recordType] : "Laporan Kerusakan"}
                    </Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm">
                    <p className="font-medium">{teamLabel}</p>
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span className="h-1.5 w-1.5 rounded-full bg-slate-300" />
                      {jamKerja || "-"}
                    </p>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <code className="rounded bg-muted px-2 py-1 font-mono text-[11px] text-foreground/80">
                      {recordCode(report)}
                    </code>
                  </TableCell>
                  <TableCell>
                    <p className="line-clamp-2 max-w-xs text-sm leading-relaxed">{report.deskripsi || "-"}</p>
                  </TableCell>
                  <TableCell>
                    {attachments.length === 0 ? (
                      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Camera className="h-3.5 w-3.5" /> -
                      </span>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        {attachments.slice(0, 2).map((attachment, attachmentIndex) => (
                          <AttachmentThumbnail
                            key={`${attachment.path ?? attachment.name}-${attachmentIndex}`}
                            attachment={attachment}
                            className="h-10 w-10 rounded-md border object-cover transition-transform duration-200 hover:scale-110"
                            linked
                            signed={false}
                          />
                        ))}
                        {attachments.length > 2 && (
                          <span className="text-xs text-muted-foreground">+{attachments.length - 2}</span>
                        )}
                        <Badge variant="outline" className="whitespace-nowrap text-[10px]">
                          {attachments.length} foto
                        </Badge>
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    {(() => {
                      const driveError = report.attachments?.find((item) => item.driveError)?.driveError
                      const meta = driveError && report.sheetRowNumber != null
                        ? { label: "Drive gagal", className: "bg-amber-100 text-amber-800", dot: "bg-amber-500" }
                        : SYNC_META[report.syncStatus] ?? SYNC_META.not_synced
                      return (
                        <Badge className={cn("gap-1.5", meta.className)} title={driveError ?? report.sheetTab ?? undefined}>
                          <span className={cn("h-1.5 w-1.5 rounded-full", meta.dot)} />
                          {meta.label}
                        </Badge>
                      )
                    })()}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onSelectReport(report)}
                        className="gap-1.5 transition-all hover:border-primary/50 hover:bg-primary/5"
                      >
                        Detail
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        asChild
                        aria-label={`Edit ${reportNumber(report)}`}
                        className="transition-colors hover:bg-muted"
                      >
                        <Link href={editHref(report)}>
                          <Pencil className="h-4 w-4" />
                        </Link>
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              )
            })}
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={9} className="py-12 text-center">
                  <div className="flex flex-col items-center gap-3">
                    <div className="rounded-full bg-muted p-4">
                      <Inbox className="h-6 w-6 text-muted-foreground" />
                    </div>
                    <div>
                      <p className="font-medium">Belum ada laporan yang cocok</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Coba ubah kata kunci atau atur ulang filter pencarian.
                      </p>
                    </div>
                    {(hasActiveFilter || hasMoreHistory) && (
                      <div className="flex flex-col items-center gap-2">
                        {hasActiveFilter && (
                          <Button type="button" variant="outline" size="sm" onClick={resetFilters} className="gap-2">
                            <FilterX className="h-4 w-4" />
                            Reset filter
                          </Button>
                        )}
                        {hasMoreHistory && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleLoadMore}
                            disabled={loadingMore}
                            className="gap-2"
                          >
                            {loadingMore ? "Memuat..." : "Muat riwayat lama"}
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          Menampilkan {visibleReports.length} dari {filtered.length} laporan yang cocok
          {hasMoreHistory ? " — riwayat lama dapat dimuat lebih lanjut." : "."}
        </p>
        {(visibleCount < filtered.length || hasMoreHistory) && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleLoadMore}
            disabled={loadingMore}
            className="gap-2"
          >
            {loadingMore ? "Memuat..." : visibleCount < filtered.length ? "Tampilkan 25 berikutnya" : "Muat riwayat lama"}
          </Button>
        )}
      </div>

      <Dialog open={whatsappPreviewOpen} onOpenChange={setWhatsappPreviewOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-hidden">
          <DialogHeader>
            <DialogTitle>Preview teks WhatsApp</DialogTitle>
            <DialogDescription>
              Tampilan ini sudah diformat seperti di WhatsApp dari {filtered.length} laporan yang sedang tampil.
              Tombol Salin menyalin teks aslinya, termasuk tautan foto lengkap.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[55vh] overflow-auto rounded-lg border bg-muted/40 p-4">
            <WhatsAppPreview text={whatsappText} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setWhatsappPreviewOpen(false)}>
              Tutup
            </Button>
            <Button type="button" onClick={handleCopyWhatsapp} className="gap-2">
              <Copy className="h-4 w-4" />
              Salin teks
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
