"use client"

import { useEffect, useMemo, useState } from "react"
import { AlertTriangle, Clock3, Package2, Radio, ShieldAlert } from "lucide-react"

import { ProjectDashboardHeader } from "@/components/dashboard/shared/project-dashboard-header"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { subscribeTrayWatcherNodes, type TrayWatcherNodeSnapshot } from "@/features/tray-watcher/data/realtime"
import { TrayWatcherDetailSheet } from "@/features/tray-watcher/ui/tray-watcher-detail-sheet"
import { TrayWatcherNodeSelector } from "@/features/tray-watcher/ui/tray-watcher-node-selector"
import { TrayWatcherProductionTable } from "@/features/tray-watcher/ui/tray-watcher-production-table"
import {
  formatMetric,
  formatTimer,
  getAlarmPatternLabel,
  getResetReasonLabel,
  isNodeOnline,
} from "@/features/tray-watcher/ui/tray-watcher-dashboard-utils"
import type { AccentColor } from "@/lib/constants/project-config"
import { getAccentClasses } from "@/lib/constants/project-config"
import { cn } from "@/lib/utils"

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
              <Badge variant="outline">Hero Table UI</Badge>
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
            <HeroInfoBar node={selectedNode} now={now} />
            <TrayWatcherProductionTable node={selectedNode} />
            <div className="flex justify-end">
              <TrayWatcherDetailSheet node={selectedNode} now={now} />
            </div>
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

function HeroInfoBar({ node, now }: { node: TrayWatcherNodeSnapshot; now: number }) {
  const status = node.status
  const online = isNodeOnline(node, now)

  const items = [
    {
      label: "Temperature",
      value: formatMetric(status?.t ?? null, "°C", 1),
      icon: <Clock3 className="h-4 w-4" />,
    },
    {
      label: "Humidity",
      value: formatMetric(status?.h ?? null, "%", 1),
      icon: <Radio className="h-4 w-4" />,
    },
    {
      label: "System",
      value: status?.i2c ? "I2C Warning" : "Healthy",
      icon: <ShieldAlert className="h-4 w-4" />,
    },
  ]

  return (
    <Card className="border-border/60 bg-muted/10">
      <CardContent className="flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={online ? "secondary" : "outline"}>{online ? "LIVE" : "STALE"}</Badge>
            <Badge variant="outline">Reset {getResetReasonLabel(status?.rr)}</Badge>
            <Badge variant="outline">Alarm {getAlarmPatternLabel(status?.al ?? 0)}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Node {node.id} · Uptime {formatTimer(status?.up ?? 0)} · Boot #{status?.b ?? 0}
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3 lg:min-w-[520px] lg:flex-1">
          {items.map((item) => (
            <div key={item.label} className="rounded-2xl border border-border/60 bg-background/80 p-4">
              <div className="flex items-center gap-2 text-xs uppercase tracking-[0.22em] text-muted-foreground">
                {item.icon}
                {item.label}
              </div>
              <p className="mt-2 text-lg font-semibold text-foreground">{item.value}</p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
