"use client"

import { useEffect, useState } from "react"

import { getPowerDeviceHistory } from "@/features/power-monitoring/data/history-firestore"
import type { PowerHistoryRange, PowerHistoryReading } from "@/features/power-monitoring/model/history-types"

export function useDeviceHistory(deviceId: string, range: PowerHistoryRange) {
  const [readings, setReadings] = useState<PowerHistoryReading[]>([])
  const [loading, setLoading] = useState(Boolean(deviceId))
  const [error, setError] = useState<Error | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const fromMillis = range.from.getTime()
  const toMillis = range.to.getTime()

  useEffect(() => {
    if (!deviceId.trim() || !Number.isFinite(fromMillis) || !Number.isFinite(toMillis) || fromMillis >= toMillis) {
      return
    }

    let cancelled = false

    getPowerDeviceHistory(deviceId, { from: new Date(fromMillis), to: new Date(toMillis) })
      .then((nextReadings) => {
        if (!cancelled) {
          setReadings(nextReadings)
          setError(null)
        }
      })
      .catch((nextError: unknown) => {
        if (!cancelled) setError(nextError instanceof Error ? nextError : new Error("History query failed"))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [deviceId, fromMillis, reloadKey, toMillis])

  return {
    readings,
    loading,
    error,
    reload: () => setReloadKey((value) => value + 1),
  }
}
