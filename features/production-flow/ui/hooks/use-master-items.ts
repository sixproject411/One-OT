"use client"

import { useCallback, useEffect, useMemo, useState } from "react"

import {
  type MasterItem,
  subscribeMasterItems,
} from "@/features/production-flow/data/master/master-item-firestore"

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

const EMPTY_ITEMS: MasterItem[] = []

export function useMasterItems(projectId: string): UseMasterItemsReturn {
  const [snapshot, setSnapshot] = useState<{
    key: string
    items: MasterItem[]
    error: string | null
  }>({
    key: "",
    items: [],
    error: null,
  })
  const [refreshKey, setRefreshKey] = useState(0)
  const activeKey = projectId ? `${projectId}:${refreshKey}` : ""

  useEffect(() => {
    if (!activeKey) {
      return
    }

    const unsubscribe = subscribeMasterItems(
      projectId,
      (data) => {
        setSnapshot({
          key: activeKey,
          items: data,
          error: null,
        })
      },
      (err) => {
        console.error("useMasterItems subscription error:", err)
        setSnapshot({
          key: activeKey,
          items: [],
          error: "Gagal memuat data item.",
        })
      },
    )

    return unsubscribe
  }, [activeKey, projectId])

  const items = useMemo(() => {
    return activeKey && snapshot.key === activeKey ? snapshot.items : EMPTY_ITEMS
  }, [activeKey, snapshot.items, snapshot.key])
  const loading = Boolean(activeKey) && snapshot.key !== activeKey
  const error = activeKey && snapshot.key === activeKey ? snapshot.error : null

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
