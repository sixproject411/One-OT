"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import {
  type MesinGraphNode,
  type MesinGraphEdge,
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
  /** Debounced save — call after every node/edge change (500ms debounce) */
  saveGraph: (nodes: MesinGraphNode[], edges: MesinGraphEdge[]) => void
}

// ── Hook ───────────────────────────────────────────────────────────────────────

export function useMesinGraph(
  projectId: string,
  lineNumber: number,
): UseMesinGraphReturn {
  const [graphNodes, setGraphNodes] = useState<MesinGraphNode[]>([])
  const [graphEdges, setGraphEdges] = useState<MesinGraphEdge[]>([])
  const [loading, setLoading] = useState(true)

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isMountedRef = useRef(true)

  // ── Real-time subscription ───────────────────────────────────────────────

  useEffect(() => {
    isMountedRef.current = true

    if (!projectId || lineNumber <= 0) {
      setGraphNodes([])
      setGraphEdges([])
      setLoading(false)
      return
    }

    setLoading(true)

    const unsubscribe = subscribeMesinGraph(
      projectId,
      lineNumber,
      (graph) => {
        if (!isMountedRef.current) return
        setGraphNodes(graph?.nodes ?? [])
        setGraphEdges(graph?.edges ?? [])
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

  // ── Debounced save ───────────────────────────────────────────────────────

  const saveGraphDebounced = useCallback(
    (nodes: MesinGraphNode[], edges: MesinGraphEdge[]) => {
      if (debounceRef.current) clearTimeout(debounceRef.current)

      debounceRef.current = setTimeout(() => {
        saveMesinGraph(projectId, lineNumber, nodes, edges).catch((err) => {
          console.error("useMesinGraph save error:", err)
        })
      }, 500)
    },
    [projectId, lineNumber],
  )

  // ── Cleanup debounce on unmount ──────────────────────────────────────────

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [])

  return {
    graphNodes,
    graphEdges,
    loading,
    saveGraph: saveGraphDebounced,
  }
}
