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
  deleteMppRealItemsByMonth,
  deleteMppRencanaItemsByMonth,
  saveMppRealItemsByMonth,
  saveMppRencanaItemsByMonth,
  subscribeMppRealItemsByMonth,
  subscribeMppRencanaItemsByMonth,
  type MppItemsDocument,
} from "@/features/production-flow/data/mpp-items-firestore"
import {
  getMppRealByMonth,
} from "@/features/production-flow/data/mpp-real-firestore"
import {
  getMppRencanaByMonth,
} from "@/features/production-flow/data/mpp-rencana-firestore"
import {
  getLhpInputFgByMonth,
} from "@/features/production-flow/data/lhp-input-fg-firestore"
import { getRpWaferAwalByMonth } from "@/features/production-flow/data/rp-wafer-awal-firestore"
import {
  subscribeItemMappingGroups,
  type ItemMappingByLine,
} from "@/features/production-flow/data/item-mapping-by-line-firestore"
import {
  subscribeItemMappingClusters,
  type ItemMappingCluster,
} from "@/features/production-flow/data/item-mapping-cluster-firestore"
import {
  subscribeMppItemMappings,
  type MppItemMapping,
} from "@/features/production-flow/data/mpp-item-mapping-firestore"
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
import { deriveMppItemsFromPivot } from "@/features/production-flow/model/presets/mpp-item-derivation"
import { getRpWaferByMonth } from "@/features/production-flow/data/rp-wafer-firestore"
import { useAuth } from "@/lib/firebase/auth-context"
import type { MppItemSourceKey } from "@/features/production-flow/input/config"

import {
  MPP_ITEM_ADDON_PERSISTED_SOURCE_KEYS,
  MPP_ITEM_ADDON_SOURCE_DEFAULT,
  MPP_ITEM_ADDON_SOURCE_LABELS,
  MPP_ITEM_ADDON_VISIBILITY_CONTRACT,
} from "./item-database/mpp-addon-contract"

import { MappingEditor } from "./item-database/mapping-editor"
import { MppMappingEditor } from "./item-database/mpp-mapping-editor"
import { ItemGraphTab } from "./item-database/item-graph-tab"
import { MppItemGraphTab } from "./item-database/mpp-item-graph-tab"
import { ItemPresetCard } from "./item-database/item-preset-card"
import { MppItemCard } from "./item-database/mpp-item-card"
import { makeLineItemKey } from "./item-database/shared"

export function ItemDatabaseTab({ projectId, reportMonthKey }: { projectId: string; reportMonthKey: string }) {
  const { user, userProfile } = useAuth()
  const [rpUpdateItems, setRpUpdateItems] = useState<ProductionItemsDocument | null>(null)
  const [rpAwalItems, setRpAwalItems] = useState<ProductionItemsDocument | null>(null)
  const [lhpItems, setLhpItems] = useState<ProductionItemsDocument | null>(null)
  const [rpUpdateSnapshotKey, setRpUpdateSnapshotKey] = useState("")
  const [rpAwalSnapshotKey, setRpAwalSnapshotKey] = useState("")
  const [lhpSnapshotKey, setLhpSnapshotKey] = useState("")
  
  const [mppRencanaItems, setMppRencanaItems] = useState<MppItemsDocument | null>(null)
  const [mppRencanaSnapshotKey, setMppRencanaSnapshotKey] = useState("")
  const [mppRealItems, setMppRealItems] = useState<MppItemsDocument | null>(null)
  const [mppRealSnapshotKey, setMppRealSnapshotKey] = useState("")
  const [mppSource, setMppSource] = useState<MppItemSourceKey>(MPP_ITEM_ADDON_SOURCE_DEFAULT)

  const [mappings, setMappings] = useState<ItemMappingByLine[]>([])
  const [mappingsSnapshotKey, setMappingsSnapshotKey] = useState("")
  const [clusters, setClusters] = useState<ItemMappingCluster[]>([])
  const [clustersSnapshotKey, setClustersSnapshotKey] = useState("")
  const [mppMappingsState, setMppMappingsState] = useState<{
    key: string
    status: "idle" | "loading" | "ready" | "error"
    mappings: MppItemMapping[]
    error: string | null
  }>({
    key: "",
    status: "idle",
    mappings: [],
    error: null,
  })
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

    const unsub = subscribeMppRencanaItemsByMonth(
      projectId,
      reportMonthKey,
      (data) => { setMppRencanaItems(data); setMppRencanaSnapshotKey(snapshotKey) },
      () => { setMppRencanaItems(null); setMppRencanaSnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeMppRealItemsByMonth(
      projectId,
      reportMonthKey,
      (data) => { setMppRealItems(data); setMppRealSnapshotKey(snapshotKey) },
      () => { setMppRealItems(null); setMppRealSnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`
    const unsub = subscribeItemMappingGroups(projectId, reportMonthKey, (data) => {
      setMappings(data)
      setMappingsSnapshotKey(snapshotKey)
    })
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) {
      setClusters([])
      setClustersSnapshotKey("")
      return () => {}
    }
    const snapshotKey = `${projectId}:${reportMonthKey}`
    const unsub = subscribeItemMappingClusters(projectId, reportMonthKey, (data) => {
      setClusters(data)
      setClustersSnapshotKey(snapshotKey)
    })
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) {
      setMppMappingsState({
        key: "",
        status: "idle",
        mappings: [],
        error: null,
      })
      return () => {}
    }

    const snapshotKey = `${projectId}:${reportMonthKey}`
    setMppMappingsState({
      key: snapshotKey,
      status: "loading",
      mappings: [],
      error: null,
    })

    const unsub = subscribeMppItemMappings(
      projectId,
      reportMonthKey,
      (data) => {
        setMppMappingsState({
          key: snapshotKey,
          status: "ready",
          mappings: data,
          error: null,
        })
      },
      (error) => {
        console.error(error)
        setMppMappingsState({
          key: snapshotKey,
          status: "error",
          mappings: [],
          error: "Gagal memuat mapping MPP.",
        })
      },
    )
    return unsub
  }, [projectId, reportMonthKey])

  const scopedRpUpdateItems = rpUpdateSnapshotKey === activeMonthSnapshotKey ? rpUpdateItems : null
  const scopedRpAwalItems = rpAwalSnapshotKey === activeMonthSnapshotKey ? rpAwalItems : null
  const scopedLhpItems = lhpSnapshotKey === activeMonthSnapshotKey ? lhpItems : null
  const scopedMappings = mappingsSnapshotKey === activeMappingsSnapshotKey ? mappings : []
  const scopedClusters = clustersSnapshotKey === activeMappingsSnapshotKey ? clusters : []
  const scopedMppMappings =
    mppMappingsState.key === activeMappingsSnapshotKey && mppMappingsState.status === "ready"
      ? mppMappingsState.mappings
      : []

  const scopedMppRencanaItems = mppRencanaSnapshotKey === activeMonthSnapshotKey ? mppRencanaItems : null
  const scopedMppRealItems = mppRealSnapshotKey === activeMonthSnapshotKey ? mppRealItems : null

  const rpUpdateLoading = Boolean(activeMonthSnapshotKey) && rpUpdateSnapshotKey !== activeMonthSnapshotKey
  const rpAwalLoading = Boolean(activeMonthSnapshotKey) && rpAwalSnapshotKey !== activeMonthSnapshotKey
  const lhpLoading = Boolean(activeMonthSnapshotKey) && lhpSnapshotKey !== activeMonthSnapshotKey
  const mppRencanaLoading = Boolean(activeMonthSnapshotKey) && mppRencanaSnapshotKey !== activeMonthSnapshotKey
  const mppRealLoading = Boolean(activeMonthSnapshotKey) && mppRealSnapshotKey !== activeMonthSnapshotKey
  const mappingsLoading = mappingsSnapshotKey !== activeMappingsSnapshotKey
  const clustersLoading = clustersSnapshotKey !== activeMappingsSnapshotKey
  const mppMappingsLoading =
    Boolean(activeMappingsSnapshotKey) &&
    (mppMappingsState.key !== activeMappingsSnapshotKey || mppMappingsState.status === "loading")
  const mppMappingsErrored =
    Boolean(activeMappingsSnapshotKey) &&
    mppMappingsState.key === activeMappingsSnapshotKey &&
    mppMappingsState.status === "error"

  async function handleSync() {
    if (!user || !reportMonthKey) return
    setIsSyncing(true)
    let rpUpdateCount = 0
    let rpAwalCount = 0
    let lhpCount = 0
    let mppRencanaCount = 0
    let mppRealCount = 0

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

      const mppRencanaData = await getMppRencanaByMonth(projectId, reportMonthKey)
      if (mppRencanaData) {
        const items = deriveMppItemsFromPivot(mppRencanaData.aoa, { sourceKey: "rencana" })
        mppRencanaCount = items.length
        if (items.length > 0) {
          await saveMppRencanaItemsByMonth(projectId, reportMonthKey, {
            items,
            metadata: {
              presetId: "mpp",
              fileName: mppRencanaData.metadata.fileName,
              monthKey: mppRencanaData.metadata.monthKey,
              itemCount: items.length,
              sourceKey: "rencana",
              sourceLabel: "MPP Rencana",
              sheetName: mppRencanaData.metadata.sheetName,
              identityMode: "normalized-line-item",
            },
            savedBy: { uid: user.uid, fullName: userProfile?.fullName ?? undefined },
          })
        } else {
          await deleteMppRencanaItemsByMonth(projectId, reportMonthKey)
        }
      } else {
        await deleteMppRencanaItemsByMonth(projectId, reportMonthKey)
      }

      const mppRealData = await getMppRealByMonth(projectId, reportMonthKey)
      if (mppRealData) {
        const items = deriveMppItemsFromPivot(mppRealData.aoa, { sourceKey: "real" })
        mppRealCount = items.length
        if (items.length > 0) {
          await saveMppRealItemsByMonth(projectId, reportMonthKey, {
            items,
            metadata: {
              presetId: "mpp",
              fileName: mppRealData.metadata.fileName,
              monthKey: mppRealData.metadata.monthKey,
              itemCount: items.length,
              sourceKey: "real",
              sourceLabel: "MPP Real",
              sheetName: mppRealData.metadata.sheetName,
              identityMode: "normalized-line-item",
            },
            savedBy: { uid: user.uid, fullName: userProfile?.fullName ?? undefined },
          })
        } else {
          await deleteMppRealItemsByMonth(projectId, reportMonthKey)
        }
      } else {
        await deleteMppRealItemsByMonth(projectId, reportMonthKey)
      }
    } catch {
      toast.error("Gagal sync item dari database")
      setIsSyncing(false)
      return
    }

    setIsSyncing(false)

    if (rpUpdateCount === 0 && rpAwalCount === 0 && lhpCount === 0 && mppRencanaCount === 0 && mppRealCount === 0) {
      toast.error("Tidak ada data pivot di database untuk di-sync")
    } else {
      const parts: string[] = []
      if (rpUpdateCount > 0) parts.push(`${rpUpdateCount} item RP Update`)
      if (rpAwalCount > 0) parts.push(`${rpAwalCount} item RP Awal`)
      if (lhpCount > 0) parts.push(`${lhpCount} item LHP`)
      if (mppRencanaCount > 0) parts.push(`${mppRencanaCount} item MPP Rencana`)
      if (mppRealCount > 0) parts.push(`${mppRealCount} item MPP Real`)
      toast.success("Sync berhasil", { description: parts.join(", ") })
    }
  }

  async function handleDeleteAllItemsByMonth() {
    if (!reportMonthKey) {
      toast.error("Pilih bulan laporan terlebih dahulu")
      return
    }

    if (mppMappingsErrored || mppMappingsLoading) {
      toast.error("Status mapping MPP tidak diketahui. Aksi hapus dibatalkan demi keamanan.")
      return
    }

    if (scopedMappings.length > 0 || scopedMppMappings.length > 0) {
      toast.error("Hapus semua mapping terlebih dahulu sebelum menghapus item RP & LHP")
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
        toast.error("Sebagian item RP & LHP gagal dihapus", { description: errors.join(" | ") })
        return
      }

      toast.success("Item RP Update, RP Awal, dan LHP bulan ini berhasil dihapus")
    } catch {
      toast.error("Gagal menghapus item RP & LHP bulan ini")
    } finally {
      setIsDeletingItems(false)
    }
  }

  const isLoading = rpUpdateLoading || rpAwalLoading || lhpLoading || mppRencanaLoading || mppRealLoading || mappingsLoading || clustersLoading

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

  const availableMppSources = MPP_ITEM_ADDON_PERSISTED_SOURCE_KEYS.filter((key) => {
    if (key === "rencana") return !!scopedMppRencanaItems && scopedMppRencanaItems.items.length > 0
    if (key === "real") return !!scopedMppRealItems && scopedMppRealItems.items.length > 0
    return false
  })

  const hasMppData = availableMppSources.length > 0
  const showMppSection = MPP_ITEM_ADDON_VISIBILITY_CONTRACT.autoVisibleWhenPersistedSourcesExist && hasMppData

  const activeMppSource = availableMppSources.includes(mppSource)
    ? mppSource
    : availableMppSources[0] ?? MPP_ITEM_ADDON_SOURCE_DEFAULT

  const activeMppData = activeMppSource === "rencana" ? scopedMppRencanaItems : scopedMppRealItems

  const matchedRpUpdateKeys = new Set(
    scopedMappings
      .filter((m) => m.rpItemNos.length > 0 && m.lhpItemNos.length > 0)
      .flatMap((m) => m.rpItemNos.map((itemNo) => makeLineItemKey(m.lineCode, itemNo))),
  )
  const registeredRpUpdateKeys = new Set(
    scopedMappings
      .filter((m) => m.rpItemNos.length > 0 && m.lhpItemNos.length === 0)
      .flatMap((m) => m.rpItemNos.map((itemNo) => makeLineItemKey(m.lineCode, itemNo))),
  )
  const matchedRpAwalKeys = new Set(
    scopedMappings
      .filter((m) => m.rpAwalItemNos.length > 0 && m.lhpItemNos.length > 0)
      .flatMap((m) => m.rpAwalItemNos.map((itemNo) => makeLineItemKey(m.lineCode, itemNo))),
  )
  const registeredRpAwalKeys = new Set(
    scopedMappings
      .filter((m) => m.rpAwalItemNos.length > 0 && m.lhpItemNos.length === 0)
      .flatMap((m) => m.rpAwalItemNos.map((itemNo) => makeLineItemKey(m.lineCode, itemNo))),
  )
  const matchedLhpKeys = new Set(
    scopedMappings
      .filter((m) => (m.rpItemNos.length > 0 || m.rpAwalItemNos.length > 0) && m.lhpItemNos.length > 0)
      .flatMap((m) => m.lhpItemNos.map((itemNo) => makeLineItemKey(m.lineCode, itemNo))),
  )
  const registeredLhpKeys = new Set(
    scopedMappings
      .filter((m) => m.rpItemNos.length === 0 && m.rpAwalItemNos.length === 0 && m.lhpItemNos.length > 0)
      .flatMap((m) => m.lhpItemNos.map((itemNo) => makeLineItemKey(m.lineCode, itemNo))),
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
                disabled={isDeletingItems || isSyncing || !user || !reportMonthKey || scopedMappings.length > 0 || scopedMppMappings.length > 0 || mppMappingsLoading || mppMappingsErrored}
                className="h-8 w-full gap-1.5 sm:w-auto"
              >
                {isDeletingItems ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                <span className="text-xs">Hapus Item RP & LHP</span>
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Hapus item RP & LHP bulan ini?</AlertDialogTitle>
                <AlertDialogDescription>
                  Aksi ini akan menghapus item RP Update, RP Awal, dan LHP untuk bulan {reportMonthKey || "aktif"}. Mapping harus kosong terlebih dahulu.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Batal</AlertDialogCancel>
                <AlertDialogAction onClick={handleDeleteAllItemsByMonth}>
                  Ya, hapus
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      {mppMappingsErrored ? (
        <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          Gagal memuat status mapping MPP. Aksi Hapus Item dinonaktifkan untuk mencegah kehilangan data.
        </div>
      ) : (scopedMappings.length > 0 || scopedMppMappings.length > 0) ? (
        <div className="rounded-md border border-amber-500/30 bg-amber-50/60 px-3 py-2 text-xs text-amber-800">
          Hapus semua pasangan pada tab Mapping terlebih dahulu untuk mengaktifkan aksi Hapus Item RP & LHP.
        </div>
      ) : null}

      {/* Sub-tab: Daftar Item */}
      <TabsContent value="item-list" className="mt-0 space-y-4">
        {!scopedRpUpdateItems && !scopedRpAwalItems && !scopedLhpItems && !hasMppData ? (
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

            {showMppSection && activeMppData ? (
              <div className="space-y-3 pt-6 border-t border-border/50">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                    <div className="h-2 w-2 rounded-full bg-blue-500"></div>
                    Data MPP
                  </div>
                  {availableMppSources.length > 1 ? (
                    <div className="flex h-7 items-center rounded-md border border-border bg-muted/40 p-0.5">
                      {availableMppSources.map((source) => (
                        <button
                          key={source}
                          onClick={() => setMppSource(source)}
                          className={`flex items-center justify-center rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                            activeMppSource === source
                              ? "bg-background text-foreground shadow-sm"
                              : "text-muted-foreground hover:bg-muted"
                          }`}
                        >
                          {MPP_ITEM_ADDON_SOURCE_LABELS[source]}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
                <MppItemCard
                  label={`Item ${MPP_ITEM_ADDON_SOURCE_LABELS[activeMppSource]}`}
                  data={activeMppData}
                />
              </div>
            ) : null}
          </>
        )}
      </TabsContent>

      {/* Sub-tab: Mapping */}
      <TabsContent value="item-mapping" className="mt-0">
        <div className="space-y-4">
          <MappingEditor
            projectId={projectId}
            reportMonthKey={reportMonthKey}
            rpUpdateItems={scopedRpUpdateItems?.items ?? []}
            rpAwalItems={scopedRpAwalItems?.items ?? []}
            lhpItems={scopedLhpItems?.items ?? []}
            mappings={scopedMappings}
            clusters={scopedClusters}
          />

          {showMppSection && activeMppData ? (
            <div className="space-y-4 border-t border-border/50 pt-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-medium text-foreground">Mapping MPP</h3>
                  <p className="text-xs text-muted-foreground">
                    Mapping addon ini memakai source MPP aktif dan menyimpan target ke Master Item tanpa mengubah mapping RP/RP Awal/LHP.
                  </p>
                </div>
                <Badge variant="outline" className="text-[10px] sm:text-xs">
                  {MPP_ITEM_ADDON_SOURCE_LABELS[activeMppSource]}
                </Badge>
              </div>

              <MppMappingEditor
                projectId={projectId}
                reportMonthKey={reportMonthKey}
                sourceKey={activeMppSource}
                sourceLabel={MPP_ITEM_ADDON_SOURCE_LABELS[activeMppSource]}
                items={activeMppData.items}
              />
            </div>
          ) : null}
        </div>
      </TabsContent>

      <TabsContent value="item-graph" className="mt-0">
        <div className="space-y-4">
          <ItemGraphTab
            rpAwalItems={scopedRpAwalItems?.items ?? []}
            rpUpdateItems={scopedRpUpdateItems?.items ?? []}
            lhpItems={scopedLhpItems?.items ?? []}
            mappings={scopedMappings}
          />

          {showMppSection && activeMppData ? (
            <div className="space-y-4 border-t border-border/50 pt-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-medium text-foreground">Visualisasi MPP</h3>
                  <p className="text-xs text-muted-foreground">
                    Graph addon ini mengikuti source MPP aktif dan menandai relasi item MPP ke Master Item tanpa mengubah visualisasi RP/RP Awal/LHP.
                  </p>
                </div>
                <Badge variant="outline" className="text-[10px] sm:text-xs">
                  {MPP_ITEM_ADDON_SOURCE_LABELS[activeMppSource]}
                </Badge>
              </div>

              <MppItemGraphTab
                projectId={projectId}
                reportMonthKey={reportMonthKey}
                sourceKey={activeMppSource}
                sourceLabel={MPP_ITEM_ADDON_SOURCE_LABELS[activeMppSource]}
                items={activeMppData.items}
              />
            </div>
          ) : null}
        </div>
      </TabsContent>
    </Tabs>
  )
}
