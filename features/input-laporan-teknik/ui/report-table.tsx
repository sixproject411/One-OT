"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { format } from "date-fns"
import type { Timestamp } from "firebase/firestore"
import {
  Camera,
  ClipboardList,
  Copy,
  Database,
  Droplets,
  FileText,
  FilterX,
  Gauge,
  History,
  Inbox,

  MessageCircle,
  Pencil,
  Plus,
  Search,
  Wrench,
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { copyToClipboard } from "@/lib/utils/export-helper"
import { fetchOlderReports } from "../data/reports-firestore"
import { buildWhatsAppReportText } from "../lib/whatsapp-export"
import { isJamKerjaValue, JAM_KERJA_OPTIONS, resolveReportJamKerja } from "../lib/jam-kerja"
import { TECHNICAL_RECORD_TYPE_LABELS } from "../model/constants"
import type { LaporanTeknik } from "../model/types"
import { AttachmentThumbnail } from "./attachment-thumbnail"
import { WhatsAppPreview } from "./whatsapp-preview"

const SYNC_META = {
  synced: { label: "Tersinkron", className: "bg-emerald-100 text-emerald-800", dot: "bg-emerald-500" },
  failed: { label: "Gagal", className: "bg-rose-100 text-rose-800", dot: "bg-rose-500" },
  not_synced: { label: "Menunggu", className: "bg-slate-100 text-slate-600", dot: "bg-slate-400" },
} as const

const ALL = "all"
const VISIBLE_PAGE_SIZE = 25
const HISTORY_PAGE_SIZE = 50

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

export function ReportTable({ reports, loading, onSelectReport }: {
  reports: LaporanTeknik[]
  loading: boolean
  onSelectReport: (report: LaporanTeknik) => void
}) {
  const [search, setSearch] = useState("")
  const [dateFilter, setDateFilter] = useState("")
  const [teamFilter, setTeamFilter] = useState(ALL)
  const [jamKerjaFilter, setJamKerjaFilter] = useState(ALL)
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
  }, [search, dateFilter, teamFilter, jamKerjaFilter])

  const teamOptions = useMemo(
    () => Array.from(new Set(
      allReports
        .map((report) => report.recordData?.timKerja?.trim())
        .filter((value): value is string => Boolean(value) && !isJamKerjaValue(value))
    )).sort((a, b) => a.localeCompare(b)),
    [allReports]
  )

  // Ringkasan murni untuk tampilan; tidak memengaruhi filter maupun data.
  const stats = useMemo(() => ({
    lkt: allReports.filter((report) => report.recordType === "lkt").length,
    meter: allReports.filter((report) => report.recordType?.endsWith("-meter")).length,
  }), [allReports])

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase()

    return allReports.filter((report) => {
      const number = reportNumber(report).toLowerCase()
      const matchesKeyword = !keyword
        || number.includes(keyword)
        || report.nomorLaporan.toLowerCase().includes(keyword)
        || report.machineName.toLowerCase().includes(keyword)
        || report.deskripsi.toLowerCase().includes(keyword)

      const matchesDate = !dateFilter
        || (report.tanggalKejadian
          ? format(report.tanggalKejadian.toDate(), "yyyy-MM-dd") === dateFilter
          : false)

      const matchesTeam = teamFilter === ALL
        || (report.recordData?.timKerja?.trim() ?? "") === teamFilter

      const matchesJamKerja = jamKerjaFilter === ALL
        || resolveReportJamKerja(report) === jamKerjaFilter

      return matchesKeyword && matchesDate && matchesTeam && matchesJamKerja
    })
  }, [allReports, search, dateFilter, teamFilter, jamKerjaFilter])

  const visibleReports = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount]
  )

  const hasActiveFilter = Boolean(search.trim() || dateFilter || teamFilter !== ALL || jamKerjaFilter !== ALL)
  const [whatsappPreviewOpen, setWhatsappPreviewOpen] = useState(false)

  const whatsappText = useMemo(
    () => buildWhatsAppReportText(filtered, {
      date: dateFilter,
      jamKerja: jamKerjaFilter,
      team: teamFilter,
      search,
    }),
    [filtered, dateFilter, jamKerjaFilter, teamFilter, search]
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
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="h-24 animate-pulse rounded-xl border bg-muted/40" />
          ))}
        </div>
        <div className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">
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
      label: "Input LKM",
      description: "Kerusakan mesin dan downtime",
      icon: FileText,
      href: "/projects/input-laporan-teknik/catat/lkm",
    },
    {
      label: "Input PM",
      description: "Perawatan preventif mesin",
      icon: Wrench,
      href: "/projects/input-laporan-teknik/catat/pm",
    },
    {
      label: "Input LKT",
      description: "Laporan teknis tanpa downtime",
      icon: ClipboardList,
      href: "/projects/input-laporan-teknik/catat/lkt",
    },
    {
      label: "Input Meteran Gas",
      description: "Pencatatan meteran gas",
      icon: Gauge,
      href: "/projects/input-laporan-teknik/catat/gas-meter",
    },
    {
      label: "Input Meteran Listrik",
      description: "Pencatatan meteran listrik",
      icon: Zap,
      href: "/projects/input-laporan-teknik/catat/electricity-meter",
    },
    {
      label: "Input Meteran Air",
      description: "Pencatatan meteran air",
      icon: Droplets,
      href: "/projects/input-laporan-teknik/catat/water-meter",
    },
  ] as const

  const actionCards = [
    {
      label: "Daftar Riwayat Mesin",
      subtitle: "Telusuri riwayat LKM dan PM",
      icon: History,
      href: "/projects/input-laporan-teknik/riwayat-mesin",
      tone: "border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100",
    },
    {
      label: "Data Mesin",
      subtitle: "Kelola master mesin produksi",
      icon: Database,
      href: "/projects/input-laporan-teknik/mesin",
      tone: "border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100",
    },
  ] as const

  const summaryCards = [
    { label: "LKT", value: stats.lkt, icon: FileText },
    { label: "Meter", value: stats.meter, icon: Gauge },
  ] as const

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className={cn(
                "group flex items-center justify-between gap-3 rounded-xl border p-4 text-left shadow-sm transition-all duration-200",
                "border-primary/25 bg-primary/5 text-primary hover:-translate-y-0.5 hover:bg-primary/10 hover:shadow-md"
              )}
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold">+ Laporan Baru</p>
                <p className="mt-0.5 text-xs opacity-80">Pilih jenis laporan teknik</p>
              </div>
              <Plus className="h-5 w-5 shrink-0 opacity-70 transition-transform duration-200 group-hover:scale-110" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-64">
            {newReportOptions.map((option) => {
              const Icon = option.icon
              return (
                <DropdownMenuItem key={option.label} asChild>
                  <Link href={option.href} className="flex items-start gap-2 transition-colors">
                    <Icon className="mt-0.5 h-4 w-4 text-muted-foreground" />
                    <span className="flex flex-col">
                      {option.label}
                      <span className="text-xs leading-snug text-muted-foreground">{option.description}</span>
                    </span>
                  </Link>
                </DropdownMenuItem>
              )
            })}
          </DropdownMenuContent>
        </DropdownMenu>
        {actionCards.map((card) => {
          const Icon = card.icon
          return (
            <Link
              key={card.label}
              href={card.href}
              className={cn(
                "group flex items-center justify-between gap-3 rounded-xl border p-4 shadow-sm transition-all duration-200",
                "hover:-translate-y-0.5 hover:shadow-md",
                card.tone
              )}
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold">{card.label}</p>
                <p className="mt-0.5 text-xs opacity-80">{card.subtitle}</p>
              </div>
              <Icon className="h-5 w-5 shrink-0 opacity-70 transition-transform duration-200 group-hover:scale-110" />
            </Link>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border bg-card px-4 py-3 text-xs text-muted-foreground">
        <span className="font-semibold uppercase tracking-wide">Ringkasan</span>
        {summaryCards.map((card) => {
          const Icon = card.icon
          return (
            <span key={card.label} className="inline-flex items-center gap-1.5">
              <Icon className="h-3.5 w-3.5" />
              {card.label}: <b className="font-semibold tabular-nums text-foreground">{card.value}</b>
            </span>
          )
        })}
      </div>

      <div className="rounded-xl border bg-card p-3 shadow-sm transition-shadow hover:shadow-md">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-muted-foreground" />
            <p className="text-sm font-medium">Pencarian & filter</p>
            {hasActiveFilter && (
              <Badge variant="secondary" className="h-5 px-2 text-[10px]">Filter aktif</Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Menampilkan <span className="font-semibold text-foreground">{visibleReports.length}</span> dari {filtered.length} laporan yang cocok
          </p>
        </div>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari nomor, mesin, atau uraian kendala..."
              className="pl-9 transition-colors focus-visible:ring-2"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex lg:flex-none">
            <Input
              type="date"
              value={dateFilter}
              onChange={(event) => setDateFilter(event.target.value)}
              aria-label="Filter tanggal"
              className={cn("lg:w-40", dateFilter && "border-sky-300 bg-sky-50/40")}
            />
            <Select value={teamFilter} onValueChange={setTeamFilter}>
              <SelectTrigger aria-label="Filter tim kerja" className={cn("lg:w-40", teamFilter !== ALL && "border-sky-300 bg-sky-50/40")}>
                <SelectValue placeholder="Tim kerja" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Semua tim</SelectItem>
                {teamOptions.map((team) => (
                  <SelectItem key={team} value={team}>{team}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={jamKerjaFilter} onValueChange={setJamKerjaFilter}>
              <SelectTrigger aria-label="Filter jam kerja" className={cn("lg:w-36", jamKerjaFilter !== ALL && "border-sky-300 bg-sky-50/40")}>
                <SelectValue placeholder="Jam Kerja" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Semua jam kerja</SelectItem>
                {JAM_KERJA_OPTIONS.map((jamKerja) => (
                  <SelectItem key={jamKerja} value={jamKerja}>{jamKerja}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              type="button"
              variant="outline"
              onClick={resetFilters}
              disabled={!hasActiveFilter}
              className="gap-2 transition-all hover:bg-muted"
            >
              <FilterX className="h-4 w-4" />
              Reset
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setWhatsappPreviewOpen(true)}
              disabled={filtered.length === 0}
              className="gap-2 shadow-sm transition-all hover:shadow-md"
            >
              <MessageCircle className="h-4 w-4" />
              Preview WA
            </Button>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card shadow-sm">
        <Table>
          <TableHeader className="bg-muted/60">
            <TableRow className="hover:bg-muted/60">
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

              return (
                <TableRow key={report.id} className="group transition-colors duration-150 hover:bg-muted/50">
                  <TableCell className="whitespace-nowrap font-medium transition-colors group-hover:text-primary">
                    {reportNumber(report)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {report.tanggalKejadian ? format(report.tanggalKejadian.toDate(), "dd MMM yyyy") : "-"}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="whitespace-nowrap transition-colors group-hover:border-primary/40">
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
                    {hasActiveFilter && (
                      <Button type="button" variant="outline" size="sm" onClick={resetFilters} className="gap-2">
                        <FilterX className="h-4 w-4" />
                        Reset filter
                      </Button>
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
