"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import {
  type MesinGraphNode,
  type MesinGraphEdge,
  type MesinGraphGridSettings,
  saveMesinGraph,
  subscribeMesinGraph,
} from "@/features/production-flow/data/master/mesin-graph-firestore"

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
  const [graphSnapshot, setGraphSnapshot] = useState<{
    key: string
    nodes: MesinGraphNode[]
    edges: MesinGraphEdge[]
    settings: MesinGraphGridSettings
  }>({
    key: "",
    nodes: [],
    edges: [],
    settings: DEFAULT_GRID_SETTINGS,
  })
  const [saving, setSaving] = useState(false)
  const activeKey = useMemo(
    () => (projectId && lineNumber > 0 ? `${projectId}:${lineNumber}` : ""),
    [lineNumber, projectId],
  )

  const isMountedRef = useRef(true)
  const nodesRef = useRef<MesinGraphNode[]>([])
  const edgesRef = useRef<MesinGraphEdge[]>([])
  const settingsRef = useRef<MesinGraphGridSettings>(DEFAULT_GRID_SETTINGS)

  const graphNodes = activeKey && graphSnapshot.key === activeKey ? graphSnapshot.nodes : []
  const graphEdges = activeKey && graphSnapshot.key === activeKey ? graphSnapshot.edges : []
  const graphGridSettings =
    activeKey && graphSnapshot.key === activeKey
      ? graphSnapshot.settings
      : DEFAULT_GRID_SETTINGS
  const loading = Boolean(activeKey) && graphSnapshot.key !== activeKey

  // ── Real-time subscription ───────────────────────────────────────────────

  useEffect(() => {
    isMountedRef.current = true

    if (!activeKey) {
      nodesRef.current = []
      edgesRef.current = []
      settingsRef.current = DEFAULT_GRID_SETTINGS
      return
    }

    const unsubscribe = subscribeMesinGraph(
      projectId,
      lineNumber,
      (graph) => {
        if (!isMountedRef.current) return
        const nextNodes = graph?.nodes ?? []
        const nextEdges = graph?.edges ?? []
        const nextSettings = graph?.gridSettings ?? DEFAULT_GRID_SETTINGS

        setGraphSnapshot({
          key: activeKey,
          nodes: nextNodes,
          edges: nextEdges,
          settings: nextSettings,
        })

        nodesRef.current = nextNodes
        edgesRef.current = nextEdges
        settingsRef.current = nextSettings
      },
      (err) => {
        console.error("useMesinGraph subscription error:", err)
        if (!isMountedRef.current) return
        setGraphSnapshot({
          key: activeKey,
          nodes: [],
          edges: [],
          settings: DEFAULT_GRID_SETTINGS,
        })
      },
    )

    return () => {
      isMountedRef.current = false
      unsubscribe()
    }
  }, [activeKey, lineNumber, projectId])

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
      if (activeKey) {
        setGraphSnapshot({
          key: activeKey,
          nodes,
          edges,
          settings: nextSettings,
        })
      }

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
    [activeKey, lineNumber, projectId],
  )

  const saveGridSettingsNow = useCallback(
    (settings: MesinGraphGridSettings): Promise<{ error: string | null }> => {
      settingsRef.current = settings
      if (activeKey) {
        setGraphSnapshot((prev) =>
          prev.key === activeKey
            ? {
                ...prev,
                settings,
              }
            : prev,
        )
      }
      return saveGraphNow(nodesRef.current, edgesRef.current, settings)
    },
    [activeKey, saveGraphNow],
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
