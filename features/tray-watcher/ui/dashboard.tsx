"use client"

import { useEffect, useMemo, useState } from "react"
import { AlertTriangle, Package2 } from "lucide-react"

import { ProjectDashboardHeader } from "@/components/dashboard/shared/project-dashboard-header"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { subscribeTrayWatcherGateways, type TrayWatcherGatewayWithDevices } from "@/features/tray-watcher/data/realtime"
import { TrayWatcherNodeSelector } from "@/features/tray-watcher/ui/tray-watcher-node-selector"
import { isNodeOnline } from "@/features/tray-watcher/ui/tray-watcher-dashboard-utils"
import type { AccentColor } from "@/lib/constants/project-config"
import { getAccentClasses } from "@/lib/constants/project-config"
import { cn } from "@/lib/utils"

interface TrayWatcherDashboardProps {
  projectName: string
  projectDescription: string
  iconName: string
  accentColor: AccentColor
  projectId: string
}

export function TrayWatcherDashboard({
  projectName,
  projectDescription,
  iconName: _iconName,
  accentColor,
  projectId,
}: TrayWatcherDashboardProps) {
  const [gateways, setGateways] = useState<TrayWatcherGatewayWithDevices[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())

  const accent = getAccentClasses(accentColor)

  useEffect(() => {
    const unsubscribe = subscribeTrayWatcherGateways(
      (data) => {
        setGateways(data)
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

  const nodes = useMemo(() => gateways.flatMap((gateway) => gateway.devices), [gateways])
  const onlineNodeCount = useMemo(() => nodes.filter((node) => isNodeOnline(node, now)).length, [nodes, now])
  const onlineGatewayCount = useMemo(
    () => gateways.filter(({ gateway }) => gateway.receivedAt !== null && now - gateway.receivedAt <= 20_000).length,
    [gateways, now]
  )

  return (
    <div className="px-4 pb-10 pt-6 sm:px-6 lg:px-10">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
        <ProjectDashboardHeader
          projectName={projectName}
          projectDescription={projectDescription}
          iconElement={<Package2 className={cn("h-6 w-6", accent.text)} />}
          iconContainerClassName={accent.bg}
          eyebrow="Tray Watcher V4 Mesh"
          rightContent={
            <div className="flex w-full flex-wrap items-center gap-2 md:w-auto md:justify-end">
              <Badge variant="outline">Gateways: {gateways.length}</Badge>
              <Badge variant="outline">Gateway Live: {onlineGatewayCount}</Badge>
              <Badge variant="outline">Nodes: {nodes.length}</Badge>
              <Badge variant="outline">Live: {onlineNodeCount}</Badge>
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
        ) : gateways.length === 0 ? (
          <EmptyState />
        ) : (
          <TrayWatcherNodeSelector
            gateways={gateways}
            now={now}
            basePath={`/projects/${projectId}`}
          />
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
        <p>Belum ada gateway tray watcher yang masuk ke Firebase RTDB.</p>
        <p>
          Pastikan bridge sudah meneruskan payload mesh ke path
          <code className="mx-1 rounded bg-muted px-1.5 py-0.5 text-xs text-foreground">
            /projects/UPATrayWatcher/gateways/&lt;bridgeDevId&gt;/devices/&lt;nodeId&gt;/status
          </code>
        </p>
      </CardContent>
    </Card>
  )
}
