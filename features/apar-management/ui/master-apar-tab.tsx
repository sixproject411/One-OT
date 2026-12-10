"use client"

import * as React from "react"
import { Plus, Printer, QrCode, ScanLine, Search, Settings2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import { fetchAllAparAssets, subscribeAparAssets } from "@/features/apar-management/data/assets-firestore"
import { APAR_PAGE_SIZE, APAR_PAGE_STEP } from "@/features/apar-management/model/constants"
import { buildQrPrintHtmlChunked, getAparPublicPath } from "@/features/apar-management/data/qr"
import { APAR_ASSET_STATUSES } from "@/features/apar-management/model/constants"
import { getExpiryRemaining } from "@/features/apar-management/model/expiry"
import { DEFAULT_QR_PRINT_SETTINGS } from "@/features/apar-management/model/qr-print-settings"
import type { AparActor, AparAsset, AparAssetStatus, AparComplianceStatus } from "@/features/apar-management/model/types"
import { useAparAreaConfigs } from "@/features/apar-management/hooks/use-apar-area-configs"
import { AparScannerDialog } from "@/features/apar-management/ui/apar-scanner-dialog"
import { AssetDetailSheet } from "@/features/apar-management/ui/asset-detail-sheet"
import { AssetFormDialog } from "@/features/apar-management/ui/asset-form-dialog"
import { QrLabelDialog } from "@/features/apar-management/ui/qr-label-dialog"
import { QrPrintSettingsDialog } from "@/features/apar-management/ui/qr-print-settings-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useLocalStorage } from "@/hooks/use-local-storage"
import { useRole } from "@/lib/hooks/use-role"
import { AdminButton } from "@/features/apar-management/ui/admin-button"

type MasterAparTabProps = {
  projectId: string
  actor: AparActor | null
}

const ALL_FILTER = "all"

function statusClass(status: AparAssetStatus): string {
  if (status === "active") return "border-emerald-200 bg-emerald-500/10 text-emerald-700"
  if (status === "inactive") return "border-amber-200 bg-amber-500/10 text-amber-700"
  return "border-slate-200 bg-slate-500/10 text-slate-700"
}

function complianceBadge(status: AparComplianceStatus): { className: string; label: string } {
  if (status === "on_time") return { className: "border-emerald-200 bg-emerald-500/10 text-emerald-700", label: "Tepat waktu" }
  if (status === "due_soon") return { className: "border-amber-200 bg-amber-500/10 text-amber-700", label: "Segera jatuh tempo" }
  if (status === "overdue") return { className: "border-red-200 bg-red-500/10 text-red-700", label: "Terlambat" }
  return { className: "border-slate-200 bg-slate-500/10 text-slate-700", label: "Belum ada data" }
}

export function MasterAparTab({ projectId, actor }: MasterAparTabProps) {
  const router = useRouter()
  const { isAdmin } = useRole()
  const { configs } = useAparAreaConfigs(projectId)
  const [scanOpen, setScanOpen] = React.useState(false)
  const [assets, setAssets] = React.useState<AparAsset[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [retry, setRetry] = React.useState(0)
  const [search, setSearch] = React.useState("")
  const [area, setArea] = React.useState(ALL_FILTER)
  const [status, setStatus] = React.useState(ALL_FILTER)
  const [limitCount, setLimitCount] = React.useState(APAR_PAGE_SIZE)
  const [filterLoading, setFilterLoading] = React.useState(false)
  const [selectedAsset, setSelectedAsset] = React.useState<AparAsset | null>(null)
  const [editingAsset, setEditingAsset] = React.useState<AparAsset | null>(null)
  const [detailOpen, setDetailOpen] = React.useState(false)
  const [formOpen, setFormOpen] = React.useState(false)
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set())
  const [qrAsset, setQrAsset] = React.useState<AparAsset | null>(null)
  const [bulkPrinting, setBulkPrinting] = React.useState(false)
  const [settingsOpen, setSettingsOpen] = React.useState(false)
  const [printSettings, setPrintSettings] = useLocalStorage("apar-qr-print-settings-v2", DEFAULT_QR_PRINT_SETTINGS)
  const selectedSerialNumber = selectedAsset?.serialNumber

  const filterActive = search.trim() !== "" || area !== ALL_FILTER || status !== ALL_FILTER

  React.useEffect(() => {
    // Filtered view fetches the full set once so results and select-all stay complete.
    if (!filterActive) return
    let cancelled = false
    setFilterLoading(true)
    fetchAllAparAssets(projectId).then((nextAssets) => {
      if (cancelled) return
      setAssets(nextAssets)
      setFilterLoading(false)
    }).catch((fetchError) => {
      if (cancelled) return
      console.error("APAR master filter fetch error:", fetchError)
      setError("Data master APAR tidak dapat dimuat. Periksa koneksi lalu coba lagi.")
      setFilterLoading(false)
    })
    return () => { cancelled = true }
  }, [filterActive, projectId, retry])

  React.useEffect(() => {
    if (filterActive) return
    setError(null)
    setLoading(true)
    return subscribeAparAssets(
      projectId,
      (nextAssets) => {
        setAssets(nextAssets)
        setError(null)
        setLoading(false)
      },
      (nextError) => {
        console.error("APAR master subscription error:", nextError)
        setError("Data master APAR tidak dapat dimuat. Periksa koneksi lalu coba lagi.")
        setLoading(false)
      },
      limitCount
    )
  }, [filterActive, limitCount, projectId, retry])

  React.useEffect(() => {
    if (selectedSerialNumber) {
      setSelectedAsset(assets.find((asset) => asset.serialNumber === selectedSerialNumber) ?? null)
    }
  }, [assets, selectedSerialNumber])

  const filteredAssets = React.useDeferredValue(
    assets.filter((asset) => {
      const query = search.trim().toLowerCase()
      const matchesSearch = !query || [asset.serialNumber, asset.locationId, asset.type, asset.brand, asset.currentLocation].some((value) => value.toLowerCase().includes(query))
      return matchesSearch && (area === ALL_FILTER || asset.currentArea === area) && (status === ALL_FILTER || asset.assetStatus === status)
    })
  )
  const areas = [...new Set([...configs.map((config) => config.area), ...assets.map((asset) => asset.currentArea)])].sort((a, b) => a.localeCompare(b, "id"))

  function openDetails(asset: AparAsset) {
    setSelectedAsset(asset)
    setDetailOpen(true)
  }

  function openEdit(asset: AparAsset) {
    setSelectedAsset(asset)
    setEditingAsset(asset)
    setDetailOpen(false)
    setFormOpen(true)
  }

  function openCreate() {
    setEditingAsset(null)
    setFormOpen(true)
  }

  const activeFilteredIds = React.useMemo(
    () => filteredAssets.filter((asset) => asset.assetStatus === "active").map((asset) => asset.serialNumber),
    [filteredAssets]
  )
  const activeAssetIds = React.useMemo(
    () => new Set(assets.filter((asset) => asset.assetStatus === "active").map((asset) => asset.serialNumber)),
    [assets]
  )

  const allActiveSelected = activeFilteredIds.length > 0 && activeFilteredIds.every((id) => selectedIds.has(id))

  React.useEffect(() => {
    setSelectedIds((previous) => {
      const next = new Set([...previous].filter((id) => activeAssetIds.has(id)))
      return next.size === previous.size ? previous : next
    })
  }, [activeAssetIds])

  function toggleSelect(serialNumber: string, checked: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (checked) next.add(serialNumber)
      else next.delete(serialNumber)
      return next
    })
  }

  function toggleSelectAll(checked: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (checked) activeFilteredIds.forEach((id) => next.add(id))
      else activeFilteredIds.forEach((id) => next.delete(id))
      return next
    })
  }

  function clearSelection() {
    setSelectedIds(new Set())
  }

  async function handleBulkPrint() {
    const selectedActive = assets.filter((asset) => selectedIds.has(asset.serialNumber) && asset.assetStatus === "active")
    if (selectedActive.length === 0) {
      toast.error("Pilih minimal satu APAR aktif untuk cetak label")
      return
    }
    if (typeof window === "undefined") return
    // Open synchronously inside the click gesture so popup blockers allow it.
    const win = window.open("", "_blank")
    if (!win) {
      toast.error("Popup diblokir. Izinkan popup untuk cetak label.")
      return
    }
    win.document.open()
    win.document.write("<p>Menyiapkan label cetak...</p>")
    win.document.close()
    setBulkPrinting(true)
    try {
      const origin = window.location.origin
      // Chunked generation avoids blocking main thread for 150 labels; 30 per chunk
      const html = await buildQrPrintHtmlChunked(selectedActive, origin, printSettings)
      win.document.open()
      win.document.write(html)
      win.document.close()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal membuka cetak label")
      win.close()
    } finally {
      setBulkPrinting(false)
    }
  }

  return (
    <>
      <Card>
        <CardHeader className="gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div><CardTitle>Master APAR</CardTitle><CardDescription>Kelola identitas, lokasi, dan status setiap aset APAR.</CardDescription></div>
          <div className="flex gap-2">
            <Button className="min-h-11" variant="outline" onClick={() => setScanOpen(true)}><ScanLine className="mr-2 h-4 w-4" />Scan QR</Button>
            <AdminButton isAdmin={isAdmin} className="min-h-11" onClick={openCreate}><Plus className="mr-2 h-4 w-4" />Tambah APAR</AdminButton>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_180px_180px]">
            <div className="relative"><Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-muted-foreground" /><Input aria-label="Cari APAR" name="apar-search" autoComplete="off" className="min-h-11 pl-9" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari no. seri, ID lokasi, merek, jenis, atau lokasi..." /></div>
            <Select value={area} onValueChange={setArea}><SelectTrigger className="min-h-11"><SelectValue placeholder="Semua area" /></SelectTrigger><SelectContent><SelectItem value={ALL_FILTER}>Semua area</SelectItem>{areas.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent></Select>
            <Select value={status} onValueChange={setStatus}><SelectTrigger className="min-h-11"><SelectValue placeholder="Semua status" /></SelectTrigger><SelectContent><SelectItem value={ALL_FILTER}>Semua status</SelectItem>{APAR_ASSET_STATUSES.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent></Select>
          </div>
          {error ? <div className="rounded-lg border border-destructive/30 p-4"><p className="text-sm text-destructive">{error}</p><Button className="mt-3 min-h-11" size="sm" onClick={() => setRetry((value) => value + 1)}>Coba lagi</Button></div> : null}
          {selectedIds.size > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/30 px-3 py-2">
              <p className="text-sm font-medium">{selectedIds.size} dipilih ({assets.filter((a) => selectedIds.has(a.serialNumber) && a.assetStatus === "active").length} aktif)</p>
              <div className="flex gap-2">
                <Button className="min-h-11" variant="outline" size="sm" onClick={clearSelection}>
                  Hapus pilihan
                </Button>
                <AdminButton isAdmin={isAdmin} className="min-h-11" variant="outline" size="sm" onClick={() => setSettingsOpen(true)}>
                  <Settings2 className="mr-2 h-4 w-4" />Pengaturan cetak
                </AdminButton>
                <AdminButton isAdmin={isAdmin} className="min-h-11" size="sm" onClick={handleBulkPrint} disabled={bulkPrinting}>
                  <Printer className="mr-2 h-4 w-4" />
                  {bulkPrinting ? "Menyiapkan..." : `Cetak Label (${assets.filter((a) => selectedIds.has(a.serialNumber) && a.assetStatus === "active").length})`}
                </AdminButton>
              </div>
            </div>
          ) : null}
          <div className="hidden overflow-x-auto md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">
                    <Checkbox className="size-5 h-5 w-5 extend-touch-target" checked={allActiveSelected} onCheckedChange={(checked) => toggleSelectAll(checked === true)} aria-label="Pilih semua APAR aktif" />
                  </TableHead>
                  <TableHead>No. Seri</TableHead>
                  <TableHead>ID Lokasi</TableHead>
                  <TableHead>Jenis</TableHead>
                  <TableHead>Lokasi</TableHead>
                  <TableHead>Berat Kosong</TableHead>
                  <TableHead>Tgl Exp</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Kepatuhan</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredAssets.map((asset) => (
                  <TableRow key={asset.serialNumber}>
                    <TableCell className="w-12">
                      <Checkbox
                        className="size-5 h-5 w-5 extend-touch-target"
                        checked={selectedIds.has(asset.serialNumber)}
                        onCheckedChange={(checked) => toggleSelect(asset.serialNumber, checked === true)}
                        disabled={asset.assetStatus !== "active"}
                        aria-label={`Pilih ${asset.serialNumber}`}
                      />
                    </TableCell>
                    <TableCell className="font-medium">{asset.serialNumber}</TableCell>
                    <TableCell className="font-mono text-sm">{asset.locationId}</TableCell>
                    <TableCell>
                      {asset.type}
                      <span className="block text-xs text-muted-foreground">
                        {asset.capacity} kg - {asset.brand}
                      </span>
                    </TableCell>
                    <TableCell>
                      {asset.currentArea}
                      <span className="block text-xs text-muted-foreground">{asset.currentLocation}</span>
                    </TableCell>
                    <TableCell className="text-sm">{asset.emptyWeightKg != null ? `${asset.emptyWeightKg.toFixed(2)} kg` : "—"}</TableCell>
                    <TableCell className="text-sm">
                      {asset.expiryDate ? (
                        <span className={getExpiryRemaining(asset.expiryDate.toDate()).status === "expired" ? "text-red-700" : getExpiryRemaining(asset.expiryDate.toDate()).status === "expiring_soon" ? "text-amber-700" : ""}>
                          {new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" }).format(asset.expiryDate.toDate())}
                          <span className="block text-xs text-muted-foreground">{getExpiryRemaining(asset.expiryDate.toDate()).label}</span>
                        </span>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={statusClass(asset.assetStatus)}>
                        {asset.assetStatus}
                      </Badge>
                    </TableCell>
                    <TableCell><Badge variant="outline" className={complianceBadge(asset.complianceStatus).className}>{complianceBadge(asset.complianceStatus).label}</Badge></TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button className="min-h-11 min-w-11" variant="ghost" size="icon" onClick={() => setQrAsset(asset)} aria-label={`QR ${asset.serialNumber}`}>
                          <QrCode className="h-4 w-4" />
                        </Button>
                        <Button className="min-h-11" variant="outline" size="sm" onClick={() => openDetails(asset)}>
                          Detail
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="space-y-3 md:hidden">
            {filteredAssets.map((asset) => (
              <div key={asset.serialNumber} className="rounded-lg border p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Checkbox
                      className="size-5 h-5 w-5 extend-touch-target"
                      checked={selectedIds.has(asset.serialNumber)}
                      onCheckedChange={(checked) => toggleSelect(asset.serialNumber, checked === true)}
                      disabled={asset.assetStatus !== "active"}
                      aria-label={`Pilih ${asset.serialNumber}`}
                      onClick={(event) => event.stopPropagation()}
                    />
                    <button type="button" onClick={() => openDetails(asset)} className="min-h-11 text-left">
                      <p className="font-medium">{asset.serialNumber}</p>
                      <p className="text-sm">{asset.type} - {asset.capacity} kg</p>
                    </button>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="icon" className="min-h-11 min-w-11" onClick={() => setQrAsset(asset)} aria-label={`QR ${asset.serialNumber}`}>
                      <QrCode className="h-4 w-4" />
                    </Button>
                    <Badge variant="outline" className={statusClass(asset.assetStatus)}>
                      {asset.assetStatus}
                    </Badge>
                  </div>
                </div>
                <button type="button" onClick={() => openDetails(asset)} className="mt-2 min-h-11 w-full text-left">
                  <p className="text-sm text-muted-foreground">
                    {asset.locationId} · {asset.currentArea} - {asset.currentLocation}
                  </p>
                  <p className="text-xs text-muted-foreground">Berat {asset.emptyWeightKg != null ? `${asset.emptyWeightKg.toFixed(2)} kg` : "—"} · Tgl Exp {asset.expiryDate ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" }).format(asset.expiryDate.toDate()) : "—"}</p>
                </button>
              </div>
            ))}
          </div>
          {!loading && !filterLoading && filteredAssets.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">Belum ada APAR yang sesuai dengan filter.</p> : null}
          {loading || filterLoading ? <p className="py-10 text-center text-sm text-muted-foreground">Memuat master APAR...</p> : null}
          {!loading && !filterLoading && filteredAssets.length > 0 ? (
            <div className="flex flex-col items-center gap-2 py-4">
              <p className="text-sm text-muted-foreground">{filteredAssets.length} APAR ditampilkan{filterActive ? " (semua hasil filter)" : ""}</p>
              {!filterActive && assets.length >= limitCount ? (
                <Button className="min-h-11" variant="outline" onClick={() => setLimitCount((value) => value + APAR_PAGE_STEP)}>Muat lagi</Button>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>
      <AssetFormDialog projectId={projectId} actor={actor} asset={editingAsset} open={formOpen} onOpenChange={setFormOpen} />
      <AssetDetailSheet projectId={projectId} actor={actor} asset={selectedAsset} open={detailOpen} onOpenChange={setDetailOpen} onEdit={openEdit} />
      {qrAsset ? <QrLabelDialog serialNumber={qrAsset.serialNumber} locationId={qrAsset.locationId} location={qrAsset.currentLocation} open={!!qrAsset} onOpenChange={(open) => !open && setQrAsset(null)} /> : null}
      <QrPrintSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} settings={printSettings} onSettingsChange={setPrintSettings} />
      <AparScannerDialog open={scanOpen} onOpenChange={setScanOpen} onScanned={(id) => { setScanOpen(false); router.push(getAparPublicPath(id)) }} />
    </>
  )
}
