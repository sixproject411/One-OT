"use client"

import { useEffect, useState } from "react"
import { ChartScatter, Link2, Loader2, Package, RefreshCw } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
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
  const [rpSource, setRpSource] = useState<"update" | "awal">("update")

  const activeMonthSnapshotKey = reportMonthKey ? `${projectId}:${reportMonthKey}` : ""
  const activeMappingsSnapshotKey = projectId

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
    const unsub = subscribeItemMappingsByLine(projectId, (data) => {
      setMappings(data)
      setMappingsSnapshotKey(projectId)
    })
    return unsub
  }, [projectId])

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
    let rpCount = 0
    let lhpCount = 0

    try {
      const rpData = await getRpWaferByMonth(projectId, reportMonthKey)
      const rpAwalData = rpSource === "awal" ? await getRpWaferAwalByMonth(projectId, reportMonthKey) : null
      const rpSelectedData = rpSource === "awal" ? rpAwalData : rpData
      if (rpSelectedData) {
        const items = extractUniqueItems(rpSelectedData.aoa)
        rpCount = items.length
        const saveRpItems = rpSource === "awal" ? saveRpWaferAwalItemsByMonth : saveRpWaferItemsByMonth
        await saveRpItems(projectId, reportMonthKey, {
          items,
          metadata: {
            presetId: "rp-wafer",
            fileName: rpSelectedData.metadata.fileName,
            monthKey: rpSelectedData.metadata.monthKey,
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

    if (rpCount === 0 && lhpCount === 0) {
      toast.error("Tidak ada data pivot di database untuk di-sync")
    } else {
      const parts: string[] = []
      if (rpCount > 0) parts.push(`${rpCount} item RP ${rpSource === "awal" ? "Awal" : "Update"}`)
      if (lhpCount > 0) parts.push(`${lhpCount} item LHP`)
      toast.success("Sync berhasil", { description: parts.join(", ") })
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
          <div className="flex items-center gap-2">
              <Label className="text-xs whitespace-nowrap">Sync Sumber RP</Label>
            <Select value={rpSource} onValueChange={(value) => setRpSource(value as "update" | "awal")}> 
              <SelectTrigger className="h-8 w-full text-xs sm:w-[170px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="update">RP Update (Default)</SelectItem>
                <SelectItem value="awal">RP Awal</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button variant="outline" size="sm" onClick={handleSync} disabled={isSyncing || !user || !reportMonthKey} className="h-8 w-full gap-1.5 sm:w-auto">
            {isSyncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            <span className="text-xs">Sync dari Database</span>
          </Button>
        </div>
      </div>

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
