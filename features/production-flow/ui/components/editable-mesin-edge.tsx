"use client"

import { useCallback, useRef, type PointerEvent as ReactPointerEvent } from "react"
import {
  BaseEdge,
  EdgeLabelRenderer,
  useReactFlow,
  type Edge,
  type EdgeProps,
} from "@xyflow/react"
import { X } from "lucide-react"

import { type MesinGraphWaypoint } from "@/features/production-flow/data/mesin-graph-firestore"
import { cn } from "@/lib/utils"

export interface EditableMesinEdgeData extends Record<string, unknown> {
  waypoints?: MesinGraphWaypoint[]
  snapWaypointGridSize?: number
  onWaypointsChange?: (edgeId: string, nextWaypoints: MesinGraphWaypoint[]) => void
  onWaypointsCommit?: (edgeId: string, nextWaypoints: MesinGraphWaypoint[]) => void
}

const WAYPOINT_SNAP_GRID = 16

function snapToGrid(point: MesinGraphWaypoint, grid = WAYPOINT_SNAP_GRID): MesinGraphWaypoint {
  return {
    x: Math.round(point.x / grid) * grid,
    y: Math.round(point.y / grid) * grid,
  }
}

function buildPolylinePath(points: MesinGraphWaypoint[]): string {
  if (points.length === 0) return ""
  const [start, ...rest] = points
  const commands = [`M ${start.x} ${start.y}`]
  for (const p of rest) commands.push(`L ${p.x} ${p.y}`)
  return commands.join(" ")
}

function distancePointToSegment(
  point: MesinGraphWaypoint,
  a: MesinGraphWaypoint,
  b: MesinGraphWaypoint,
): number {
  const abx = b.x - a.x
  const aby = b.y - a.y
  const apx = point.x - a.x
  const apy = point.y - a.y
  const abSquared = abx * abx + aby * aby

  if (abSquared === 0) return Math.hypot(point.x - a.x, point.y - a.y)

  const t = Math.max(0, Math.min(1, (apx * abx + apy * aby) / abSquared))
  const closestX = a.x + abx * t
  const closestY = a.y + aby * t
  return Math.hypot(point.x - closestX, point.y - closestY)
}

function insertWaypointAtNearestSegment(
  source: MesinGraphWaypoint,
  target: MesinGraphWaypoint,
  existing: MesinGraphWaypoint[],
  point: MesinGraphWaypoint,
): MesinGraphWaypoint[] {
  const fullPoints = [source, ...existing, target]
  let nearestSegmentIndex = 0
  let minDistance = Number.POSITIVE_INFINITY

  for (let i = 0; i < fullPoints.length - 1; i += 1) {
    const distance = distancePointToSegment(point, fullPoints[i], fullPoints[i + 1])
    if (distance < minDistance) {
      minDistance = distance
      nearestSegmentIndex = i
    }
  }

  const next = [...existing]
  next.splice(nearestSegmentIndex, 0, point)
  return next
}

export function EditableMesinEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  markerEnd,
  style,
  selected,
  data,
}: EdgeProps<Edge<EditableMesinEdgeData>>) {
  const { screenToFlowPosition, setEdges } = useReactFlow()
  const draggingIndexRef = useRef<number | null>(null)
  const dragWaypointsRef = useRef<MesinGraphWaypoint[] | null>(null)

  const waypoints = data?.waypoints ?? []

  const pathPoints: MesinGraphWaypoint[] = [
    { x: sourceX, y: sourceY },
    ...waypoints,
    { x: targetX, y: targetY },
  ]
  const edgePath = buildPolylinePath(pathPoints)

  const onWaypointPointerDown = useCallback(
    (waypointIndex: number, event: ReactPointerEvent<HTMLButtonElement>) => {
      if (!data?.onWaypointsChange) return

      event.preventDefault()
      event.stopPropagation()
      draggingIndexRef.current = waypointIndex

      const handleMove = (moveEvent: PointerEvent) => {
        const draggingIndex = draggingIndexRef.current
        if (draggingIndex === null) return
        const gridSize = data.snapWaypointGridSize ?? WAYPOINT_SNAP_GRID
        const flowPos = screenToFlowPosition({
          x: moveEvent.clientX,
          y: moveEvent.clientY,
        })
        const snappedPoint = snapToGrid({ x: flowPos.x, y: flowPos.y }, gridSize)
        const next = [...waypoints]
        next[draggingIndex] = snappedPoint
        dragWaypointsRef.current = next
        data.onWaypointsChange?.(id, next)
      }

      const handleUp = () => {
        if (dragWaypointsRef.current) {
          data.onWaypointsCommit?.(id, dragWaypointsRef.current)
        }
        draggingIndexRef.current = null
        dragWaypointsRef.current = null
        window.removeEventListener("pointermove", handleMove)
        window.removeEventListener("pointerup", handleUp)
      }

      window.addEventListener("pointermove", handleMove)
      window.addEventListener("pointerup", handleUp)
    },
    [data, id, screenToFlowPosition, waypoints],
  )

  const onEdgeDoubleClick = useCallback(
    (event: React.MouseEvent<SVGPathElement>) => {
      if (!data?.onWaypointsChange) return
      event.preventDefault()
      event.stopPropagation()

      const point = screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      })
      const gridSize = data.snapWaypointGridSize ?? WAYPOINT_SNAP_GRID
      const snappedPoint = snapToGrid({ x: point.x, y: point.y }, gridSize)

      const nextWaypoints = insertWaypointAtNearestSegment(
        { x: sourceX, y: sourceY },
        { x: targetX, y: targetY },
        waypoints,
        snappedPoint,
      )

      data.onWaypointsChange(id, nextWaypoints)
      data.onWaypointsCommit?.(id, nextWaypoints)
      setEdges((edges) =>
        edges.map((edge) => ({
          ...edge,
          selected: edge.id === id,
        })),
      )
    },
    [
      data,
      id,
      screenToFlowPosition,
      setEdges,
      sourceX,
      sourceY,
      targetX,
      targetY,
      waypoints,
    ],
  )

  return (
    <>
      <BaseEdge id={id} path={edgePath} markerEnd={markerEnd} style={style} />

      <path
        d={edgePath}
        fill="none"
        stroke="transparent"
        strokeWidth={20}
        className="nodrag nopan"
        onDoubleClick={onEdgeDoubleClick}
      />

      {selected && waypoints.length > 0 && (
        <EdgeLabelRenderer>
          {waypoints.map((point, index) => (
            <div
              key={`${id}-wp-${index}`}
              className="absolute nodrag nopan"
              style={{
                transform: `translate(-50%, -50%) translate(${point.x}px, ${point.y}px)`,
                pointerEvents: "all",
                zIndex: 1000,
              }}
            >
              <button
                type="button"
                className={cn(
                  "flex h-4 w-4 items-center justify-center rounded-full border-2",
                  "bg-primary border-background shadow-sm",
                  "hover:scale-110 transition-transform",
                  "cursor-grab active:cursor-grabbing",
                )}
                onPointerDown={(event) => onWaypointPointerDown(index, event)}
                onDoubleClick={(event) => {
                  event.preventDefault()
                  event.stopPropagation()
                  const next = waypoints.filter((_, wpIndex) => wpIndex !== index)
                  data?.onWaypointsChange?.(id, next)
                  data?.onWaypointsCommit?.(id, next)
                }}
                aria-label={`Waypoint ${index + 1}`}
                title="Drag untuk geser, double click untuk hapus"
              />
              <button
                type="button"
                className="absolute -right-2 -top-2 flex h-4 w-4 items-center justify-center rounded-full border bg-background text-muted-foreground shadow-sm hover:text-foreground"
                onClick={(event) => {
                  event.preventDefault()
                  event.stopPropagation()
                  const next = waypoints.filter((_, wpIndex) => wpIndex !== index)
                  data?.onWaypointsChange?.(id, next)
                  data?.onWaypointsCommit?.(id, next)
                }}
                aria-label="Hapus waypoint"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </div>
          ))}
        </EdgeLabelRenderer>
      )}
    </>
  )
}
