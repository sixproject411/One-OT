"use client"

import * as React from "react"
import { Plus, Search } from "lucide-react"

import { subscribeAparAssets } from "@/features/apar-management/data/assets-firestore"
import { APAR_AREAS, APAR_ASSET_STATUSES } from "@/features/apar-management/model/constants"
import type { AparActor, AparAsset, AparAssetStatus } from "@/features/apar-management/model/types"
import { AssetDetailSheet } from "@/features/apar-management/ui/asset-detail-sheet"
import { AssetFormDialog } from "@/features/apar-management/ui/asset-form-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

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

export function MasterAparTab({ projectId, actor }: MasterAparTabProps) {
  const [assets, setAssets] = React.useState<AparAsset[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [search, setSearch] = React.useState("")
  const [area, setArea] = React.useState(ALL_FILTER)
  const [status, setStatus] = React.useState(ALL_FILTER)
  const [selectedAsset, setSelectedAsset] = React.useState<AparAsset | null>(null)
  const [editingAsset, setEditingAsset] = React.useState<AparAsset | null>(null)
  const [detailOpen, setDetailOpen] = React.useState(false)
  const [formOpen, setFormOpen] = React.useState(false)
  const selectedAssetId = selectedAsset?.aparId

  React.useEffect(() => {
    return subscribeAparAssets(
      projectId,
      (nextAssets) => {
        setAssets(nextAssets)
        setError(null)
        setLoading(false)
      },
      (nextError) => {
        setError(nextError.message)
        setLoading(false)
      }
    )
  }, [projectId])

  React.useEffect(() => {
    if (selectedAssetId) {
      setSelectedAsset(assets.find((asset) => asset.aparId === selectedAssetId) ?? null)
    }
  }, [assets, selectedAssetId])

  const filteredAssets = React.useDeferredValue(
    assets.filter((asset) => {
      const query = search.trim().toLowerCase()
      const matchesSearch = !query || [asset.aparId, asset.type, asset.brand, asset.currentLocation].some((value) => value.toLowerCase().includes(query))
      return matchesSearch && (area === ALL_FILTER || asset.currentArea === area) && (status === ALL_FILTER || asset.assetStatus === status)
    })
  )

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

  return (
    <>
      <Card>
        <CardHeader className="gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div><CardTitle>Master APAR</CardTitle><CardDescription>Kelola identitas, lokasi, dan status setiap aset APAR.</CardDescription></div>
          <Button onClick={openCreate}><Plus className="mr-2 h-4 w-4" />Tambah APAR</Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_180px_180px]">
            <div className="relative"><Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-muted-foreground" /><Input className="pl-9" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari ID, merek, jenis, atau lokasi" /></div>
            <Select value={area} onValueChange={setArea}><SelectTrigger><SelectValue placeholder="Semua area" /></SelectTrigger><SelectContent><SelectItem value={ALL_FILTER}>Semua area</SelectItem>{APAR_AREAS.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent></Select>
            <Select value={status} onValueChange={setStatus}><SelectTrigger><SelectValue placeholder="Semua status" /></SelectTrigger><SelectContent><SelectItem value={ALL_FILTER}>Semua status</SelectItem>{APAR_ASSET_STATUSES.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent></Select>
          </div>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <div className="hidden md:block">
            <Table>
              <TableHeader><TableRow><TableHead>ID APAR</TableHead><TableHead>Jenis</TableHead><TableHead>Lokasi</TableHead><TableHead>Status</TableHead><TableHead>Kepatuhan</TableHead><TableHead className="text-right">Aksi</TableHead></TableRow></TableHeader>
              <TableBody>
                {filteredAssets.map((asset) => <TableRow key={asset.aparId}><TableCell className="font-medium">{asset.aparId}</TableCell><TableCell>{asset.type}<span className="block text-xs text-muted-foreground">{asset.capacity} - {asset.brand}</span></TableCell><TableCell>{asset.currentArea}<span className="block text-xs text-muted-foreground">{asset.currentLocation}</span></TableCell><TableCell><Badge variant="outline" className={statusClass(asset.assetStatus)}>{asset.assetStatus}</Badge></TableCell><TableCell>{asset.complianceStatus}</TableCell><TableCell className="text-right"><Button variant="outline" size="sm" onClick={() => openDetails(asset)}>Detail</Button></TableCell></TableRow>)}
              </TableBody>
            </Table>
          </div>
          <div className="space-y-3 md:hidden">
            {filteredAssets.map((asset) => <button type="button" key={asset.aparId} onClick={() => openDetails(asset)} className="w-full rounded-lg border p-4 text-left transition-colors hover:bg-muted/50"><div className="flex items-center justify-between gap-3"><p className="font-medium">{asset.aparId}</p><Badge variant="outline" className={statusClass(asset.assetStatus)}>{asset.assetStatus}</Badge></div><p className="mt-2 text-sm">{asset.type} - {asset.capacity}</p><p className="mt-1 text-sm text-muted-foreground">{asset.currentArea} - {asset.currentLocation}</p></button>)}
          </div>
          {!loading && filteredAssets.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">Belum ada APAR yang sesuai dengan filter.</p> : null}
          {loading ? <p className="py-10 text-center text-sm text-muted-foreground">Memuat master APAR...</p> : null}
        </CardContent>
      </Card>
      <AssetFormDialog projectId={projectId} actor={actor} asset={editingAsset} open={formOpen} onOpenChange={setFormOpen} />
      <AssetDetailSheet projectId={projectId} actor={actor} asset={selectedAsset} open={detailOpen} onOpenChange={setDetailOpen} onEdit={openEdit} />
    </>
  )
}
