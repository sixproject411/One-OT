"use client"

import { useEffect, useState, startTransition } from "react"

import { subscribePowerDeviceConfigs } from "@/features/power-monitoring/data/devices-firestore"
import { subscribePowerDevices } from "@/features/power-monitoring/data/realtime"
import { mergePowerDevices } from "@/features/power-monitoring/lib/merge-devices"
<<<<<<< HEAD
import { isPowerDevicesLoading } from "@/features/power-monitoring/lib/device-loading"
=======
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
import type { PowerDeviceConfig, PowerRealtimeDevice } from "@/features/power-monitoring/model/types"

export function usePowerDevices() {
  const [realtimeDevices, setRealtimeDevices] = useState<PowerRealtimeDevice[]>([])
  const [configs, setConfigs] = useState<PowerDeviceConfig[]>([])
  const [realtimeReady, setRealtimeReady] = useState(false)
  const [configsReady, setConfigsReady] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const [now, setNow] = useState(() => Date.now())
<<<<<<< HEAD
  const [reloadKey, setReloadKey] = useState(0)
=======
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)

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
<<<<<<< HEAD
  }, [reloadKey])

  return {
    devices: mergePowerDevices(realtimeDevices, configs, now),
    loading: isPowerDevicesLoading(realtimeReady, configsReady),
    error,
    reload: () => {
      setError(null)
      setRealtimeReady(false)
      setConfigsReady(false)
      setReloadKey((value) => value + 1)
    },
=======
  }, [])

  return {
    devices: mergePowerDevices(realtimeDevices, configs, now),
    loading: !realtimeReady || !configsReady,
    error,
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
  }
}
