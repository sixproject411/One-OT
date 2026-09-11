"use client"

import { useEffect, useState, startTransition } from "react"

import { subscribePowerDeviceConfigs } from "@/features/power-monitoring/data/devices-firestore"
import { subscribePowerDevices } from "@/features/power-monitoring/data/realtime"
import { mergePowerDevices } from "@/features/power-monitoring/lib/merge-devices"
import type { PowerDeviceConfig, PowerRealtimeDevice } from "@/features/power-monitoring/model/types"

export function usePowerDevices() {
  const [realtimeDevices, setRealtimeDevices] = useState<PowerRealtimeDevice[]>([])
  const [configs, setConfigs] = useState<PowerDeviceConfig[]>([])
  const [realtimeReady, setRealtimeReady] = useState(false)
  const [configsReady, setConfigsReady] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const realtimeUnsubscribe = subscribePowerDevices(
      (devices) => {
        startTransition(() => {
          setRealtimeDevices(devices)
          setRealtimeReady(true)
        })
      },
      (nextError) => {
        setError(nextError)
        setRealtimeReady(true)
      }
    )
    const configUnsubscribe = subscribePowerDeviceConfigs(
      (nextConfigs) => {
        startTransition(() => {
          setConfigs(nextConfigs)
          setConfigsReady(true)
        })
      },
      (nextError) => {
        setError(nextError)
        setConfigsReady(true)
      }
    )
    const statusInterval = window.setInterval(() => setNow(Date.now()), 10_000)

    return () => {
      realtimeUnsubscribe()
      configUnsubscribe()
      window.clearInterval(statusInterval)
    }
  }, [])

  return {
    devices: mergePowerDevices(realtimeDevices, configs, now),
    loading: !realtimeReady || !configsReady,
    error,
  }
}
