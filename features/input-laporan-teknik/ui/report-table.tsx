"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { format } from "date-fns"
import { Copy, FilterX, MessageCircle, Pencil, Search } from "lucide-react"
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
import { copyToClipboard } from "@/lib/utils/export-helper"
import { isWorkflowRecordType } from "../lib/report-type"
import { buildWhatsAppReportText } from "../lib/whatsapp-export"
import { isJamKerjaValue, JAM_KERJA_OPTIONS, resolveReportJamKerja } from "../lib/jam-kerja"
import { STATUS_LABELS, TECHNICAL_RECORD_TYPE_LABELS } from "../model/constants"
import type { LaporanStatus, LaporanTeknik } from "../model/types"
import { AttachmentThumbnail } from "./attachment-thumbnail"

const STATUS_STYLES: Record<LaporanStatus, string> = {
  reported: "bg-sky-100 text-sky-800",
  in_progress: "bg-amber-100 text-amber-800",
  waiting_part: "bg-orange-100 text-orange-800",
  resolved: "bg-emerald-100 text-emerald-800",
  closed: "bg-slate-200 text-slate-700",
  cancelled: "bg-rose-100 text-rose-800",
}

const SYNC_META = {
  synced: { label: "✅ Tersinkron", className: "bg-emerald-100 text-emerald-800" },
  failed: { label: "⚠️ Gagal", className: "bg-rose-100 text-rose-800" },
  not_synced: { label: "⏳ Menunggu", className: "bg-slate-100 text-slate-600" },
} as const

const ALL = "all"

function reportNumber(report: LaporanTeknik) {
  return report.recordData?.nomorLkm
    || report.recordData?.nomorPm
    || report.recordData?.nomorMeter
    || report.nomorLaporan
}

function recordCode(report: LaporanTeknik) {
  return report.recordData?.kodeDowntime || report.recordData?.kodePm || "-"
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

  const teamOptions = useMemo(
    () => Array.from(new Set(
      reports
        .map((report) => report.recordData?.timKerja?.trim())
        .filter((value): value is string => Boolean(value) && !isJamKerjaValue(value))
    )).sort((a, b) => a.localeCompare(b)),
    [reports]
  )

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase()

    return reports.filter((report) => {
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
  }, [reports, search, dateFilter, teamFilter, jamKerjaFilter])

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

  if (loading) return <div className="rounded-xl border p-6 text-sm text-muted-foreground">Memuat laporan...</div>

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border bg-card p-3 shadow-sm lg:flex-row lg:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari nomor, mesin, atau uraian kendala..."
            className="pl-9"
          />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex lg:flex-none">
          <Input
            type="date"
            value={dateFilter}
            onChange={(event) => setDateFilter(event.target.value)}
            aria-label="Filter tanggal"
            className="lg:w-40"
          />
          <Select value={teamFilter} onValueChange={setTeamFilter}>
            <SelectTrigger aria-label="Filter tim kerja" className="lg:w-40">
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
            <SelectTrigger aria-label="Filter jam kerja" className="lg:w-36">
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
            className="gap-2"
          >
            <FilterX className="h-4 w-4" />
            Reset
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setWhatsappPreviewOpen(true)}
            disabled={filtered.length === 0}
            className="gap-2"
          >
            <MessageCircle className="h-4 w-4" />
            Preview WA
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nomor Input</TableHead>
              <TableHead>Tanggal</TableHead>
              <TableHead>Jenis</TableHead>
              <TableHead>Tim / Jam Kerja</TableHead>
              <TableHead>Kode</TableHead>
              <TableHead className="min-w-[220px]">Uraian Kendala</TableHead>
              <TableHead>Hasil Foto</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Sinkron Sheet</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((report) => {
              const attachments = report.attachments ?? []
              const jamKerja = resolveReportJamKerja(report)
              const team = report.recordData?.timKerja?.trim() ?? ""
              const teamLabel = team && !isJamKerjaValue(team) ? team : "-"
              const isWorkflowReport = isWorkflowRecordType(report.recordType)

              return (
                <TableRow key={report.id}>
                  <TableCell className="whitespace-nowrap font-medium">{reportNumber(report)}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    {report.tanggalKejadian ? format(report.tanggalKejadian.toDate(), "dd MMM yyyy") : "-"}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="whitespace-nowrap">
                      {report.recordType ? TECHNICAL_RECORD_TYPE_LABELS[report.recordType] : "Laporan Kerusakan"}
                    </Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm">
                    <p>{teamLabel}</p>
                    <p className="text-muted-foreground">{jamKerja || "-"}</p>
                  </TableCell>
                  <TableCell className="whitespace-nowrap font-mono text-xs">
                    {recordCode(report)}
                  </TableCell>
                  <TableCell>
                    <p className="line-clamp-2 max-w-xs text-sm">{report.deskripsi || "-"}</p>
                  </TableCell>
                  <TableCell>
                    {attachments.length === 0 ? (
                      <span className="text-muted-foreground">-</span>
                    ) : (
                      <div className="flex items-center gap-1">
                        {attachments.slice(0, 2).map((attachment) => (
                          <AttachmentThumbnail
                            key={attachment.path}
                            attachment={attachment}
                            className="h-10 w-10 rounded-md border object-cover"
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
                    {isWorkflowReport
                      ? <Badge className={STATUS_STYLES[report.status]}>{STATUS_LABELS[report.status]}</Badge>
                      : <Badge variant="outline">Tercatat</Badge>}
                  </TableCell>
                  <TableCell>
                    {(() => {
                      const driveError = report.attachments?.find((item) => item.driveError)?.driveError
                      const meta = driveError && report.sheetRowNumber != null
                        ? { label: "⚠️ Drive gagal", className: "bg-amber-100 text-amber-800" }
                        : SYNC_META[report.syncStatus] ?? SYNC_META.not_synced
                      return (
                        <Badge className={meta.className} title={driveError ?? report.sheetTab ?? undefined}>
                          {meta.label}
                        </Badge>
                      )
                    })()}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button variant="outline" size="sm" onClick={() => onSelectReport(report)}>
                        Detail
                      </Button>
                      <Button variant="ghost" size="icon" asChild aria-label={`Edit ${reportNumber(report)}`}>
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
                <TableCell colSpan={10} className="py-8 text-center text-sm text-muted-foreground">
                  Belum ada laporan yang cocok.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <p className="text-xs text-muted-foreground">
        Menampilkan {filtered.length} dari {reports.length} laporan terbaru.
      </p>

      <Dialog open={whatsappPreviewOpen} onOpenChange={setWhatsappPreviewOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-hidden">
          <DialogHeader>
            <DialogTitle>Preview teks WhatsApp</DialogTitle>
            <DialogDescription>
              Teks ini dibuat dari {filtered.length} laporan yang sedang tampil. Periksa dulu sebelum disalin ke grup WA.
            </DialogDescription>
          </DialogHeader>
          <pre className="max-h-[55vh] overflow-auto whitespace-pre-wrap rounded-lg border bg-muted/40 p-4 font-mono text-xs leading-relaxed">
            {whatsappText}
          </pre>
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
