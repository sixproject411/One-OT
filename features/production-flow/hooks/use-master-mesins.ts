"use client"

import { useCallback, useEffect, useMemo, useState } from "react"

import {
  type MasterMesin,
  subscribeMasterMesins,
} from "@/features/production-flow/data/master-mesin-firestore"

interface UseMasterMesinsReturn {
  /** All master mesins from Firestore (sorted by mesinCode asc) */
  mesins: MasterMesin[]
  /** Only mesins where isActive === true */
  activeMesins: MasterMesin[]
  /** Unique mesin types from all mesins, sorted */
  mesinTypes: string[]
  /** True while initial load is in progress */
  loading: boolean
  /** Error message if subscription fails */
  error: string | null
  /** True if at least one ACTIVE mesin exists */
  hasMesins: boolean
  /** Force refresh (re-subscribe) */
  refresh: () => void
}

export function useMasterMesins(projectId: string): UseMasterMesinsReturn {
  const [mesins, setMesins] = useState<MasterMesin[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    if (!projectId) {
      setMesins([])
      setLoading(false)
      return
    }

    setLoading(true)
    setError(null)

    const unsubscribe = subscribeMasterMesins(
      projectId,
      (data) => {
        setMesins(data)
        setLoading(false)
        setError(null)
      },
      (err) => {
        console.error("useMasterMesins subscription error:", err)
        setError("Gagal memuat data mesin.")
        setLoading(false)
      },
    )

    return unsubscribe
  }, [projectId, refreshKey])

  const activeMesins = useMemo(
    () => mesins.filter((m) => m.isActive),
    [mesins],
  )

  const mesinTypes = useMemo(() => {
    const types = new Set<string>()
    for (const m of mesins) {
      if (m.mesinType) types.add(m.mesinType)
    }
    return Array.from(types).sort()
  }, [mesins])

  const hasMesins = activeMesins.length > 0

  const refresh = useCallback(() => {
    setRefreshKey((k) => k + 1)
  }, [])

  return {
    mesins,
    activeMesins,
    mesinTypes,
    loading,
    error,
    hasMesins,
    refresh,
  }
}
