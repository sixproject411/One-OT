"use client"

import { useEffect, useMemo, useState } from "react"

import { listSicBoardsByDateRange } from "@/features/production-flow/data/sic/sic-board-firestore"
import { type SicBoard, type SicShiftId } from "@/features/production-flow/data/shared/sic-types"

export interface SicRecapRow {
  boardId: string
  dateKey: string
  shiftId: SicShiftId
  lineNumber: number
  targetQty: number
  actualQty: number
  gapQty: number
  achievementPct: number
  downtimeMin: number
  scrapQty: number
  reasonTop: string
  openActions: number
  doingActions: number
  doneActions: number
}

interface UseSicRecapParams {
  projectId: string
  fromDateKey: string
  toDateKey: string
  lineNumberFilter: number | "all"
  shiftFilter: SicShiftId | "all"
}

function buildReasonTop(board: SicBoard): string {
  const counter = new Map<string, number>()
  for (const interval of board.intervals) {
    const reason = interval.reasonCode.trim()
    if (!reason) continue
    counter.set(reason, (counter.get(reason) ?? 0) + 1)
  }
  if (counter.size === 0) return "-"

  let selected = "-"
  let maxCount = -1
  for (const [reason, count] of counter.entries()) {
    if (count > maxCount) {
      selected = reason
      maxCount = count
    }
  }
  return selected
}

function toRecapRow(board: SicBoard): SicRecapRow {
  const targetQty = board.intervals.reduce((sum, interval) => sum + interval.targetQty, 0)
  const actualQty = board.intervals.reduce((sum, interval) => sum + interval.actualQty, 0)
  const downtimeMin = board.intervals.reduce((sum, interval) => sum + interval.downtimeMin, 0)
  const scrapQty = board.intervals.reduce((sum, interval) => sum + interval.scrapQty, 0)

  let openActions = 0
  let doingActions = 0
  let doneActions = 0

  for (const action of board.actions) {
    if (action.status === "done") {
      doneActions += 1
    } else if (action.status === "doing") {
      doingActions += 1
    } else {
      openActions += 1
    }
  }

  const gapQty = actualQty - targetQty
  const achievementPct = targetQty > 0 ? (actualQty / targetQty) * 100 : 0

  return {
    boardId: board.id,
    dateKey: board.dateKey,
    shiftId: board.shiftId,
    lineNumber: board.lineNumber,
    targetQty,
    actualQty,
    gapQty,
    achievementPct,
    downtimeMin,
    scrapQty,
    reasonTop: buildReasonTop(board),
    openActions,
    doingActions,
    doneActions,
  }
}

export function useSicRecap({
  projectId,
  fromDateKey,
  toDateKey,
  lineNumberFilter,
  shiftFilter,
}: UseSicRecapParams) {
  const [rows, setRows] = useState<SicRecapRow[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!projectId) {
      setRows([])
      setLoading(false)
      setError(null)
      return
    }

    let canceled = false

    const load = async () => {
      setLoading(true)
      setError(null)
      try {
        const boards = await listSicBoardsByDateRange(projectId, fromDateKey, toDateKey)
        if (canceled) return

        const filtered = boards.filter((board) => {
          if (lineNumberFilter !== "all" && board.lineNumber !== lineNumberFilter) return false
          if (shiftFilter !== "all" && board.shiftId !== shiftFilter) return false
          return true
        })

        const nextRows = filtered
          .map(toRecapRow)
          .sort((a, b) => {
            if (a.dateKey !== b.dateKey) return a.dateKey.localeCompare(b.dateKey)
            if (a.lineNumber !== b.lineNumber) return a.lineNumber - b.lineNumber
            return a.shiftId.localeCompare(b.shiftId)
          })

        setRows(nextRows)
      } catch (err) {
        if (canceled) return
        console.error("useSicRecap load error:", err)
        setRows([])
        setError("Gagal memuat rekapan SIC.")
      } finally {
        if (!canceled) setLoading(false)
      }
    }

    void load()

    return () => {
      canceled = true
    }
  }, [fromDateKey, lineNumberFilter, projectId, shiftFilter, toDateKey])

  const summary = useMemo(() => {
    return rows.reduce(
      (acc, row) => {
        acc.targetQty += row.targetQty
        acc.actualQty += row.actualQty
        acc.gapQty += row.gapQty
        acc.downtimeMin += row.downtimeMin
        acc.scrapQty += row.scrapQty
        acc.openActions += row.openActions
        acc.doingActions += row.doingActions
        acc.doneActions += row.doneActions
        return acc
      },
      {
        targetQty: 0,
        actualQty: 0,
        gapQty: 0,
        achievementPct: 0,
        downtimeMin: 0,
        scrapQty: 0,
        openActions: 0,
        doingActions: 0,
        doneActions: 0,
      },
    )
  }, [rows])

  const summaryWithAchievement = useMemo(() => {
    const achievementPct = summary.targetQty > 0 ? (summary.actualQty / summary.targetQty) * 100 : 0
    return {
      ...summary,
      achievementPct,
    }
  }, [summary])

  return {
    rows,
    summary: summaryWithAchievement,
    loading,
    error,
  }
}
