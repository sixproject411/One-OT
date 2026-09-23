"use client"

import { useEffect, useState } from "react"

import { getPowerDeviceDailyHistory } from "@/features/power-monitoring/data/daily-history-firestore"
import { getPowerDeviceHistory } from "@/features/power-monitoring/data/history-firestore"
import { filterDailyHistoryToRange, filterHistoryToRange } from "@/features/power-monitoring/lib/history"
import { isOverviewHistoryRequestComplete, type OverviewHistoryRequest } from "@/features/power-monitoring/lib/overview-history-request"
import type { PowerDailyHistoryReading, PowerHistoryRange, PowerHistoryReading } from "@/features/power-monitoring/model/history-types"

export type OverviewDeviceHistory = {
  deviceId: string
  readings: PowerHistoryReading[]
}

export type OverviewHistorySource = "interval" | "daily"

export function useOverviewHistory(deviceIdsKey: string, range: PowerHistoryRange, source: OverviewHistorySource = "interval") {
  const [readings, setReadings] = useState<PowerHistoryReading[]>([])
  const [deviceHistories, setDeviceHistories] = useState<OverviewDeviceHistory[]>([])
  const [error, setError] = useState<Error | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [completedRequest, setCompletedRequest] = useState<OverviewHistoryRequest>({ deviceKey: "", fromMillis: 0, toMillis: 0, reloadKey: -1 })
  const deviceKey = deviceIdsKey
  const requestDeviceKey = `${source}:${deviceKey}`
  const deviceCount = deviceKey ? deviceKey.split("|").length : 0
  const fromMillis = range.from.getTime()
  const toMillis = range.to.getTime()
  const validRequest = deviceCount > 0 && Number.isFinite(fromMillis) && Number.isFinite(toMillis) && fromMillis < toMillis
  const loading = validRequest && !isOverviewHistoryRequestComplete(completedRequest, { deviceKey: requestDeviceKey, fromMillis, toMillis, reloadKey })

  useEffect(() => {
    const deviceIds = deviceKey ? deviceKey.split("|") : []
    if (!validRequest) return

    let cancelled = false

    const requestRange = { from: new Date(fromMillis), to: new Date(toMillis) }
    const requests: Array<Promise<PowerHistoryReading[]>> = deviceIds.map((deviceId) => source === "daily"
      ? getPowerDeviceDailyHistory(deviceId, requestRange)
      : getPowerDeviceHistory(deviceId, requestRange))

    Promise.all(requests)
      .then((deviceReadings) => {
        if (cancelled) return
        const nextDeviceHistories = deviceIds.map((deviceId, index) => ({ deviceId, readings: deviceReadings[index] }))
        setDeviceHistories(nextDeviceHistories)
        setReadings(nextDeviceHistories.flatMap(({ readings: nextReadings }) => source === "daily"
          ? filterDailyHistoryToRange(nextReadings as PowerDailyHistoryReading[], requestRange)
          : filterHistoryToRange(nextReadings, requestRange)))
        setError(null)
        setCompletedRequest({ deviceKey: requestDeviceKey, fromMillis, toMillis, reloadKey })
      })
      .catch((nextError: unknown) => {
        if (cancelled) return
        setError(nextError instanceof Error ? nextError : new Error("History query failed"))
        setCompletedRequest({ deviceKey: requestDeviceKey, fromMillis, toMillis, reloadKey })
      })

    return () => {
      cancelled = true
    }
  }, [deviceKey, fromMillis, reloadKey, requestDeviceKey, source, toMillis, validRequest])

  return {
    readings: validRequest ? readings : [],
    deviceHistories: validRequest ? deviceHistories : [],
    loading,
    error: validRequest ? error : null,
    reload: () => setReloadKey((value) => value + 1),
  }
}
