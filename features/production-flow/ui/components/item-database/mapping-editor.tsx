"use client"

import { useEffect, useMemo, useState } from "react"
import {
  DndContext,
  PointerSensor,
  rectIntersection,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
} from "@dnd-kit/core"
import { CSS } from "@dnd-kit/utilities"
import { AlertTriangle, ChevronLeft, ChevronRight, Download, Edit3, FolderPlus, Loader2, Trash2, Upload } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  addItemMappingGroup,
  deleteAllItemMappingGroups,
  deleteItemMappingGroup,
  updateItemMappingGroup,
  type ItemMappingByLine,
} from "@/features/production-flow/data/item-mapping/item-mapping-by-line-firestore"
import {
  addItemMappingCluster,
  assignItemMappingGroupToCluster,
  deleteItemMappingCluster,
  renameItemMappingCluster,
  unassignItemMappingGroupFromCluster,
  type ItemMappingCluster,
} from "@/features/production-flow/data/item-mapping/item-mapping-cluster-firestore"
import { downloadTextFile } from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import { buildQtyByLineItemMap, formatQtyDisplay, itemHasLine, makeLineItemKey, normalizeLineCode } from "./shared"
import type { ProductionItem } from "./types"
import { useAuth } from "@/lib/firebase/auth-context"
import {
  subscribeLhpInputFgByMonth,
  type LhpInputFgSavedDocument,
} from "@/features/production-flow/data/lhp/lhp-input-fg-firestore"
import {
  subscribeRpWaferAwalByMonth,
  type RpWaferAwalSavedDocument,
} from "@/features/production-flow/data/rp-wafer/rp-wafer-awal-firestore"
import {
  subscribeRpWaferByMonth,
  type RpWaferSavedDocument,
} from "@/features/production-flow/data/rp-wafer/rp-wafer-firestore"

type MappingSource = "rpAwal" | "rpUpdate" | "lhp"

interface GroupDnDMeta {
  kind: "group-item"
  lineCode: string
  source: MappingSource
  itemNo: string
  origin: "pool" | "group"
  groupId?: string
}

interface GroupClusterDnDMeta {
  kind: "cluster-group"
  lineCode: string
  groupId: string
}

interface ItemDropMeta {
  kind: "group-drop"
  lineCode: string
  source: MappingSource
  target: "pool" | "group"
  groupId?: string
}

interface ClusterDropMeta {
  kind: "cluster-drop"
  lineCode: string
  target: "cluster" | "unclustered"
  clusterId?: string
}

type DropMeta = ItemDropMeta | ClusterDropMeta

const collisionDetection: CollisionDetection = (args) => {
  const activeData = args.active.data.current as GroupDnDMeta | GroupClusterDnDMeta | undefined
  if (!activeData) return rectIntersection(args)

  const filteredDroppableContainers = args.droppableContainers.filter((container) => {
    const overData = container.data.current as DropMeta | undefined
    if (!overData) return false

    if (activeData.kind === "group-item") {
      if (overData.kind !== "group-drop") return false
      if (activeData.lineCode !== overData.lineCode) return false
      if (activeData.source !== overData.source) return false
      return true
    }

    if (activeData.kind === "cluster-group") {
      if (overData.kind !== "cluster-drop") return false
      if (activeData.lineCode !== overData.lineCode) return false
      return true
    }

    return false
  })

  return rectIntersection({
    ...args,
    droppableContainers: filteredDroppableContainers,
  })
}

function buildGroupName(index: number): string {
  return `Group ${index}`
}

function sourceLabel(source: MappingSource): string {
  if (source === "rpAwal") return "RP Awal"
  if (source === "rpUpdate") return "RP Update"
  return "LHP"
}

function sourceFieldKeys(source: MappingSource): { nos: keyof ItemMappingByLine; names: keyof ItemMappingByLine } {
  if (source === "rpAwal") return { nos: "rpAwalItemNos", names: "rpAwalItemNames" }
  if (source === "rpUpdate") return { nos: "rpItemNos", names: "rpItemNames" }
  return { nos: "lhpItemNos", names: "lhpItemNames" }
}

function itemNameByNo(items: ProductionItem[]): Map<string, string> {
  return new Map(items.map((item) => [item.itemNo, item.item]))
}

function DraggableItemChip({
  id,
  meta,
  label,
  qty,
}: {
  id: string
  meta: GroupDnDMeta
  label: string
  qty: number | null
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id, data: meta })

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), opacity: isDragging ? 0.65 : 1 }}
      {...attributes}
      {...listeners}
      className="cursor-grab rounded-md border bg-background px-2 py-1 active:cursor-grabbing"
    >
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-1">
          <Badge variant="outline" className="px-1.5 py-0 font-mono text-[10px] text-muted-foreground">
            {meta.itemNo}
          </Badge>
          <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
            QTY {formatQtyDisplay(qty)}
          </Badge>
        </div>
        <span className="break-words text-xs leading-snug">{label}</span>
      </div>
    </div>
  )
}

function DraggableGroupPill({
  id,
  meta,
  label,
}: {
  id: string
  meta: GroupClusterDnDMeta
  label: string
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id, data: meta })

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), opacity: isDragging ? 0.65 : 1 }}
      {...attributes}
      {...listeners}
      className="cursor-grab rounded-md border bg-background px-2.5 py-1.5 text-xs active:cursor-grabbing"
    >
      <span className="block truncate font-medium">{label}</span>
    </div>
  )
}

function DropZone({
  id,
  meta,
  children,
}: {
  id: string
  meta: DropMeta
  children: React.ReactNode
}) {
  const { setNodeRef, isOver } = useDroppable({ id, data: meta })

  return (
    <div ref={setNodeRef} className={`min-w-0 w-full min-h-12 rounded-md border border-dashed p-2 ${isOver ? "border-primary bg-primary/5" : ""}`}>
      {children}
    </div>
  )
}

export function MappingEditor({
  projectId,
  reportMonthKey,
  rpUpdateItems,
  rpAwalItems,
  lhpItems,
  mappings,
  clusters,
}: {
  projectId: string
  reportMonthKey: string
  rpUpdateItems: ProductionItem[]
  rpAwalItems: ProductionItem[]
  lhpItems: ProductionItem[]
  mappings: ItemMappingByLine[]
  clusters: ItemMappingCluster[]
}) {
  const { user } = useAuth()
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null)
  const [editingGroupName, setEditingGroupName] = useState("")
  const [editingClusterId, setEditingClusterId] = useState<string | null>(null)
  const [editingClusterName, setEditingClusterName] = useState("")
  const [busyGroupId, setBusyGroupId] = useState<string | null>(null)
  const [busyClusterId, setBusyClusterId] = useState<string | null>(null)
  const [isDeletingAllMappings, setIsDeletingAllMappings] = useState(false)
  const [isExportingJson, setIsExportingJson] = useState(false)
  const [rpUpdateLatest, setRpUpdateLatest] = useState<RpWaferSavedDocument | null>(null)
  const [rpAwalLatest, setRpAwalLatest] = useState<RpWaferAwalSavedDocument | null>(null)
  const [lhpLatest, setLhpLatest] = useState<LhpInputFgSavedDocument | null>(null)
  const [currentLineIndex, setCurrentLineIndex] = useState(0)

  useEffect(() => {
    if (!reportMonthKey) {
      setRpUpdateLatest(null)
      setRpAwalLatest(null)
      setLhpLatest(null)
      return () => {}
    }

    const unsubRpUpdate = subscribeRpWaferByMonth(projectId, reportMonthKey, (data) => setRpUpdateLatest(data), () => setRpUpdateLatest(null))
    const unsubRpAwal = subscribeRpWaferAwalByMonth(projectId, reportMonthKey, (data) => setRpAwalLatest(data), () => setRpAwalLatest(null))
    const unsubLhp = subscribeLhpInputFgByMonth(projectId, reportMonthKey, (data) => setLhpLatest(data), () => setLhpLatest(null))

    return () => {
      unsubRpUpdate()
      unsubRpAwal()
      unsubLhp()
    }
  }, [projectId, reportMonthKey])

  const rpUpdateQtyMap = useMemo(() => buildQtyByLineItemMap(rpUpdateLatest?.aoa ?? [], null), [rpUpdateLatest?.aoa])
  const rpAwalQtyMap = useMemo(() => buildQtyByLineItemMap(rpAwalLatest?.aoa ?? [], null), [rpAwalLatest?.aoa])
  const lhpQtyMap = useMemo(() => buildQtyByLineItemMap(lhpLatest?.aoa ?? [], null), [lhpLatest?.aoa])

  const itemNameMaps = useMemo(
    () => ({
      rpAwal: itemNameByNo(rpAwalItems),
      rpUpdate: itemNameByNo(rpUpdateItems),
      lhp: itemNameByNo(lhpItems),
    }),
    [lhpItems, rpAwalItems, rpUpdateItems],
  )

  const lineOptions = useMemo(() => {
    const set = new Set<string>()
    for (const item of [...rpAwalItems, ...rpUpdateItems, ...lhpItems]) {
      item.lines.forEach((line) => {
        const normalized = normalizeLineCode(line)
        if (normalized) set.add(normalized)
      })
    }
    mappings.forEach((group) => {
      const normalized = normalizeLineCode(group.lineCode)
      if (normalized) set.add(normalized)
    })
    return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  }, [lhpItems, mappings, rpAwalItems, rpUpdateItems])

  useEffect(() => {
    setCurrentLineIndex((index) => {
      if (index < lineOptions.length) return index
      return Math.max(0, lineOptions.length - 1)
    })
  }, [lineOptions.length])

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft" && currentLineIndex > 0) {
        setCurrentLineIndex((i) => i - 1)
      }
      if (event.key === "ArrowRight" && currentLineIndex < lineOptions.length - 1) {
        setCurrentLineIndex((i) => i + 1)
      }
    }
    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [currentLineIndex, lineOptions.length])

  const groupsByLine = useMemo(() => {
    const map = new Map<string, ItemMappingByLine[]>()
    lineOptions.forEach((lineCode) => map.set(lineCode, []))
    mappings.forEach((group) => {
      const lineCode = normalizeLineCode(group.lineCode)
      if (!map.has(lineCode)) map.set(lineCode, [])
      map.get(lineCode)?.push(group)
    })
    for (const list of map.values()) {
      list.sort((a, b) => a.groupName.localeCompare(b.groupName, undefined, { numeric: true, sensitivity: "base" }))
    }
    return map
  }, [lineOptions, mappings])

  const usedKeysByLine = useMemo(() => {
    const result = new Map<string, { rpAwal: Set<string>; rpUpdate: Set<string>; lhp: Set<string> }>()
    lineOptions.forEach((lineCode) => {
      result.set(lineCode, { rpAwal: new Set(), rpUpdate: new Set(), lhp: new Set() })
    })
    mappings.forEach((group) => {
      const lineCode = normalizeLineCode(group.lineCode)
      if (!result.has(lineCode)) {
        result.set(lineCode, { rpAwal: new Set(), rpUpdate: new Set(), lhp: new Set() })
      }
      const entry = result.get(lineCode)
      if (!entry) return
      group.rpAwalItemNos.forEach((itemNo) => entry.rpAwal.add(makeLineItemKey(lineCode, itemNo)))
      group.rpItemNos.forEach((itemNo) => entry.rpUpdate.add(makeLineItemKey(lineCode, itemNo)))
      group.lhpItemNos.forEach((itemNo) => entry.lhp.add(makeLineItemKey(lineCode, itemNo)))
    })
    return result
  }, [lineOptions, mappings])

  const poolsByLine = useMemo(() => {
    const result = new Map<string, {
      rpAwal: ProductionItem[]
      rpAwalSkipped: ProductionItem[]
      rpUpdate: ProductionItem[]
      rpUpdateSkipped: ProductionItem[]
      lhp: ProductionItem[]
      lhpSkipped: ProductionItem[]
    }>()
    lineOptions.forEach((lineCode) => {
      const used = usedKeysByLine.get(lineCode) ?? { rpAwal: new Set(), rpUpdate: new Set(), lhp: new Set() }

      const deduplicateWithSkipped = (
        items: ProductionItem[],
        usedSet: Set<string>,
      ): { kept: ProductionItem[]; skipped: ProductionItem[] } => {
        const seen = new Set<string>()
        const kept: ProductionItem[] = []
        const skipped: ProductionItem[] = []

        for (const item of items) {
          const key = makeLineItemKey(lineCode, item.itemNo)
          if (usedSet.has(key)) continue
          if (seen.has(key)) {
            skipped.push(item)
            continue
          }
          seen.add(key)
          kept.push(item)
        }

        return { kept, skipped }
      }

      const { kept: rpAwalKept, skipped: rpAwalSkipped } = deduplicateWithSkipped(
        rpAwalItems.filter((item) => itemHasLine(item, lineCode) && !used.rpAwal.has(makeLineItemKey(lineCode, item.itemNo))),
        used.rpAwal,
      )
      const { kept: rpUpdateKept, skipped: rpUpdateSkipped } = deduplicateWithSkipped(
        rpUpdateItems.filter((item) => itemHasLine(item, lineCode) && !used.rpUpdate.has(makeLineItemKey(lineCode, item.itemNo))),
        used.rpUpdate,
      )
      const { kept: lhpKept, skipped: lhpSkipped } = deduplicateWithSkipped(
        lhpItems.filter((item) => itemHasLine(item, lineCode) && !used.lhp.has(makeLineItemKey(lineCode, item.itemNo))),
        used.lhp,
      )

      result.set(lineCode, {
        rpAwal: rpAwalKept,
        rpAwalSkipped,
        rpUpdate: rpUpdateKept,
        rpUpdateSkipped,
        lhp: lhpKept,
        lhpSkipped,
      })
    })
    return result
  }, [lhpItems, lineOptions, rpAwalItems, rpUpdateItems, usedKeysByLine])

  const clustersByLine = useMemo(() => {
    const lineSet = new Set(lineOptions)
    const result = new Map<string, ItemMappingCluster[]>()
    lineOptions.forEach((lineCode) => result.set(lineCode, []))

    clusters.forEach((cluster) => {
      const lineCode = normalizeLineCode(cluster.lineCode)
      if (!lineSet.has(lineCode)) return
      const next = {
        ...cluster,
        lineCode,
        groupIds: Array.from(new Set(cluster.groupIds)),
      }
      result.get(lineCode)?.push(next)
    })

    for (const list of result.values()) {
      list.sort((left, right) => {
        if (left.order !== right.order) return left.order - right.order
        return left.clusterName.localeCompare(right.clusterName, undefined, {
          numeric: true,
          sensitivity: "base",
        })
      })
    }

    return result
  }, [clusters, lineOptions])

  const clusterIdByGroupId = useMemo(() => {
    const result = new Map<string, string>()
    for (const [lineCode, lineClusters] of clustersByLine.entries()) {
      const lineGroups = groupsByLine.get(lineCode) ?? []
      const lineGroupIds = new Set(lineGroups.map((group) => group.id))
      lineClusters.forEach((cluster) => {
        cluster.groupIds.forEach((groupId) => {
          if (!lineGroupIds.has(groupId) || result.has(groupId)) return
          result.set(groupId, cluster.id)
        })
      })
    }
    return result
  }, [clustersByLine, groupsByLine])

  async function handleAddGroup(lineCode: string) {
    if (!user) return
    const existing = groupsByLine.get(lineCode) ?? []
    const groupName = buildGroupName(existing.length + 1)
    setBusyGroupId(`new:${lineCode}`)
    try {
      await addItemMappingGroup(projectId, reportMonthKey, {
        lineCode,
        groupName,
        rpAwalItemNos: [],
        rpAwalItemNames: [],
        rpItemNos: [],
        rpItemNames: [],
        lhpItemNos: [],
        lhpItemNames: [],
      })
      toast.success(`Group baru untuk LINE ${lineCode} ditambahkan`)
    } catch {
      toast.error("Gagal menambah group")
    } finally {
      setBusyGroupId(null)
    }
  }

  async function handleAddCluster(lineCode: string) {
    if (!user) return
    setBusyClusterId(`new:${lineCode}`)
    try {
      await addItemMappingCluster(projectId, reportMonthKey, lineCode)
      toast.success(`Cluster baru untuk LINE ${lineCode} ditambahkan`)
    } catch {
      toast.error("Gagal menambah cluster")
    } finally {
      setBusyClusterId(null)
    }
  }

  async function handleDeleteCluster(cluster: ItemMappingCluster) {
    setBusyClusterId(cluster.id)
    try {
      await deleteItemMappingCluster(projectId, cluster.id)
      toast.success(`Cluster ${cluster.clusterName} dihapus, group kembali ke unclustered`)
    } catch {
      toast.error("Gagal menghapus cluster")
    } finally {
      setBusyClusterId(null)
    }
  }

  async function handleSaveClusterName(cluster: ItemMappingCluster) {
    const nextName = editingClusterName.trim()
    if (!nextName || nextName === cluster.clusterName) {
      setEditingClusterId(null)
      setEditingClusterName("")
      return
    }
    setBusyClusterId(cluster.id)
    try {
      await renameItemMappingCluster(projectId, cluster.id, nextName)
      toast.success("Nama cluster diperbarui")
      setEditingClusterId(null)
      setEditingClusterName("")
    } catch {
      toast.error("Gagal memperbarui nama cluster")
    } finally {
      setBusyClusterId(null)
    }
  }

  async function handleDeleteGroup(groupId: string) {
    setBusyGroupId(groupId)
    try {
      await deleteItemMappingGroup(projectId, reportMonthKey, groupId)
      toast.success("Group dihapus")
    } catch {
      toast.error("Gagal menghapus group")
    } finally {
      setBusyGroupId(null)
    }
  }

  async function handleDeleteAllMappings() {
    if (!user) return
    setIsDeletingAllMappings(true)
    try {
      const result = await deleteAllItemMappingGroups(projectId, reportMonthKey)
      toast.success("Semua group mapping dihapus", { description: `${result.deletedCount} group dihapus` })
    } catch {
      toast.error("Gagal menghapus semua group")
    } finally {
      setIsDeletingAllMappings(false)
    }
  }

  function handleExportJson() {
    setIsExportingJson(true)
    try {
      const exportedGroups = mappings.map((group) => ({
        id: group.id,
        lineCode: group.lineCode,
        groupName: group.groupName,
        rpItemNos: group.rpItemNos,
        rpItemNames: group.rpItemNames,
        rpAwalItemNos: group.rpAwalItemNos,
        rpAwalItemNames: group.rpAwalItemNames,
        lhpItemNos: group.lhpItemNos,
        lhpItemNames: group.lhpItemNames,
      }))
      const exportedClusters = clusters.map((cluster) => ({
        id: cluster.id,
        lineCode: cluster.lineCode,
        clusterName: cluster.clusterName,
        groupIds: cluster.groupIds,
      }))
      const payload = {
        monthKey: reportMonthKey,
        exportedAt: new Date().toISOString(),
        groups: exportedGroups,
        clusters: exportedClusters,
      }
      const monthSuffix = reportMonthKey || "unknown-month"
      downloadTextFile(
        `mapping-group-cluster-${monthSuffix}.json`,
        JSON.stringify(payload, null, 2),
        "application/json",
      )
      toast.success("Export JSON mapping berhasil")
    } catch {
      toast.error("Gagal export JSON mapping")
    } finally {
      setIsExportingJson(false)
    }
  }

  async function handleSaveGroupName(group: ItemMappingByLine) {
    const nextName = editingGroupName.trim()
    if (!nextName || nextName === group.groupName) {
      setEditingGroupId(null)
      setEditingGroupName("")
      return
    }
    setBusyGroupId(group.id)
    try {
      await updateItemMappingGroup(projectId, reportMonthKey, group.id, { groupName: nextName })
      toast.success("Nama group diperbarui")
      setEditingGroupId(null)
      setEditingGroupName("")
    } catch {
      toast.error("Gagal memperbarui nama group")
    } finally {
      setBusyGroupId(null)
    }
  }

  function getQty(source: MappingSource, lineCode: string, itemNo: string): number | null {
    const key = makeLineItemKey(lineCode, itemNo)
    if (source === "rpAwal") return rpAwalQtyMap.get(key) ?? null
    if (source === "rpUpdate") return rpUpdateQtyMap.get(key) ?? null
    return lhpQtyMap.get(key) ?? null
  }

  async function handleItemDragEnd(activeData: GroupDnDMeta, overData: ItemDropMeta) {
    if (activeData.lineCode !== overData.lineCode) return
    if (activeData.source !== overData.source) return

    const sourceLine = activeData.lineCode
    const sourceKey = sourceFieldKeys(activeData.source)
    const groupMap = new Map(mappings.map((group) => [group.id, group]))
    const sourceGroup = activeData.groupId ? groupMap.get(activeData.groupId) : null
    const targetGroup = overData.groupId ? groupMap.get(overData.groupId) : null
    const itemName = itemNameMaps[activeData.source].get(activeData.itemNo) ?? ""

    if (activeData.origin === "group" && overData.target === "group" && activeData.groupId === overData.groupId) {
      return
    }

    setBusyGroupId(activeData.groupId ?? overData.groupId ?? sourceLine)
    try {
      if (sourceGroup) {
        const currentNos = [...(sourceGroup[sourceKey.nos] as string[])]
        const currentNames = [...(sourceGroup[sourceKey.names] as string[])]
        const index = currentNos.indexOf(activeData.itemNo)
        if (index >= 0) {
          currentNos.splice(index, 1)
          currentNames.splice(index, 1)
        }
        await updateItemMappingGroup(projectId, reportMonthKey, sourceGroup.id, {
          [sourceKey.nos]: currentNos,
          [sourceKey.names]: currentNames,
        })
      }

      if (targetGroup) {
        const targetNos = [...(targetGroup[sourceKey.nos] as string[])]
        const targetNames = [...(targetGroup[sourceKey.names] as string[])]
        if (!targetNos.includes(activeData.itemNo)) {
          targetNos.push(activeData.itemNo)
          targetNames.push(itemName)
          await updateItemMappingGroup(projectId, reportMonthKey, targetGroup.id, {
            [sourceKey.nos]: targetNos,
            [sourceKey.names]: targetNames,
          })
        }
      }
    } catch {
      toast.error("Gagal memindahkan item dalam group")
    } finally {
      setBusyGroupId(null)
    }
  }

  async function handleClusterGroupDragEnd(activeData: GroupClusterDnDMeta, overData: ClusterDropMeta) {
    if (activeData.lineCode !== overData.lineCode) return

    const currentClusterId = clusterIdByGroupId.get(activeData.groupId) ?? null
    const targetClusterId = overData.target === "cluster" ? overData.clusterId ?? null : null
    if (currentClusterId === targetClusterId) return

    setBusyClusterId(targetClusterId ?? currentClusterId ?? activeData.lineCode)
    try {
      if (currentClusterId) {
        await unassignItemMappingGroupFromCluster(projectId, currentClusterId, activeData.groupId)
      }
      if (targetClusterId) {
        await assignItemMappingGroupToCluster(projectId, targetClusterId, activeData.groupId)
      }
    } catch {
      toast.error("Gagal memindahkan group cluster")
    } finally {
      setBusyClusterId(null)
    }
  }

  async function handleDragEnd(event: DragEndEvent) {
    const activeData = event.active.data.current as GroupDnDMeta | GroupClusterDnDMeta | undefined
    const overData = event.over?.data.current as DropMeta | undefined
    if (!activeData || !overData) return

    if (activeData.kind === "group-item" && overData.kind === "group-drop") {
      await handleItemDragEnd(activeData, overData)
      return
    }
    if (activeData.kind === "cluster-group" && overData.kind === "cluster-drop") {
      await handleClusterGroupDragEnd(activeData, overData)
    }
  }

  if (rpUpdateItems.length === 0 && rpAwalItems.length === 0 && lhpItems.length === 0) {
    return (
      <Card>
        <CardContent className="rounded-lg border border-dashed px-4 py-8 text-center text-xs text-muted-foreground">
          Belum ada item. Sync item terlebih dahulu dari tab ini atau simpan data dari tab Input.
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-sm sm:text-base">Mapping Group</CardTitle>
              <CardDescription className="text-xs">
                Susun item ke dalam group per LINE. Satu group boleh berisi banyak item RP Awal, RP Update, dan LHP.
              </CardDescription>
            </div>
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportJson}
                disabled={isExportingJson || (mappings.length === 0 && clusters.length === 0)}
                className="h-8 w-full gap-1.5 text-xs sm:w-auto"
              >
                {isExportingJson ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                Export JSON
              </Button>
              <Button variant="outline" size="sm" disabled className="h-8 w-full gap-1.5 text-xs sm:w-auto">
                <Upload className="h-3.5 w-3.5" />
                Import JSON
              </Button>
              <Button variant="destructive" size="sm" onClick={handleDeleteAllMappings} disabled={isDeletingAllMappings || mappings.length === 0} className="h-8 w-full gap-1.5 text-xs sm:w-auto">
                {isDeletingAllMappings ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                Hapus Semua Group
              </Button>
            </div>
          </div>
        </CardHeader>
      </Card>

      <DndContext sensors={sensors} collisionDetection={collisionDetection} onDragEnd={handleDragEnd}>
        {lineOptions.length > 0 && (
          <div className="flex items-center justify-between gap-2 px-1">
            <Button
              variant="outline"
              size="icon"
              disabled={currentLineIndex === 0}
              onClick={() => setCurrentLineIndex((i) => i - 1)}
              className="h-9 w-9 shrink-0 sm:h-10 sm:w-10"
              aria-label="LINE sebelumnya"
            >
              <ChevronLeft className="h-5 w-5" />
            </Button>

            <div className="flex flex-col items-center gap-0.5">
              <div className="flex items-center gap-2">
                <Badge variant="secondary" className="text-sm sm:text-base">LINE {lineOptions[currentLineIndex]}</Badge>
                <span className="text-xs text-muted-foreground">{currentLineIndex + 1} / {lineOptions.length}</span>
              </div>
            </div>

            <Button
              variant="outline"
              size="icon"
              disabled={currentLineIndex === lineOptions.length - 1}
              onClick={() => setCurrentLineIndex((i) => i + 1)}
              className="h-9 w-9 shrink-0 sm:h-10 sm:w-10"
              aria-label="LINE berikutnya"
            >
              <ChevronRight className="h-5 w-5" />
            </Button>
          </div>
        )}

        {(() => {
          if (lineOptions.length === 0) return null
          const lineCode = lineOptions[currentLineIndex] ?? ""
          const groups = groupsByLine.get(lineCode) ?? []
          const lineClusters = clustersByLine.get(lineCode) ?? []
          const groupsById = new Map(groups.map((group) => [group.id, group]))
          const unclusteredGroups = groups.filter((group) => !clusterIdByGroupId.has(group.id))
          const pools = poolsByLine.get(lineCode) ?? {
            rpAwal: [],
            rpAwalSkipped: [],
            rpUpdate: [],
            rpUpdateSkipped: [],
            lhp: [],
            lhpSkipped: [],
          }
          return (
            <Card key={lineCode}>
              <CardHeader className="pb-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">LINE {lineCode}</Badge>
                    <Badge variant="outline" className="text-[10px] sm:text-xs">{groups.length} group</Badge>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => handleAddGroup(lineCode)} disabled={busyGroupId === `new:${lineCode}`} className="h-8 w-full gap-1.5 text-xs sm:w-auto">
                    {busyGroupId === `new:${lineCode}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FolderPlus className="h-3.5 w-3.5" />}
                    Tambah Group
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => void handleAddCluster(lineCode)} disabled={busyClusterId === `new:${lineCode}`} className="h-8 w-full gap-1.5 text-xs sm:w-auto">
                    {busyClusterId === `new:${lineCode}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FolderPlus className="h-3.5 w-3.5" />}
                    Tambah Cluster
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1.85fr)]">
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
                    {(["rpAwal", "rpUpdate", "lhp"] as const).map((source) => {
                      const poolItems = pools[source]
                      const skippedKey = `${source}Skipped` as keyof typeof pools
                      const skippedItems = pools[skippedKey] as ProductionItem[] | undefined ?? []

                      return (
                        <div key={`${lineCode}-${source}`} className="space-y-2 rounded-lg border bg-muted/20 p-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-medium text-muted-foreground">Unmapped {sourceLabel(source)}</p>
                            <div className="flex items-center gap-1.5">
                              {skippedItems.length > 0 && (
                                <Badge variant="outline" className="border-amber-400 bg-amber-50 text-[10px] text-amber-700 dark:border-amber-600 dark:bg-amber-950/50 dark:text-amber-300">
                                  {skippedItems.length} duplikat
                                </Badge>
                              )}
                              <Badge variant="secondary" className="text-[10px]">{poolItems.length}</Badge>
                            </div>
                          </div>
                          <DropZone id={`pool:${lineCode}:${source}`} meta={{ kind: "group-drop", lineCode, source, target: "pool" }}>
                            <div className="flex flex-wrap gap-2">
                              {poolItems.length > 0 ? poolItems.map((item) => (
                                <DraggableItemChip
                                  key={`pool-chip:${lineCode}:${source}:${item.itemNo}`}
                                  id={`pool-chip:${lineCode}:${source}:${item.itemNo}`}
                                  meta={{ kind: "group-item", lineCode, source, itemNo: item.itemNo, origin: "pool" }}
                                  label={item.item}
                                  qty={getQty(source, lineCode, item.itemNo)}
                                />
                              )) : <span className="text-[11px] text-muted-foreground">Tidak ada item unmapped.</span>}
                            </div>
                          </DropZone>
                          {skippedItems.length > 0 && (
                            <div className="mt-2 flex items-start gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2 py-1.5 text-[11px] text-amber-700 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                              <div className="min-w-0">
                                <p className="font-medium">{skippedItems.length} item duplikat dilewati:</p>
                                <ul className="mt-0.5 list-inside list-disc space-y-0.5 font-mono">
                                  {skippedItems.map((item, i) => (
                                    <li key={`skip-${lineCode}-${source}-${item.itemNo}-${i}`} className="break-all">
                                      {item.itemNo} — {item.item}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>

                  <div className="space-y-3">
                    <DropZone
                      id={`clusters-unclustered:${lineCode}`}
                      meta={{ kind: "cluster-drop", lineCode, target: "unclustered" }}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-medium text-muted-foreground">Unclustered Groups</p>
                          <Badge variant="secondary" className="text-[10px]">{unclusteredGroups.length}</Badge>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {unclusteredGroups.length > 0 ? unclusteredGroups.map((group) => (
                            <DraggableGroupPill
                              key={`unclustered-group-pill:${group.id}`}
                              id={`cluster-group:${lineCode}:unclustered:${group.id}`}
                              meta={{ kind: "cluster-group", lineCode, groupId: group.id }}
                              label={group.groupName}
                            />
                          )) : <span className="text-[11px] text-muted-foreground">Semua group sudah masuk cluster.</span>}
                        </div>
                      </div>
                    </DropZone>

                    {lineClusters.map((cluster) => {
                      const clusterGroups = cluster.groupIds
                        .map((groupId) => groupsById.get(groupId))
                        .filter((group): group is ItemMappingByLine => Boolean(group))

                      return (
                        <DropZone
                          key={cluster.id}
                          id={`cluster-drop:${lineCode}:${cluster.id}`}
                          meta={{ kind: "cluster-drop", lineCode, target: "cluster", clusterId: cluster.id }}
                        >
                          <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                              <div className="flex min-w-0 items-center gap-2">
                                <Badge variant="outline" className="shrink-0 text-[10px] sm:text-xs">Cluster</Badge>
                                {editingClusterId === cluster.id ? (
                                  <Input
                                    value={editingClusterName}
                                    onChange={(event) => setEditingClusterName(event.target.value)}
                                    onBlur={() => void handleSaveClusterName(cluster)}
                                    onKeyDown={(event) => {
                                      if (event.key === "Enter") void handleSaveClusterName(cluster)
                                      if (event.key === "Escape") {
                                        setEditingClusterId(null)
                                        setEditingClusterName("")
                                      }
                                    }}
                                    autoFocus
                                    className="h-8 text-xs"
                                  />
                                ) : (
                                  <>
                                    <p className="truncate text-sm font-medium">{cluster.clusterName}</p>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="h-7 w-7 shrink-0"
                                      onClick={() => {
                                        setEditingClusterId(cluster.id)
                                        setEditingClusterName(cluster.clusterName)
                                      }}
                                    >
                                      <Edit3 className="h-3.5 w-3.5" />
                                    </Button>
                                  </>
                                )}
                              </div>

                              <div className="flex items-center gap-2">
                                <Badge variant="secondary" className="text-[10px]">{clusterGroups.length} group</Badge>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-muted-foreground hover:text-destructive"
                                  onClick={() => void handleDeleteCluster(cluster)}
                                  disabled={busyClusterId === cluster.id}
                                >
                                  {busyClusterId === cluster.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                                </Button>
                              </div>
                            </div>

                            <div className="flex flex-wrap gap-2">
                              {clusterGroups.length > 0 ? clusterGroups.map((group) => (
                                <DraggableGroupPill
                                  key={`cluster-group-pill:${cluster.id}:${group.id}`}
                                  id={`cluster-group:${lineCode}:${cluster.id}:${group.id}`}
                                  meta={{ kind: "cluster-group", lineCode, groupId: group.id }}
                                  label={group.groupName}
                                />
                              )) : <span className="text-[11px] text-muted-foreground">Drop group ke cluster ini.</span>}
                            </div>
                          </div>
                        </DropZone>
                      )
                    })}

                    {groups.length > 0 ? groups.map((group) => (
                      <div key={group.id} className="rounded-lg border bg-card p-3 sm:p-4">
                        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex min-w-0 items-center gap-2">
                            <Badge variant="outline" className="shrink-0 text-[10px] sm:text-xs">LINE {group.lineCode}</Badge>
                            {editingGroupId === group.id ? (
                              <div className="flex flex-1 items-center gap-2">
                                <Input
                                  value={editingGroupName}
                                  onChange={(event) => setEditingGroupName(event.target.value)}
                                  onBlur={() => void handleSaveGroupName(group)}
                                  onKeyDown={(event) => {
                                    if (event.key === "Enter") void handleSaveGroupName(group)
                                    if (event.key === "Escape") {
                                      setEditingGroupId(null)
                                      setEditingGroupName("")
                                    }
                                  }}
                                  autoFocus
                                  className="h-8 text-xs"
                                />
                              </div>
                            ) : (
                              <div className="flex min-w-0 items-center gap-2">
                                <p className="truncate text-sm font-medium">{group.groupName}</p>
                                <Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={() => { setEditingGroupId(group.id); setEditingGroupName(group.groupName) }}>
                                  <Edit3 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            )}
                          </div>
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" onClick={() => void handleDeleteGroup(group.id)} disabled={busyGroupId === group.id}>
                            {busyGroupId === group.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                          </Button>
                        </div>

                        <div className="grid gap-3 md:grid-cols-3">
                          {(["rpAwal", "rpUpdate", "lhp"] as const).map((source) => {
                            const keys = sourceFieldKeys(source)
                            const itemNos = group[keys.nos] as string[]
                            const itemNames = group[keys.names] as string[]
                            return (
                              <div key={`${group.id}-${source}`} className="space-y-1.5 rounded-md bg-muted/30 p-2.5">
                                <div className="flex items-center justify-between gap-2">
                                  <Label className="text-[11px] font-medium text-muted-foreground">{sourceLabel(source)}</Label>
                                  <Badge variant="secondary" className="text-[10px]">{itemNos.length}</Badge>
                                </div>
                                <DropZone id={`group:${group.id}:${source}`} meta={{ kind: "group-drop", lineCode, source, target: "group", groupId: group.id }}>
                                  <div className="flex flex-wrap gap-2">
                                    {itemNos.length > 0 ? itemNos.map((itemNo, index) => (
                                      <DraggableItemChip
                                        key={`group-chip:${group.id}:${source}:${itemNo}`}
                                        id={`group-chip:${group.id}:${source}:${itemNo}`}
                                        meta={{ kind: "group-item", lineCode, source, itemNo, origin: "group", groupId: group.id }}
                                        label={itemNames[index] ?? itemNameMaps[source].get(itemNo) ?? "(Tanpa nama item)"}
                                        qty={getQty(source, lineCode, itemNo)}
                                      />
                                    )) : <span className="text-[11px] text-muted-foreground">Drop item ke group ini.</span>}
                                  </div>
                                </DropZone>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )) : (
                      <div className="flex min-h-48 items-center justify-center rounded-lg border border-dashed px-4 text-center text-xs text-muted-foreground">
                        Belum ada group untuk LINE {lineCode}. Tambah group lalu drag item dari area unmapped.
                      </div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          )
        })()}
      </DndContext>
    </div>
  )
}
