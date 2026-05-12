import { Dot, Radio } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import type { TrayWatcherNodeSnapshot } from "@/features/tray-watcher/data/realtime"
import { formatTimer, isNodeOnline } from "@/features/tray-watcher/ui/tray-watcher-dashboard-utils"

interface TrayWatcherNodeSelectorProps {
  nodes: TrayWatcherNodeSnapshot[]
  selectedNodeId: string | null
  now: number
  onSelect: (nodeId: string) => void
}

export function TrayWatcherNodeSelector({
  nodes,
  selectedNodeId,
  now,
  onSelect,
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
          const isSelected = node.id === selectedNodeId
          const isOnline = isNodeOnline(node, now)

          return (
            <button
              key={node.id}
              type="button"
              onClick={() => onSelect(node.id)}
              className="text-left"
            >
              <Card
                className={cn(
                  "h-full border-border/60 bg-card/70 transition-colors hover:border-primary/40",
                  isSelected && "border-primary/50 bg-primary/5 shadow-sm"
                )}
              >
                <CardContent className="flex h-full flex-col gap-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-xs uppercase tracking-[0.24em] text-muted-foreground">Node</p>
                      <p className="text-lg font-semibold text-foreground">{node.id}</p>
                    </div>
                    <Badge variant={isOnline ? "secondary" : "outline"}>
                      {isOnline ? "LIVE" : "STALE"}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                    <span className="inline-flex items-center rounded-full bg-muted px-3 py-1.5">
                      Uptime {formatTimer(node.status?.up ?? 0)}
                    </span>
                    <span className="inline-flex items-center rounded-full bg-muted px-3 py-1.5">
                      <Radio className="mr-1.5 h-3.5 w-3.5" />
                      S1 {node.status?.s1 ? "ON" : "OFF"}
                    </span>
                    <span className="inline-flex items-center rounded-full bg-muted px-3 py-1.5">
                      <Dot className="mr-1 h-4 w-4" />
                      S2 {node.status?.s2 ? "ON" : "OFF"}
                    </span>
                  </div>
                </CardContent>
              </Card>
            </button>
          )
        })}
      </div>
    </div>
  )
}
