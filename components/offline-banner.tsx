"use client"

import { AlertTriangle, WifiOff } from "lucide-react"

import { useConnectionStatus } from "@/components/providers/connection-status-provider"
import { cn } from "@/lib/utils"

export function OfflineBanner() {
  const { effectiveType, isOnline, jitterMs, pingMs, quality } = useConnectionStatus()

  if (isOnline && quality !== "bad") {
    return null
  }

  const isOffline = !isOnline || quality === "offline"

  return (
    <div
      className={cn(
        "border-b px-4 py-2 text-sm",
        isOffline
          ? "border-destructive/30 bg-destructive/10 text-destructive"
          : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
      )}
    >
      <div className="mx-auto flex max-w-7xl items-center gap-2">
        {isOffline ? <WifiOff className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
        <p className="font-medium">
          {isOffline
            ? "You are offline. Live updates may be delayed until the connection returns."
            : `Connection is unstable${pingMs ? ` (${pingMs}ms)` : ""}${jitterMs ? `, jitter ${jitterMs}ms` : ""}${effectiveType ? `, ${effectiveType}` : ""}. Real-time data may lag.`}
        </p>
      </div>
    </div>
  )
}
