import { Cpu, Radio } from "lucide-react"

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
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.28em] text-muted-foreground">
            Mesh Nodes
          </p>
          <p className="text-sm text-muted-foreground">
            Pilih node untuk melihat tray table secara detail.
          </p>
        </div>
        <Badge variant="outline">{nodes.length} connected</Badge>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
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
                  "h-full border-border/60 transition-colors transition-shadow hover:border-primary/40 hover:shadow-sm",
                  isSelected && "border-primary/50 bg-primary/5 shadow-sm"
                )}
              >
                <CardContent className="flex h-full flex-col gap-4 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-xs uppercase tracking-[0.24em] text-muted-foreground">
                        Node ID
                      </p>
                      <p className="text-lg font-semibold text-foreground">{node.id}</p>
                    </div>
                    <Badge variant={isOnline ? "secondary" : "outline"}>
                      {isOnline ? "LIVE" : "STALE"}
                    </Badge>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-border/60 bg-background/70 p-3">
                      <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-muted-foreground">
                        <Cpu className="h-3.5 w-3.5" />
                        Uptime
                      </div>
                      <p className="mt-2 text-sm font-semibold text-foreground">
                        {formatTimer(node.status?.up ?? 0)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-border/60 bg-background/70 p-3">
                      <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-muted-foreground">
                        <Radio className="h-3.5 w-3.5" />
                        Slots
                      </div>
                      <p className="mt-2 text-sm font-semibold text-foreground">
                        S1 {node.status?.s1 ? "ON" : "OFF"} · S2 {node.status?.s2 ? "ON" : "OFF"}
                      </p>
                    </div>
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
