"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useTheme } from "next-themes"
import {
  ReactFlow,
  ControlButton,
  Controls,
  Background,
  addEdge,
  reconnectEdge,
  useNodesState,
  useEdgesState,
  type Node,
  type Connection,
  type OnConnect,
  type OnNodesChange,
  type OnEdgesChange,
  type OnNodeDrag,
} from "@xyflow/react"
import {
  ClipboardPaste,
  Copy,
  Pencil,
  Redo2,
  Save,
  Undo2,
} from "lucide-react"
import { toast } from "sonner"

import {
  addMasterMesin,
  type MasterMesin,
  type MasterMesinFormData,
} from "@/features/production-flow/data/master/master-mesin-firestore"
import type {
  MesinGraphNode,
  MesinGraphGridSettings,
  MesinGraphWaypoint,
} from "@/features/production-flow/data/master/mesin-graph-firestore"
import { useMesinGraph } from "@/features/production-flow/ui/hooks/use-mesin-graph"
import { useUndoRedo } from "@/features/production-flow/ui/hooks/use-undo-redo"
import {
  areGridSettingsEqual,
  CLOUD_SYNC_PENDING_TOAST_ID,
  DEFAULT_EDGE_OPTIONS,
  edgeTypes,
  isEditableTarget,
  makeCopiedMesinCode,
  nodeTypes,
  PASTE_POSITION_OFFSET,
  snapshotSignature,
  toGraphEdges,
  type CopiedMesinNode,
  type FlowEdge,
  type FlowSnapshot,
  type MesinNodeData,
} from "@/features/production-flow/ui/components/mesin-flow/mesin-flow-helpers"

// ── Inner component (inside ReactFlowProvider) ─────────────────────────────────

export interface LineFlowInnerProps {
  projectId: string
  lineNumber: number
  mesins: MasterMesin[]
  onEdit: (mesin: MasterMesin) => void
  gridSettings: MesinGraphGridSettings
  onGridSettingsLoaded: (settings: MesinGraphGridSettings) => void
}

export function LineFlowInner({
  projectId,
  lineNumber,
  mesins,
  onEdit,
  gridSettings,
  onGridSettingsLoaded,
}: LineFlowInnerProps) {
  const { resolvedTheme } = useTheme()
  const {
    graphNodes,
    graphEdges,
    graphGridSettings,
    loading,
    saveGraph,
    saving,
  } = useMesinGraph(projectId, lineNumber)
  const [isInitialized, setIsInitialized] = useState(false)
  const [isDirty, setIsDirty] = useState(false)
  const hasHydratedGridFromRemoteRef = useRef(false)

  useEffect(() => {
    if (loading) return
    if (hasHydratedGridFromRemoteRef.current) return
    onGridSettingsLoaded(graphGridSettings)
    hasHydratedGridFromRemoteRef.current = true
  }, [graphGridSettings, loading, onGridSettingsLoaded])

  useEffect(() => {
    if (loading || !isInitialized) return
    if (!areGridSettingsEqual(gridSettings, graphGridSettings)) {
      setIsDirty(true)
    }
  }, [graphGridSettings, gridSettings, isInitialized, loading])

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
    const edges: FlowEdge[] = graphEdges
      .filter((e) => validIds.has(e.source) && validIds.has(e.target))
      .map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        ...DEFAULT_EDGE_OPTIONS,
        data: {
          waypoints: e.waypoints ?? [],
        },
      }))

    return { initialNodes: nodes, initialEdges: edges }
  }, [mesins, graphNodes, graphEdges, onEdit])

  // ── React Flow state ──────────────────────────────────────────────────────

  const [nodes, setNodes, onNodesChange] = useNodesState<Node<MesinNodeData>>([])
  const [edges, setEdges, onEdgesChange] = useEdgesState<FlowEdge>([])
  const [copiedNode, setCopiedNode] = useState<CopiedMesinNode | null>(null)
  const [isPasting, setIsPasting] = useState(false)
  const [hasPendingCloudSync, setHasPendingCloudSync] = useState(false)
  const nodesRef = useRef<Node<MesinNodeData>[]>([])
  const edgesRef = useRef<FlowEdge[]>([])
  const dragStartSnapshotRef = useRef<FlowSnapshot | null>(null)
  const pasteCountRef = useRef(0)
  const historyInitializedRef = useRef(false)
  const isApplyingHistoryRef = useRef(false)

  const history = useUndoRedo<FlowSnapshot>({
    limit: 50,
    getSignature: snapshotSignature,
  })

  const getSnapshot = useCallback((): FlowSnapshot => {
    return {
      nodes: nodesRef.current.map((node) => ({
        ...node,
        position: { ...node.position },
        data: { ...(node.data ?? {}) },
      })),
      edges: edgesRef.current.map((edge) => ({
        ...edge,
        data: {
          ...(edge.data ?? {}),
          waypoints: (edge.data?.waypoints ?? []).map((point) => ({ x: point.x, y: point.y })),
        },
      })),
    }
  }, [])

  const toGraphNodes = useCallback(
    (flowNodes: Node<MesinNodeData>[]): MesinGraphNode[] =>
      flowNodes.map((node) => ({
        mesinId: node.id,
        x: node.position.x,
        y: node.position.y,
      })),
    [],
  )

  const commitHistory = useCallback(() => {
    history.commit(getSnapshot())
  }, [getSnapshot, history])

  const selectedNode = useMemo(
    () => nodes.find((node) => node.selected),
    [nodes],
  )

  const selectedNodeId = selectedNode?.id ?? null
  const canCopy = !!selectedNodeId
  const canPaste = copiedNode !== null && !isPasting

  const handleEditSelectedNode = useCallback(() => {
    if (!selectedNodeId) {
      toast.warning("Pilih node mesin yang ingin diedit.")
      return
    }
    const mesin = mesins.find((item) => item.id === selectedNodeId)
    if (!mesin) {
      toast.error("Data mesin terpilih tidak ditemukan.")
      return
    }
    onEdit(mesin)
  }, [mesins, onEdit, selectedNodeId])

  const handleCopySelectedNode = useCallback(() => {
    const nodeToCopy = nodesRef.current.find((node) => node.selected)
    if (!nodeToCopy) {
      toast.warning("Pilih node mesin yang ingin disalin.")
      return
    }

    const sourceMesin = mesins.find((mesin) => mesin.id === nodeToCopy.id)
    if (!sourceMesin) {
      toast.error("Data mesin sumber tidak ditemukan.")
      return
    }

    setCopiedNode({
      mesinCode: sourceMesin.mesinCode,
      mesinName: sourceMesin.mesinName,
      mesinType: sourceMesin.mesinType,
      isActive: sourceMesin.isActive,
      color: sourceMesin.color,
      position: { ...nodeToCopy.position },
    })
    pasteCountRef.current = 0

    toast.success(`Mesin ${sourceMesin.mesinCode} disalin. Tekan Ctrl/Cmd+V untuk paste.`)
  }, [mesins])

  const handlePasteCopiedNode = useCallback(async () => {
    if (isPasting) return
    if (!copiedNode) {
      toast.warning("Belum ada node mesin yang disalin.")
      return
    }

    setIsPasting(true)

    const maxSortOrder = mesins.length > 0 ? Math.max(...mesins.map((mesin) => mesin.sortOrder)) : -1
    const basePosition = selectedNode ? selectedNode.position : copiedNode.position

    let createdMesinId: string | null = null
    let usedMesinCode = ""

    try {
      for (let attempt = 1; attempt <= 50; attempt += 1) {
        const nextMesinCode = makeCopiedMesinCode(copiedNode.mesinCode, attempt)
        const payload: MasterMesinFormData = {
          mesinCode: nextMesinCode,
          mesinName: copiedNode.mesinName,
          lineNumber,
          mesinType: copiedNode.mesinType,
          sortOrder: maxSortOrder + 1,
          color: copiedNode.color,
          isActive: copiedNode.isActive,
        }

        const result = await addMasterMesin(projectId, payload)
        if (result.id && !result.error) {
          createdMesinId = result.id
          usedMesinCode = nextMesinCode
          break
        }

        if (result.error?.includes("sudah ada")) {
          continue
        }

        toast.error(result.error ?? "Gagal menambahkan mesin hasil paste.")
        return
      }

      if (!createdMesinId) {
        toast.error("Gagal membuat kode mesin unik untuk hasil paste.")
        return
      }

      pasteCountRef.current += 1
      const offset = pasteCountRef.current * PASTE_POSITION_OFFSET
      const pastedPosition = {
        x: basePosition.x + offset,
        y: basePosition.y + offset,
      }

      const pastedMesin: MasterMesin = {
        id: createdMesinId,
        mesinCode: usedMesinCode,
        mesinName: copiedNode.mesinName,
        lineNumber,
        mesinType: copiedNode.mesinType,
        sortOrder: maxSortOrder + 1,
        color: copiedNode.color,
        isActive: copiedNode.isActive,
        createdAt: null,
        updatedAt: null,
      }

      const nextNode: Node<MesinNodeData> = {
        id: createdMesinId,
        type: "mesin",
        position: pastedPosition,
        selected: true,
        data: {
          mesinCode: pastedMesin.mesinCode,
          mesinName: pastedMesin.mesinName,
          mesinType: pastedMesin.mesinType,
          isActive: pastedMesin.isActive,
          color: pastedMesin.color,
          onEdit: () => onEdit(pastedMesin),
        },
      }

      setNodes((currentNodes) => {
        const deselectedNodes = currentNodes.map((node) => ({ ...node, selected: false }))
        const nextNodes = [...deselectedNodes, nextNode]
        nodesRef.current = nextNodes
        return nextNodes
      })

      setEdges((currentEdges) => {
        const nextEdges = currentEdges.map((edge) => ({ ...edge, selected: false }))
        edgesRef.current = nextEdges
        return nextEdges
      })

      if (!isApplyingHistoryRef.current) {
        setTimeout(() => {
          commitHistory()
          setIsDirty(true)
        }, 0)
      }

      toast.success(`Mesin ${usedMesinCode} berhasil dipaste. Simpan layout untuk menyimpan posisi.`)
    } finally {
      setIsPasting(false)
    }
  }, [
    copiedNode,
    lineNumber,
    mesins,
    onEdit,
    projectId,
    selectedNode,
    setEdges,
    setNodes,
    commitHistory,
    isPasting,
  ])

  const handleSaveGraph = useCallback(async () => {
    const result = await saveGraph(
      toGraphNodes(nodesRef.current),
      toGraphEdges(edgesRef.current),
      gridSettings,
    )

    if (result.error) {
      toast.error(result.error)
      return
    }

    setIsDirty(false)
    setHasPendingCloudSync(false)
    history.reset(getSnapshot())
    toast.success("Layout mesin berhasil disimpan.")
  }, [getSnapshot, gridSettings, history, saveGraph, toGraphNodes])

  const applySnapshot = useCallback(
    (snapshot: FlowSnapshot | null) => {
      if (!snapshot) return
      isApplyingHistoryRef.current = true
      setNodes(snapshot.nodes)
      setEdges(snapshot.edges)
      nodesRef.current = snapshot.nodes
      edgesRef.current = snapshot.edges
      setIsDirty(true)
      setTimeout(() => {
        isApplyingHistoryRef.current = false
      }, 0)
    },
    [setEdges, setNodes],
  )

  const handleUndo = useCallback(() => {
    applySnapshot(history.undo())
  }, [applySnapshot, history])

  const handleRedo = useCallback(() => {
    applySnapshot(history.redo())
  }, [applySnapshot, history])

  const selectEdge = useCallback(
    (edgeId: string) => {
      setEdges((currentEdges) => {
        const nextEdges = currentEdges.map((edge) => ({
          ...edge,
          selected: edge.id === edgeId,
        }))
        edgesRef.current = nextEdges
        return nextEdges
      })
    },
    [setEdges],
  )

  const previewEdgeWaypoints = useCallback(
    (edgeId: string, nextWaypoints: MesinGraphWaypoint[]) => {
      setEdges((currentEdges) => {
        const updated = currentEdges.map((edge) =>
          edge.id === edgeId
            ? {
                ...edge,
                selected: true,
                data: {
                  ...(edge.data ?? {}),
                  waypoints: nextWaypoints,
                },
              }
            : {
                ...edge,
                selected: false,
              },
        )
        edgesRef.current = updated
        return updated
      })
    },
    [setEdges],
  )

  const commitEdgeWaypoints = useCallback(
    (edgeId: string, nextWaypoints: MesinGraphWaypoint[]) => {
      setEdges((currentEdges) => {
        const updated = currentEdges.map((edge) =>
          edge.id === edgeId
            ? {
                ...edge,
                selected: true,
                data: {
                  ...(edge.data ?? {}),
                  waypoints: nextWaypoints,
                },
              }
            : {
                ...edge,
                selected: false,
              },
        )
        edgesRef.current = updated
        return updated
      })

      if (isApplyingHistoryRef.current) return
      commitHistory()
      setIsDirty(true)
    },
    [commitHistory, setEdges],
  )

  useEffect(() => {
    nodesRef.current = nodes
  }, [nodes])

  useEffect(() => {
    edgesRef.current = edges
  }, [edges])

  // Sync when initialNodes/initialEdges change (new mesin added/removed, or graph loaded)
  useEffect(() => {
    if (loading) return

    const incomingSnapshot: FlowSnapshot = {
      nodes: initialNodes,
      edges: initialEdges,
    }

    if (!isInitialized) {
      historyInitializedRef.current = false
      setIsDirty(false)
      setHasPendingCloudSync(false)
      setNodes(initialNodes)
      setEdges(initialEdges)
      nodesRef.current = initialNodes
      edgesRef.current = initialEdges
      setIsInitialized(true)
      return
    }

    const currentSnapshot = getSnapshot()
    const currentSignature = snapshotSignature(currentSnapshot)
    const incomingSignature = snapshotSignature(incomingSnapshot)

    if (isDirty) {
      const hasCloudDelta = currentSignature !== incomingSignature
      setHasPendingCloudSync(hasCloudDelta)

      const incomingById = new Map(initialNodes.map((node) => [node.id, node]))
      const validNodeIds = new Set(initialNodes.map((node) => node.id))

      setNodes((currentNodes) => {
        const nextNodes: Node<MesinNodeData>[] = []
        const seenNodeIds = new Set<string>()

        for (const node of currentNodes) {
          const incomingNode = incomingById.get(node.id)
          if (!incomingNode) continue
          seenNodeIds.add(node.id)
          nextNodes.push({
            ...node,
            type: incomingNode.type,
            data: incomingNode.data,
          })
        }

        for (const incomingNode of initialNodes) {
          if (seenNodeIds.has(incomingNode.id)) continue
          nextNodes.push(incomingNode)
        }

        nodesRef.current = nextNodes
        return nextNodes
      })

      setEdges((currentEdges) => {
        const nextEdges = currentEdges.filter(
          (edge) => validNodeIds.has(edge.source) && validNodeIds.has(edge.target),
        )
        edgesRef.current = nextEdges
        return nextEdges
      })

      return
    }

    setHasPendingCloudSync(false)

    // Layout is unchanged (same nodes positions + edges/waypoints).
    // Only refresh node metadata (code/name/type/color/isActive handlers)
    // so edits from Master Mesin reflect immediately without resetting undo history.
    if (currentSignature === incomingSignature) {
      const incomingById = new Map(initialNodes.map((node) => [node.id, node]))

      setNodes((currentNodes) =>
        currentNodes.map((node) => {
          const incomingNode = incomingById.get(node.id)
          if (!incomingNode) return node
          return {
            ...node,
            type: incomingNode.type,
            data: incomingNode.data,
          }
        }),
      )
      return
    }

    historyInitializedRef.current = false
    setIsDirty(false)

    setNodes((currentNodes) => {
      const selectedById = new Map(currentNodes.map((node) => [node.id, !!node.selected]))
      const nextNodes = initialNodes.map((node) => {
        const selected = selectedById.get(node.id)
        return selected ? { ...node, selected: true } : node
      })
      nodesRef.current = nextNodes
      return nextNodes
    })

    setEdges((currentEdges) => {
      if (currentEdges.length === 0) return initialEdges
      const selectedById = new Map(currentEdges.map((edge) => [edge.id, !!edge.selected]))
      const nextEdges = initialEdges.map((edge) => {
        const selected = selectedById.get(edge.id)
        return selected ? { ...edge, selected: true } : edge
      })
      edgesRef.current = nextEdges
      return nextEdges
    })

  }, [getSnapshot, initialNodes, initialEdges, isDirty, isInitialized, loading, setNodes, setEdges])

  useEffect(() => {
    if (loading || !isInitialized) return
    if (historyInitializedRef.current) return
    history.reset(getSnapshot())
    historyInitializedRef.current = true
  }, [getSnapshot, history, isInitialized, loading])

  // ── Save on changes ───────────────────────────────────────────────────────

  const handleNodesChange: OnNodesChange<Node<MesinNodeData>> = useCallback(
    (changes) => {
      onNodesChange(changes)
    },
    [onNodesChange],
  )

  const handleNodeDragStart: OnNodeDrag<Node<MesinNodeData>> = useCallback(() => {
    dragStartSnapshotRef.current = getSnapshot()
  }, [getSnapshot])

  const handleNodeDragStop: OnNodeDrag<Node<MesinNodeData>> = useCallback(() => {
    if (isApplyingHistoryRef.current) return

    const before = dragStartSnapshotRef.current
    const after = getSnapshot()
    dragStartSnapshotRef.current = null

    if (!before) return
    if (snapshotSignature(before) === snapshotSignature(after)) return

    history.commit(after)
    setIsDirty(true)
  }, [getSnapshot, history])

  const handleUndoKey = useCallback(() => {
    handleUndo()
  }, [handleUndo])

  const handleRedoKey = useCallback(() => {
    handleRedo()
  }, [handleRedo])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target)) return

      const modifier = event.ctrlKey || event.metaKey
      if (!modifier) return

      if (event.key.toLowerCase() === "z") {
        event.preventDefault()
        if (event.shiftKey) {
          handleRedoKey()
        } else {
          handleUndoKey()
        }
        return
      }

      if (event.key.toLowerCase() === "y") {
        event.preventDefault()
        handleRedoKey()
        return
      }

      if (event.key.toLowerCase() === "c") {
        event.preventDefault()
        handleCopySelectedNode()
        return
      }

      if (event.key.toLowerCase() === "v") {
        event.preventDefault()
        void handlePasteCopiedNode()
      }
    }

    window.addEventListener("keydown", onKeyDown)
    return () => {
      window.removeEventListener("keydown", onKeyDown)
    }
  }, [handleCopySelectedNode, handlePasteCopiedNode, handleRedoKey, handleUndoKey])

  useEffect(() => {
    if (hasPendingCloudSync && isDirty) {
      toast.warning("Update Cloud Tertunda", {
        id: CLOUD_SYNC_PENDING_TOAST_ID,
        description:
          "Ada perubahan layout terbaru di cloud. Simpan layout lokal dulu agar perubahanmu tidak tertimpa.",
        duration: 8000,
      })
      return
    }

    toast.dismiss(CLOUD_SYNC_PENDING_TOAST_ID)
  }, [hasPendingCloudSync, isDirty])

  const commitAfterAsyncEdgeChange = useCallback(() => {
    if (isApplyingHistoryRef.current) return
    setTimeout(() => {
      if (isApplyingHistoryRef.current) return
      commitHistory()
      setIsDirty(true)
    }, 0)
  }, [commitHistory])

  const handleEdgesChange: OnEdgesChange<FlowEdge> = useCallback(
    (changes) => {
      onEdgesChange(changes)

      const hasRemoval = changes.some((c) => c.type === "remove")
      if (hasRemoval) {
        commitAfterAsyncEdgeChange()
      }
    },
    [commitAfterAsyncEdgeChange, onEdgesChange],
  )

  const handleConnect: OnConnect = useCallback(
    (connection) => {
      setEdges((eds) => {
        const updated = addEdge(
          {
            ...connection,
            ...DEFAULT_EDGE_OPTIONS,
            data: { waypoints: [] },
          },
          eds,
        )
        edgesRef.current = updated
        return updated
      })

      if (!isApplyingHistoryRef.current) {
        setTimeout(() => {
          commitHistory()
          setIsDirty(true)
        }, 0)
      }
    },
    [commitHistory, setEdges],
  )

  const handleReconnect = useCallback(
    (oldEdge: FlowEdge, newConnection: Connection) => {
      setEdges((eds) => {
        const updated = reconnectEdge(oldEdge, newConnection, eds)
        edgesRef.current = updated
        return updated
      })

      if (!isApplyingHistoryRef.current) {
        setTimeout(() => {
          commitHistory()
          setIsDirty(true)
        }, 0)
      }
    },
    [commitHistory, setEdges],
  )

  const edgesForRender = useMemo(
    () =>
      edges.map((edge) => ({
        ...edge,
        data: {
          ...(edge.data ?? {}),
          snapWaypointGridSize: gridSettings.snapWaypointGridSize,
          onSelectEdge: selectEdge,
          onWaypointsChange: previewEdgeWaypoints,
          onWaypointsCommit: commitEdgeWaypoints,
        },
      })),
    [
      commitEdgeWaypoints,
      edges,
      gridSettings.snapWaypointGridSize,
      previewEdgeWaypoints,
      selectEdge,
    ],
  )

  // ── Render ────────────────────────────────────────────────────────────────

  if (loading || !isInitialized) {
    return (
      <div className="flex items-center justify-center rounded-lg border border-dashed h-[280px] sm:h-[340px] lg:h-[420px]">
        <p className="text-xs text-muted-foreground animate-pulse">Memuat layout...</p>
      </div>
    )
  }

  return (
    <div className="h-[280px] sm:h-[340px] lg:h-[420px] rounded-lg border overflow-hidden">
      <ReactFlow
        nodes={nodes}
        edges={edgesForRender}
        onNodesChange={handleNodesChange}
        onNodeDragStart={handleNodeDragStart}
        onNodeDragStop={handleNodeDragStop}
        onEdgesChange={handleEdgesChange}
        onConnect={handleConnect}
        onReconnect={handleReconnect}
        edgesReconnectable
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        defaultEdgeOptions={DEFAULT_EDGE_OPTIONS}
        fitView
        fitViewOptions={{ padding: 0.3 }}
        zoomOnDoubleClick={false}
        snapToGrid
        snapGrid={[gridSettings.snapNodeGridSize, gridSettings.snapNodeGridSize]}
        deleteKeyCode={["Backspace", "Delete"]}
        proOptions={{ hideAttribution: true }}
        minZoom={0.3}
        maxZoom={1.5}
        panOnDrag
        colorMode={resolvedTheme === "dark" ? "dark" : "light"}
        className="bg-muted/20 custom-cursor"
        >
        <Controls
          showInteractive={false}
          className="!shadow-sm !border !rounded-lg [&_.react-flow__controls-button]:text-muted-foreground [&_.react-flow__controls-button:hover]:text-foreground [&_.react-flow__controls-button:focus]:outline-none [&_.react-flow__controls-button:focus-visible]:outline-none [&_.react-flow__controls-button:focus-visible]:ring-2 [&_.react-flow__controls-button:focus-visible]:ring-ring/40 [&_.react-flow__controls-button:focus-visible]:ring-offset-2 [&_.react-flow__controls-button:focus-visible]:ring-offset-background [&_.react-flow__controls-button]:[-webkit-tap-highlight-color:transparent]"
        >
          <ControlButton
            onClick={handleEditSelectedNode}
            disabled={!selectedNodeId}
            title={selectedNodeId ? "Edit node terpilih" : "Pilih node untuk edit"}
          >
            <Pencil className="h-4 w-4" />
          </ControlButton>
          <ControlButton
            onClick={handleCopySelectedNode}
            disabled={!canCopy}
            title={canCopy ? "Copy node (Ctrl/Cmd+C)" : "Pilih node untuk copy"}
          >
            <Copy className="h-4 w-4" />
          </ControlButton>
          <ControlButton
            onClick={() => void handlePasteCopiedNode()}
            disabled={!canPaste}
            title={canPaste ? "Paste node (Ctrl/Cmd+V)" : "Copy node dulu"}
          >
            <ClipboardPaste className="h-4 w-4" />
          </ControlButton>
          <ControlButton
            onClick={() => void handleSaveGraph()}
            disabled={!isDirty || saving}
            title={isDirty ? "Simpan layout" : "Sudah tersimpan"}
          >
            <Save className="h-4 w-4" />
          </ControlButton>
          <ControlButton
            onClick={handleUndo}
            disabled={!history.canUndo}
            title="Undo (Ctrl/Cmd+Z)"
          >
            <Undo2 className="h-4 w-4" />
          </ControlButton>
          <ControlButton
            onClick={handleRedo}
            disabled={!history.canRedo}
            title="Redo (Ctrl/Cmd+Shift+Z)"
          >
            <Redo2 className="h-4 w-4" />
          </ControlButton>
        </Controls>
        <Background gap={gridSettings.visualGridGap} size={1} />
      </ReactFlow>
    </div>
  )
}
