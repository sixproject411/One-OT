"use client"

import * as React from "react"
import { ClipboardCheck, MapPin, Pencil, QrCode, TriangleAlert } from "lucide-react"
import { toast } from "sonner"

import { updateAparAssetStatus } from "@/features/apar-management/data/assets-firestore"
import { APAR_ASSET_STATUSES } from "@/features/apar-management/model/constants"
import type { AparActor, AparAsset, AparAssetStatus } from "@/features/apar-management/model/types"
import { InspectionForm } from "@/features/apar-management/ui/inspection-form"
import { QrLabelDialog } from "@/features/apar-management/ui/qr-label-dialog"
import { RelocationForm } from "@/features/apar-management/ui/relocation-form"
import { ReportForm } from "@/features/apar-management/ui/report-form"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"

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

export function AssetDetailSheet({ projectId, actor, asset, open, onOpenChange, onEdit }: AssetDetailSheetProps) {
  const [status, setStatus] = React.useState<AparAssetStatus>("active")
  const [saving, setSaving] = React.useState(false)
  const [inspectionOpen, setInspectionOpen] = React.useState(false)
  const [reportOpen, setReportOpen] = React.useState(false)
  const [relocationOpen, setRelocationOpen] = React.useState(false)
  const [qrOpen, setQrOpen] = React.useState(false)

  React.useEffect(() => {
    if (asset) setStatus(asset.assetStatus)
  }, [asset])

  async function saveStatus() {
    if (!asset || !actor) {
      toast.error("Sesi pengguna belum siap")
      return
    }

    try {
      setSaving(true)
      await updateAparAssetStatus(projectId, asset.aparId, status, actor)
      toast.success("APAR disimpan")
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        {asset ? <>
          <SheetHeader>
            <div className="flex items-center gap-2 pr-8"><SheetTitle>{asset.aparId}</SheetTitle><Badge variant="outline">{asset.assetStatus}</Badge></div>
            <SheetDescription>{asset.currentArea} - {asset.currentLocation}</SheetDescription>
          </SheetHeader>
          <div className="space-y-6 px-4 pb-6">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4 text-sm">
              <div><dt className="text-muted-foreground">Jenis</dt><dd className="font-medium">{asset.type}</dd></div>
              <div><dt className="text-muted-foreground">Kapasitas</dt><dd className="font-medium">{asset.capacity}</dd></div>
              <div><dt className="text-muted-foreground">Merek</dt><dd className="font-medium">{asset.brand}</dd></div>
              <div><dt className="text-muted-foreground">Nomor seri</dt><dd className="font-medium">{asset.serialNumber}</dd></div>
              <div><dt className="text-muted-foreground">Temuan terbuka</dt><dd className="font-medium">{asset.openFindingCount}</dd></div>
              <div><dt className="text-muted-foreground">Kepatuhan</dt><dd className="font-medium">{asset.complianceStatus}</dd></div>
            </dl>
            {asset.notes ? <div><p className="text-sm text-muted-foreground">Catatan</p><p className="mt-1 text-sm">{asset.notes}</p></div> : null}
            <div className="grid gap-2 border-t pt-5 sm:grid-cols-3">
              <Button onClick={() => setInspectionOpen(true)} disabled={!actor}><ClipboardCheck className="mr-2 h-4 w-4" />Inspeksi</Button>
              <Button variant="outline" onClick={() => setReportOpen(true)} disabled={!actor}><TriangleAlert className="mr-2 h-4 w-4" />Lapor</Button>
              <Button variant="outline" onClick={() => setRelocationOpen(true)} disabled={!actor}><MapPin className="mr-2 h-4 w-4" />Relokasi</Button>
            </div>
            <Button className="w-full" variant="outline" onClick={() => setQrOpen(true)}><QrCode className="mr-2 h-4 w-4" />Lihat QR Label</Button>
            <div className="space-y-3 border-t pt-5">
              <p className="text-sm font-medium">Ubah status aset</p>
              <div className="flex gap-2"><Select value={status} onValueChange={(value) => setStatus(value as AparAssetStatus)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{APAR_ASSET_STATUSES.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}</SelectContent></Select><Button onClick={saveStatus} disabled={saving || status === asset.assetStatus}>{saving ? "Menyimpan..." : "Simpan"}</Button></div>
            </div>
            <Button className="w-full" variant="outline" onClick={() => onEdit(asset)}><Pencil className="mr-2 h-4 w-4" />Ubah data APAR</Button>
          </div>
        </> : null}
      </SheetContent>
      {asset ? <><InspectionForm projectId={projectId} actor={actor} asset={asset} open={inspectionOpen} onOpenChange={setInspectionOpen} /><ReportForm projectId={projectId} actor={actor} asset={asset} open={reportOpen} onOpenChange={setReportOpen} /><RelocationForm projectId={projectId} actor={actor} asset={asset} open={relocationOpen} onOpenChange={setRelocationOpen} /><QrLabelDialog aparId={asset.aparId} open={qrOpen} onOpenChange={setQrOpen} /></> : null}
    </Sheet>
  )
}
