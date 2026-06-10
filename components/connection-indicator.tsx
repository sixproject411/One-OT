"use client"

import { Wifi } from "lucide-react"

import type { ConnectionQuality } from "@/components/providers/connection-status-provider"
import { useConnectionStatus } from "@/components/providers/connection-status-provider"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

const QUALITY_LABELS: Record<ConnectionQuality, string> = {
  good: "Good",
  ok: "Okay",
  bad: "Poor",
  offline: "Offline",
}

const QUALITY_STYLES: Record<ConnectionQuality, string> = {
  good: "text-emerald-500",
  ok: "text-amber-500",
  bad: "text-rose-500",
  offline: "text-muted-foreground",
}

const QUALITY_DOT_STYLES: Record<ConnectionQuality, string> = {
  good: "bg-emerald-500",
  ok: "bg-amber-500",
  bad: "bg-rose-500",
  offline: "bg-muted-foreground",
}

export function ConnectionIndicator() {
  const { effectiveType, estimatedRttMs, jitterMs, pingMs, quality } =
    useConnectionStatus()
  const statusLabel = QUALITY_LABELS[quality]
  const statusClassName = QUALITY_STYLES[quality]
  const statusDotClassName = QUALITY_DOT_STYLES[quality]

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Wifi className={cn("h-4 w-4", statusClassName)} />
          <span className={cn("min-w-9 text-right font-mono tabular-nums", statusClassName)}>
            {pingMs ? `${pingMs}ms` : "—"}
          </span>
        </div>
      </TooltipTrigger>
      <TooltipContent side="bottom" align="end">
        <div className="flex items-center gap-2 text-xs">
          <span className={cn("h-2 w-2 rounded-full", statusDotClassName)} />
          <span>{statusLabel}</span>
          <span className="font-mono tabular-nums">{pingMs ? `${pingMs}ms` : "—"}</span>
          {jitterMs !== null ? (
            <span className="font-mono tabular-nums text-muted-foreground">
              jitter {jitterMs}ms
            </span>
          ) : null}
          {estimatedRttMs !== null ? (
            <span className="font-mono tabular-nums text-muted-foreground">
              rtt {estimatedRttMs}ms
            </span>
          ) : null}
          {effectiveType ? (
            <span className="uppercase text-muted-foreground">{effectiveType}</span>
          ) : null}
        </div>
      </TooltipContent>
    </Tooltip>
  )
}
