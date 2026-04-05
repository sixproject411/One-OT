"use client"

import { useEffect, useState } from "react"
import { ChartScatter, Link2, Loader2, Package, RefreshCw, Trash2 } from "lucide-react"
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
import { Card, CardContent } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  getLhpInputFgByMonth,
} from "@/features/production-flow/data/lhp-input-fg-firestore"
import { getRpWaferAwalByMonth } from "@/features/production-flow/data/rp-wafer-awal-firestore"
import {
  subscribeItemMappingsByLine,
  type ItemMappingByLine,
} from "@/features/production-flow/data/item-mapping-by-line-firestore"
import {
  extractUniqueItems,
  deleteLhpInputFgItemsByMonth,
  deleteRpWaferAwalItemsByMonth,
  deleteRpWaferItemsByMonth,
  saveLhpInputFgItemsByMonth,
  saveRpWaferAwalItemsByMonth,
  saveRpWaferItemsByMonth,
  subscribeLhpInputFgItemsByMonth,
  subscribeRpWaferAwalItemsByMonth,
  subscribeRpWaferItemsByMonth,
  type ProductionItemsDocument,
} from "@/features/production-flow/data/production-items-firestore"
import { getRpWaferByMonth } from "@/features/production-flow/data/rp-wafer-firestore"
import { useAuth } from "@/lib/firebase/auth-context"

import { MappingEditor } from "./item-database/mapping-editor"
import { ItemGraphTab } from "./item-database/item-graph-tab"
import { ItemPresetCard } from "./item-database/item-preset-card"
import { makeLineItemKey } from "./item-database/shared"

export function ItemDatabaseTab({ projectId, reportMonthKey }: { projectId: string; reportMonthKey: string }) {
  const { user, userProfile } = useAuth()
  const [rpUpdateItems, setRpUpdateItems] = useState<ProductionItemsDocument | null>(null)
  const [rpAwalItems, setRpAwalItems] = useState<ProductionItemsDocument | null>(null)
  const [lhpItems, setLhpItems] = useState<ProductionItemsDocument | null>(null)
  const [rpUpdateSnapshotKey, setRpUpdateSnapshotKey] = useState("")
  const [rpAwalSnapshotKey, setRpAwalSnapshotKey] = useState("")
  const [lhpSnapshotKey, setLhpSnapshotKey] = useState("")
  const [mappings, setMappings] = useState<ItemMappingByLine[]>([])
  const [mappingsSnapshotKey, setMappingsSnapshotKey] = useState("")
  const [isSyncing, setIsSyncing] = useState(false)
  const [isDeletingItems, setIsDeletingItems] = useState(false)

  const activeMonthSnapshotKey = reportMonthKey ? `${projectId}:${reportMonthKey}` : ""
  const activeMappingsSnapshotKey = reportMonthKey ? `${projectId}:${reportMonthKey}` : ""

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeRpWaferItemsByMonth(
      projectId,
      reportMonthKey,
      (data) => { setRpUpdateItems(data); setRpUpdateSnapshotKey(snapshotKey) },
      () => { setRpUpdateItems(null); setRpUpdateSnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeRpWaferAwalItemsByMonth(
      projectId,
      reportMonthKey,
      (data) => { setRpAwalItems(data); setRpAwalSnapshotKey(snapshotKey) },
      () => { setRpAwalItems(null); setRpAwalSnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeLhpInputFgItemsByMonth(
      projectId,
      reportMonthKey,
      (data) => { setLhpItems(data); setLhpSnapshotKey(snapshotKey) },
      () => { setLhpItems(null); setLhpSnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`
    const unsub = subscribeItemMappingsByLine(projectId, reportMonthKey, (data) => {
      setMappings(data)
      setMappingsSnapshotKey(snapshotKey)
    })
    return unsub
  }, [projectId, reportMonthKey])

  const scopedRpUpdateItems = rpUpdateSnapshotKey === activeMonthSnapshotKey ? rpUpdateItems : null
  const scopedRpAwalItems = rpAwalSnapshotKey === activeMonthSnapshotKey ? rpAwalItems : null
  const scopedLhpItems = lhpSnapshotKey === activeMonthSnapshotKey ? lhpItems : null
  const scopedMappings = mappingsSnapshotKey === activeMappingsSnapshotKey ? mappings : []

  const rpUpdateLoading = Boolean(activeMonthSnapshotKey) && rpUpdateSnapshotKey !== activeMonthSnapshotKey
  const rpAwalLoading = Boolean(activeMonthSnapshotKey) && rpAwalSnapshotKey !== activeMonthSnapshotKey
  const lhpLoading = Boolean(activeMonthSnapshotKey) && lhpSnapshotKey !== activeMonthSnapshotKey
  const mappingsLoading = mappingsSnapshotKey !== activeMappingsSnapshotKey

  async function handleSync() {
    if (!user || !reportMonthKey) return
    setIsSyncing(true)
    let rpUpdateCount = 0
    let rpAwalCount = 0
    let lhpCount = 0

    try {
      const rpData = await getRpWaferByMonth(projectId, reportMonthKey)
      if (rpData) {
        const items = extractUniqueItems(rpData.aoa)
        rpUpdateCount = items.length
        await saveRpWaferItemsByMonth(projectId, reportMonthKey, {
          items,
          metadata: {
            presetId: "rp-wafer",
            fileName: rpData.metadata.fileName,
            monthKey: rpData.metadata.monthKey,
            itemCount: items.length,
          },
          savedBy: { uid: user.uid, fullName: userProfile?.fullName ?? undefined },
        })
      }

      const rpAwalData = await getRpWaferAwalByMonth(projectId, reportMonthKey)
      if (rpAwalData) {
        const items = extractUniqueItems(rpAwalData.aoa)
        rpAwalCount = items.length
        await saveRpWaferAwalItemsByMonth(projectId, reportMonthKey, {
          items,
          metadata: {
            presetId: "rp-wafer",
            fileName: rpAwalData.metadata.fileName,
            monthKey: rpAwalData.metadata.monthKey,
            itemCount: items.length,
          },
          savedBy: { uid: user.uid, fullName: userProfile?.fullName ?? undefined },
        })
      }

      const lhpData = await getLhpInputFgByMonth(projectId, reportMonthKey)
      if (lhpData) {
        const items = extractUniqueItems(lhpData.aoa)
        lhpCount = items.length
        await saveLhpInputFgItemsByMonth(projectId, reportMonthKey, {
          items,
          metadata: { presetId: "lhp-input-fg", fileName: lhpData.metadata.fileName, monthKey: lhpData.metadata.monthKey, itemCount: items.length },
          savedBy: { uid: user.uid, fullName: userProfile?.fullName ?? undefined },
        })
      }
    } catch {
      toast.error("Gagal sync item dari database")
      setIsSyncing(false)
      return
    }

    setIsSyncing(false)

    if (rpUpdateCount === 0 && rpAwalCount === 0 && lhpCount === 0) {
      toast.error("Tidak ada data pivot di database untuk di-sync")
    } else {
      const parts: string[] = []
      if (rpUpdateCount > 0) parts.push(`${rpUpdateCount} item RP Update`)
      if (rpAwalCount > 0) parts.push(`${rpAwalCount} item RP Awal`)
      if (lhpCount > 0) parts.push(`${lhpCount} item LHP`)
      toast.success("Sync berhasil", { description: parts.join(", ") })
    }
  }

  async function handleDeleteAllItemsByMonth() {
    if (!reportMonthKey) {
      toast.error("Pilih bulan laporan terlebih dahulu")
      return
    }

    if (scopedMappings.length > 0) {
      toast.error("Hapus semua mapping terlebih dahulu sebelum menghapus item")
      return
    }

    setIsDeletingItems(true)
    try {
      const [rpUpdateResult, rpAwalResult, lhpResult] = await Promise.all([
        deleteRpWaferItemsByMonth(projectId, reportMonthKey),
        deleteRpWaferAwalItemsByMonth(projectId, reportMonthKey),
        deleteLhpInputFgItemsByMonth(projectId, reportMonthKey),
      ])

      const errors = [rpUpdateResult.error, rpAwalResult.error, lhpResult.error].filter(Boolean)
      if (errors.length > 0) {
        toast.error("Sebagian item gagal dihapus", { description: errors.join(" | ") })
        return
      }

      toast.success("Semua item bulan ini berhasil dihapus")
    } catch {
      toast.error("Gagal menghapus item bulan ini")
    } finally {
      setIsDeletingItems(false)
    }
  }

  const isLoading = rpUpdateLoading || rpAwalLoading || lhpLoading || mappingsLoading

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16 sm:py-20">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Memuat item database...</p>
          </div>
        </CardContent>
      </Card>
    )
  }

  const matchedRpUpdateKeys = new Set(
    scopedMappings
      .filter((m) => m.rpItemNo && m.lhpItemNo)
      .map((m) => makeLineItemKey(m.lineCode, m.rpItemNo)),
  )
  const registeredRpUpdateKeys = new Set(
    scopedMappings
      .filter((m) => m.rpItemNo && !m.lhpItemNo)
      .map((m) => makeLineItemKey(m.lineCode, m.rpItemNo)),
  )
  const matchedRpAwalKeys = new Set(
    scopedMappings
      .filter((m) => m.rpAwalItemNo && m.lhpItemNo)
      .map((m) => makeLineItemKey(m.lineCode, m.rpAwalItemNo)),
  )
  const registeredRpAwalKeys = new Set(
    scopedMappings
      .filter((m) => m.rpAwalItemNo && !m.lhpItemNo)
      .map((m) => makeLineItemKey(m.lineCode, m.rpAwalItemNo)),
  )
  const matchedLhpKeys = new Set(
    scopedMappings
      .filter((m) => (m.rpItemNo || m.rpAwalItemNo) && m.lhpItemNo)
      .map((m) => makeLineItemKey(m.lineCode, m.lhpItemNo)),
  )
  const registeredLhpKeys = new Set(
    scopedMappings
      .filter((m) => !m.rpItemNo && !m.rpAwalItemNo && m.lhpItemNo)
      .map((m) => makeLineItemKey(m.lineCode, m.lhpItemNo)),
  )

  return (
    <Tabs defaultValue="item-list" className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <TabsList className="h-8 w-full sm:w-auto">
          <TabsTrigger value="item-list" className="h-7 flex-1 gap-1.5 text-xs sm:flex-none">
            <Package className="hidden h-3.5 w-3.5 sm:block" />
            Daftar Item
          </TabsTrigger>
          <TabsTrigger value="item-mapping" className="h-7 flex-1 gap-1.5 text-xs sm:flex-none">
            <Link2 className="hidden h-3.5 w-3.5 sm:block" />
            Mapping
            {scopedMappings.length > 0 && (
              <Badge variant="secondary" className="ml-1 h-4 px-1 text-[10px]">{scopedMappings.length}</Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="item-graph" className="h-7 flex-1 gap-1.5 text-xs sm:flex-none">
            <ChartScatter className="hidden h-3.5 w-3.5 sm:block" />
            Visualisasi
          </TabsTrigger>
        </TabsList>

        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
          <Button variant="outline" size="sm" onClick={handleSync} disabled={isSyncing || !user || !reportMonthKey} className="h-8 w-full gap-1.5 sm:w-auto">
            {isSyncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            <span className="text-xs">Sync RP Update + RP Awal + LHP</span>
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="destructive"
                size="sm"
                disabled={isDeletingItems || isSyncing || !user || !reportMonthKey || scopedMappings.length > 0}
                className="h-8 w-full gap-1.5 sm:w-auto"
              >
                {isDeletingItems ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                <span className="text-xs">Hapus Semua Item</span>
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Hapus semua item bulan ini?</AlertDialogTitle>
                <AlertDialogDescription>
                  Aksi ini akan menghapus item RP Update, RP Awal, dan LHP untuk bulan {reportMonthKey || "aktif"}. Mapping harus kosong terlebih dahulu.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Batal</AlertDialogCancel>
                <AlertDialogAction onClick={handleDeleteAllItemsByMonth}>
                  Ya, hapus semua
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      {scopedMappings.length > 0 ? (
        <div className="rounded-md border border-amber-500/30 bg-amber-50/60 px-3 py-2 text-xs text-amber-800">
          Hapus semua pasangan pada tab Mapping terlebih dahulu untuk mengaktifkan aksi Hapus Semua Item.
        </div>
      ) : null}

      {/* Sub-tab: Daftar Item */}
      <TabsContent value="item-list" className="mt-0 space-y-4">
        {!scopedRpUpdateItems && !scopedRpAwalItems && !scopedLhpItems ? (
          <Card>
            <CardContent className="flex items-center justify-center py-16 sm:py-20">
              <div className="flex flex-col items-center gap-4 text-center">
                <Package className="h-12 w-12 text-muted-foreground/50" />
                <div className="space-y-1.5">
                  <p className="text-base font-medium text-muted-foreground">Belum ada item tersimpan</p>
                  <p className="max-w-xs text-sm text-muted-foreground/70">
                    Klik &ldquo;Sync dari Database&rdquo; untuk mengambil item dari data pivot, atau simpan data dari tab &ldquo;Input&rdquo;.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        ) : (
          <>
            {scopedRpAwalItems ? (
              <ItemPresetCard
                label="Item RP Awal"
                data={scopedRpAwalItems}
                matchedKeys={matchedRpAwalKeys}
                registeredKeys={registeredRpAwalKeys}
              />
            ) : null}
            {scopedRpUpdateItems ? (
              <ItemPresetCard
                label="Item RP Update"
                data={scopedRpUpdateItems}
                matchedKeys={matchedRpUpdateKeys}
                registeredKeys={registeredRpUpdateKeys}
              />
            ) : null}
            {scopedLhpItems ? <ItemPresetCard label="Item LHP Input FG" data={scopedLhpItems} matchedKeys={matchedLhpKeys} registeredKeys={registeredLhpKeys} /> : null}
          </>
        )}
      </TabsContent>

      {/* Sub-tab: Mapping */}
      <TabsContent value="item-mapping" className="mt-0">
        <MappingEditor
          projectId={projectId}
          reportMonthKey={reportMonthKey}
          rpUpdateItems={scopedRpUpdateItems?.items ?? []}
          rpAwalItems={scopedRpAwalItems?.items ?? []}
          lhpItems={scopedLhpItems?.items ?? []}
          mappings={scopedMappings}
        />
      </TabsContent>

      <TabsContent value="item-graph" className="mt-0">
        <ItemGraphTab
          rpAwalItems={scopedRpAwalItems?.items ?? []}
          rpUpdateItems={scopedRpUpdateItems?.items ?? []}
          lhpItems={scopedLhpItems?.items ?? []}
          mappings={scopedMappings}
        />
      </TabsContent>
    </Tabs>
  )
}
