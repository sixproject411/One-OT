"use client"

import { useEffect, useState } from "react"
import { format } from "date-fns"
import { toast } from "sonner"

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
import { deleteReportAttachment, deleteReport, subscribeLogs, updateReportStatus } from "../data/reports-firestore"
import { STATUS_LABELS, STATUS_TRANSITIONS, CATEGORY_LABELS, PRIORITY_LABELS } from "../model/constants"
import type { LaporanStatus, LaporanTeknik, LaporanTeknikLog } from "../model/types"

export function ReportDetailSheet({ report, onOpenChange, actor }: {
  report: LaporanTeknik | null
  onOpenChange: (open: boolean) => void
  actor: { uid: string; name: string }
}) {
  const { isAdmin } = useRole()
  const [logs, setLogs] = useState<LaporanTeknikLog[]>([])
  const [nextStatus, setNextStatus] = useState("")
  const [note, setNote] = useState("")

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
      for (const attachment of report.attachments ?? []) {
        await deleteReportAttachment(attachment)
      }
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
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        {report && (
          <>
            <SheetHeader>
              <SheetTitle>{report.nomorLaporan}</SheetTitle>
              <SheetDescription>{STATUS_LABELS[report.status]} - {PRIORITY_LABELS[report.prioritas]}</SheetDescription>
            </SheetHeader>

            <div className="mt-6 space-y-6">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div><p className="text-muted-foreground">Mesin</p><p className="font-medium">{report.machineName}</p></div>
                <div><p className="text-muted-foreground">Line / Area</p><p className="font-medium">{report.line} / {report.area || "-"}</p></div>
                <div><p className="text-muted-foreground">Kategori</p><p className="font-medium">{CATEGORY_LABELS[report.kategori]}</p></div>
                <div><p className="text-muted-foreground">Downtime</p><p className="font-medium">{report.downtimeMenit} menit</p></div>
                <div><p className="text-muted-foreground">Pelapor</p><p className="font-medium">{report.pelaporNama}</p></div>
                <div><p className="text-muted-foreground">Teknisi</p><p className="font-medium">{report.teknisiNama || "-"}</p></div>
              </div>
              <div><p className="text-sm text-muted-foreground">Deskripsi</p><p className="mt-1 whitespace-pre-wrap">{report.deskripsi}</p></div>
              <div><p className="text-sm text-muted-foreground">Tindakan sementara</p><p className="mt-1 whitespace-pre-wrap">{report.tindakanSementara || "-"}</p></div>

              {(report.attachments?.length ?? 0) > 0 && (
                <div>
                  <p className="mb-2 text-sm text-muted-foreground">Foto</p>
                  <div className="grid grid-cols-2 gap-2">
                    {report.attachments.map((attachment) => (
                      <a key={attachment.path} href={attachment.downloadUrl} target="_blank" rel="noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={attachment.downloadUrl} alt={attachment.name} className="h-32 w-full rounded-md border object-cover" />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {STATUS_TRANSITIONS[report.status].length > 0 && (
                <div className="space-y-3 rounded-lg border p-4">
                  <p className="font-medium">Perbarui status</p>
                  <Select value={nextStatus} onValueChange={setNextStatus}>
                    <SelectTrigger><SelectValue placeholder="Pilih status" /></SelectTrigger>
                    <SelectContent>{STATUS_TRANSITIONS[report.status].map((status) => <SelectItem key={status} value={status}>{STATUS_LABELS[status]}</SelectItem>)}</SelectContent>
                  </Select>
                  <Textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="Catatan perubahan (opsional)" />
                  <Button onClick={changeStatus} disabled={!nextStatus}>Simpan Status</Button>
                </div>
              )}

              <div>
                <p className="mb-3 font-medium">Riwayat perubahan</p>
                <div className="space-y-3">
                  {logs.map((log) => (
                    <div key={log.id} className="rounded-lg border p-3 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="outline">{STATUS_LABELS[log.toStatus]}</Badge>
                        <span className="text-xs text-muted-foreground">{log.createdAt ? format(log.createdAt.toDate(), "dd MMM yyyy HH:mm") : "-"}</span>
                      </div>
                      <p className="mt-2">{log.note || "Tanpa catatan"}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{log.byName}</p>
                    </div>
                  ))}
                </div>
              </div>

              {isAdmin && (
                <AlertDialog>
                  <AlertDialogTrigger asChild><Button variant="destructive">Hapus Laporan</Button></AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Hapus laporan?</AlertDialogTitle>
                      <AlertDialogDescription>Tindakan ini menghapus laporan dan foto terkait.</AlertDialogDescription>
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
