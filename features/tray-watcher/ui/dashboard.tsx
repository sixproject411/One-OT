"use client"

import { useEffect, useMemo, useState } from "react"
import { AlertTriangle, Package2 } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { ProjectDashboardHeader } from "@/components/dashboard/shared/project-dashboard-header"
import { getAccentClasses } from "@/lib/constants/project-config"
import { subscribeTrayWatcherNodes, type TrayWatcherNodeSnapshot } from "@/features/tray-watcher/data/realtime"
import { TrayWatcherNodeSelector } from "@/features/tray-watcher/ui/tray-watcher-node-selector"
import { TrayWatcherProductionTable } from "@/features/tray-watcher/ui/tray-watcher-production-table"
import { TrayWatcherSensorGrid } from "@/features/tray-watcher/ui/tray-watcher-sensor-grid"
import { TrayWatcherSummaryCards } from "@/features/tray-watcher/ui/tray-watcher-summary-cards"
import { isNodeOnline } from "@/features/tray-watcher/ui/tray-watcher-dashboard-utils"
import { cn } from "@/lib/utils"
import type { AccentColor } from "@/lib/constants/project-config"

interface TrayWatcherDashboardProps {
  projectName: string
  projectDescription: string
  iconName: string
  accentColor: AccentColor
}

export function TrayWatcherDashboard({
  projectName,
  projectDescription,
  iconName: _iconName,
  accentColor,
}: TrayWatcherDashboardProps) {
  const [nodes, setNodes] = useState<TrayWatcherNodeSnapshot[]>([])
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())

  const accent = getAccentClasses(accentColor)

  useEffect(() => {
    const unsubscribe = subscribeTrayWatcherNodes(
      (data) => {
        setNodes(data)
        setLoading(false)
      },
      (nextError) => {
        setError(nextError.message)
        setLoading(false)
      }
    )

    return () => unsubscribe()
  }, [])

  useEffect(() => {
    const interval = window.setInterval(() => {
      setNow(Date.now())
    }, 1000)

    return () => window.clearInterval(interval)
  }, [])

  const effectiveSelectedNodeId = useMemo(() => {
    if (nodes.length === 0) {
      return null
    }

    if (selectedNodeId && nodes.some((node) => node.id === selectedNodeId)) {
      return selectedNodeId
    }

    return nodes[0].id
  }, [nodes, selectedNodeId])

  const selectedNode = useMemo(() => {
    if (!effectiveSelectedNodeId) {
      return null
    }

    return nodes.find((node) => node.id === effectiveSelectedNodeId) ?? null
  }, [effectiveSelectedNodeId, nodes])

  const onlineNodeCount = useMemo(
    () => nodes.filter((node) => isNodeOnline(node, now)).length,
    [nodes, now]
  )

  return (
    <div className="px-4 pb-10 pt-6 sm:px-6 lg:px-10">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
        <ProjectDashboardHeader
          projectName={projectName}
          projectDescription={projectDescription}
          iconElement={<Package2 className={cn("h-6 w-6", accent.text)} />}
          iconContainerClassName={accent.bg}
          eyebrow="Tray Watcher V3 Mesh"
          rightContent={
            <div className="flex w-full flex-wrap items-center gap-2 md:w-auto md:justify-end">
              <Badge variant="outline">Nodes: {nodes.length}</Badge>
              <Badge variant="outline">Live: {onlineNodeCount}</Badge>
              <Badge variant="outline">Responsive UI</Badge>
            </div>
          }
        />

        {error && (
          <Card className="border-destructive/40 bg-destructive/5">
            <CardContent className="flex items-center gap-3 p-4 text-sm text-destructive">
              <AlertTriangle className="h-4 w-4" />
              <span>Realtime sync failed: {error}</span>
            </CardContent>
          </Card>
        )}

        {loading ? (
          <LoadingState />
        ) : nodes.length === 0 ? (
          <EmptyState />
        ) : selectedNode ? (
          <div className="space-y-6">
            <TrayWatcherNodeSelector
              nodes={nodes}
              selectedNodeId={effectiveSelectedNodeId}
              now={now}
              onSelect={setSelectedNodeId}
            />
            <TrayWatcherSummaryCards node={selectedNode} now={now} />
            <TrayWatcherProductionTable node={selectedNode} />
            <TrayWatcherSensorGrid node={selectedNode} />
          </div>
        ) : (
          <EmptyState />
        )}
      </div>
    </div>
  )
}

function LoadingState() {
  return (
    <Card className="border-border/60">
      <CardContent className="p-6 text-sm text-muted-foreground">
        Menunggu node mesh pertama mengirim snapshot tray watcher...
      </CardContent>
    </Card>
  )
}

function EmptyState() {
  return (
    <Card className="border-border/60">
      <CardContent className="space-y-2 p-6 text-sm text-muted-foreground">
        <p>Belum ada node tray watcher yang masuk ke Firebase RTDB.</p>
        <p>
          Pastikan bridge sudah meneruskan payload mesh ke path
          <code className="mx-1 rounded bg-muted px-1.5 py-0.5 text-xs text-foreground">
            /projects/UPATrayWatcher/devices/&lt;nodeId&gt;/status
          </code>
        </p>
      </CardContent>
    </Card>
  )
}
