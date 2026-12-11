"use client"

import * as React from "react"
import {
  Camera,
  CheckCircle2,
  Circle,
  ExternalLink,
  ImagePlus,
  Loader2,
  ShieldCheck,
  Trash2,
} from "lucide-react"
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
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { useAuth } from "@/lib/firebase/auth-context"
import {
  advanceDkmStage,
  deleteDkmReport,
  subscribeDkmLogs,
  uploadDkmAttachments,
} from "../data/dkm-firestore"
import { requestDkmSync } from "../lib/dkm-sync-client"
import { DKM_STAGE_META } from "../model/constants"
import { getAllowedNextDkmStages, isDkmVerifier } from "../model/numbering"
import {
  DKM_STAGES,
  type DkmActor,
  type DkmAttachment,
  type DkmLog,
  type DkmReport,
  type DkmStage,
} from "../model/types"

type DkmDetailSheetProps = {
  report: DkmReport | null
  open: boolean
  onOpenChange: (open: boolean) => void
  actor: DkmActor | null
  isAdmin: boolean
}

const dateTimeFormat = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
})

function formatTs(ts: { toDate?: () => Date } | null | undefined): string {
  if (!ts || typeof ts.toDate !== "function") return "-"
  return `${dateTimeFormat.format(ts.toDate())} WIB`
}

function attachmentImageUrl(att: DkmAttachment): string {
  if (att.storageState === "archived" && att.driveFileId) {
    return `https://drive.google.com/thumbnail?id=${encodeURIComponent(att.driveFileId)}&sz=w800`
  }
  return att.thumbnailUrl || att.downloadUrl
}

function attachmentOpenUrl(att: DkmAttachment): string {
  return att.driveWebViewLink || att.downloadUrl
}

export function DkmDetailSheet({
  report,
  open,
  onOpenChange,
  actor,
  isAdmin,
}: DkmDetailSheetProps) {
  const { user } = useAuth()
  const [logs, setLogs] = React.useState<DkmLog[]>([])
  const [nextStage, setNextStage] = React.useState<DkmStage | "">("")
  const [note, setNote] = React.useState("")
  const [alatDanBahan, setAlatDanBahan] = React.useState("")
  const [extraFiles, setExtraFiles] = React.useState<File[]>([])
  const [submitting, setSubmitting] = React.useState(false)
  const [deleteOpen, setDeleteOpen] = React.useState(false)
  const [deleting, setDeleting] = React.useState(false)
  const extraFileRef = React.useRef<HTMLInputElement | null>(null)
  const extraCameraRef = React.useRef<HTMLInputElement | null>(null)

  const canVerify = isDkmVerifier(actor)
  const allowedNext = React.useMemo(
    () => (report ? getAllowedNextDkmStages(report.stage, canVerify) : []),
    [report, canVerify]
  )

  React.useEffect(() => {
    if (!report || !open) {
      setLogs([])
      return
    }
    return subscribeDkmLogs(
      report.id,
      (items) => setLogs(items),
      () => {}
    )
  }, [report, open])

  React.useEffect(() => {
    if (!report) {
      setNextStage("")
      return
    }
    setNextStage(allowedNext[0] ?? "")
    setNote("")
    setAlatDanBahan(report.alatDanBahan || "")
    setExtraFiles([])
  }, [report, allowedNext])

  if (!report) return null
  const currentMeta = DKM_STAGE_META[report.stage]

  async function handleAdvanceStage(e: React.FormEvent) {
    e.preventDefault()
    if (!report || !actor || !nextStage) return
    setSubmitting(true)
    try {
      const uploaded = await uploadDkmAttachments(extraFiles)
      await advanceDkmStage({
        reportId: report.id,
        values: {
          nextStage,
          note,
          alatDanBahan: nextStage === "persiapan_alat_bahan" ? alatDanBahan : undefined,
        },
        extraAttachments: uploaded,
        actor,
      })
      toast.success(`Tahap diperbarui ke ${DKM_STAGE_META[nextStage].label}.`)
      setNote("")
      setExtraFiles([])

      void requestDkmSync(user, { auto: true }).then((res) => {
        if (!res.ok && res.error) {
          toast.warning(`Tahap tersimpan, sinkron Google Sheet tertunda: ${res.error}`)
        }
      })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal memperbarui tahap.")
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete() {
    if (!report || !isAdmin) return
    setDeleting(true)
    try {
      await deleteDkmReport(report.id)
      toast.success(`Laporan ${report.nomorDkm} dihapus.`)
      setDeleteOpen(false)
      onOpenChange(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menghapus laporan.")
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <div className="flex flex-wrap items-center gap-2">
              <SheetTitle className="font-mono">{report.nomorDkm}</SheetTitle>
              <Badge variant="outline" className={currentMeta.badgeClass}>
                {currentMeta.label}
              </Badge>
            </div>
            <SheetDescription className="break-all font-mono text-xs">
              {report.kodeDkm}
            </SheetDescription>
          </SheetHeader>

          <div className="mt-5 space-y-5 px-4 pb-6">
            {/* Informasi Utama */}
            <div className="grid grid-cols-2 gap-3 rounded-lg border p-3 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Tanggal Kejadian</p>
                <p className="font-medium">{formatTs(report.tanggalKejadian)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Divisi Pelapor</p>
                <p className="font-medium">{report.divisi}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Line</p>
                <p className="font-medium">{report.line}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Mesin / Nomor</p>
                <p className="font-medium">
                  {report.namaMesin} ({report.nomorMesin})
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Pelapor</p>
                <p className="font-medium">{report.createdByName}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Sync Google Sheet</p>
                <Badge
                  variant="outline"
                  className={
                    report.syncStatus === "synced"
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600"
                      : report.syncStatus === "failed"
                        ? "border-destructive/40 bg-destructive/10 text-destructive"
                        : "border-amber-500/30 bg-amber-500/10 text-amber-700"
                  }
                >
                  {report.syncStatus === "synced"
                    ? `Tersinkron${report.sheetRowNumber ? ` · Baris ${report.sheetRowNumber}` : ""}`
                    : report.syncStatus === "failed"
                      ? "Gagal sync"
                      : "Menunggu sync"}
                </Badge>
              </div>
              <div className="col-span-2">
                <p className="text-xs text-muted-foreground">Uraian Kendala</p>
                <p className="mt-0.5 whitespace-pre-wrap">{report.uraianKendala}</p>
              </div>
            </div>

            {/* Stepper 5 Tahap */}
            <div className="space-y-2">
              <h4 className="text-sm font-semibold">Tahap Verifikasi &amp; Penanganan</h4>
              <div className="space-y-2 rounded-lg border p-3">
                {DKM_STAGES.map((stageKey) => {
                  const meta = DKM_STAGE_META[stageKey]
                  const entry = report.stageHistory?.[stageKey]
                  const done = report.stageNumber >= meta.number
                  const active = report.stage === stageKey
                  return (
                    <div
                      key={stageKey}
                      className={`flex items-start gap-2.5 rounded-md p-2 text-sm ${
                        active ? "bg-muted/70" : ""
                      }`}
                    >
                      {done ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                      ) : (
                        <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground/50" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className={done ? "font-medium" : "text-muted-foreground"}>
                          {meta.label}
                        </p>
                        {entry ? (
                          <p className="text-xs text-muted-foreground">
                            {formatTs(entry.at)} · {entry.byName}
                            {entry.note ? ` — ${entry.note}` : ""}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Form Lanjutkan Tahap */}
            {report.stage !== "verifikasi_sm_admin" ? (
              <form onSubmit={handleAdvanceStage} className="space-y-3 rounded-lg border p-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold">Perbarui Tahap Laporan</h4>
                  {report.stage === "selesai_pengerjaan" && !canVerify ? (
                    <span className="inline-flex items-center gap-1 text-xs text-amber-600">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Tahap 5 khusus SM / Admin
                    </span>
                  ) : null}
                </div>

                {allowedNext.length > 0 ? (
                  <>
                    <div className="space-y-1.5">
                      <Label>Pilih Tahap Tujuan</Label>
                      <Select
                        value={nextStage}
                        onValueChange={(val) => setNextStage(val as DkmStage)}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Pilih tahap" />
                        </SelectTrigger>
                        <SelectContent>
                          {allowedNext.map((s) => (
                            <SelectItem key={s} value={s}>
                              {DKM_STAGE_META[s].label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {nextStage === "persiapan_alat_bahan" ? (
                      <div className="space-y-1.5">
                        <Label>Daftar Alat &amp; Bahan</Label>
                        <Textarea
                          rows={2}
                          value={alatDanBahan}
                          onChange={(e) => setAlatDanBahan(e.target.value)}
                          placeholder="Contoh: Bearing 6205 2 pcs, V-belt A42..."
                        />
                      </div>
                    ) : null}

                    <div className="space-y-1.5">
                      <Label>
                        {nextStage === "verifikasi_sm_admin"
                          ? "Catatan Verifikasi SM / Admin (opsional)"
                          : "Catatan Tahap / Hasil Pengecekan"}
                      </Label>
                      <Textarea
                        rows={3}
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="Tuliskan hasil pengecekan, tindakan perbaikan, atau catatan verifikasi..."
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => extraCameraRef.current?.click()}
                          disabled={submitting || extraFiles.length >= 4}
                        >
                          <Camera className="mr-2 h-4 w-4" />
                          Kamera
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => extraFileRef.current?.click()}
                          disabled={submitting || extraFiles.length >= 4}
                        >
                          <ImagePlus className="mr-2 h-4 w-4" />
                          Galeri ({extraFiles.length})
                        </Button>
                      </div>
                      <input
                        ref={extraCameraRef}
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        onChange={(e) => {
                          const picked = Array.from(e.target.files ?? [])
                          if (picked.length > 0) {
                            setExtraFiles((prev) => [...prev, ...picked].slice(0, 4))
                          }
                          e.target.value = ""
                        }}
                      />
                      <input
                        ref={extraFileRef}
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                          const picked = Array.from(e.target.files ?? [])
                          if (picked.length > 0) {
                            setExtraFiles((prev) => [...prev, ...picked].slice(0, 4))
                          }
                          e.target.value = ""
                        }}
                      />

                      <Button type="submit" disabled={submitting || !nextStage} className="min-h-10">
                        {submitting ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Menyimpan...
                          </>
                        ) : nextStage === "verifikasi_sm_admin" ? (
                          <>
                            <ShieldCheck className="mr-2 h-4 w-4" />
                            Verifikasi (Tahap 5)
                          </>
                        ) : (
                          "Simpan Perubahan Tahap"
                        )}
                      </Button>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Menunggu verifikasi final oleh Section Manager atau Admin.
                  </p>
                )}
              </form>
            ) : (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
                Laporan ini telah selesai dan diverifikasi pada Tahap 5 oleh{" "}
                <strong>{report.stageHistory?.verifikasi_sm_admin?.byName ?? "SM / Admin"}</strong>.
              </div>
            )}

            {/* Dokumentasi Foto */}
            <div className="space-y-2">
              <h4 className="text-sm font-semibold">
                Dokumentasi Foto ({report.attachments?.length ?? 0})
              </h4>
              {report.attachments && report.attachments.length > 0 ? (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {report.attachments.map((att, idx) => (
                    <a
                      key={`${att.path}-${idx}`}
                      href={attachmentOpenUrl(att)}
                      target="_blank"
                      rel="noreferrer"
                      className="group relative overflow-hidden rounded-md border"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={attachmentImageUrl(att)}
                        alt={att.name}
                        className="h-28 w-full object-cover transition-transform group-hover:scale-105"
                      />
                      <span className="absolute bottom-1 right-1 inline-flex items-center gap-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] text-white">
                        {att.driveWebViewLink ? "Drive" : "Buka"}
                        <ExternalLink className="h-2.5 w-2.5" />
                      </span>
                    </a>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">Tidak ada foto terlampir.</p>
              )}
            </div>

            {/* Riwayat Log */}
            {logs.length > 0 ? (
              <div className="space-y-2">
                <h4 className="text-sm font-semibold">Riwayat Aktivitas</h4>
                <div className="space-y-2 rounded-lg border p-3 text-xs">
                  {logs.map((log) => (
                    <div key={log.id} className="border-b pb-2 last:border-0 last:pb-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium">
                          {DKM_STAGE_META[log.toStage]?.label ?? log.toStage}
                        </span>
                        <span className="text-muted-foreground">{formatTs(log.createdAt)}</span>
                      </div>
                      <p className="mt-0.5 text-muted-foreground">
                        {log.byName}
                        {log.note ? ` · ${log.note}` : ""}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {isAdmin ? (
              <div className="pt-2">
                <Button
                  type="button"
                  variant="destructive"
                  className="w-full"
                  onClick={() => setDeleteOpen(true)}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Hapus Laporan DKM (Admin)
                </Button>
              </div>
            ) : null}
          </div>
        </SheetContent>
      </Sheet>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus laporan {report.nomorDkm}?</AlertDialogTitle>
            <AlertDialogDescription>
              Laporan ini akan dihapus permanen dari database aplikasi.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                void handleDelete()
              }}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? "Menghapus..." : "Hapus"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
