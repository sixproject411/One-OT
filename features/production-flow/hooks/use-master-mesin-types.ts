"use client"

import { useCallback, useEffect, useMemo, useState } from "react"

import {
  type MasterMesinType,
  subscribeMasterMesinTypes,
} from "@/features/production-flow/data/master-mesin-type-firestore"

interface UseMasterMesinTypesReturn {
  types: MasterMesinType[]
  activeTypes: MasterMesinType[]
  typeNames: string[]
  loading: boolean
  error: string | null
  refresh: () => void
}

export function useMasterMesinTypes(projectId: string): UseMasterMesinTypesReturn {
  const [types, setTypes] = useState<MasterMesinType[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    if (!projectId) {
      setTypes([])
      setLoading(false)
      return
    }

    setLoading(true)
    setError(null)

    const unsubscribe = subscribeMasterMesinTypes(
      projectId,
      (data) => {
        setTypes(data)
        setLoading(false)
        setError(null)
      },
      (err) => {
        console.error("useMasterMesinTypes subscription error:", err)
        setTypes([])
        setLoading(false)
        setError("Gagal memuat master tipe mesin.")
      },
    )

    return unsubscribe
  }, [projectId, refreshKey])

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
