"use client"

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  ReactFlow,
  ReactFlowProvider,
  Controls,
  Background,
  Handle,
  Position,
  MarkerType,
  addEdge,
  useNodesState,
  useEdgesState,
  type Node,
  type Edge,
  type OnConnect,
  type OnNodesChange,
  type OnEdgesChange,
  type NodeProps,
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"
import { Plus } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { type MasterMesin } from "@/features/production-flow/data/master-mesin-firestore"
import { type MesinGraphNode, type MesinGraphEdge } from "@/features/production-flow/data/mesin-graph-firestore"
import { useMesinGraph } from "@/features/production-flow/hooks/use-mesin-graph"
import { cn } from "@/lib/utils"

// ── Types ──────────────────────────────────────────────────────────────────────

interface MesinFlowVisualizationProps {
  projectId: string
  groupedMesins: Map<number, MasterMesin[]>
  lineMap: Map<number, string>
  allActiveLines: { lineNumber: number; lineName: string }[]
  onEdit: (mesin: MasterMesin) => void
  onAddToLine: (lineNumber: number) => void
}

interface MesinNodeData extends Record<string, unknown> {
  mesinCode: string
  mesinName: string
  mesinType: string
  isActive: boolean
  color: string
  onEdit: () => void
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function formatLineNumber(n: number): string {
  return String(n).padStart(2, "0")
}

const DEFAULT_EDGE_OPTIONS = {
  type: "smoothstep" as const,
  markerEnd: { type: MarkerType.ArrowClosed },
  style: { strokeWidth: 1.5 },
}

// ── Custom Mesin Node ──────────────────────────────────────────────────────────
// MUST be defined outside component for stable reference

const MesinNode = memo(function MesinNode({ data }: NodeProps<Node<MesinNodeData>>) {
  const hasCustomColor = !!data.color

  return (
    <div
      className={cn(
        "w-[110px] sm:w-[130px] rounded-lg border-2 bg-white p-2 sm:p-2.5 shadow-sm",
        "cursor-pointer transition-shadow hover:shadow-md",
        !hasCustomColor && (
          data.isActive
            ? "border-emerald-200 dark:border-emerald-800 dark:bg-emerald-950/20"
            : "border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-900/40"
        ),
        hasCustomColor && !data.isActive && "bg-gray-50 dark:bg-gray-900/40",
      )}
      style={hasCustomColor ? { borderColor: data.color } : undefined}
      onClick={data.onEdit}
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

const nodeTypes = { mesin: MesinNode }

// ── Main Component ─────────────────────────────────────────────────────────────

export function MesinFlowVisualization({
  projectId,
  groupedMesins,
  lineMap,
  allActiveLines,
  onEdit,
  onAddToLine,
}: MesinFlowVisualizationProps) {
  const sortedLines = useMemo(
    () => [...allActiveLines].sort((a, b) => a.lineNumber - b.lineNumber),
    [allActiveLines],
  )

  return (
    <div className="space-y-3">
      {sortedLines.map((line) => {
        const mesins = groupedMesins.get(line.lineNumber) ?? []
        return (
          <LineFlowCanvas
            key={line.lineNumber}
            projectId={projectId}
            lineNumber={line.lineNumber}
            lineName={line.lineName}
            mesins={mesins}
            onEdit={onEdit}
            onAddToLine={onAddToLine}
          />
        )
      })}
    </div>
  )
}

// ── Lane per LINE ──────────────────────────────────────────────────────────────

interface LineFlowCanvasProps {
  projectId: string
  lineNumber: number
  lineName: string
  mesins: MasterMesin[]
  onEdit: (mesin: MasterMesin) => void
  onAddToLine: (lineNumber: number) => void
}

function LineFlowCanvas(props: LineFlowCanvasProps) {
  return (
    <Card>
      <CardContent className="p-3 sm:p-4">
        {/* Lane header */}
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Badge variant="outline" className="shrink-0 font-mono text-xs px-2 py-0.5">
              LINE {formatLineNumber(props.lineNumber)}
            </Badge>
            <span className="truncate text-sm font-medium text-muted-foreground">
              {props.lineName}
            </span>
            {props.mesins.length > 0 && (
              <span className="hidden shrink-0 text-xs text-muted-foreground/60 sm:inline">
                ({props.mesins.length} mesin)
              </span>
            )}
          </div>
          <Button
            variant="outline"
            size="sm"
            className="shrink-0 h-7 gap-1 px-2 text-xs"
            onClick={() => props.onAddToLine(props.lineNumber)}
          >
            <Plus className="h-3 w-3" />
            <span className="hidden sm:inline">Tambah</span>
          </Button>
        </div>

        {/* Lane body */}
        {props.mesins.length === 0 ? (
          <div className="flex items-center justify-center rounded-lg border border-dashed py-8">
            <p className="text-xs text-muted-foreground">
              Belum ada mesin di LINE ini
            </p>
          </div>
        ) : (
          <ReactFlowProvider>
            <LineFlowInner
              projectId={props.projectId}
              lineNumber={props.lineNumber}
              mesins={props.mesins}
              onEdit={props.onEdit}
            />
          </ReactFlowProvider>
        )}
      </CardContent>
    </Card>
  )
}

// ── Inner component (inside ReactFlowProvider) ─────────────────────────────────

interface LineFlowInnerProps {
  projectId: string
  lineNumber: number
  mesins: MasterMesin[]
  onEdit: (mesin: MasterMesin) => void
}

function LineFlowInner({ projectId, lineNumber, mesins, onEdit }: LineFlowInnerProps) {
  const { graphNodes, graphEdges, loading, saveGraph } = useMesinGraph(projectId, lineNumber)
  const [isInitialized, setIsInitialized] = useState(false)
  const saveRef = useRef(saveGraph)
  saveRef.current = saveGraph

  // ── Build initial nodes by merging MasterMesin data with graph positions ──

  const { initialNodes, initialEdges } = useMemo(() => {
    const posMap = new Map<string, { x: number; y: number }>()
    for (const gn of graphNodes) {
      posMap.set(gn.mesinId, { x: gn.x, y: gn.y })
    }

    // Valid mesin IDs for filtering orphan edges
    const validIds = new Set(mesins.map((m) => m.id))

    const nodes: Node<MesinNodeData>[] = mesins.map((mesin, index) => {
      const saved = posMap.get(mesin.id)
      return {
        id: mesin.id,
        type: "mesin",
        position: saved ?? { x: index * 200, y: 80 },
        data: {
          mesinCode: mesin.mesinCode,
          mesinName: mesin.mesinName,
          mesinType: mesin.mesinType,
          isActive: mesin.isActive,
          color: mesin.color,
          onEdit: () => onEdit(mesin),
        },
      }
    })

    // Filter out orphan edges (referencing deleted mesins)
    const edges: Edge[] = graphEdges
      .filter((e) => validIds.has(e.source) && validIds.has(e.target))
      .map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        ...DEFAULT_EDGE_OPTIONS,
      }))

    return { initialNodes: nodes, initialEdges: edges }
  }, [mesins, graphNodes, graphEdges, onEdit])

  // ── React Flow state ──────────────────────────────────────────────────────

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges)

  // Sync when initialNodes/initialEdges change (new mesin added/removed, or graph loaded)
  useEffect(() => {
    if (loading) return
    setNodes(initialNodes)
    setEdges(initialEdges)
    setIsInitialized(true)
  }, [initialNodes, initialEdges, loading, setNodes, setEdges])

  // ── Save on changes ───────────────────────────────────────────────────────

  const handleNodesChange: OnNodesChange<Node<MesinNodeData>> = useCallback(
    (changes) => {
      onNodesChange(changes)

      // Only save on position changes (drag end)
      const hasPositionChange = changes.some(
        (c) => c.type === "position" && c.dragging === false,
      )
      if (hasPositionChange) {
        // Use setTimeout to read updated nodes state after React batch
        setTimeout(() => {
          setNodes((currentNodes) => {
            const graphNodeList: MesinGraphNode[] = currentNodes.map((n) => ({
              mesinId: n.id,
              x: n.position.x,
              y: n.position.y,
            }))
            setEdges((currentEdges) => {
              const graphEdgeList: MesinGraphEdge[] = currentEdges.map((e) => ({
                id: e.id,
                source: e.source,
                target: e.target,
              }))
              saveRef.current(graphNodeList, graphEdgeList)
              return currentEdges
            })
            return currentNodes
          })
        }, 0)
      }
    },
    [onNodesChange, setNodes, setEdges],
  )

  const handleEdgesChange: OnEdgesChange<Edge> = useCallback(
    (changes) => {
      onEdgesChange(changes)

      // Save on edge removals
      const hasRemoval = changes.some((c) => c.type === "remove")
      if (hasRemoval) {
        setTimeout(() => {
          setNodes((currentNodes) => {
            const graphNodeList: MesinGraphNode[] = currentNodes.map((n) => ({
              mesinId: n.id,
              x: n.position.x,
              y: n.position.y,
            }))
            setEdges((currentEdges) => {
              const graphEdgeList: MesinGraphEdge[] = currentEdges.map((e) => ({
                id: e.id,
                source: e.source,
                target: e.target,
              }))
              saveRef.current(graphNodeList, graphEdgeList)
              return currentEdges
            })
            return currentNodes
          })
        }, 0)
      }
    },
    [onEdgesChange, setNodes, setEdges],
  )

  const handleConnect: OnConnect = useCallback(
    (connection) => {
      setEdges((eds) => {
        const updated = addEdge(
          {
            ...connection,
            ...DEFAULT_EDGE_OPTIONS,
          },
          eds,
        )

        // Save immediately with new edge
        setNodes((currentNodes) => {
          const graphNodeList: MesinGraphNode[] = currentNodes.map((n) => ({
            mesinId: n.id,
            x: n.position.x,
            y: n.position.y,
          }))
          const graphEdgeList: MesinGraphEdge[] = updated.map((e) => ({
            id: e.id,
            source: e.source,
            target: e.target,
          }))
          saveRef.current(graphNodeList, graphEdgeList)
          return currentNodes
        })

        return updated
      })
    },
    [setEdges, setNodes],
  )

  // ── Render ────────────────────────────────────────────────────────────────

  if (loading || !isInitialized) {
    return (
      <div className="flex items-center justify-center rounded-lg border border-dashed h-[200px] sm:h-[250px]">
        <p className="text-xs text-muted-foreground animate-pulse">Memuat layout...</p>
      </div>
    )
  }

  return (
    <div className="h-[200px] sm:h-[220px] lg:h-[250px] rounded-lg border overflow-hidden">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={handleNodesChange}
        onEdgesChange={handleEdgesChange}
        onConnect={handleConnect}
        nodeTypes={nodeTypes}
        defaultEdgeOptions={DEFAULT_EDGE_OPTIONS}
        fitView
        fitViewOptions={{ padding: 0.3 }}
        deleteKeyCode={["Backspace", "Delete"]}
        proOptions={{ hideAttribution: true }}
        minZoom={0.3}
        maxZoom={1.5}
        className="bg-muted/20"
      >
        <Controls
          showInteractive={false}
          className="!shadow-sm !border !rounded-lg"
        />
        <Background gap={16} size={1} />
      </ReactFlow>
    </div>
  )
}
