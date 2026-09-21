"use client"

import { useEffect, useState } from "react"

import { getPowerDeviceHistory } from "@/features/power-monitoring/data/history-firestore"
import { filterHistoryToRange } from "@/features/power-monitoring/lib/history"
import type { PowerHistoryRange, PowerHistoryReading } from "@/features/power-monitoring/model/history-types"

export function useDeviceHistory(deviceId: string, range: PowerHistoryRange) {
  const [readings, setReadings] = useState<PowerHistoryReading[]>([])
  const [completedRequest, setCompletedRequest] = useState<string | null>(null)
  const [requestError, setRequestError] = useState<{ key: string; error: Error | null } | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const fromMillis = range.from.getTime()
  const toMillis = range.to.getTime()
  const validRequest = Boolean(deviceId.trim()) && Number.isFinite(fromMillis) && Number.isFinite(toMillis) && fromMillis < toMillis
  const requestKey = `${deviceId}:${fromMillis}:${toMillis}:${reloadKey}`
  const loading = validRequest && completedRequest !== requestKey
  const error = requestError?.key === requestKey ? requestError.error : null

  useEffect(() => {
    if (!validRequest) return

    let cancelled = false

    getPowerDeviceHistory(deviceId, { from: new Date(fromMillis), to: new Date(toMillis) })
      .then((nextReadings) => {
        if (!cancelled) {
          setReadings(filterHistoryToRange(nextReadings, { from: new Date(fromMillis), to: new Date(toMillis) }))
          setRequestError({ key: requestKey, error: null })
          setCompletedRequest(requestKey)
        }
      })
      .catch((nextError: unknown) => {
        if (!cancelled) {
          setRequestError({ key: requestKey, error: nextError instanceof Error ? nextError : new Error("History query failed") })
          setCompletedRequest(requestKey)
        }
      })

    return () => {
      cancelled = true
    }
  }, [deviceId, fromMillis, reloadKey, requestKey, toMillis, validRequest])

  return {
    readings: validRequest ? readings : [],
    loading,
    error: validRequest ? error : null,
    reload: () => setReloadKey((value) => value + 1),
  }
}
