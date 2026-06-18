"use client"

import { useMemo, useState } from "react"
import { useTheme } from "next-themes"
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  type Edge,
  type Node,
  type NodeProps,
  Position,
  ReactFlow,
  ReactFlowProvider,
  type ReactFlowInstance,
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"
import { ChartScatter, Link2, Search } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Switch } from "@/components/ui/switch"
import type { ItemMappingByLine } from "@/features/production-flow/data/item-mapping/item-mapping-by-line-firestore"
import { useIsMobile } from "@/hooks/use-mobile"
import { cn } from "@/lib/utils"

import {
  itemHasLine,
  makeLineItemKey,
  normalizeLineCode,
} from "./shared"
import type { ProductionItem } from "./types"

type ItemSource = "rpAwal" | "rpUpdate" | "lhp"
type ItemStatus = "matched" | "registered" | "unmatched"

interface ItemEntity {
  id: string
  source: ItemSource
  itemNo: string
  itemName: string
  lineCode: string
  status: ItemStatus
}

interface ItemGraphNodeData extends Record<string, unknown> {
  entity: ItemEntity
  selected: boolean
  muted: boolean
}

interface ItemGraphTabProps {
  rpAwalItems: ProductionItem[]
  rpUpdateItems: ProductionItem[]
  lhpItems: ProductionItem[]
  mappings: ItemMappingByLine[]
}

const SOURCE_LABEL: Record<ItemSource, string> = {
  rpAwal: "RP Awal",
  rpUpdate: "RP Update",
  lhp: "LHP",
}

const SOURCE_ORDER: ItemSource[] = ["rpAwal", "rpUpdate", "lhp"]

const STATUS_LABEL: Record<ItemStatus, string> = {
  matched: "Matched",
  registered: "Terdaftar",
  unmatched: "Unmatched",
}

function entityId(source: ItemSource, lineCode: string, itemNo: string): string {
  return `${source}:${lineCode}:${itemNo}`
}

function sortEntities(left: ItemEntity, right: ItemEntity): number {
  const noCompare = left.itemNo.localeCompare(right.itemNo, undefined, { numeric: true })
  if (noCompare !== 0) return noCompare
  return left.itemName.localeCompare(right.itemName)
}

function statusBadgeClass(status: ItemStatus): string {
  if (status === "matched") {
    return "border-emerald-500/40 bg-emerald-50 text-emerald-700 dark:border-emerald-400/40 dark:bg-emerald-950/40 dark:text-emerald-200"
  }
  if (status === "registered") {
    return "border-amber-500/40 bg-amber-50 text-amber-700 dark:border-amber-400/40 dark:bg-amber-950/40 dark:text-amber-200"
  }
  return "border-slate-400/40 bg-slate-100 text-slate-700 dark:border-slate-500/40 dark:bg-slate-800/80 dark:text-slate-200"
}

function sourceBadgeClass(source: ItemSource): string {
  if (source === "rpAwal") return "bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-200"
  if (source === "rpUpdate") return "bg-violet-100 text-violet-700 dark:bg-violet-950/50 dark:text-violet-200"
  return "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200"
}

function sourceNodeClass(source: ItemSource): string {
  if (source === "rpAwal") return "border-sky-300/70 bg-sky-50 dark:border-sky-700/70 dark:bg-sky-950/25"
  if (source === "rpUpdate") return "border-violet-300/70 bg-violet-50 dark:border-violet-700/70 dark:bg-violet-950/25"
  return "border-emerald-300/70 bg-emerald-50 dark:border-emerald-700/70 dark:bg-emerald-950/25"
}

function ItemGraphNode({ data }: NodeProps<Node<ItemGraphNodeData>>) {
  const { entity, selected, muted } = data

  return (
    <div
      className={cn(
        "w-[170px] rounded-lg border px-2 py-1.5 shadow-sm transition-opacity sm:w-[200px]",
        sourceNodeClass(entity.source),
        selected && "ring-2 ring-primary/45",
        muted && "opacity-35",
      )}
    >
      {entity.source !== "lhp" ? (
        <Handle
          type="source"
          position={Position.Right}
          className="h-2 w-2 border-0 bg-slate-400 dark:bg-slate-500"
        />
      ) : null}
      {entity.source !== "rpAwal" ? (
        <Handle
          type="target"
          position={Position.Left}
          className="h-2 w-2 border-0 bg-slate-400 dark:bg-slate-500"
        />
      ) : null}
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
  item: ItemGraphNode,
}

function filterBySource(
  source: ItemSource,
  showAwal: boolean,
  showUpdate: boolean,
  showLhp: boolean,
): boolean {
  if (source === "rpAwal") return showAwal
  if (source === "rpUpdate") return showUpdate
  return showLhp
}

function sortMappingsForRows(left: ItemMappingByLine, right: ItemMappingByLine): number {
  const leftKey = left.lhpItemNo || left.rpItemNo || left.rpAwalItemNo || left.id
  const rightKey = right.lhpItemNo || right.rpItemNo || right.rpAwalItemNo || right.id
  const keyCompare = leftKey.localeCompare(rightKey, undefined, { numeric: true })
  if (keyCompare !== 0) return keyCompare
  return left.id.localeCompare(right.id)
}

export function ItemGraphTab({
  rpAwalItems,
  rpUpdateItems,
  lhpItems,
  mappings,
}: ItemGraphTabProps) {
  const { resolvedTheme } = useTheme()
  const isDark = resolvedTheme === "dark"
  const isMobile = useIsMobile()
  const [showAwal, setShowAwal] = useState(true)
  const [showUpdate, setShowUpdate] = useState(true)
  const [showLhp, setShowLhp] = useState(true)
  const [matchedOnly, setMatchedOnly] = useState(false)
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  const [flowInstance, setFlowInstance] = useState<ReactFlowInstance<Node<ItemGraphNodeData>, Edge> | null>(null)
  const [isSearchOpen, setIsSearchOpen] = useState(false)

  const lineOptions = useMemo(() => {
    const lines = new Set<string>()
    const addLine = (value: string) => {
      const normalized = normalizeLineCode(value)
      if (normalized) lines.add(normalized)
    }

    rpAwalItems.forEach((item) => item.lines.forEach(addLine))
    rpUpdateItems.forEach((item) => item.lines.forEach(addLine))
    lhpItems.forEach((item) => item.lines.forEach(addLine))
    mappings.forEach((mapping) => addLine(mapping.lineCode))

    return Array.from(lines).sort((left, right) =>
      left.localeCompare(right, undefined, { numeric: true }),
    )
  }, [lhpItems, mappings, rpAwalItems, rpUpdateItems])

  const [selectedLine, setSelectedLine] = useState(lineOptions[0] ?? "")

  const effectiveSelectedLine =
    selectedLine && lineOptions.includes(selectedLine) ? selectedLine : (lineOptions[0] ?? "")

  const matchedRpUpdateKeys = useMemo(
    () =>
      new Set(
        mappings
          .filter((mapping) => mapping.rpItemNo && mapping.lhpItemNo)
          .map((mapping) => makeLineItemKey(mapping.lineCode, mapping.rpItemNo)),
      ),
    [mappings],
  )
  const registeredRpUpdateKeys = useMemo(
    () =>
      new Set(
        mappings
          .filter((mapping) => mapping.rpItemNo && !mapping.lhpItemNo)
          .map((mapping) => makeLineItemKey(mapping.lineCode, mapping.rpItemNo)),
      ),
    [mappings],
  )
  const matchedRpAwalKeys = useMemo(
    () =>
      new Set(
        mappings
          .filter((mapping) => mapping.rpAwalItemNo && mapping.lhpItemNo)
          .map((mapping) => makeLineItemKey(mapping.lineCode, mapping.rpAwalItemNo)),
      ),
    [mappings],
  )
  const registeredRpAwalKeys = useMemo(
    () =>
      new Set(
        mappings
          .filter((mapping) => mapping.rpAwalItemNo && !mapping.lhpItemNo)
          .map((mapping) => makeLineItemKey(mapping.lineCode, mapping.rpAwalItemNo)),
      ),
    [mappings],
  )
  const matchedLhpKeys = useMemo(
    () =>
      new Set(
        mappings
          .filter((mapping) => (mapping.rpItemNo || mapping.rpAwalItemNo) && mapping.lhpItemNo)
          .map((mapping) => makeLineItemKey(mapping.lineCode, mapping.lhpItemNo)),
      ),
    [mappings],
  )
  const registeredLhpKeys = useMemo(
    () =>
      new Set(
        mappings
          .filter((mapping) => !mapping.rpItemNo && !mapping.rpAwalItemNo && mapping.lhpItemNo)
          .map((mapping) => makeLineItemKey(mapping.lineCode, mapping.lhpItemNo)),
      ),
    [mappings],
  )

  const allEntities = useMemo(() => {
    const entities = new Map<string, ItemEntity>()

    const upsert = (source: ItemSource, lineCode: string, itemNo: string, itemName: string) => {
      const normalizedLine = normalizeLineCode(lineCode)
      const trimmedNo = itemNo.trim()
      if (!normalizedLine || !trimmedNo) return
      const key = makeLineItemKey(normalizedLine, trimmedNo)
      const status: ItemStatus =
        source === "rpAwal"
          ? matchedRpAwalKeys.has(key)
            ? "matched"
            : registeredRpAwalKeys.has(key)
              ? "registered"
              : "unmatched"
          : source === "rpUpdate"
            ? matchedRpUpdateKeys.has(key)
              ? "matched"
              : registeredRpUpdateKeys.has(key)
                ? "registered"
                : "unmatched"
            : matchedLhpKeys.has(key)
              ? "matched"
              : registeredLhpKeys.has(key)
                ? "registered"
                : "unmatched"

      const id = entityId(source, normalizedLine, trimmedNo)
      const existing = entities.get(id)
      if (existing) {
        if (!existing.itemName && itemName) {
          entities.set(id, { ...existing, itemName })
        }
        return
      }

      entities.set(id, {
        id,
        source,
        itemNo: trimmedNo,
        itemName: itemName.trim(),
        lineCode: normalizedLine,
        status,
      })
    }

    rpAwalItems.forEach((item) => {
      if (!itemHasLine(item, effectiveSelectedLine)) return
      upsert("rpAwal", effectiveSelectedLine, item.itemNo, item.item)
    })
    rpUpdateItems.forEach((item) => {
      if (!itemHasLine(item, effectiveSelectedLine)) return
      upsert("rpUpdate", effectiveSelectedLine, item.itemNo, item.item)
    })
    lhpItems.forEach((item) => {
      if (!itemHasLine(item, effectiveSelectedLine)) return
      upsert("lhp", effectiveSelectedLine, item.itemNo, item.item)
    })

    mappings
      .filter((mapping) => normalizeLineCode(mapping.lineCode) === effectiveSelectedLine)
      .forEach((mapping) => {
        if (mapping.rpAwalItemNo) {
          upsert("rpAwal", effectiveSelectedLine, mapping.rpAwalItemNo, mapping.rpAwalItemName)
        }
        if (mapping.rpItemNo) {
          upsert("rpUpdate", effectiveSelectedLine, mapping.rpItemNo, mapping.rpItemName)
        }
        if (mapping.lhpItemNo) {
          upsert("lhp", effectiveSelectedLine, mapping.lhpItemNo, mapping.lhpItemName)
        }
      })

    return Array.from(entities.values())
  }, [
    effectiveSelectedLine,
    lhpItems,
    mappings,
    matchedLhpKeys,
    matchedRpAwalKeys,
    matchedRpUpdateKeys,
    registeredLhpKeys,
    registeredRpAwalKeys,
    registeredRpUpdateKeys,
    rpAwalItems,
    rpUpdateItems,
  ])

  const visibleEntities = useMemo(
    () =>
      allEntities
        .filter((entity) => filterBySource(entity.source, showAwal, showUpdate, showLhp))
        .filter((entity) => (matchedOnly ? entity.status === "matched" : true))
        .sort(sortEntities),
    [allEntities, matchedOnly, showAwal, showLhp, showUpdate],
  )

  const visibleEntityMap = useMemo(
    () => new Map(visibleEntities.map((entity) => [entity.id, entity])),
    [visibleEntities],
  )

  const visibleEntityIds = useMemo(
    () => new Set(visibleEntities.map((entity) => entity.id)),
    [visibleEntities],
  )

  const lineMappings = useMemo(
    () =>
      mappings
        .filter((mapping) => normalizeLineCode(mapping.lineCode) === effectiveSelectedLine)
        .sort(sortMappingsForRows),
    [effectiveSelectedLine, mappings],
  )

  const edges = useMemo(() => {
    const nextEdges: Edge[] = []
    lineMappings.forEach((mapping) => {
        const rpAwalId = mapping.rpAwalItemNo
          ? entityId("rpAwal", effectiveSelectedLine, mapping.rpAwalItemNo)
          : null
        const rpUpdateId = mapping.rpItemNo
          ? entityId("rpUpdate", effectiveSelectedLine, mapping.rpItemNo)
          : null
        const lhpId = mapping.lhpItemNo
          ? entityId("lhp", effectiveSelectedLine, mapping.lhpItemNo)
          : null

        if (rpAwalId && rpUpdateId && visibleEntityIds.has(rpAwalId) && visibleEntityIds.has(rpUpdateId)) {
          nextEdges.push({
            id: `awal-update:${mapping.id}:${rpAwalId}->${rpUpdateId}`,
            source: rpAwalId,
            target: rpUpdateId,
            type: "step",
            markerEnd: { type: MarkerType.ArrowClosed },
            style: {
              stroke: "#64748b",
              strokeWidth: 1.2,
              strokeDasharray: "5 4",
            },
          })
        }

        if (mapping.rpAwalItemNo && mapping.lhpItemNo) {
          const source = rpAwalId
          const target = lhpId
          if (!source || !target) return
          if (visibleEntityIds.has(source) && visibleEntityIds.has(target)) {
            nextEdges.push({
              id: `awal-lhp:${mapping.id}:${source}->${target}`,
              source,
              target,
              type: "step",
              markerEnd: { type: MarkerType.ArrowClosed },
              style: { stroke: "#0ea5e9", strokeWidth: 1.4 },
            })
          }
        }

        if (mapping.rpItemNo && mapping.lhpItemNo) {
          const source = rpUpdateId
          const target = lhpId
          if (!source || !target) return
          if (visibleEntityIds.has(source) && visibleEntityIds.has(target)) {
            nextEdges.push({
              id: `update-lhp:${mapping.id}:${source}->${target}`,
              source,
              target,
              type: "step",
              markerEnd: { type: MarkerType.ArrowClosed },
              style: { stroke: "#8b5cf6", strokeWidth: 1.4 },
            })
          }
        }
      })
    return nextEdges
  }, [effectiveSelectedLine, lineMappings, visibleEntityIds])

  const mappingGroups = useMemo(() => {
    const groups: Array<{ mappingId: string; memberIds: string[] }> = []

    lineMappings.forEach((mapping) => {
        const memberIds: string[] = []
        if (mapping.rpAwalItemNo) {
          memberIds.push(entityId("rpAwal", effectiveSelectedLine, mapping.rpAwalItemNo))
        }
        if (mapping.rpItemNo) {
          memberIds.push(entityId("rpUpdate", effectiveSelectedLine, mapping.rpItemNo))
        }
        if (mapping.lhpItemNo) {
          memberIds.push(entityId("lhp", effectiveSelectedLine, mapping.lhpItemNo))
        }

        const visibleMembers = Array.from(new Set(memberIds)).filter((memberId) =>
          visibleEntityIds.has(memberId),
        )
        if (visibleMembers.length >= 2) {
          groups.push({ mappingId: mapping.id, memberIds: visibleMembers })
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
    if (!selectedNodeId) return new Set<string>()

    const next = new Set<string>()
    mappingGroups.forEach((group) => {
      if (group.memberIds.includes(selectedNodeId)) {
        group.memberIds.forEach((memberId) => {
          next.add(memberId)
        })
      }
    })

    if (visibleEntityIds.has(selectedNodeId)) {
      next.add(selectedNodeId)
    }

    return next
  }, [mappingGroups, selectedNodeId, visibleEntityIds])

  const nodes = useMemo(() => {
    const grouped = {
      rpAwal: visibleEntities.filter((entity) => entity.source === "rpAwal").sort(sortEntities),
      rpUpdate: visibleEntities.filter((entity) => entity.source === "rpUpdate").sort(sortEntities),
      lhp: visibleEntities.filter((entity) => entity.source === "lhp").sort(sortEntities),
    }

    const xGap = isMobile ? 208 : 276
    const yGap = isMobile ? 80 : 92
    const yTop = 16
    const unmatchedStartRow = rowLayout.mappingRowCount + (rowLayout.mappingRowCount > 0 ? 1 : 0)

    const unmatchedCounter: Record<ItemSource, number> = {
      rpAwal: 0,
      rpUpdate: 0,
      lhp: 0,
    }

    return SOURCE_ORDER.flatMap((source, colIndex) =>
      grouped[source].map((entity) => {
        const hasSelection = Boolean(selectedNodeId)
        const muted = hasSelection ? !connectedIds.has(entity.id) : false
        const mappedRowIndex = rowLayout.rowIndexByEntityId.get(entity.id)
        const rowIndex =
          mappedRowIndex ?? unmatchedStartRow + unmatchedCounter[source]++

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
            selected: entity.id === selectedNodeId,
            muted,
          },
        } satisfies Node<ItemGraphNodeData>
      }),
    )
  }, [connectedIds, isMobile, rowLayout, selectedNodeId, visibleEntities])

  const emphasizedEdges = useMemo(() => {
    if (!selectedNodeId) return edges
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
  }, [connectedIds, edges, selectedNodeId])

  const selectedEntity = selectedNodeId ? visibleEntityMap.get(selectedNodeId) ?? null : null
  const selectedConnections = useMemo(() => {
    if (!selectedNodeId) return []
    return Array.from(connectedIds)
      .filter((id) => id !== selectedNodeId)
      .map((id) => visibleEntityMap.get(id))
      .filter((entity): entity is ItemEntity => Boolean(entity))
      .sort(sortEntities)
  }, [connectedIds, selectedNodeId, visibleEntityMap])

  const fitToNode = (nodeId: string) => {
    const node = nodes.find((item) => item.id === nodeId)
    if (!node || !flowInstance) return
    flowInstance.setCenter(node.position.x + 95, node.position.y + 28, {
      zoom: isMobile ? 1.05 : 1.2,
      duration: 280,
    })
  }

  const onNodeSelect = (_: unknown, node: Node<ItemGraphNodeData>) => {
    setSelectedNodeId(node.id)
  }

  const openDetailOnMobile = isMobile && Boolean(selectedEntity)

  if (lineOptions.length === 0) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16 sm:py-20">
          <div className="flex max-w-sm flex-col items-center gap-3 text-center">
            <ChartScatter className="h-10 w-10 text-muted-foreground/50" />
            <p className="text-sm font-medium text-muted-foreground">Belum ada data item untuk divisualisasikan</p>
            <p className="text-xs text-muted-foreground/75">
              Lakukan sync item terlebih dulu, lalu buat mapping agar relasi antar item bisa terlihat.
            </p>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-3">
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

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="flex items-center justify-between rounded-md border px-2 py-1.5 sm:justify-start sm:gap-2">
              <Label className="text-xs">Awal</Label>
              <Switch checked={showAwal} onCheckedChange={setShowAwal} size="sm" />
            </div>
            <div className="flex items-center justify-between rounded-md border px-2 py-1.5 sm:justify-start sm:gap-2">
              <Label className="text-xs">Update</Label>
              <Switch checked={showUpdate} onCheckedChange={setShowUpdate} size="sm" />
            </div>
            <div className="flex items-center justify-between rounded-md border px-2 py-1.5 sm:justify-start sm:gap-2">
              <Label className="text-xs">LHP</Label>
              <Switch checked={showLhp} onCheckedChange={setShowLhp} size="sm" />
            </div>
            <div className="flex items-center justify-between rounded-md border px-2 py-1.5 sm:justify-start sm:gap-2">
              <Label className="text-xs">Matched</Label>
              <Switch checked={matchedOnly} onCheckedChange={setMatchedOnly} size="sm" />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 text-xs"
            onClick={() => setIsSearchOpen(true)}
          >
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
          <ReactFlowProvider
            key={`${effectiveSelectedLine}-${String(showAwal)}-${String(showUpdate)}-${String(showLhp)}-${String(matchedOnly)}`}
          >
            <ReactFlow<Node<ItemGraphNodeData>, Edge>
              nodes={nodes}
              edges={emphasizedEdges}
              nodeTypes={nodeTypes}
              fitView
              minZoom={0.45}
              maxZoom={1.6}
              nodesDraggable={false}
              nodesConnectable={false}
              elementsSelectable
              onNodeClick={onNodeSelect}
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
