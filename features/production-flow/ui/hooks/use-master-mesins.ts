"use client"

import { useCallback, useEffect, useMemo, useState } from "react"

import {
  type MasterMesin,
  subscribeMasterMesins,
} from "@/features/production-flow/data/master/master-mesin-firestore"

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

const EMPTY_MESINS: MasterMesin[] = []

export function useMasterMesins(projectId: string): UseMasterMesinsReturn {
  const [snapshot, setSnapshot] = useState<{
    key: string
    mesins: MasterMesin[]
    error: string | null
  }>({
    key: "",
    mesins: [],
    error: null,
  })
  const [refreshKey, setRefreshKey] = useState(0)
  const activeKey = projectId ? `${projectId}:${refreshKey}` : ""

  useEffect(() => {
    if (!activeKey) {
      return
    }

    const unsubscribe = subscribeMasterMesins(
      projectId,
      (data) => {
        setSnapshot({
          key: activeKey,
          mesins: data,
          error: null,
        })
      },
      (err) => {
        console.error("useMasterMesins subscription error:", err)
        setSnapshot({
          key: activeKey,
          mesins: [],
          error: "Gagal memuat data mesin.",
        })
      },
    )

    return unsubscribe
  }, [activeKey, projectId])

  const mesins = useMemo(() => {
    return activeKey && snapshot.key === activeKey ? snapshot.mesins : EMPTY_MESINS
  }, [activeKey, snapshot.key, snapshot.mesins])
  const loading = Boolean(activeKey) && snapshot.key !== activeKey
  const error = activeKey && snapshot.key === activeKey ? snapshot.error : null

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
