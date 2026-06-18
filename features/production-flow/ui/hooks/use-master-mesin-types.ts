"use client"

import { useCallback, useEffect, useMemo, useState } from "react"

import {
  type MasterMesinType,
  subscribeMasterMesinTypes,
} from "@/features/production-flow/data/master/master-mesin-type-firestore"

interface UseMasterMesinTypesReturn {
  types: MasterMesinType[]
  activeTypes: MasterMesinType[]
  typeNames: string[]
  loading: boolean
  error: string | null
  refresh: () => void
}

const EMPTY_MESIN_TYPES: MasterMesinType[] = []

export function useMasterMesinTypes(projectId: string): UseMasterMesinTypesReturn {
  const [snapshot, setSnapshot] = useState<{
    key: string
    types: MasterMesinType[]
    error: string | null
  }>({
    key: "",
    types: [],
    error: null,
  })
  const [refreshKey, setRefreshKey] = useState(0)
  const activeKey = projectId ? `${projectId}:${refreshKey}` : ""

  useEffect(() => {
    if (!activeKey) {
      return
    }

    const unsubscribe = subscribeMasterMesinTypes(
      projectId,
      (data) => {
        setSnapshot({
          key: activeKey,
          types: data,
          error: null,
        })
      },
      (err) => {
        console.error("useMasterMesinTypes subscription error:", err)
        setSnapshot({
          key: activeKey,
          types: [],
          error: "Gagal memuat master tipe mesin.",
        })
      },
    )

    return unsubscribe
  }, [activeKey, projectId])

  const types = useMemo(() => {
    return activeKey && snapshot.key === activeKey
      ? snapshot.types
      : EMPTY_MESIN_TYPES
  }, [activeKey, snapshot.key, snapshot.types])
  const loading = Boolean(activeKey) && snapshot.key !== activeKey
  const error = activeKey && snapshot.key === activeKey ? snapshot.error : null

  const activeTypes = useMemo(() => types.filter((type) => type.isActive), [types])
  const typeNames = useMemo(() => activeTypes.map((type) => type.typeName), [activeTypes])

  const refresh = useCallback(() => {
    setRefreshKey((value) => value + 1)
  }, [])

  return {
    types,
    activeTypes,
    typeNames,
    loading,
    error,
    refresh,
  }
}
