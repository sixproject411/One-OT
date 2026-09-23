"use client"

import { useEffect, useState } from "react"

import { getPowerDeviceDailyHistory } from "@/features/power-monitoring/data/daily-history-firestore"
import { filterDailyHistoryToRange } from "@/features/power-monitoring/lib/history"
import type { PowerDailyHistoryReading, PowerHistoryRange } from "@/features/power-monitoring/model/history-types"

export function useDailyHistory(deviceId: string, range: PowerHistoryRange) {
  const [readings, setReadings] = useState<PowerDailyHistoryReading[]>([])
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
    const requestRange = { from: new Date(fromMillis), to: new Date(toMillis) }

    getPowerDeviceDailyHistory(deviceId, requestRange)
      .then((nextReadings) => {
        if (cancelled) return
        setReadings(filterDailyHistoryToRange(nextReadings, requestRange))
        setRequestError({ key: requestKey, error: null })
        setCompletedRequest(requestKey)
      })
      .catch((nextError: unknown) => {
        if (cancelled) return
        setRequestError({ key: requestKey, error: nextError instanceof Error ? nextError : new Error("Daily history query failed") })
        setCompletedRequest(requestKey)
      })

    return () => { cancelled = true }
  }, [deviceId, fromMillis, reloadKey, requestKey, toMillis, validRequest])

  return {
    readings: validRequest ? readings : [],
    loading,
    error: validRequest ? error : null,
    reload: () => setReloadKey((value) => value + 1),
  }
}
