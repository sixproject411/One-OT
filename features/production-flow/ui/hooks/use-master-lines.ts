"use client"

import { useCallback, useEffect, useMemo, useState } from "react"

import {
  type MasterLine,
  subscribeMasterLines,
} from "@/features/production-flow/data/master/master-line-firestore"

interface UseMasterLinesReturn {
  /** All master lines from Firestore (sorted by lineNumber asc) */
  lines: MasterLine[]
  /** Only lines where isActive === true */
  activeLines: MasterLine[]
  /** Set of active line numbers for filter functions */
  activeLineNumbers: Set<number>
  /** Active line labels for display (e.g. ["LINE09", "LINE17"]) */
  activeLineLabels: string[]
  /** Unique categories from all lines */
  categories: string[]
  /** True while initial load is in progress */
  loading: boolean
  /** Error message if subscription fails */
  error: string | null
  /** True if at least one ACTIVE line exists (for tab disabling) */
  hasLines: boolean
  /** Force refresh (re-subscribe) */
  refresh: () => void
}

const EMPTY_LINES: MasterLine[] = []

export function useMasterLines(projectId: string): UseMasterLinesReturn {
  const [snapshot, setSnapshot] = useState<{
    key: string
    lines: MasterLine[]
    error: string | null
  }>({
    key: "",
    lines: [],
    error: null,
  })
  const [refreshKey, setRefreshKey] = useState(0)
  const activeKey = projectId ? `${projectId}:${refreshKey}` : ""

  useEffect(() => {
    if (!activeKey) {
      return
    }

    const unsubscribe = subscribeMasterLines(
      projectId,
      (data) => {
        setSnapshot({
          key: activeKey,
          lines: data,
          error: null,
        })
      },
      (err) => {
        console.error("useMasterLines subscription error:", err)
        setSnapshot({
          key: activeKey,
          lines: [],
          error: "Gagal memuat data LINE.",
        })
      },
    )

    return unsubscribe
  }, [activeKey, projectId])

  const lines = useMemo(() => {
    return activeKey && snapshot.key === activeKey ? snapshot.lines : EMPTY_LINES
  }, [activeKey, snapshot.key, snapshot.lines])
  const loading = Boolean(activeKey) && snapshot.key !== activeKey
  const error = activeKey && snapshot.key === activeKey ? snapshot.error : null

  const activeLines = useMemo(
    () => lines.filter((l) => l.isActive),
    [lines],
  )

  const activeLineNumbers = useMemo(
    () => new Set(activeLines.map((l) => l.lineNumber)),
    [activeLines],
  )

  const activeLineLabels = useMemo(
    () =>
      activeLines.map((l) => `LINE${String(l.lineNumber).padStart(2, "0")}`),
    [activeLines],
  )

  const categories = useMemo(() => {
    const cats = new Set<string>()
    for (const line of lines) {
      if (line.category) cats.add(line.category)
    }
    return Array.from(cats).sort()
  }, [lines])

  const hasLines = activeLines.length > 0

  const refresh = useCallback(() => {
    setRefreshKey((k) => k + 1)
  }, [])

  return {
    lines,
    activeLines,
    activeLineNumbers,
    activeLineLabels,
    categories,
    loading,
    error,
    hasLines,
    refresh,
  }
}
