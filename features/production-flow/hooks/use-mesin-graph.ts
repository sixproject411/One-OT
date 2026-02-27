"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import {
  type MesinGraphNode,
  type MesinGraphEdge,
  type MesinGraphGridSettings,
  saveMesinGraph,
  subscribeMesinGraph,
} from "@/features/production-flow/data/mesin-graph-firestore"

// ── Types ──────────────────────────────────────────────────────────────────────

interface UseMesinGraphReturn {
  /** Saved node positions from Firestore */
  graphNodes: MesinGraphNode[]
  /** Saved edges (connections) from Firestore */
  graphEdges: MesinGraphEdge[]
  /** True while initial load is in progress */
  loading: boolean
  /** Persisted grid settings for this LINE */
  graphGridSettings: MesinGraphGridSettings
  /** Manual save graph */
  saveGraph: (
    nodes: MesinGraphNode[],
    edges: MesinGraphEdge[],
    settings?: MesinGraphGridSettings,
  ) => Promise<{ error: string | null }>
  /** Manual save for grid settings only (nodes/edges preserved) */
  saveGridSettings: (settings: MesinGraphGridSettings) => Promise<{ error: string | null }>
  /** True while save is running */
  saving: boolean
}

const DEFAULT_GRID_SETTINGS: MesinGraphGridSettings = {
  visualGridGap: 16,
  snapNodeGridSize: 16,
  snapWaypointGridSize: 16,
}

// ── Hook ───────────────────────────────────────────────────────────────────────

export function useMesinGraph(
  projectId: string,
  lineNumber: number,
): UseMesinGraphReturn {
  const [graphNodes, setGraphNodes] = useState<MesinGraphNode[]>([])
  const [graphEdges, setGraphEdges] = useState<MesinGraphEdge[]>([])
  const [graphGridSettings, setGraphGridSettings] =
    useState<MesinGraphGridSettings>(DEFAULT_GRID_SETTINGS)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const isMountedRef = useRef(true)
  const nodesRef = useRef<MesinGraphNode[]>([])
  const edgesRef = useRef<MesinGraphEdge[]>([])
  const settingsRef = useRef<MesinGraphGridSettings>(DEFAULT_GRID_SETTINGS)

  // ── Real-time subscription ───────────────────────────────────────────────

  useEffect(() => {
    isMountedRef.current = true

    if (!projectId || lineNumber <= 0) {
      setGraphNodes([])
      setGraphEdges([])
      setGraphGridSettings(DEFAULT_GRID_SETTINGS)
      nodesRef.current = []
      edgesRef.current = []
      settingsRef.current = DEFAULT_GRID_SETTINGS
      setLoading(false)
      return
    }

    setLoading(true)

    const unsubscribe = subscribeMesinGraph(
      projectId,
      lineNumber,
      (graph) => {
        if (!isMountedRef.current) return
        const nextNodes = graph?.nodes ?? []
        const nextEdges = graph?.edges ?? []
        const nextSettings = graph?.gridSettings ?? DEFAULT_GRID_SETTINGS

        setGraphNodes(nextNodes)
        setGraphEdges(nextEdges)
        setGraphGridSettings(nextSettings)

        nodesRef.current = nextNodes
        edgesRef.current = nextEdges
        settingsRef.current = nextSettings
        setLoading(false)
      },
      (err) => {
        console.error("useMesinGraph subscription error:", err)
        if (isMountedRef.current) setLoading(false)
      },
    )

    return () => {
      isMountedRef.current = false
      unsubscribe()
    }
  }, [projectId, lineNumber])

  const saveGraphNow = useCallback(
    (
      nodes: MesinGraphNode[],
      edges: MesinGraphEdge[],
      settings?: MesinGraphGridSettings,
    ): Promise<{ error: string | null }> => {
      const nextSettings = settings ?? settingsRef.current
      nodesRef.current = nodes
      edgesRef.current = edges
      settingsRef.current = nextSettings

      setSaving(true)
      return saveMesinGraph(projectId, lineNumber, nodes, edges, nextSettings)
        .catch((err) => {
          console.error("useMesinGraph save error:", err)
          return { error: "Gagal menyimpan layout mesin." }
        })
        .finally(() => {
          if (isMountedRef.current) setSaving(false)
        })
    },
    [lineNumber, projectId],
  )

  const saveGridSettingsNow = useCallback(
    (settings: MesinGraphGridSettings): Promise<{ error: string | null }> => {
      settingsRef.current = settings
      setGraphGridSettings(settings)
      return saveGraphNow(nodesRef.current, edgesRef.current, settings)
    },
    [saveGraphNow],
  )

  return {
    graphNodes,
    graphEdges,
    graphGridSettings,
    loading,
    saveGraph: saveGraphNow,
    saveGridSettings: saveGridSettingsNow,
    saving,
  }
}
