"use client"

import { useEffect, useRef, useState } from "react"

import { Wifi } from "lucide-react"

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

const PING_INTERVAL_MS = 10000
const PING_TIMEOUT_MS = 4000
const GOOD_PING_MS = 150
const OK_PING_MS = 400

type ConnectionQuality = "good" | "ok" | "bad" | "offline"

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
  const [isOnline, setIsOnline] = useState(true)
  const [pingMs, setPingMs] = useState<number | null>(null)
  const [quality, setQuality] = useState<ConnectionQuality>("offline")
  const pingInFlight = useRef(false)

  useEffect(() => {
    if (typeof navigator !== "undefined") {
      setIsOnline(navigator.onLine)
    }
  }, [])

  useEffect(() => {
    function handleOnline() {
      setIsOnline(true)
    }

    function handleOffline() {
      setIsOnline(false)
      setPingMs(null)
      setQuality("offline")
    }

    window.addEventListener("online", handleOnline)
    window.addEventListener("offline", handleOffline)

    return () => {
      window.removeEventListener("online", handleOnline)
      window.removeEventListener("offline", handleOffline)
    }
  }, [])

  useEffect(() => {
    if (!isOnline) {
      setPingMs(null)
      setQuality("offline")
      return
    }

    let isMounted = true
    let intervalId: number | null = null

    async function pingOnce() {
      if (pingInFlight.current) {
        return
      }

      pingInFlight.current = true
      const controller = new AbortController()
      const timeoutId = window.setTimeout(() => {
        controller.abort()
      }, PING_TIMEOUT_MS)

      const start = performance.now()

      try {
        const response = await fetch("/api/health", {
          cache: "no-store",
          signal: controller.signal,
        })

        if (!response.ok) {
          throw new Error("Health check failed")
        }

        const duration = Math.round(performance.now() - start)
        if (!isMounted) {
          return
        }

        setPingMs(duration)
        if (duration < GOOD_PING_MS) {
          setQuality("good")
        } else if (duration < OK_PING_MS) {
          setQuality("ok")
        } else {
          setQuality("bad")
        }
      } catch (_error) {
        if (!isMounted) {
          return
        }

        setPingMs(null)
        setQuality("bad")
      } finally {
        window.clearTimeout(timeoutId)
        pingInFlight.current = false
      }
    }

    pingOnce()
    intervalId = window.setInterval(pingOnce, PING_INTERVAL_MS)

    return () => {
      isMounted = false
      if (intervalId) {
        window.clearInterval(intervalId)
      }
    }
  }, [isOnline])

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
          <span className="font-mono tabular-nums">
            {pingMs ? `${pingMs}ms` : "—"}
          </span>
        </div>
      </TooltipContent>
    </Tooltip>
  )
}
