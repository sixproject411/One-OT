"use client"

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"

const PING_INTERVAL_MS = 10000
const PING_TIMEOUT_MS = 4000
const GOOD_PING_MS = 150
const OK_PING_MS = 400
const JITTER_WARNING_MS = 50
const JITTER_BAD_MS = 100
const MAX_SAMPLES = 8
const FAILURE_THRESHOLD = 3
const RECOVERY_SUCCESS_THRESHOLD = 2

export type ConnectionQuality = "good" | "ok" | "bad" | "offline"
export type EffectiveConnectionType = "slow-2g" | "2g" | "3g" | "4g"

interface NetworkInformationLike extends EventTarget {
  effectiveType?: EffectiveConnectionType
  rtt?: number
}

interface ConnectionStatusValue {
  isOnline: boolean
  pingMs: number | null
  jitterMs: number | null
  estimatedRttMs: number | null
  effectiveType: EffectiveConnectionType | null
  quality: ConnectionQuality
}

const ConnectionStatusContext = createContext<ConnectionStatusValue | undefined>(
  undefined,
)

function computeJitter(samples: number[]) {
  if (samples.length < 2) {
    return null
  }

  const mean = samples.reduce((sum, sample) => sum + sample, 0) / samples.length
  const variance =
    samples.reduce((sum, sample) => sum + (sample - mean) ** 2, 0) / samples.length

  return Math.round(Math.sqrt(variance))
}

function classifyConnection(
  pingMs: number,
  effectiveType: EffectiveConnectionType | null,
  jitterMs: number | null,
): ConnectionQuality {
  let quality: ConnectionQuality

  if (pingMs < GOOD_PING_MS) {
    quality = "good"
  } else if (pingMs < OK_PING_MS) {
    quality = "ok"
  } else {
    quality = "bad"
  }

  if (effectiveType === "slow-2g" || effectiveType === "2g") {
    return "bad"
  }

  if (effectiveType === "3g" && quality === "good") {
    quality = "ok"
  }

  if (jitterMs !== null && jitterMs >= JITTER_BAD_MS) {
    return "bad"
  }

  if (jitterMs !== null && jitterMs >= JITTER_WARNING_MS && quality === "good") {
    return "ok"
  }

  return quality
}

function getConnectionApi() {
  if (typeof navigator === "undefined") {
    return undefined
  }

  const navigatorWithConnection = navigator as Navigator & {
    connection?: NetworkInformationLike
    mozConnection?: NetworkInformationLike
    webkitConnection?: NetworkInformationLike
  }

  return (
    navigatorWithConnection.connection ??
    navigatorWithConnection.mozConnection ??
    navigatorWithConnection.webkitConnection
  )
}

export function ConnectionStatusProvider({ children }: { children: ReactNode }) {
  const [isOnline, setIsOnline] = useState(true)
  const [pingMs, setPingMs] = useState<number | null>(null)
  const [jitterMs, setJitterMs] = useState<number | null>(null)
  const [estimatedRttMs, setEstimatedRttMs] = useState<number | null>(null)
  const [effectiveType, setEffectiveType] =
    useState<EffectiveConnectionType | null>(null)
  const [quality, setQuality] = useState<ConnectionQuality>("ok")
  const pingInFlight = useRef(false)
  const recentPings = useRef<number[]>([])
  const consecutiveFailures = useRef(0)
  const consecutiveSuccesses = useRef(0)

  useEffect(() => {
    if (typeof navigator !== "undefined") {
      setIsOnline(navigator.onLine)
    }
  }, [])

  useEffect(() => {
    const connection = getConnectionApi()

    if (!connection) {
      return
    }

    const activeConnection = connection

    function syncConnectionInfo() {
      setEffectiveType(activeConnection.effectiveType ?? null)
      setEstimatedRttMs(
        typeof activeConnection.rtt === "number" ? activeConnection.rtt : null,
      )
    }

    syncConnectionInfo()
    activeConnection.addEventListener("change", syncConnectionInfo)

    return () => {
      activeConnection.removeEventListener("change", syncConnectionInfo)
    }
  }, [])

  useEffect(() => {
    function handleOnline() {
      setIsOnline(true)
      consecutiveFailures.current = 0
      consecutiveSuccesses.current = 0
      setQuality("bad")
    }

    function handleOffline() {
      setIsOnline(false)
      setPingMs(null)
      setJitterMs(null)
      setQuality("offline")
      recentPings.current = []
      consecutiveFailures.current = 0
      consecutiveSuccesses.current = 0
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
      setJitterMs(null)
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

        consecutiveFailures.current = 0
        consecutiveSuccesses.current += 1
        recentPings.current = [...recentPings.current.slice(-(MAX_SAMPLES - 1)), duration]

        const nextJitterMs = computeJitter(recentPings.current)

        setPingMs(duration)
        setJitterMs(nextJitterMs)

        if (consecutiveSuccesses.current >= RECOVERY_SUCCESS_THRESHOLD) {
          setQuality(classifyConnection(duration, effectiveType, nextJitterMs))
        }
      } catch (_error) {
        if (!isMounted) {
          return
        }

        consecutiveSuccesses.current = 0
        consecutiveFailures.current += 1

        if (consecutiveFailures.current >= FAILURE_THRESHOLD) {
          setPingMs(null)
          setQuality("bad")
        }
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
  }, [effectiveType, isOnline])

  return (
    <ConnectionStatusContext.Provider
      value={{
        isOnline,
        pingMs,
        jitterMs,
        estimatedRttMs,
        effectiveType,
        quality,
      }}
    >
      {children}
    </ConnectionStatusContext.Provider>
  )
}

export function useConnectionStatus() {
  const context = useContext(ConnectionStatusContext)

  if (context === undefined) {
    throw new Error("useConnectionStatus must be used within ConnectionStatusProvider")
  }

  return context
}
