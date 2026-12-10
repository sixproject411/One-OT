"use client"

import * as React from "react"
import { ClipboardCheck, MapPin, Pencil, QrCode, Trash2, TriangleAlert } from "lucide-react"
import { toast } from "sonner"

import { deleteAparAsset, updateAparAssetStatus } from "@/features/apar-management/data/assets-firestore"
import { APAR_ASSET_STATUSES } from "@/features/apar-management/model/constants"
import { getExpiryRemaining } from "@/features/apar-management/model/expiry"
import type { AparActor, AparAsset, AparAssetStatus, AparComplianceStatus } from "@/features/apar-management/model/types"
import { InspectionForm } from "@/features/apar-management/ui/inspection-form"
import { QrLabelDialog } from "@/features/apar-management/ui/qr-label-dialog"
import { RelocationForm } from "@/features/apar-management/ui/relocation-form"
import { ReportForm } from "@/features/apar-management/ui/report-form"
import { Badge } from "@/components/ui/badge"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { useRole } from "@/lib/hooks/use-role"
import { AdminButton } from "@/features/apar-management/ui/admin-button"

type AssetDetailSheetProps = {
  projectId: string
  actor: AparActor | null
  asset: AparAsset | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onEdit: (asset: AparAsset) => void
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Gagal memperbarui status APAR"
}

function complianceBadge(status: AparComplianceStatus): { className: string; label: string } {
  if (status === "on_time") return { className: "border-emerald-200 bg-emerald-500/10 text-emerald-700", label: "Tepat waktu" }
  if (status === "due_soon") return { className: "border-amber-200 bg-amber-500/10 text-amber-700", label: "Segera jatuh tempo" }
  if (status === "overdue") return { className: "border-red-200 bg-red-500/10 text-red-700", label: "Terlambat" }
  return { className: "border-slate-200 bg-slate-500/10 text-slate-700", label: "Belum ada data" }
}

export function AssetDetailSheet({ projectId, actor, asset, open, onOpenChange, onEdit }: AssetDetailSheetProps) {
  const { isAdmin } = useRole()
  const [status, setStatus] = React.useState<AparAssetStatus>("active")
  const [saving, setSaving] = React.useState(false)
  const [statusConfirmOpen, setStatusConfirmOpen] = React.useState(false)
  const [inspectionOpen, setInspectionOpen] = React.useState(false)
  const [reportOpen, setReportOpen] = React.useState(false)
  const [relocationOpen, setRelocationOpen] = React.useState(false)
  const [qrOpen, setQrOpen] = React.useState(false)
  const [deleteOpen, setDeleteOpen] = React.useState(false)
  const [deleteConfirm, setDeleteConfirm] = React.useState("")
  const [deleting, setDeleting] = React.useState(false)
  const previousSerial = React.useRef<string | null>(null)

  React.useEffect(() => {
    if (asset?.serialNumber !== previousSerial.current) {
      previousSerial.current = asset?.serialNumber ?? null
      if (asset) setStatus(asset.assetStatus)
      setStatusConfirmOpen(false)
      setDeleteOpen(false)
      setDeleteConfirm("")
    }
  }, [asset, asset?.serialNumber])

  async function saveStatus() {
    if (!asset || !actor) {
      toast.error("Sesi pengguna belum siap")
      return
    }

    try {
      setSaving(true)
      await updateAparAssetStatus(projectId, asset.serialNumber, status, actor)
      toast.success("APAR disimpan")
      setStatusConfirmOpen(false)
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!isAdmin) {
      toast.error("Hanya admin yang dapat menghapus APAR")
      return
    }
    if (!asset || !actor) {
      toast.error("Sesi pengguna belum siap")
      return
    }
    if (deleteConfirm !== asset.serialNumber) {
      toast.error(`Ketik ${asset.serialNumber} untuk konfirmasi`)
      return
    }
    try {
      setDeleting(true)
      await deleteAparAsset(projectId, asset.serialNumber, actor)
      toast.success("APAR dihapus")
      setDeleteOpen(false)
      setDeleteConfirm("")
      onOpenChange(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menghapus APAR")
    } finally {
      setDeleting(false)
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overscroll-contain overflow-y-auto sm:max-w-md">
        {asset ? <>
          <SheetHeader>
            <div className="flex items-center gap-2 pr-8"><SheetTitle>{asset.serialNumber}</SheetTitle><Badge variant="outline">{asset.assetStatus}</Badge></div>
            <SheetDescription>{asset.locationId} · {asset.currentArea} - {asset.currentLocation}</SheetDescription>
          </SheetHeader>
          <div className="space-y-6 px-4 pb-6">
            <dl className="grid grid-cols-1 gap-x-4 gap-y-4 text-sm sm:grid-cols-2">
              <div className="min-w-0"><dt className="text-muted-foreground">Jenis</dt><dd className="break-words font-medium">{asset.type}</dd></div>
              <div className="min-w-0"><dt className="text-muted-foreground">Kapasitas</dt><dd className="break-words font-medium">{asset.capacity} kg</dd></div>
              <div className="min-w-0"><dt className="text-muted-foreground">Merek</dt><dd className="break-words font-medium">{asset.brand}</dd></div>
              <div className="min-w-0"><dt className="text-muted-foreground">No. Seri</dt><dd className="break-words font-medium">{asset.serialNumber}</dd></div>
              <div className="min-w-0"><dt className="text-muted-foreground">ID Lokasi</dt><dd className="break-words font-medium">{asset.locationId}</dd></div>
              <div className="min-w-0"><dt className="text-muted-foreground">Berat Kosong</dt><dd className="break-words font-medium">{asset.emptyWeightKg != null ? `${asset.emptyWeightKg.toFixed(2)} kg` : "—"}</dd></div>
              <div className="min-w-0"><dt className="text-muted-foreground">Tgl Exp</dt><dd className="break-words font-medium">{asset.expiryDate ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" }).format(asset.expiryDate.toDate()) : "—"} {asset.expiryDate ? <span className={getExpiryRemaining(asset.expiryDate.toDate()).status === "expired" ? "text-red-700" : getExpiryRemaining(asset.expiryDate.toDate()).status === "expiring_soon" ? "text-amber-700" : "text-muted-foreground"}>({getExpiryRemaining(asset.expiryDate.toDate()).label})</span> : null}</dd></div>
              <div className="min-w-0"><dt className="text-muted-foreground">Temuan terbuka</dt><dd className="break-words font-medium">{asset.openFindingCount}</dd></div>
              <div className="min-w-0"><dt className="text-muted-foreground">Kepatuhan</dt><dd className="pt-1"><Badge variant="outline" className={complianceBadge(asset.complianceStatus).className}>{complianceBadge(asset.complianceStatus).label}</Badge></dd></div>
            </dl>
            {asset.emptyWeightKg == null ? <p className="rounded-md border border-amber-200 bg-amber-500/10 p-3 text-sm text-amber-800">Berat kosong belum diisi. Ubah data APAR untuk melengkapi.</p> : null}
            {asset.expiryDate == null ? <p className="rounded-md border border-amber-200 bg-amber-500/10 p-3 text-sm text-amber-800">Tgl Exp belum diisi. Ubah data APAR untuk melengkapi.</p> : null}
            {asset.notes ? <div className="min-w-0"><p className="text-sm text-muted-foreground">Catatan</p><p className="mt-1 break-words text-sm">{asset.notes}</p></div> : null}
            <div className="grid gap-2 border-t pt-5 sm:grid-cols-3">
              <Button className="min-h-11" onClick={() => setInspectionOpen(true)} disabled={!actor || !asset.expiryDate}><ClipboardCheck className="mr-2 h-4 w-4" />Inspeksi</Button>
              <Button className="min-h-11" variant="outline" onClick={() => setReportOpen(true)} disabled={!actor || !asset.expiryDate}><TriangleAlert className="mr-2 h-4 w-4" />Lapor</Button>
              <AdminButton isAdmin={isAdmin} className="min-h-11" variant="outline" onClick={() => setRelocationOpen(true)} disabled={!actor}><MapPin className="mr-2 h-4 w-4" />Relokasi</AdminButton>
            </div>
            {!asset.expiryDate ? <p className="text-xs text-amber-800">Lengkapi Tgl Exp dulu untuk Inspeksi/Temuan.</p> : null}
            <AdminButton isAdmin={isAdmin} className="min-h-11 w-full" variant="outline" onClick={() => setQrOpen(true)}><QrCode className="mr-2 h-4 w-4" />Lihat QR Label</AdminButton>
            <div className="space-y-3 border-t pt-5">
              <p className="text-sm font-medium">Ubah status aset</p>
              <div className="flex gap-2"><Select value={status} onValueChange={(value) => setStatus(value as AparAssetStatus)}><SelectTrigger className="min-h-11"><SelectValue /></SelectTrigger><SelectContent>{APAR_ASSET_STATUSES.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}</SelectContent></Select><AdminButton isAdmin={isAdmin} className="min-h-11" onClick={() => setStatusConfirmOpen(true)} disabled={!actor || saving || status === asset.assetStatus}>Simpan</AdminButton></div>
            </div>
            <AdminButton isAdmin={isAdmin} className="min-h-11 w-full" variant="outline" onClick={() => onEdit(asset)}><Pencil className="mr-2 h-4 w-4" />Ubah data APAR</AdminButton>
            <AdminButton isAdmin={isAdmin} className="min-h-11 w-full" variant="destructive" onClick={() => setDeleteOpen(true)} disabled={deleting}>
              <Trash2 className="mr-2 h-4 w-4" />Hapus APAR
            </AdminButton>
          </div>
        </> : null}
      </SheetContent>
      <AlertDialog open={deleteOpen} onOpenChange={(open) => { setDeleteOpen(open); if (!open) setDeleteConfirm("") }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus APAR {asset?.serialNumber}?</AlertDialogTitle>
            <AlertDialogDescription>Tindakan ini permanen dan hanya hapus aset (riwayat inspeksi tetap sebagai audit). Ketik no. seri untuk konfirmasi.</AlertDialogDescription>
          </AlertDialogHeader>
          <Input aria-label="Konfirmasi no. seri APAR" autoComplete="off" placeholder={asset?.serialNumber ?? "WFPDN-CO-001"} value={deleteConfirm} onChange={(event) => setDeleteConfirm(event.target.value)} className="min-h-11" disabled={deleting} />
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11" disabled={deleting} onClick={() => setDeleteConfirm("")}>Batal</AlertDialogCancel>
            <AlertDialogAction className="min-h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => void handleDelete()} disabled={deleting || !asset || deleteConfirm !== asset.serialNumber}>{deleting ? "Menghapus..." : "Ya, hapus"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={statusConfirmOpen} onOpenChange={setStatusConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Simpan perubahan status?</AlertDialogTitle>
            <AlertDialogDescription>Status APAR akan diubah menjadi {status}.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11" disabled={saving}>Batal</AlertDialogCancel>
            <AlertDialogAction className="min-h-11" onClick={() => void saveStatus()} disabled={saving}>{saving ? "Menyimpan..." : "Ya, simpan"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {asset ? <><InspectionForm projectId={projectId} actor={actor} asset={asset} open={inspectionOpen} onOpenChange={setInspectionOpen} /><ReportForm projectId={projectId} actor={actor} asset={asset} open={reportOpen} onOpenChange={setReportOpen} /><RelocationForm projectId={projectId} actor={actor} asset={asset} open={relocationOpen} onOpenChange={setRelocationOpen} /><QrLabelDialog serialNumber={asset.serialNumber} locationId={asset.locationId} location={asset.currentLocation} open={qrOpen} onOpenChange={setQrOpen} /></> : null}
    </Sheet>
  )
}
