"use client"

import { memo, useCallback, useEffect, useState } from "react"
import {
  Handle,
  Position,
  MarkerType,
  type Node,
  type Edge,
  type NodeProps,
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"

import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { MasterMesin } from "@/features/production-flow/data/master/master-mesin-firestore"
import type {
  MesinGraphEdge,
  MesinGraphGridSettings,
} from "@/features/production-flow/data/master/mesin-graph-firestore"
import {
  EditableMesinEdge,
  type EditableMesinEdgeData,
} from "@/features/production-flow/ui/components/mesin-flow/editable-mesin-edge"
import { cn } from "@/lib/utils"

// ── Types ──────────────────────────────────────────────────────────────────────

export interface MesinFlowVisualizationProps {
  projectId: string
  groupedMesins: Map<number, MasterMesin[]>
  lineMap: Map<number, string>
  allActiveLines: { lineNumber: number; lineName: string }[]
  onEdit: (mesin: MasterMesin) => void
  onAddToLine: (lineNumber: number) => void
}

export interface MesinNodeData extends Record<string, unknown> {
  mesinCode: string
  mesinName: string
  mesinType: string
  isActive: boolean
  color: string
  onEdit: () => void
}

export const GRID_OPTIONS = Array.from({ length: 63 }, (_, index) => index + 2)
export const GRID_PRESETS = [2, 4, 8, 12, 16, 24, 32, 48, 64] as const
export const MIN_GRID = 2
export const MAX_GRID = 64

export const DEFAULT_GRID_SETTINGS: MesinGraphGridSettings = {
  visualGridGap: 16,
  snapNodeGridSize: 16,
  snapWaypointGridSize: 16,
}

// ── Helpers ────────────────────────────────────────────────────────────────────

export function formatLineNumber(n: number): string {
  return String(n).padStart(2, "0")
}

export function areGridSettingsEqual(a: MesinGraphGridSettings, b: MesinGraphGridSettings) {
  return (
    a.visualGridGap === b.visualGridGap &&
    a.snapNodeGridSize === b.snapNodeGridSize &&
    a.snapWaypointGridSize === b.snapWaypointGridSize
  )
}

export const DEFAULT_EDGE_OPTIONS = {
  type: "editable" as const,
  markerEnd: { type: MarkerType.ArrowClosed },
  style: { strokeWidth: 1.5 },
}

export const CLOUD_SYNC_PENDING_TOAST_ID = "mesin-flow-cloud-sync-pending"

export const PASTE_POSITION_OFFSET = 32

export interface CopiedMesinNode {
  mesinCode: string
  mesinName: string
  mesinType: string
  isActive: boolean
  color: string
  position: { x: number; y: number }
}

export function makeCopiedMesinCode(baseCode: string, attempt: number): string {
  const normalized = baseCode.trim().replace(/\s+/g, "") || "MESIN"
  return attempt <= 1 ? `${normalized}-COPY` : `${normalized}-COPY-${attempt}`
}

// ── Custom Mesin Node ──────────────────────────────────────────────────────────
// MUST be defined outside component for stable reference

const MesinNode = memo(function MesinNode({ data }: NodeProps<Node<MesinNodeData>>) {
  const hasCustomColor = !!data.color

  return (
    <div
      className={cn(
        "w-[110px] sm:w-[130px] rounded-lg border-2 p-2 sm:p-2.5 shadow-sm",
        "cursor-pointer transition-shadow hover:shadow-md",
        !hasCustomColor && (
          data.isActive
            ? "border-emerald-200 bg-emerald-50/50 dark:border-emerald-800 dark:bg-emerald-950/20"
            : "border-gray-200 bg-gray-100/50 dark:border-gray-700 dark:bg-gray-900/40"
        ),
      )}
      style={hasCustomColor ? { borderColor: data.color, backgroundColor: `${data.color}15` } : undefined}
      onDoubleClick={data.onEdit}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-3 !w-1.5 !rounded-sm !border-none !bg-muted-foreground/30 hover:!bg-primary/60"
      />

      {/* Header: code + status dot */}
      <div className="flex items-center justify-between gap-1 mb-0.5">
        <p className="truncate font-mono text-xs font-bold leading-tight">
          {data.mesinCode}
        </p>
        <span
          className={cn(
            "h-2 w-2 shrink-0 rounded-full",
            data.isActive ? "bg-emerald-500" : "bg-gray-300 dark:bg-gray-600",
          )}
        />
      </div>

      {/* Name */}
      <p className="truncate text-[11px] leading-tight text-muted-foreground">
        {data.mesinName}
      </p>

      {/* Type badge */}
      {data.mesinType && (
        <div className="mt-1.5">
          <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-normal">
            {data.mesinType}
          </Badge>
        </div>
      )}

      <Handle
        type="source"
        position={Position.Right}
        className="!h-3 !w-1.5 !rounded-sm !border-none !bg-muted-foreground/30 hover:!bg-primary/60"
      />
    </div>
  )
})

export const nodeTypes = { mesin: MesinNode }
export const edgeTypes = { editable: EditableMesinEdge }

export type FlowEdge = Edge<EditableMesinEdgeData>

export interface FlowSnapshot {
  nodes: Node<MesinNodeData>[]
  edges: FlowEdge[]
}

export function toGraphEdges(edges: FlowEdge[]): MesinGraphEdge[] {
  return edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    waypoints: edge.data?.waypoints ?? [],
  }))
}

export function snapshotSignature(snapshot: FlowSnapshot): string {
  const nodeSig = snapshot.nodes
    .map((node) => `${node.id}:${node.position.x},${node.position.y}`)
    .sort()
    .join("|")

  const edgeSig = snapshot.edges
    .map((edge) => {
      const waypoints = (edge.data?.waypoints ?? [])
        .map((point) => `${point.x},${point.y}`)
        .join(";")
      return `${edge.id}:${edge.source}->${edge.target}:${waypoints}`
    })
    .sort()
    .join("|")

  return `${nodeSig}__${edgeSig}`
}

export function isEditableTarget(element: EventTarget | null): boolean {
  if (!(element instanceof HTMLElement)) return false
  const tag = element.tagName.toLowerCase()
  return tag === "input" || tag === "textarea" || element.isContentEditable
}

// ── Grid Setting Control ───────────────────────────────────────────────────────

interface GridControlProps {
  label: string
  value: number
  onValueChange: (next: number) => void
}

export function GridSettingControl({ label, value, onValueChange }: GridControlProps) {
  const [manualValue, setManualValue] = useState(String(value))

  useEffect(() => {
    setManualValue(String(value))
  }, [value])

  const applyManualValue = useCallback(() => {
    const parsed = Number(manualValue)
    if (Number.isNaN(parsed)) {
      setManualValue(String(value))
      return
    }
    const clamped = Math.max(MIN_GRID, Math.min(MAX_GRID, Math.round(parsed)))
    onValueChange(clamped)
    setManualValue(String(clamped))
  }, [manualValue, onValueChange, value])

  return (
    <div className="rounded-md border p-2">
      <Label className="mb-1.5 block text-xs text-muted-foreground">{label}</Label>
      <div className="grid grid-cols-2 gap-2">
        <Select value={String(value)} onValueChange={(v) => onValueChange(Number(v))}>
          <SelectTrigger className="h-8 text-xs">
            <SelectValue placeholder="Preset" />
          </SelectTrigger>
          <SelectContent>
            {GRID_PRESETS.map((size) => (
              <SelectItem key={`${label}-${size}`} value={String(size)}>
                {size}
              </SelectItem>
            ))}
            {GRID_OPTIONS.filter((size) => !GRID_PRESETS.includes(size as (typeof GRID_PRESETS)[number])).map((size) => (
              <SelectItem key={`${label}-extra-${size}`} value={String(size)}>
                {size}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Input
          type="number"
          inputMode="numeric"
          min={MIN_GRID}
          max={MAX_GRID}
          value={manualValue}
          onChange={(event) => setManualValue(event.target.value)}
          onBlur={applyManualValue}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault()
              applyManualValue()
            }
          }}
          className="h-8 text-xs"
        />
      </div>
    </div>
  )
}
