import Link from "next/link"
import { Dot, MapPin, Radio } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import type { TrayWatcherNodeSnapshot } from "@/features/tray-watcher/data/realtime"
import { formatTimer, isNodeOnline } from "@/features/tray-watcher/ui/tray-watcher-dashboard-utils"

interface TrayWatcherNodeSelectorProps {
  nodes: TrayWatcherNodeSnapshot[]
  now: number
  basePath: string
}

export function TrayWatcherNodeSelector({
  nodes,
  now,
  basePath,
}: TrayWatcherNodeSelectorProps) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-[0.28em] text-muted-foreground">
          Active Mesh Nodes
        </p>
        <Badge variant="outline">{nodes.length} nodes</Badge>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {nodes.map((node) => {
          const isOnline = isNodeOnline(node, now)
          const hasDhtError = node.status?.t === null && node.status?.h === null
          const hasSensor1Error = Boolean(node.status?.d1Err && node.status?.d1Err !== "OOL")
          const hasSensor2Error = Boolean(node.status?.d2Err && node.status?.d2Err !== "OOL")

          return (
            <Link
              key={node.id}
              href={`${basePath}/${node.id}`}
              className="text-left"
            >
              <Card
                className={cn(
                  "h-full cursor-pointer border-border/60 bg-card/70 transition-colors hover:border-primary/40 hover:shadow-sm"
                )}
              >
                <CardContent className="flex h-full flex-col gap-2 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <p className="text-base font-semibold text-foreground">{node.id}</p>
                      {node.info?.location && node.info?.line && (
                        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                          {node.info.line} · {node.info.location}
                        </p>
                      )}
                      {node.info?.line && !node.info?.location && (
                        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                          {node.info.line}
                        </p>
                      )}
                      {node.info?.location && !node.info?.line && (
                        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                          {node.info.location}
                        </p>
                      )}
                    </div>
                    <Badge variant={isOnline ? "secondary" : "outline"}>
                      {isOnline ? "LIVE" : "STALE"}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                    <span className="inline-flex items-center rounded-full bg-muted px-2 py-1">
                      Uptime {formatTimer(node.status?.up ?? 0)}
                    </span>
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
                      {hasDhtError && (
                        <Badge
                          variant="outline"
                          className="border-amber-500/30 bg-amber-500/5 px-1 py-0.5 text-[9px] leading-none text-amber-700 dark:text-amber-300"
                        >
                          DHT ERR
                        </Badge>
                      )}
                      {hasSensor1Error && (
                        <Badge
                          variant="outline"
                          className="border-destructive/30 bg-destructive/5 px-1 py-0.5 text-[9px] leading-none text-destructive"
                        >
                          D1 {node.status?.d1Err}
                        </Badge>
                      )}
                      {hasSensor2Error && (
                        <Badge
                          variant="outline"
                          className="border-destructive/30 bg-destructive/5 px-1 py-0.5 text-[9px] leading-none text-destructive"
                        >
                          D2 {node.status?.d2Err}
                        </Badge>
                      )}
                    </div>
                  )}

                </CardContent>
              </Card>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
