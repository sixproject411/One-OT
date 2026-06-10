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

export type ConnectionQuality = "good" | "ok" | "bad" | "offline"

interface ConnectionStatusValue {
  isOnline: boolean
  pingMs: number | null
  quality: ConnectionQuality
}

const ConnectionStatusContext = createContext<ConnectionStatusValue | undefined>(undefined)

export function ConnectionStatusProvider({ children }: { children: ReactNode }) {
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

  return (
    <ConnectionStatusContext.Provider value={{ isOnline, pingMs, quality }}>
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
