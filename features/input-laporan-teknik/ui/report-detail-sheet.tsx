"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { format } from "date-fns"
import { Camera, ClipboardList, Clock3, History, Info, Pencil } from "lucide-react"
import { toast } from "sonner"

import { cn } from "@/lib/utils"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { useRole } from "@/lib/hooks/use-role"
import { deleteReport, subscribeLogs, updateReportStatus } from "../data/reports-firestore"
import { isWorkflowRecordType } from "../lib/report-type"
import { isJamKerjaValue, resolveReportJamKerja } from "../lib/jam-kerja"
import {
  calculateLineStopIntervalMinutes,
  normalizeLineStops,
  parseLineStopDate,
  resolveTotalLineStopMinutes,
} from "../lib/line-stop"
import {
  CATEGORY_LABELS,
  MAINTENANCE_RESULT_LABELS,
  PRIORITY_LABELS,
  STATUS_LABELS,
  STATUS_TRANSITIONS,
  TECHNICAL_RECORD_TYPE_LABELS,
} from "../model/constants"
import type { LaporanStatus, LaporanTeknik, LaporanTeknikLog } from "../model/types"
import { AttachmentThumbnail } from "./attachment-thumbnail"

const RECORD_TYPE_BADGE: Record<string, string> = {
  lkm: "border-rose-200 bg-rose-50 text-rose-700",
  pm: "border-emerald-200 bg-emerald-50 text-emerald-700",
  lkt: "border-sky-200 bg-sky-50 text-sky-700",
  "gas-meter": "border-orange-200 bg-orange-50 text-orange-700",
  "electricity-meter": "border-amber-200 bg-amber-50 text-amber-800",
  "water-meter": "border-cyan-200 bg-cyan-50 text-cyan-700",
}

export function ReportDetailSheet({ report, onOpenChange, actor }: {
  report: LaporanTeknik | null
  onOpenChange: (open: boolean) => void
  actor: { uid: string; name: string }
}) {
  const { isAdmin } = useRole()
  const [logs, setLogs] = useState<LaporanTeknikLog[]>([])
  const [nextStatus, setNextStatus] = useState("")
  const [note, setNote] = useState("")
  const isWorkOrderReport = report?.recordType === "lkm"
    || report?.recordType === "pm"
    || report?.recordType === "lkt"
  const isWorkflowReport = isWorkflowRecordType(report?.recordType)
  const isMeterReport = Boolean(report?.recordType?.endsWith("-meter"))
  const lineStops = report?.recordType === "lkm"
    ? normalizeLineStops(report.recordData as Record<string, unknown> | undefined)
    : []
  const totalLineStopMenit = report?.recordType === "lkm"
    ? resolveTotalLineStopMinutes(report.recordData as Record<string, unknown> | undefined)
    : 0
  const formatLineStopTime = (value: string) => {
    const parsed = parseLineStopDate(value)
    return parsed ? format(parsed, "dd/MM/yyyy HH:mm") : value
  }
  const recordNumber = report?.recordData?.nomorLkm
    ?? report?.recordData?.nomorPm
    ?? report?.recordData?.nomorLkt
    ?? report?.recordData?.nomorMeter
    ?? report?.nomorLaporan
  const recordCode = report?.recordData?.kodeDowntime
    ?? report?.recordData?.kodePm
    ?? report?.recordData?.kodeLkt
  const hasCategorizedAttachments = report?.attachments?.some((attachment) => Boolean(attachment.category)) ?? false

  useEffect(() => {
    if (!report) {
      return
    }
    return subscribeLogs(report.id, setLogs)
  }, [report])

  async function changeStatus() {
    if (!report || !nextStatus) return
    try {
      await updateReportStatus({
        reportId: report.id,
        fromStatus: report.status,
        toStatus: nextStatus as LaporanStatus,
        note,
        actor,
      })
      toast.success("Status laporan berhasil diperbarui.")
      setNextStatus("")
      setNote("")
    } catch (error) {
      console.error(error)
      toast.error("Gagal memperbarui status.")
    }
  }

  async function removeReport() {
    if (!report) return
    try {
      // deleteReport sudah membersihkan file Supabase (attachment hot)
      // dan mempertahankan salinan Drive (attachment archived) sebagai arsip.
      await deleteReport(report.id)
      toast.success("Laporan berhasil dihapus.")
      onOpenChange(false)
    } catch (error) {
      console.error(error)
      toast.error("Gagal menghapus laporan.")
    }
  }

  return (
    <Sheet open={Boolean(report)} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto bg-gradient-to-b from-muted/30 to-background sm:max-w-xl">
        {report && (
          <>
            <SheetHeader className="border-b pb-4">
              <div className="flex items-start justify-between gap-3 pr-8">
                <div className="flex items-start gap-3">
                  <div className={cn(
                    "mt-0.5 rounded-xl border p-2.5 shadow-2xs",
                    RECORD_TYPE_BADGE[report.recordType ?? "lkm"] ?? "bg-card text-muted-foreground"
                  )}>
                    <ClipboardList className="h-5 w-5" />
                  </div>
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px] font-semibold",
                          RECORD_TYPE_BADGE[report.recordType ?? "lkm"] ?? ""
                        )}
                      >
                        {report.recordType ? TECHNICAL_RECORD_TYPE_LABELS[report.recordType] : "Laporan Kerusakan"}
                      </Badge>
                      {isWorkflowReport && (
                        <Badge variant="secondary" className="text-[10px]">
                          {STATUS_LABELS[report.status]} · {PRIORITY_LABELS[report.prioritas]}
                        </Badge>
                      )}
                    </div>
                    <SheetTitle className="text-xl">{recordNumber}</SheetTitle>
                    <SheetDescription className="sr-only">
                      {report.recordType
                        ? TECHNICAL_RECORD_TYPE_LABELS[report.recordType]
                        : "Laporan Kerusakan"}
                    </SheetDescription>
                    {recordCode && (
                      <code className="inline-block rounded-md bg-muted px-2 py-1 font-mono text-[11px] text-foreground/80">
                        {recordCode}
                      </code>
                    )}
                  </div>
                </div>
                <Button variant="outline" size="sm" asChild className="gap-2 rounded-xl transition-all hover:border-primary/50 hover:bg-primary/5">
                  <Link href={`/projects/input-laporan-teknik/catat/${report.recordType ?? "lkm"}?edit=${report.id}`}>
                    <Pencil className="h-4 w-4" />
                    Edit
                  </Link>
                </Button>
              </div>
            </SheetHeader>

            <div className="mt-5 space-y-5">
              {(!report.recordType || report.recordType === "lkm") && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-gradient-to-r from-amber-50 to-white p-3.5 shadow-2xs">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-800/80">Repair Time</p>
                      <p className="mt-0.5 text-lg font-bold tabular-nums text-amber-900">{report.downtimeMenit} menit</p>
                    </div>
                    <div className="rounded-lg bg-amber-100 p-2">
                      <Clock3 className="h-4 w-4 text-amber-700" />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-gradient-to-r from-rose-50 to-white p-3.5 shadow-2xs">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-rose-800/80">Downtime Line Stop</p>
                      <p className="mt-0.5 text-lg font-bold tabular-nums text-rose-900">{totalLineStopMenit} menit</p>
                    </div>
                    <div className="rounded-lg bg-rose-100 p-2">
                      <Clock3 className="h-4 w-4 text-rose-700" />
                    </div>
                  </div>
                </div>
              )}

              <section className="space-y-4 rounded-2xl border bg-card p-4 shadow-sm">
                <div className="flex items-center gap-2">
                  <Info className="h-4 w-4 text-muted-foreground" />
                  <h3 className="text-sm font-semibold">Informasi laporan</h3>
                </div>
                <div className="grid grid-cols-2 gap-2.5 text-sm">
                  <div className="rounded-lg bg-muted/40 px-3 py-2">
                    <p className="text-[11px] text-muted-foreground">{report.recordType?.endsWith("-meter") ? "Identitas meter" : "Mesin"}</p>
                    <p className="mt-0.5 font-medium">{report.machineName}</p>
                  </div>
                  <div className="rounded-lg bg-muted/40 px-3 py-2">
                    <p className="text-[11px] text-muted-foreground">{isMeterReport ? "Line" : "Line / Area"}</p>
                    <p className="mt-0.5 font-medium">{isMeterReport ? report.line : `${report.line} / ${report.area || "-"}`}</p>
                  </div>
                  {isWorkflowReport && (
                    <div className="rounded-lg bg-muted/40 px-3 py-2">
                      <p className="text-[11px] text-muted-foreground">Kategori</p>
                      <p className="mt-0.5 font-medium">{CATEGORY_LABELS[report.kategori]}</p>
                    </div>
                  )}
                  {(!report.recordType || report.recordType === "lkm") && (
                    <div className="rounded-lg bg-muted/40 px-3 py-2">
                      <p className="text-[11px] text-muted-foreground">Repair Time</p>
                      <p className="mt-0.5 font-medium">{report.downtimeMenit} menit</p>
                    </div>
                  )}
                  {report.recordType === "lkm" && (lineStops.length > 0 || totalLineStopMenit > 0) && (
                    <div className="rounded-lg bg-muted/40 px-3 py-2">
                      <p className="text-[11px] text-muted-foreground">Downtime Line Stop</p>
                      <p className="mt-0.5 font-medium">{totalLineStopMenit} menit</p>
                    </div>
                  )}
                  {isWorkOrderReport && report.recordData?.nomorLkm && (
                    <div className="rounded-lg bg-muted/40 px-3 py-2">
                      <p className="text-[11px] text-muted-foreground">Nomor LKM</p>
                      <p className="mt-0.5 font-mono font-medium">{report.recordData.nomorLkm}</p>
                    </div>
                  )}
                  {isWorkOrderReport && report.recordData?.nomorPm && (
                    <div className="rounded-lg bg-muted/40 px-3 py-2">
                      <p className="text-[11px] text-muted-foreground">Nomor PM</p>
                      <p className="mt-0.5 font-mono font-medium">{report.recordData.nomorPm}</p>
                    </div>
                  )}
                  {isWorkOrderReport && report.recordData?.nomorLkt && (
                    <div className="rounded-lg bg-muted/40 px-3 py-2">
                      <p className="text-[11px] text-muted-foreground">Nomor LKT</p>
                      <p className="mt-0.5 font-mono font-medium">{report.recordData.nomorLkt}</p>
                    </div>
                  )}
                  {report.recordType?.endsWith("-meter") && report.recordData?.nomorMeter && (
                    <div className="rounded-lg bg-muted/40 px-3 py-2">
                      <p className="text-[11px] text-muted-foreground">Nomor Laporan</p>
                      <p className="mt-0.5 font-mono font-medium">{report.recordData.nomorMeter}</p>
                    </div>
                  )}
                  {isWorkOrderReport && recordCode && (
                    <div className="rounded-lg bg-muted/40 px-3 py-2">
                      <p className="text-[11px] text-muted-foreground">Kode {report.recordType === "lkm" ? "Downtime" : report.recordType?.toUpperCase()}</p>
                      <p className="mt-0.5 break-all font-mono text-xs font-medium">{recordCode}</p>
                    </div>
                  )}
                  {report.recordData?.timKerja && !isJamKerjaValue(report.recordData.timKerja) && (
                    <div className="rounded-lg bg-muted/40 px-3 py-2">
                      <p className="text-[11px] text-muted-foreground">Tim Kerja</p>
                      <p className="mt-0.5 font-medium">{report.recordData.timKerja}</p>
                    </div>
                  )}
                  {resolveReportJamKerja(report) && (
                    <div className="rounded-lg bg-muted/40 px-3 py-2">
                      <p className="text-[11px] text-muted-foreground">Jam Kerja</p>
                      <p className="mt-0.5 font-medium">{resolveReportJamKerja(report)}</p>
                    </div>
                  )}
                  {isWorkOrderReport && report.recordData?.nomorMesin && (
                    <div className="rounded-lg bg-muted/40 px-3 py-2">
                      <p className="text-[11px] text-muted-foreground">Nomor Mesin</p>
                      <p className="mt-0.5 font-medium">{report.recordData.nomorMesin}</p>
                    </div>
                  )}
                  {isWorkOrderReport && report.recordData?.kategoriKerusakan && (
                    <div className="rounded-lg bg-muted/40 px-3 py-2">
                      <p className="text-[11px] text-muted-foreground">Kategori Kerusakan</p>
                      <p className="mt-0.5 font-medium">{CATEGORY_LABELS[report.recordData.kategoriKerusakan]}</p>
                    </div>
                  )}
                  {report.recordType === "lkm" && report.recordData?.waktuDiterima && (
                    <div className="rounded-lg bg-muted/40 px-3 py-2">
                      <p className="text-[11px] text-muted-foreground">Waktu Dilaporkan</p>
                      <p className="mt-0.5 font-mono text-xs font-medium">{format(new Date(report.recordData.waktuDiterima), "dd/MM/yyyy HH:mm")}</p>
                    </div>
                  )}
                  {report.recordType === "lkm" && report.recordData?.waktuDikerjakan && (
                    <div className="rounded-lg bg-muted/40 px-3 py-2">
                      <p className="text-[11px] text-muted-foreground">Waktu Dikerjakan</p>
                      <p className="mt-0.5 font-mono text-xs font-medium">{format(new Date(report.recordData.waktuDikerjakan), "dd/MM/yyyy HH:mm")}</p>
                    </div>
                  )}
                  {report.recordType === "lkm" && report.recordData?.waktuSelesai && (
                    <div className="rounded-lg bg-muted/40 px-3 py-2">
                      <p className="text-[11px] text-muted-foreground">Waktu Diserahkan</p>
                      <p className="mt-0.5 font-mono text-xs font-medium">{format(new Date(report.recordData.waktuSelesai), "dd/MM/yyyy HH:mm")}</p>
                    </div>
                  )}
                  {report.recordType === "lkm" && report.recordData?.waktuDiserahkan && (
                    <div className="rounded-lg bg-muted/40 px-3 py-2">
                      <p className="text-[11px] text-muted-foreground">Waktu Diterima</p>
                      <p className="mt-0.5 font-mono text-xs font-medium">{format(new Date(report.recordData.waktuDiserahkan), "dd/MM/yyyy HH:mm")}</p>
                    </div>
                  )}
                  {report.recordType === "lkm" && lineStops.length === 1 && lineStops[0]?.lineStop && (
                    <div className="rounded-lg bg-muted/40 px-3 py-2">
                      <p className="text-[11px] text-muted-foreground">Line Stop</p>
                      <p className="mt-0.5 font-mono text-xs font-medium">{formatLineStopTime(lineStops[0].lineStop)}</p>
                    </div>
                  )}
                  {report.recordType === "lkm" && lineStops.length === 1 && lineStops[0]?.lineStart && (
                    <div className="rounded-lg bg-muted/40 px-3 py-2">
                      <p className="text-[11px] text-muted-foreground">Line Start</p>
                      <p className="mt-0.5 font-mono text-xs font-medium">{formatLineStopTime(lineStops[0].lineStart)}</p>
                    </div>
                  )}
                  <div className="rounded-lg bg-muted/40 px-3 py-2">
                    <p className="text-[11px] text-muted-foreground">Pelapor</p>
                    <p className="mt-0.5 font-medium">{report.pelaporNama}</p>
                  </div>
                  <div className="rounded-lg bg-muted/40 px-3 py-2">
                    <p className="text-[11px] text-muted-foreground">Teknisi</p>
                    <p className="mt-0.5 font-medium">{report.teknisiNama || "-"}</p>
                  </div>
                </div>
              {report.recordType === "lkm" && lineStops.length > 1 && (
                <div>
                  <p className="text-sm text-muted-foreground">Daftar Line Stop ({lineStops.length} kejadian · Downtime {totalLineStopMenit} menit)</p>
                  <div className="mt-2 space-y-1">
                    {lineStops.map((entry, index) => (
                      <p key={`${entry.lineStop}-${entry.lineStart}-${index}`} className="text-sm font-medium">
                        #{index + 1}: {entry.lineStop ? formatLineStopTime(entry.lineStop) : "-"} – {entry.lineStart ? formatLineStopTime(entry.lineStart) : "-"} ({calculateLineStopIntervalMinutes(entry.lineStop, entry.lineStart)} menit)
                      </p>
                    ))}
                  </div>
                </div>
              )}
              {isWorkOrderReport && (report.recordData?.sparePartsUsed?.length ?? 0) > 0 && (
                <div>
                  <p className="text-sm text-muted-foreground">Penggunaan Spare Part</p>
                  <div className="mt-2 space-y-1">
                    {report.recordData?.sparePartsUsed?.map((part, index) => (
                      <p key={`${part.name}-${index}`} className="text-sm font-medium">
                        {part.name} - {part.quantity}
                      </p>
                    ))}
                  </div>
                </div>
              )}
              {(report.recordData?.gasReadings?.length ?? 0) > 0 && (
                <div>
                  <p className="text-sm text-muted-foreground">
                    Rekap Pembacaan Meteran Gas ({report.recordData?.gasReadings?.length} titik · Total pemakaian {report.recordData?.usage ?? 0} M3)
                  </p>
                  <div className="mt-2 space-y-1.5">
                    {report.recordData?.gasReadings?.map((entry, index) => (
                      <div key={`${entry.location}-${index}`} className="flex items-center justify-between gap-2 rounded-md border bg-muted/20 px-3 py-1.5 text-sm">
                        <span className="font-medium">{entry.location}</span>
                        <span className="font-mono text-xs text-muted-foreground">
                          {entry.reading} {entry.unit || "M3"} (pemakaian {entry.usage} {entry.unit || "M3"})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {report.recordData?.reading !== undefined && !(report.recordData?.gasReadings?.length) && (
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div><p className="text-muted-foreground">Angka pembacaan</p><p className="font-medium">{report.recordData.reading} {report.recordData.unit}</p></div>
                  {report.recordData.usage !== undefined && (
                    <div><p className="text-muted-foreground">Pemakaian / Selisih</p><p className="font-medium">{report.recordData.usage} {report.recordData.unit}</p></div>
                  )}
                  {report.recordData.ph !== undefined && (
                    <div><p className="text-muted-foreground">pH</p><p className="font-medium">{report.recordData.ph}</p></div>
                  )}
                  {report.recordData.debit !== undefined && (
                    <div><p className="text-muted-foreground">Debit</p><p className="font-medium">{report.recordData.debit}</p></div>
                  )}
                </div>
              )}
              {report.recordData?.maintenanceResult && (
                <div><p className="text-sm text-muted-foreground">Hasil perawatan</p><p className="mt-1 font-medium">{MAINTENANCE_RESULT_LABELS[report.recordData.maintenanceResult]}</p></div>
              )}
              <div className="rounded-xl border bg-muted/20 p-3.5">
                <p className="text-xs font-medium text-muted-foreground">
                  {report.recordType?.endsWith("-meter")
                    ? "Pembacaan"
                    : "Uraian pekerjaan / kendala"}
                </p>
                <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed">{report.deskripsi}</p>
              </div>
              {(!report.recordType || isWorkOrderReport) && (
                <div className="rounded-xl border bg-muted/20 p-3.5">
                  <p className="text-xs font-medium text-muted-foreground">Tindakan / perbaikan</p>
                  <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed">{report.tindakanSementara || "-"}</p>
                </div>
              )}
              </section>
              {(report.attachments?.length ?? 0) > 0 && (
                <section className="rounded-xl border bg-card p-4 shadow-sm">
                  <div className="mb-4 flex items-center gap-2">
                    <Camera className="h-4 w-4 text-muted-foreground" />
                    <h3 className="text-sm font-semibold">Dokumentasi foto</h3>
                    <Badge variant="outline" className="ml-auto text-[10px]">{report.attachments.length} foto</Badge>
                  </div>
                  {isWorkOrderReport && hasCategorizedAttachments ? (
                    <div className="space-y-4">
                      {([
                        [report.recordType === "lkt" ? "lkt" : "lkm", report.recordType === "lkt" ? "Foto LKT" : "Foto LKM"],
                        ["before", "Foto Sebelum"],
                        ["after", "Foto Sesudah"],
                      ] as const).map(([category, label]) => {
                        const categoryAttachments = report.attachments.filter((attachment) => attachment.category === category)
                        if (categoryAttachments.length === 0) return null
                        return (
                          <div key={category}>
                            <p className="mb-2 text-sm text-muted-foreground">{label}</p>
                            <div className="grid grid-cols-2 gap-2">
                              {categoryAttachments.map((attachment, index) => (
                                <AttachmentThumbnail
                                  key={`${attachment.path ?? attachment.name}-${index}`}
                                  attachment={attachment}
                                  size="full"
                                  className="h-32 w-full rounded-md border object-cover transition-transform duration-200 hover:scale-[1.03] hover:shadow-md"
                                  linked
                                />
                              ))}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  ) : (
                    <div>
                      <p className="mb-2 text-sm text-muted-foreground">Foto</p>
                      <div className="grid grid-cols-2 gap-2">
                        {report.attachments.map((attachment, index) => (
                          <AttachmentThumbnail
                            key={`${attachment.path ?? attachment.name}-${index}`}
                            attachment={attachment}
                            size="full"
                            className="h-32 w-full rounded-md border object-cover transition-transform duration-200 hover:scale-[1.03] hover:shadow-md"
                            linked
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              )}

              {isWorkflowReport && STATUS_TRANSITIONS[report.status].length > 0 && (
                <section className="space-y-3 rounded-xl border bg-card p-4 shadow-sm">
                  <div className="flex items-center gap-2">
                    <Info className="h-4 w-4 text-muted-foreground" />
                    <p className="font-medium">Perbarui status</p>
                  </div>
                  <Select value={nextStatus} onValueChange={setNextStatus}>
                    <SelectTrigger><SelectValue placeholder="Pilih status" /></SelectTrigger>
                    <SelectContent>{STATUS_TRANSITIONS[report.status].map((status) => <SelectItem key={status} value={status}>{STATUS_LABELS[status]}</SelectItem>)}</SelectContent>
                  </Select>
                  <Textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="Catatan perubahan (opsional)" />
                  <Button onClick={changeStatus} disabled={!nextStatus} className="transition-all hover:shadow-sm">Simpan Status</Button>
                </section>
              )}

              {isWorkflowReport && (
                <section className="rounded-xl border bg-card p-4 shadow-sm">
                  <div className="mb-4 flex items-center gap-2">
                    <History className="h-4 w-4 text-muted-foreground" />
                    <h3 className="text-sm font-semibold">Riwayat perubahan</h3>
                    <Badge variant="outline" className="ml-auto text-[10px]">{logs.length}</Badge>
                  </div>
                  <div className="space-y-3 border-l-2 border-muted pl-4">
                    {logs.map((log) => (
                      <div key={log.id} className="relative rounded-lg border bg-muted/20 p-3 text-sm transition-colors hover:bg-muted/40">
                        <span className="absolute -left-[21px] top-4 h-2.5 w-2.5 rounded-full border-2 border-background bg-primary" />
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="outline">{STATUS_LABELS[log.toStatus]}</Badge>
                          <span className="text-xs text-muted-foreground">{log.createdAt ? format(log.createdAt.toDate(), "dd MMM yyyy HH:mm") : "-"}</span>
                        </div>
                        <p className="mt-2">{log.note || "Tanpa catatan"}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{log.byName}</p>
                      </div>
                    ))}
                    {logs.length === 0 && (
                      <p className="text-sm text-muted-foreground">Belum ada perubahan status.</p>
                    )}
                  </div>
                </section>
              )}

              {isAdmin && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="destructive" className="transition-all hover:shadow-md">Hapus Catatan</Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Hapus catatan?</AlertDialogTitle>
                      <AlertDialogDescription>Tindakan ini menghapus catatan dan foto terkait.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter><AlertDialogCancel>Batal</AlertDialogCancel><AlertDialogAction onClick={removeReport}>Hapus</AlertDialogAction></AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
