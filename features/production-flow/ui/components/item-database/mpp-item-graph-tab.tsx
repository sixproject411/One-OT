"use client"

import { useEffect, useMemo, useState } from "react"
import { useTheme } from "next-themes"
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  type Edge,
  type Node,
  type NodeProps,
  type ReactFlowInstance,
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"
import { ChartScatter, Link2, Loader2, Search } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Switch } from "@/components/ui/switch"
import {
  subscribeMppItemMappingsBySource,
  type MppItemMapping,
  type MppItemSourceKey,
} from "@/features/production-flow/data/mpp/mpp-item-mapping-firestore"
import { useMasterItems } from "@/features/production-flow/ui/hooks/use-master-items"
import { useIsMobile } from "@/hooks/use-mobile"
import { cn } from "@/lib/utils"

import { itemHasLine, makeLineItemKey, normalizeLineCode } from "./shared"
import type { ProductionItem } from "./types"

type MppGraphSource = "mpp" | "master"
type MppGraphStatus = "mapped" | "unmapped" | "targeted" | "idle"

interface MppGraphEntity {
  id: string
  source: MppGraphSource
  itemNo: string
  itemName: string
  lineCode: string
  status: MppGraphStatus
}

interface MppGraphNodeData extends Record<string, unknown> {
  entity: MppGraphEntity
  selected: boolean
  muted: boolean
}

interface MppItemGraphTabProps {
  projectId: string
  reportMonthKey: string
  sourceKey: MppItemSourceKey
  sourceLabel: string
  items: ProductionItem[]
}

const SOURCE_LABEL: Record<MppGraphSource, string> = {
  mpp: "MPP",
  master: "Master Item",
}

const SOURCE_ORDER: MppGraphSource[] = ["mpp", "master"]

const STATUS_LABEL: Record<MppGraphStatus, string> = {
  mapped: "Mapped",
  unmapped: "Unmapped",
  targeted: "Targeted",
  idle: "Idle",
}

function mppEntityId(lineCode: string, itemNo: string): string {
  return `mpp:${lineCode}:${itemNo}`
}

function masterEntityId(lineCode: string, masterKey: string): string {
  return `master:${lineCode}:${masterKey}`
}

function sortEntities(left: MppGraphEntity, right: MppGraphEntity): number {
  const lineCompare = left.lineCode.localeCompare(right.lineCode, undefined, { numeric: true })
  if (lineCompare !== 0) return lineCompare
  const noCompare = left.itemNo.localeCompare(right.itemNo, undefined, { numeric: true })
  if (noCompare !== 0) return noCompare
  return left.itemName.localeCompare(right.itemName)
}

function sourceBadgeClass(source: MppGraphSource): string {
  if (source === "mpp") return "bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-200"
  return "bg-teal-100 text-teal-700 dark:bg-teal-950/50 dark:text-teal-200"
}

function sourceNodeClass(source: MppGraphSource): string {
  if (source === "mpp") return "border-blue-300/70 bg-blue-50 dark:border-blue-700/70 dark:bg-blue-950/25"
  return "border-teal-300/70 bg-teal-50 dark:border-teal-700/70 dark:bg-teal-950/25"
}

function statusBadgeClass(status: MppGraphStatus): string {
  if (status === "mapped" || status === "targeted") {
    return "border-emerald-500/40 bg-emerald-50 text-emerald-700 dark:border-emerald-400/40 dark:bg-emerald-950/40 dark:text-emerald-200"
  }
  return "border-slate-400/40 bg-slate-100 text-slate-700 dark:border-slate-500/40 dark:bg-slate-800/80 dark:text-slate-200"
}

function MppGraphNode({ data }: NodeProps<Node<MppGraphNodeData>>) {
  const { entity, muted, selected } = data

  return (
    <div
      className={cn(
        "w-[170px] rounded-lg border px-2 py-1.5 shadow-sm transition-opacity sm:w-[200px]",
        sourceNodeClass(entity.source),
        selected && "ring-2 ring-primary/45",
        muted && "opacity-35",
      )}
    >
      {entity.source === "mpp" ? (
        <Handle
          type="source"
          position={Position.Right}
          className="h-2 w-2 border-0 bg-slate-400 dark:bg-slate-500"
        />
      ) : (
        <Handle
          type="target"
          position={Position.Left}
          className="h-2 w-2 border-0 bg-slate-400 dark:bg-slate-500"
        />
      )}
      <div className="mb-1 flex items-center gap-1">
        <Badge className={cn("h-4 px-1 text-[10px] font-medium", sourceBadgeClass(entity.source))}>
          {SOURCE_LABEL[entity.source]}
        </Badge>
        <Badge variant="outline" className={cn("h-4 px-1 text-[10px]", statusBadgeClass(entity.status))}>
          {STATUS_LABEL[entity.status]}
        </Badge>
      </div>
      <p className="font-mono text-[10px] text-muted-foreground">{entity.itemNo}</p>
      <p className="line-clamp-2 text-[11px] leading-snug">{entity.itemName || "(Tanpa nama item)"}</p>
    </div>
  )
}

const nodeTypes = {
  item: MppGraphNode,
}

export function MppItemGraphTab({
  projectId,
  reportMonthKey,
  sourceKey,
  sourceLabel,
  items,
}: MppItemGraphTabProps) {
  const { resolvedTheme } = useTheme()
  const isDark = resolvedTheme === "dark"
  const isMobile = useIsMobile()
  const { items: masterItems, loading: masterItemsLoading } = useMasterItems(projectId)

  const [mappingSnapshot, setMappingSnapshot] = useState<{
    key: string
    mappings: MppItemMapping[]
  }>({
    key: "",
    mappings: [],
  })
  const [selectedLine, setSelectedLine] = useState("")
  const [showMpp, setShowMpp] = useState(true)
  const [showMaster, setShowMaster] = useState(true)
  const [mappedOnly, setMappedOnly] = useState(false)
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  const [flowInstance, setFlowInstance] = useState<ReactFlowInstance<Node<MppGraphNodeData>, Edge> | null>(null)
  const [isSearchOpen, setIsSearchOpen] = useState(false)

  const activeMappingKey = reportMonthKey ? `${projectId}:${reportMonthKey}:${sourceKey}` : ""

  useEffect(() => {
    if (!activeMappingKey) return () => {}

    const unsubscribe = subscribeMppItemMappingsBySource(
      projectId,
      reportMonthKey,
      sourceKey,
      (data) => {
        setMappingSnapshot({
          key: activeMappingKey,
          mappings: data,
        })
      },
      () => {
        setMappingSnapshot({
          key: activeMappingKey,
          mappings: [],
        })
      },
    )

    return unsubscribe
  }, [activeMappingKey, projectId, reportMonthKey, sourceKey])

  const mappings = useMemo(
    () => (activeMappingKey && mappingSnapshot.key === activeMappingKey ? mappingSnapshot.mappings : []),
    [activeMappingKey, mappingSnapshot.key, mappingSnapshot.mappings],
  )
  const mappingsLoaded = !activeMappingKey || mappingSnapshot.key === activeMappingKey

  const lineOptions = useMemo(() => {
    const lines = new Set<string>()
    const addLine = (value: string) => {
      const normalized = normalizeLineCode(value)
      if (normalized) lines.add(normalized)
    }

    items.forEach((item) => item.lines.forEach(addLine))
    mappings.forEach((mapping) => addLine(mapping.lineCode))
    masterItems.forEach((item) => item.lines.forEach((line) => addLine(String(line))))

    return Array.from(lines).sort((left, right) => left.localeCompare(right, undefined, { numeric: true }))
  }, [items, mappings, masterItems])

  const effectiveSelectedLine =
    selectedLine && lineOptions.includes(selectedLine) ? selectedLine : (lineOptions[0] ?? "")

  const mappingByMppKey = useMemo(
    () =>
      new Map(
        mappings
          .filter((mapping) => normalizeLineCode(mapping.lineCode) === effectiveSelectedLine)
          .map((mapping) => [makeLineItemKey(mapping.lineCode, mapping.itemNo), mapping]),
      ),
    [effectiveSelectedLine, mappings],
  )

  const mappingByMasterKey = useMemo(() => {
    const next = new Map<string, MppItemMapping[]>()
    mappings
      .filter((mapping) => normalizeLineCode(mapping.lineCode) === effectiveSelectedLine)
      .forEach((mapping) => {
        const masterKey = mapping.masterItemId || mapping.masterItemNo
        if (!masterKey) return
        const key = masterEntityId(effectiveSelectedLine, masterKey)
        next.set(key, [...(next.get(key) ?? []), mapping])
      })
    return next
  }, [effectiveSelectedLine, mappings])

  const allEntities = useMemo(() => {
    const entities = new Map<string, MppGraphEntity>()

    const upsertMpp = (lineCode: string, itemNo: string, itemName: string) => {
      const normalizedLine = normalizeLineCode(lineCode)
      const trimmedNo = itemNo.trim()
      if (!normalizedLine || !trimmedNo) return
      const id = mppEntityId(normalizedLine, trimmedNo)
      const status = mappingByMppKey.has(makeLineItemKey(normalizedLine, trimmedNo)) ? "mapped" : "unmapped"
      const existing = entities.get(id)
      if (existing) {
        if (!existing.itemName && itemName) entities.set(id, { ...existing, itemName })
        return
      }
      entities.set(id, {
        id,
        source: "mpp",
        itemNo: trimmedNo,
        itemName: itemName.trim(),
        lineCode: normalizedLine,
        status,
      })
    }

    const upsertMaster = (lineCode: string, masterKey: string, itemNo: string, itemName: string) => {
      const normalizedLine = normalizeLineCode(lineCode)
      const resolvedKey = masterKey.trim() || itemNo.trim()
      if (!normalizedLine || !resolvedKey) return
      const id = masterEntityId(normalizedLine, resolvedKey)
      const status = mappingByMasterKey.has(id) ? "targeted" : "idle"
      const existing = entities.get(id)
      if (existing) {
        if (!existing.itemName && itemName) entities.set(id, { ...existing, itemName })
        return
      }
      entities.set(id, {
        id,
        source: "master",
        itemNo: itemNo.trim() || resolvedKey,
        itemName: itemName.trim(),
        lineCode: normalizedLine,
        status,
      })
    }

    items.forEach((item) => {
      if (!itemHasLine(item, effectiveSelectedLine)) return
      upsertMpp(effectiveSelectedLine, item.itemNo, item.item)
    })

    mappings
      .filter((mapping) => normalizeLineCode(mapping.lineCode) === effectiveSelectedLine)
      .forEach((mapping) => {
        upsertMpp(effectiveSelectedLine, mapping.itemNo, mapping.itemName)
        upsertMaster(
          effectiveSelectedLine,
          mapping.masterItemId || mapping.masterItemNo,
          mapping.masterItemNo,
          mapping.masterItemName,
        )
      })

    masterItems.forEach((item) => {
      const hasLine = item.lines.some((line) => normalizeLineCode(String(line)) === effectiveSelectedLine)
      if (!hasLine) return
      upsertMaster(effectiveSelectedLine, item.id || item.itemNo, item.itemNo, item.itemName)
    })

    return Array.from(entities.values())
  }, [effectiveSelectedLine, items, mappingByMasterKey, mappingByMppKey, mappings, masterItems])

  const visibleEntities = useMemo(
    () =>
      allEntities
        .filter((entity) => (entity.source === "mpp" ? showMpp : showMaster))
        .filter((entity) => (mappedOnly ? entity.status === "mapped" || entity.status === "targeted" : true))
        .sort(sortEntities),
    [allEntities, mappedOnly, showMaster, showMpp],
  )

  const visibleEntityIds = useMemo(() => new Set(visibleEntities.map((entity) => entity.id)), [visibleEntities])
  const visibleEntityMap = useMemo(() => new Map(visibleEntities.map((entity) => [entity.id, entity])), [visibleEntities])
  const effectiveSelectedNodeId = selectedNodeId && visibleEntityIds.has(selectedNodeId) ? selectedNodeId : null

  const lineMappings = useMemo(
    () => mappings.filter((mapping) => normalizeLineCode(mapping.lineCode) === effectiveSelectedLine),
    [effectiveSelectedLine, mappings],
  )

  const edges = useMemo(() => {
    const nextEdges: Edge[] = []

    lineMappings.forEach((mapping) => {
      const sourceId = mppEntityId(effectiveSelectedLine, mapping.itemNo)
      const targetId = masterEntityId(effectiveSelectedLine, mapping.masterItemId || mapping.masterItemNo)
      if (!visibleEntityIds.has(sourceId) || !visibleEntityIds.has(targetId)) return

      nextEdges.push({
        id: `mpp-master:${mapping.id}:${sourceId}->${targetId}`,
        source: sourceId,
        target: targetId,
        type: "step",
        markerEnd: { type: MarkerType.ArrowClosed },
        style: { stroke: "#2563eb", strokeWidth: 1.5 },
      })
    })

    return nextEdges
  }, [effectiveSelectedLine, lineMappings, visibleEntityIds])

  const mappingGroups = useMemo(() => {
    const groups: Array<{ mappingId: string; memberIds: string[] }> = []

    lineMappings.forEach((mapping) => {
      const memberIds = [
        mppEntityId(effectiveSelectedLine, mapping.itemNo),
        masterEntityId(effectiveSelectedLine, mapping.masterItemId || mapping.masterItemNo),
      ].filter((memberId) => visibleEntityIds.has(memberId))

      if (memberIds.length >= 2) {
        groups.push({ mappingId: mapping.id, memberIds })
      }
    })

    return groups
  }, [effectiveSelectedLine, lineMappings, visibleEntityIds])

  const rowLayout = useMemo(() => {
    const rowIndexByEntityId = new Map<string, number>()
    let mappingRowCount = 0

    mappingGroups.forEach((group) => {
      group.memberIds.forEach((memberId) => {
        if (!rowIndexByEntityId.has(memberId)) {
          rowIndexByEntityId.set(memberId, mappingRowCount)
        }
      })
      mappingRowCount += 1
    })

    return { rowIndexByEntityId, mappingRowCount }
  }, [mappingGroups])

  const connectedIds = useMemo(() => {
    if (!effectiveSelectedNodeId) return new Set<string>()

    const next = new Set<string>()
    mappingGroups.forEach((group) => {
      if (group.memberIds.includes(effectiveSelectedNodeId)) {
        group.memberIds.forEach((memberId) => next.add(memberId))
      }
    })
    if (visibleEntityIds.has(effectiveSelectedNodeId)) next.add(effectiveSelectedNodeId)
    return next
  }, [effectiveSelectedNodeId, mappingGroups, visibleEntityIds])

  const nodes = useMemo(() => {
    const grouped = {
      mpp: visibleEntities.filter((entity) => entity.source === "mpp").sort(sortEntities),
      master: visibleEntities.filter((entity) => entity.source === "master").sort(sortEntities),
    }

    const xGap = isMobile ? 208 : 300
    const yGap = isMobile ? 80 : 92
    const yTop = 16
    const unmatchedStartRow = rowLayout.mappingRowCount + (rowLayout.mappingRowCount > 0 ? 1 : 0)
    const unmatchedCounter: Record<MppGraphSource, number> = { mpp: 0, master: 0 }

    return SOURCE_ORDER.flatMap((source, colIndex) =>
      grouped[source].map((entity) => {
        const hasEffectiveSelection = Boolean(effectiveSelectedNodeId)
        const muted = hasEffectiveSelection ? !connectedIds.has(entity.id) : false
        const mappedRowIndex = rowLayout.rowIndexByEntityId.get(entity.id)
        const rowIndex = mappedRowIndex ?? unmatchedStartRow + unmatchedCounter[source]++

        return {
          id: entity.id,
          type: "item",
          draggable: false,
          selectable: true,
          position: {
            x: colIndex * xGap,
            y: yTop + rowIndex * yGap,
          },
          data: {
            entity,
            selected: entity.id === effectiveSelectedNodeId,
            muted,
          },
        } satisfies Node<MppGraphNodeData>
      }),
    )
  }, [connectedIds, effectiveSelectedNodeId, isMobile, rowLayout, visibleEntities])

  const emphasizedEdges = useMemo(() => {
    if (!effectiveSelectedNodeId) return edges
    return edges.map((edge) => {
      const active = connectedIds.has(edge.source) && connectedIds.has(edge.target)
      return {
        ...edge,
        animated: active,
        style: {
          ...(edge.style ?? {}),
          opacity: active ? 1 : 0.2,
        },
      }
    })
  }, [connectedIds, edges, effectiveSelectedNodeId])

  const selectedEntity = effectiveSelectedNodeId ? visibleEntityMap.get(effectiveSelectedNodeId) ?? null : null
  const selectedConnections = useMemo(() => {
    if (!effectiveSelectedNodeId) return []
    return Array.from(connectedIds)
      .filter((id) => id !== effectiveSelectedNodeId)
      .map((id) => visibleEntityMap.get(id))
      .filter((entity): entity is MppGraphEntity => Boolean(entity))
      .sort(sortEntities)
  }, [connectedIds, effectiveSelectedNodeId, visibleEntityMap])

  const fitToNode = (nodeId: string) => {
    const node = nodes.find((item) => item.id === nodeId)
    if (!node || !flowInstance) return
    flowInstance.setCenter(node.position.x + 95, node.position.y + 28, {
      zoom: isMobile ? 1.05 : 1.2,
      duration: 280,
    })
  }

  const openDetailOnMobile = isMobile && Boolean(selectedEntity)
  const isLoading = !mappingsLoaded || masterItemsLoading

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Memuat visualisasi {sourceLabel}...
          </div>
        </CardContent>
      </Card>
    )
  }

  if (lineOptions.length === 0) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16 sm:py-20">
          <div className="flex max-w-sm flex-col items-center gap-3 text-center">
            <ChartScatter className="h-10 w-10 text-muted-foreground/50" />
            <p className="text-sm font-medium text-muted-foreground">Belum ada data item {sourceLabel} untuk divisualisasikan</p>
            <p className="text-xs text-muted-foreground/75">
              Sync item MPP lalu tambahkan mapping ke Master Item supaya relasi source aktif bisa terlihat.
            </p>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-3">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <CardTitle className="text-sm sm:text-base">Visualisasi {sourceLabel} → Master Item</CardTitle>
              <CardDescription className="text-xs">
                Graph ini hanya memakai source {sourceLabel} aktif dan koleksi `productionFlowMppItemMappings` untuk menandai item mapped/unmapped ke Master Item.
              </CardDescription>
            </div>
            <Badge variant="outline" className="text-[10px] sm:text-xs">{sourceLabel}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 rounded-lg border p-3 sm:p-4 lg:grid-cols-[1fr_auto] lg:items-center">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[200px_1fr]">
              <div className="space-y-1">
                <Label className="text-xs">LINE</Label>
                <Select value={effectiveSelectedLine} onValueChange={setSelectedLine}>
                  <SelectTrigger className="h-8 w-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {lineOptions.map((lineCode) => (
                      <SelectItem key={lineCode} value={lineCode}>
                        LINE {lineCode}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="flex items-center justify-between rounded-md border px-2 py-1.5 sm:justify-start sm:gap-2">
                  <Label className="text-xs">MPP</Label>
                  <Switch checked={showMpp} onCheckedChange={setShowMpp} size="sm" />
                </div>
                <div className="flex items-center justify-between rounded-md border px-2 py-1.5 sm:justify-start sm:gap-2">
                  <Label className="text-xs">Master</Label>
                  <Switch checked={showMaster} onCheckedChange={setShowMaster} size="sm" />
                </div>
                <div className="flex items-center justify-between rounded-md border px-2 py-1.5 sm:justify-start sm:gap-2">
                  <Label className="text-xs">Mapped</Label>
                  <Switch checked={mappedOnly} onCheckedChange={setMappedOnly} size="sm" />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs" onClick={() => setIsSearchOpen(true)}>
                <Search className="h-3.5 w-3.5" />Cari Item
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                onClick={() => {
                  flowInstance?.fitView({ duration: 260, padding: 0.2 })
                  setSelectedNodeId(null)
                }}
              >
                Fit View
              </Button>
            </div>
          </div>

          <div className="grid gap-3 xl:grid-cols-[1fr_300px]">
            <div className="relative overflow-hidden rounded-lg border bg-background h-[56vh] min-h-[320px] max-h-[680px] sm:h-[58vh] lg:h-[540px]">
              <ReactFlowProvider key={`${effectiveSelectedLine}-${String(showMpp)}-${String(showMaster)}-${String(mappedOnly)}-${sourceKey}`}>
                <ReactFlow<Node<MppGraphNodeData>, Edge>
                  nodes={nodes}
                  edges={emphasizedEdges}
                  nodeTypes={nodeTypes}
                  fitView
                  minZoom={0.45}
                  maxZoom={1.6}
                  nodesDraggable={false}
                  nodesConnectable={false}
                  elementsSelectable
                  onNodeClick={(_, node) => setSelectedNodeId(node.id)}
                  onPaneClick={() => setSelectedNodeId(null)}
                  onInit={(instance) => setFlowInstance(instance)}
                  colorMode={isDark ? "dark" : "light"}
                >
                  <Controls showInteractive={false} position="bottom-right" />
                  <Background gap={18} size={1} color={isDark ? "#334155" : "#d6d3d1"} />
                </ReactFlow>
              </ReactFlowProvider>
              <div className="pointer-events-none absolute left-2 top-2 flex flex-wrap gap-1.5">
                <Badge variant="outline" className="bg-background/95 text-[10px]">{nodes.length} node</Badge>
                <Badge variant="outline" className="bg-background/95 text-[10px]">{edges.length} relasi</Badge>
              </div>
            </div>

            <div className="hidden xl:block">
              <Card className="h-full">
                <CardContent className="space-y-3 p-4">
                  {selectedEntity ? (
                    <>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge className={cn("h-5 px-2 text-xs", sourceBadgeClass(selectedEntity.source))}>
                          {SOURCE_LABEL[selectedEntity.source]}
                        </Badge>
                        <Badge variant="outline" className={cn("h-5 px-2 text-xs", statusBadgeClass(selectedEntity.status))}>
                          {STATUS_LABEL[selectedEntity.status]}
                        </Badge>
                      </div>
                      <div>
                        <p className="font-mono text-xs text-muted-foreground">{selectedEntity.itemNo}</p>
                        <p className="text-sm leading-relaxed">{selectedEntity.itemName || "(Tanpa nama item)"}</p>
                      </div>
                      <div className="space-y-2">
                        <p className="text-xs font-medium text-muted-foreground">Relasi ({selectedConnections.length})</p>
                        <div className="max-h-[300px] space-y-1 overflow-y-auto pr-1">
                          {selectedConnections.length === 0 ? (
                            <p className="text-xs text-muted-foreground">Node ini belum punya koneksi.</p>
                          ) : (
                            selectedConnections.map((entity) => (
                              <button
                                key={entity.id}
                                type="button"
                                className="w-full rounded-md border px-2 py-1.5 text-left hover:bg-muted"
                                onClick={() => {
                                  setSelectedNodeId(entity.id)
                                  fitToNode(entity.id)
                                }}
                              >
                                <p className="font-mono text-[11px] text-muted-foreground">{entity.itemNo}</p>
                                <p className="text-xs leading-snug">{entity.itemName || "(Tanpa nama item)"}</p>
                              </button>
                            ))
                          )}
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                      <Link2 className="h-8 w-8 text-muted-foreground/40" />
                      <p className="text-sm text-muted-foreground">Klik node untuk lihat detail relasi item.</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </CardContent>
      </Card>

      <Sheet open={openDetailOnMobile} onOpenChange={(open) => !open && setSelectedNodeId(null)}>
        <SheetContent side="bottom" className="h-[55vh] rounded-t-xl">
          <SheetHeader>
            <SheetTitle>{selectedEntity ? `Item ${selectedEntity.itemNo}` : "Detail item"}</SheetTitle>
            <SheetDescription>
              {selectedEntity ? `LINE ${selectedEntity.lineCode} • ${SOURCE_LABEL[selectedEntity.source]}` : ""}
            </SheetDescription>
          </SheetHeader>
          <div className="mt-3 space-y-3">
            {selectedEntity ? (
              <>
                <Badge variant="outline" className={cn("text-xs", statusBadgeClass(selectedEntity.status))}>
                  {STATUS_LABEL[selectedEntity.status]}
                </Badge>
                <p className="text-sm leading-relaxed">{selectedEntity.itemName || "(Tanpa nama item)"}</p>
                <div className="space-y-1">
                  <p className="text-xs font-medium text-muted-foreground">Relasi ({selectedConnections.length})</p>
                  <div className="max-h-[34vh] space-y-1 overflow-y-auto">
                    {selectedConnections.map((entity) => (
                      <button
                        key={entity.id}
                        type="button"
                        className="w-full rounded-md border px-2 py-1.5 text-left"
                        onClick={() => {
                          setSelectedNodeId(entity.id)
                          fitToNode(entity.id)
                        }}
                      >
                        <p className="font-mono text-[11px] text-muted-foreground">{entity.itemNo}</p>
                        <p className="text-xs leading-snug">{entity.itemName || "(Tanpa nama item)"}</p>
                      </button>
                    ))}
                    {selectedConnections.length === 0 ? (
                      <p className="text-xs text-muted-foreground">Node ini belum punya koneksi.</p>
                    ) : null}
                  </div>
                </div>
              </>
            ) : null}
          </div>
        </SheetContent>
      </Sheet>

      <CommandDialog open={isSearchOpen} onOpenChange={setIsSearchOpen}>
        <CommandInput placeholder="Cari item no atau nama..." />
        <CommandList>
          <CommandEmpty>Tidak ada item yang cocok.</CommandEmpty>
          <CommandGroup heading={`LINE ${effectiveSelectedLine}`}>
            {visibleEntities.map((entity) => (
              <CommandItem
                key={entity.id}
                value={`${entity.itemNo} ${entity.itemName} ${SOURCE_LABEL[entity.source]}`}
                onSelect={() => {
                  setSelectedNodeId(entity.id)
                  setIsSearchOpen(false)
                  fitToNode(entity.id)
                }}
              >
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="font-mono text-[11px] text-muted-foreground">{entity.itemNo}</span>
                  <span className="truncate text-xs">{entity.itemName || "(Tanpa nama item)"}</span>
                </div>
                <Badge variant="outline" className="ml-auto text-[10px]">
                  {SOURCE_LABEL[entity.source]}
                </Badge>
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </div>
  )
}
