"use client"

import { useCallback, useEffect, useMemo, useState } from "react"

import {
  type MasterItem,
  subscribeMasterItems,
} from "@/features/production-flow/data/master-item-firestore"

interface UseMasterItemsReturn {
  /** All master items from Firestore (sorted by itemNo asc) */
  items: MasterItem[]
  /** Only items where isActive === true */
  activeItems: MasterItem[]
  /** Unique categories from all items */
  categories: string[]
  /** True while initial load is in progress */
  loading: boolean
  /** Error message if subscription fails */
  error: string | null
  /** True if at least one ACTIVE item exists */
  hasItems: boolean
  /** Force refresh (re-subscribe) */
  refresh: () => void
}

export function useMasterItems(projectId: string): UseMasterItemsReturn {
  const [items, setItems] = useState<MasterItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    if (!projectId) {
      setItems([])
      setLoading(false)
      return
    }

    setLoading(true)
    setError(null)

    const unsubscribe = subscribeMasterItems(
      projectId,
      (data) => {
        setItems(data)
        setLoading(false)
        setError(null)
      },
      (err) => {
        console.error("useMasterItems subscription error:", err)
        setError("Gagal memuat data item.")
        setLoading(false)
      },
    )

    return unsubscribe
  }, [projectId, refreshKey])

  const activeItems = useMemo(
    () => items.filter((item) => item.isActive),
    [items],
  )

  const categories = useMemo(() => {
    const cats = new Set<string>()
    for (const item of items) {
      if (item.category) cats.add(item.category)
    }
    return Array.from(cats).sort()
  }, [items])

  const hasItems = activeItems.length > 0

  const refresh = useCallback(() => {
    setRefreshKey((k) => k + 1)
  }, [])

  return {
    items,
    activeItems,
    categories,
    loading,
    error,
    hasItems,
    refresh,
  }
}
