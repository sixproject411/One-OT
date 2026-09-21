"use client"

import { useEffect, useState } from "react"

import { getPowerDeviceHistory } from "@/features/power-monitoring/data/history-firestore"
import { filterHistoryToRange } from "@/features/power-monitoring/lib/history"
import { isOverviewHistoryRequestComplete, type OverviewHistoryRequest } from "@/features/power-monitoring/lib/overview-history-request"
import type { PowerHistoryRange, PowerHistoryReading } from "@/features/power-monitoring/model/history-types"

export type OverviewDeviceHistory = {
  deviceId: string
  readings: PowerHistoryReading[]
}

export function useOverviewHistory(deviceIdsKey: string, range: PowerHistoryRange) {
  const [readings, setReadings] = useState<PowerHistoryReading[]>([])
  const [deviceHistories, setDeviceHistories] = useState<OverviewDeviceHistory[]>([])
  const [error, setError] = useState<Error | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [completedRequest, setCompletedRequest] = useState<OverviewHistoryRequest>({ deviceKey: "", fromMillis: 0, toMillis: 0, reloadKey: -1 })
  const deviceKey = deviceIdsKey
  const deviceCount = deviceKey ? deviceKey.split("|").length : 0
  const fromMillis = range.from.getTime()
  const toMillis = range.to.getTime()
  const validRequest = deviceCount > 0 && Number.isFinite(fromMillis) && Number.isFinite(toMillis) && fromMillis < toMillis
  const loading = validRequest && !isOverviewHistoryRequestComplete(completedRequest, { deviceKey, fromMillis, toMillis, reloadKey })

  useEffect(() => {
    const deviceIds = deviceKey ? deviceKey.split("|") : []
    if (!validRequest) return

    let cancelled = false

    Promise.all(deviceIds.map((deviceId) => getPowerDeviceHistory(deviceId, {
      from: new Date(fromMillis),
      to: new Date(toMillis),
    })))
      .then((deviceReadings) => {
        if (cancelled) return
        const nextDeviceHistories = deviceIds.map((deviceId, index) => ({ deviceId, readings: deviceReadings[index] }))
        setDeviceHistories(nextDeviceHistories)
        setReadings(nextDeviceHistories.flatMap(({ readings: nextReadings }) => filterHistoryToRange(nextReadings, { from: new Date(fromMillis), to: new Date(toMillis) })))
        setError(null)
        setCompletedRequest({ deviceKey, fromMillis, toMillis, reloadKey })
      })
      .catch((nextError: unknown) => {
        if (cancelled) return
        setError(nextError instanceof Error ? nextError : new Error("History query failed"))
        setCompletedRequest({ deviceKey, fromMillis, toMillis, reloadKey })
      })

    return () => {
      cancelled = true
    }
  }, [deviceKey, fromMillis, reloadKey, toMillis, validRequest])

  return {
    readings: validRequest ? readings : [],
    deviceHistories: validRequest ? deviceHistories : [],
    loading,
    error: validRequest ? error : null,
    reload: () => setReloadKey((value) => value + 1),
  }
}
