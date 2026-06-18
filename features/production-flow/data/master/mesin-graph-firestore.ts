import {
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Unsubscribe,
} from 'firebase/firestore'
import { db } from '@/lib/firebase/config'
import { parseFirestoreDate } from '@/features/production-flow/data/shared/firestore-date-utils'

// ── Types ──────────────────────────────────────────────────────────────────────

export interface MesinGraphNode {
  mesinId: string
  x: number
  y: number
}

export interface MesinGraphEdge {
  id: string
  source: string
  target: string
  waypoints?: MesinGraphWaypoint[]
}

export interface MesinGraphWaypoint {
  x: number
  y: number
}

export interface MesinGraph {
  lineNumber: number
  nodes: MesinGraphNode[]
  edges: MesinGraphEdge[]
  gridSettings: MesinGraphGridSettings
  updatedAt: Date | null
}

export interface MesinGraphGridSettings {
  visualGridGap: number
  snapNodeGridSize: number
  snapWaypointGridSize: number
}

// ── Helpers ────────────────────────────────────────────────────────────────────

const COLLECTION_NAME = 'productionFlowMesinGraphs'

function docRef(projectId: string, lineNumber: number) {
  return doc(db, 'projects', projectId, COLLECTION_NAME, String(lineNumber))
}

function parseGraph(lineNumber: number, data: Record<string, unknown>): MesinGraph {
  const rawNodes = Array.isArray(data.nodes) ? data.nodes : []
  const rawEdges = Array.isArray(data.edges) ? data.edges : []
  const rawGridSettings =
    data.gridSettings && typeof data.gridSettings === 'object'
      ? (data.gridSettings as Record<string, unknown>)
      : {}

  return {
    lineNumber,
    nodes: rawNodes.map((n: Record<string, unknown>) => ({
      mesinId: String(n.mesinId ?? ''),
      x: typeof n.x === 'number' ? n.x : 0,
      y: typeof n.y === 'number' ? n.y : 0,
    })),
    edges: rawEdges.map((e: Record<string, unknown>) => ({
      id: String(e.id ?? ''),
      source: String(e.source ?? ''),
      target: String(e.target ?? ''),
      waypoints: Array.isArray(e.waypoints)
        ? (e.waypoints as Record<string, unknown>[]).map((w) => ({
            x: typeof w.x === 'number' ? w.x : 0,
            y: typeof w.y === 'number' ? w.y : 0,
          }))
        : [],
    })),
    gridSettings: {
      visualGridGap:
        typeof rawGridSettings.visualGridGap === 'number'
          ? rawGridSettings.visualGridGap
          : 16,
      snapNodeGridSize:
        typeof rawGridSettings.snapNodeGridSize === 'number'
          ? rawGridSettings.snapNodeGridSize
          : 16,
      snapWaypointGridSize:
        typeof rawGridSettings.snapWaypointGridSize === 'number'
          ? rawGridSettings.snapWaypointGridSize
          : 16,
    },
    updatedAt: parseFirestoreDate(data.updatedAt),
  }
}

// ── CRUD ───────────────────────────────────────────────────────────────────────

/** Save the entire graph layout for a LINE (atomic single-doc write) */
export async function saveMesinGraph(
  projectId: string,
  lineNumber: number,
  nodes: MesinGraphNode[],
  edges: MesinGraphEdge[],
  gridSettings?: MesinGraphGridSettings,
): Promise<{ error: string | null }> {
  try {
    await setDoc(docRef(projectId, lineNumber), {
      lineNumber,
      nodes: nodes.map((n) => ({ mesinId: n.mesinId, x: n.x, y: n.y })),
      edges: edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        waypoints: (e.waypoints ?? []).map((w) => ({ x: w.x, y: w.y })),
      })),
      gridSettings: {
        visualGridGap: gridSettings?.visualGridGap ?? 16,
        snapNodeGridSize: gridSettings?.snapNodeGridSize ?? 16,
        snapWaypointGridSize: gridSettings?.snapWaypointGridSize ?? 16,
      },
      updatedAt: serverTimestamp(),
    }, { merge: true })
    return { error: null }
  } catch (error) {
    console.error('saveMesinGraph error:', error)
    return { error: 'Gagal menyimpan layout mesin.' }
  }
}

/** Subscribe to real-time graph updates for a specific LINE */
export function subscribeMesinGraph(
  projectId: string,
  lineNumber: number,
  callback: (graph: MesinGraph | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(docRef(projectId, lineNumber), {
    next: (snap) => {
      if (!snap.exists()) {
        callback(null)
        return
      }
      callback(parseGraph(lineNumber, snap.data() as Record<string, unknown>))
    },
    error: (error) => {
      console.error('subscribeMesinGraph error:', error)
      onError?.(error)
    },
  })
}

/** One-shot read of graph layout */
export async function getMesinGraph(
  projectId: string,
  lineNumber: number,
): Promise<MesinGraph | null> {
  const snap = await getDoc(docRef(projectId, lineNumber))
  if (!snap.exists()) return null
  return parseGraph(lineNumber, snap.data() as Record<string, unknown>)
}

/** Delete graph layout for a LINE */
export async function deleteMesinGraph(
  projectId: string,
  lineNumber: number,
): Promise<{ error: string | null }> {
  try {
    await deleteDoc(docRef(projectId, lineNumber))
    return { error: null }
  } catch (error) {
    console.error('deleteMesinGraph error:', error)
    return { error: 'Gagal menghapus layout mesin.' }
  }
}
