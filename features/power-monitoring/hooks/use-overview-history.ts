"use client"

import { useEffect, useState } from "react"

import { getPowerDeviceHistory } from "@/features/power-monitoring/data/history-firestore"
import type { PowerHistoryRange, PowerHistoryReading } from "@/features/power-monitoring/model/history-types"

type CompletedRequest = {
  deviceKey: string
  reloadKey: number
}

export type OverviewDeviceHistory = {
  deviceId: string
  readings: PowerHistoryReading[]
}

export function useOverviewHistory(deviceIdsKey: string, range: PowerHistoryRange) {
  const [readings, setReadings] = useState<PowerHistoryReading[]>([])
  const [deviceHistories, setDeviceHistories] = useState<OverviewDeviceHistory[]>([])
  const [error, setError] = useState<Error | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [completedRequest, setCompletedRequest] = useState<CompletedRequest>({ deviceKey: "", reloadKey: -1 })
  const deviceKey = deviceIdsKey
  const deviceCount = deviceKey ? deviceKey.split("|").length : 0
  const fromMillis = range.from.getTime()
  const toMillis = range.to.getTime()
  const loading = deviceCount > 0 && (completedRequest.deviceKey !== deviceKey || completedRequest.reloadKey !== reloadKey)

  useEffect(() => {
    const deviceIds = deviceKey ? deviceKey.split("|") : []
    if (!deviceIds.length || !Number.isFinite(fromMillis) || !Number.isFinite(toMillis) || fromMillis >= toMillis) return

    let cancelled = false

    Promise.all(deviceIds.map((deviceId) => getPowerDeviceHistory(deviceId, {
      from: new Date(fromMillis),
      to: new Date(toMillis),
    })))
      .then((deviceReadings) => {
        if (cancelled) return
        const nextDeviceHistories = deviceIds.map((deviceId, index) => ({ deviceId, readings: deviceReadings[index] }))
        setDeviceHistories(nextDeviceHistories)
        setReadings(nextDeviceHistories.flatMap(({ readings: nextReadings }) => nextReadings))
        setError(null)
        setCompletedRequest({ deviceKey, reloadKey })
      })
      .catch((nextError: unknown) => {
        if (cancelled) return
        setError(nextError instanceof Error ? nextError : new Error("History query failed"))
        setCompletedRequest({ deviceKey, reloadKey })
      })

    return () => {
      cancelled = true
    }
  }, [deviceKey, fromMillis, reloadKey, toMillis])

  return {
    readings: deviceCount ? readings : [],
    deviceHistories: deviceCount ? deviceHistories : [],
    loading,
    error,
    reload: () => setReloadKey((value) => value + 1),
  }
}
