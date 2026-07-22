import type { ReactNode } from "react"
import Link from "next/link"
import { format } from "date-fns"
import { Dot, MapPin, Radio, Router, Wifi } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import type { TrayWatcherGatewayWithDevices, TrayWatcherNodeSnapshot } from "@/features/tray-watcher/data/realtime"
import { formatTimer, isNodeOnline } from "@/features/tray-watcher/ui/tray-watcher-dashboard-utils"

function formatLastSeen(receivedAt: number, now: number): string {
  const diffSec = Math.floor((now - receivedAt) / 1000)

  if (diffSec < 60) return "just now"

  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`

  const diffHour = Math.floor(diffMin / 60)
  if (diffHour < 24) return `${diffHour}h ago`

  const diffDay = Math.floor(diffHour / 24)
  if (diffDay === 1) return "yesterday"
  if (diffDay < 7) return `${diffDay}d ago`

  return format(receivedAt, "MMM d, yyyy")
}

interface TrayWatcherNodeSelectorProps {
  gateways: TrayWatcherGatewayWithDevices[]
  now: number
  basePath: string
}

export function TrayWatcherNodeSelector({
  gateways,
  now,
  basePath,
}: TrayWatcherNodeSelectorProps) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-[0.28em] text-muted-foreground">
          Active Gateways
        </p>
        <Badge variant="outline">{gateways.length} gateways</Badge>
      </div>

      <div className="space-y-4">
        {gateways.map((gatewayWithDevices) => (
          <TrayWatcherGatewayCard
            key={gatewayWithDevices.gateway.id}
            gatewayWithDevices={gatewayWithDevices}
            now={now}
            basePath={basePath}
          />
        ))}
      </div>
    </div>
  )
}

function TrayWatcherGatewayCard({
  gatewayWithDevices,
  now,
  basePath,
}: {
  gatewayWithDevices: TrayWatcherGatewayWithDevices
  now: number
  basePath: string
}) {
  const { gateway, devices } = gatewayWithDevices
  const isOnline = gateway.receivedAt !== null && now - gateway.receivedAt <= 20_000

  return (
    <Card className="border-border/60 bg-muted/10">
      <CardContent className="space-y-4 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Router className="h-4 w-4 text-primary" />
              <p className="truncate text-lg font-semibold text-foreground">Gateway {gateway.id}</p>
              <Badge variant={isOnline ? "secondary" : "outline"}>{isOnline ? "LIVE" : "STALE"}</Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              {gateway.receivedAt ? `Last seen ${formatLastSeen(gateway.receivedAt, now)}` : "Waiting for bridge status"}
            </p>
          </div>
          <Button asChild variant="outline" size="sm" className="h-9 rounded-full px-4">
            <Link href={`${basePath}/${gateway.id}`}>Detail</Link>
          </Button>
        </div>

        <div className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-5">
          <GatewayMetric label="Uptime" value={formatTimer(gateway.status?.up ?? 0)} />
          <GatewayMetric label="WiFi" value={`${gateway.status?.rssi ?? 0} dBm`} icon={<Wifi className="h-3.5 w-3.5" />} />
          <GatewayMetric label="IP" value={gateway.status?.ip ?? "-"} />
          <GatewayMetric label="Heap" value={`${gateway.status?.fh ?? 0}`} />
          <GatewayMetric label="NTP" value={gateway.status?.ntp ? "Synced" : "Not synced"} />
        </div>

        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-muted-foreground">Nodes</p>
          <Badge variant="outline">{devices.length} nodes</Badge>
        </div>

        {devices.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border/70 p-4 text-sm text-muted-foreground">
            Belum ada node yang masuk lewat gateway ini.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {devices.map((node) => (
              <TrayWatcherNodeCard key={node.id} node={node} now={now} href={`${basePath}/${gateway.id}/${node.id}`} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function GatewayMetric({ label, value, icon }: { label: string; value: string; icon?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-border/60 bg-background/80 p-3">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
        {icon}
        {label}
      </div>
      <p className="mt-1 truncate text-sm font-semibold text-foreground">{value}</p>
    </div>
  )
}

function TrayWatcherNodeCard({ node, now, href }: { node: TrayWatcherNodeSnapshot; now: number; href: string }) {
  const isOnline = isNodeOnline(node, now)
  const hasDhtError = node.status?.t === null && node.status?.h === null
  const hasSensor1Error = Boolean(node.status?.d1Err && node.status?.d1Err !== "OOL")
  const hasSensor2Error = Boolean(node.status?.d2Err && node.status?.d2Err !== "OOL")

  return (
    <Link key={node.id} href={href} className="text-left">
      <Card className={cn("h-full cursor-pointer border-border/60 bg-card/70 transition-colors hover:border-primary/40 hover:shadow-sm")}>
        <CardContent className="flex h-full flex-col gap-2 p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-0.5">
              <p className="truncate text-base font-semibold text-foreground">{node.id}</p>
              <NodeLocation node={node} />
            </div>
            <div className="flex shrink-0 flex-col items-end gap-0.5 sm:flex-row sm:items-center sm:gap-2">
              {!isOnline && node.receivedAt && (
                <span className="whitespace-nowrap text-[11px] text-muted-foreground sm:text-xs">
                  last seen {formatLastSeen(node.receivedAt, now)}
                </span>
              )}
              <Badge variant={isOnline ? "secondary" : "outline"}>{isOnline ? "LIVE" : "STALE"}</Badge>
              {Number(node.status?.mu) > 0 && (
                <Badge
                  variant="outline"
                  className="border-destructive/30 bg-destructive/5 text-destructive"
                >
                  Muted
                </Badge>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span className="inline-flex items-center rounded-full bg-muted px-2 py-1">Uptime {formatTimer(node.status?.up ?? 0)}</span>
            <span className="inline-flex items-center rounded-full bg-muted px-2 py-1">
              <Radio className="mr-1 h-3.5 w-3.5" />
              S1 {node.status?.s1 ? "ON" : "OFF"}
            </span>
            <span className="inline-flex items-center rounded-full bg-muted px-2 py-1">
              <Dot className="mr-0.5 h-3.5 w-3.5" />
              S2 {node.status?.s2 ? "ON" : "OFF"}
            </span>
          </div>

          {(hasDhtError || hasSensor1Error || hasSensor2Error) && (
            <div className="flex flex-wrap gap-1">
              {hasDhtError && <ErrorBadge tone="amber" label="DHT ERR" />}
              {hasSensor1Error && <ErrorBadge label={`D1 ${node.status?.d1Err}`} />}
              {hasSensor2Error && <ErrorBadge label={`D2 ${node.status?.d2Err}`} />}
            </div>
          )}
        </CardContent>
      </Card>
    </Link>
  )
}

function NodeLocation({ node }: { node: TrayWatcherNodeSnapshot }) {
  if (!node.info?.location && !node.info?.line) return null

  return (
    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
      <MapPin className="h-3.5 w-3.5 shrink-0" />
      {[node.info.line, node.info.location].filter(Boolean).join(" · ")}
    </p>
  )
}

function ErrorBadge({ label, tone = "destructive" }: { label: string; tone?: "amber" | "destructive" }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "px-1 py-0.5 text-[9px] leading-none",
        tone === "amber"
          ? "border-amber-500/30 bg-amber-500/5 text-amber-700 dark:text-amber-300"
          : "border-destructive/30 bg-destructive/5 text-destructive"
      )}
    >
      {label}
    </Badge>
  )
}
