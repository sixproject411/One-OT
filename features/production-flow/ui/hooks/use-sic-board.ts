"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { toast } from "sonner"

import {
  buildSicBoardId,
  saveSicBoard,
  subscribeSicBoard,
} from "@/features/production-flow/data/sic/sic-board-firestore"
import { subscribeSicConfig } from "@/features/production-flow/data/sic/sic-config-firestore"
import {
  DEFAULT_SIC_CONFIG,
  type SicAction,
  type SicActionStatus,
  type SicBoard,
  type SicConfig,
  type SicInterval,
  type SicShiftConfig,
  type SicShiftId,
} from "@/features/production-flow/data/shared/sic-types"
import { useAuth } from "@/lib/firebase/auth-context"

interface UseSicBoardParams {
  projectId: string
  dateKey: string
  shiftId: SicShiftId
  lineNumber: number
}

interface UseSicBoardReturn {
  config: SicConfig
  shiftConfig: SicShiftConfig
  board: SicBoard | null
  boardId: string
  loading: boolean
  saving: boolean
  saveError: string | null
  setIntervalField: <K extends keyof SicInterval>(startHHmm: string, field: K, value: SicInterval[K]) => void
  addAction: (intervalStartHHmm: string, action: { title: string; owner: string; dueHHmm: string }) => void
  updateAction: (actionId: string, patch: Partial<Pick<SicAction, "title" | "owner" | "dueHHmm" | "status">>) => void
  deleteAction: (actionId: string) => void
}

function parseHHmmToMinutes(value: string): number {
  const [hh, mm] = value.split(":").map((part) => Number(part))
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return 0
  return hh * 60 + mm
}

function formatMinutesToHHmm(value: number): string {
  const total = ((value % 1440) + 1440) % 1440
  const hh = Math.floor(total / 60)
  const mm = total % 60
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`
}

function buildIntervals(shift: SicShiftConfig, intervalMinutes: number): SicInterval[] {
  const startMin = parseHHmmToMinutes(shift.startHHmm)
  let endMin = parseHHmmToMinutes(shift.endHHmm)
  if (endMin <= startMin) endMin += 1440

  const intervals: SicInterval[] = []
  for (let minute = startMin; minute < endMin; minute += intervalMinutes) {
    intervals.push({
      startHHmm: formatMinutesToHHmm(minute),
      targetQty: 0,
      actualQty: 0,
      downtimeMin: 0,
      scrapQty: 0,
      reasonCode: "",
      notes: "",
    })
  }
  return intervals
}

function ensureBoardShape(board: SicBoard, shift: SicShiftConfig, intervalMinutes: number): SicBoard {
  if (board.intervals.length > 0) return board
  return {
    ...board,
    intervalMinutes,
    shiftStartHHmm: shift.startHHmm,
    shiftEndHHmm: shift.endHHmm,
    intervals: buildIntervals(shift, intervalMinutes),
  }
}

function createDraftBoard(boardId: string, dateKey: string, shiftId: SicShiftId, lineNumber: number, config: SicConfig): SicBoard {
  const shiftConfig = config.shifts.find((shift) => shift.id === shiftId) ?? config.shifts[0] ?? DEFAULT_SIC_CONFIG.shifts[0]
  return {
    id: boardId,
    dateKey,
    shiftId,
    lineNumber,
    intervalMinutes: config.intervalMinutes,
    shiftStartHHmm: shiftConfig.startHHmm,
    shiftEndHHmm: shiftConfig.endHHmm,
    intervals: buildIntervals(shiftConfig, config.intervalMinutes),
    actions: [],
    updatedAt: null,
    updatedBy: null,
  }
}

export function useSicBoard({ projectId, dateKey, shiftId, lineNumber }: UseSicBoardParams): UseSicBoardReturn {
  const { user, userProfile } = useAuth()

  const [configSnapshot, setConfigSnapshot] = useState<{
    projectId: string
    config: SicConfig
  }>({
    projectId: "",
    config: DEFAULT_SIC_CONFIG,
  })
  const [boardSnapshot, setBoardSnapshot] = useState<{
    boardKey: string
    board: SicBoard | null
  }>({
    boardKey: "",
    board: null,
  })
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const boardRef = useRef<SicBoard | null>(null)
  const initializedBoardKeyRef = useRef<string | null>(null)

  const config =
    projectId && configSnapshot.projectId === projectId
      ? configSnapshot.config
      : DEFAULT_SIC_CONFIG
  const loadingConfig = Boolean(projectId) && configSnapshot.projectId !== projectId

  const boardId = useMemo(
    () => (lineNumber > 0 ? buildSicBoardId(dateKey, shiftId, lineNumber) : ""),
    [dateKey, shiftId, lineNumber],
  )

  const shiftConfig = useMemo(() => {
    return config.shifts.find((shift) => shift.id === shiftId) ?? config.shifts[0] ?? DEFAULT_SIC_CONFIG.shifts[0]
  }, [config.shifts, shiftId])

  const boardKey = useMemo(
    () => (projectId && boardId ? `${projectId}:${boardId}` : ""),
    [boardId, projectId],
  )
  const board = boardKey && boardSnapshot.boardKey === boardKey ? boardSnapshot.board : null
  const loadingBoard = Boolean(boardKey) && boardSnapshot.boardKey !== boardKey

  const persistBoard = useCallback(
    async (nextBoard: SicBoard) => {
      if (!projectId || !nextBoard.id) return

      setSaving(true)
      const result = await saveSicBoard(projectId, nextBoard.id, {
        dateKey: nextBoard.dateKey,
        shiftId: nextBoard.shiftId,
        lineNumber: nextBoard.lineNumber,
        intervalMinutes: nextBoard.intervalMinutes,
        shiftStartHHmm: nextBoard.shiftStartHHmm,
        shiftEndHHmm: nextBoard.shiftEndHHmm,
        intervals: nextBoard.intervals,
        actions: nextBoard.actions,
        updatedBy: user
          ? {
              uid: user.uid,
              fullName: userProfile?.fullName ?? "",
            }
          : null,
      })

      if (result.error) {
        setSaveError(result.error)
        toast.error(result.error)
      } else {
        setSaveError(null)
      }
      setSaving(false)
    },
    [projectId, user, userProfile?.fullName],
  )

  useEffect(() => {
    if (!projectId) {
      return
    }

    const unsubscribe = subscribeSicConfig(
      projectId,
      (nextConfig) => {
        setConfigSnapshot({
          projectId,
          config: nextConfig,
        })
      },
      () => {
        setConfigSnapshot((prev) =>
          prev.projectId === projectId
            ? prev
            : {
                projectId,
                config: DEFAULT_SIC_CONFIG,
              },
        )
      },
    )

    return unsubscribe
  }, [projectId])

  useEffect(() => {
    if (!projectId || !boardId || lineNumber <= 0) {
      return
    }

    const currentBoardKey = `${projectId}:${boardId}`
    const unsubscribe = subscribeSicBoard(
      projectId,
      boardId,
      (nextBoard) => {
        if (nextBoard) {
          initializedBoardKeyRef.current = null
          const normalized = ensureBoardShape(nextBoard, shiftConfig, config.intervalMinutes)
          boardRef.current = normalized
          setBoardSnapshot({
            boardKey: currentBoardKey,
            board: normalized,
          })
          return
        }

        if (initializedBoardKeyRef.current === currentBoardKey) {
          setBoardSnapshot({
            boardKey: currentBoardKey,
            board: null,
          })
          return
        }

        initializedBoardKeyRef.current = currentBoardKey
        const draft = createDraftBoard(boardId, dateKey, shiftId, lineNumber, config)
        boardRef.current = draft
        setBoardSnapshot({
          boardKey: currentBoardKey,
          board: draft,
        })
        void persistBoard(draft)
      },
      () => {
        setBoardSnapshot({
          boardKey: currentBoardKey,
          board: null,
        })
      },
    )

    return unsubscribe
  }, [boardId, config, config.intervalMinutes, dateKey, lineNumber, persistBoard, projectId, shiftConfig, shiftId])

  const queueSave = useCallback(
    (nextBoard: SicBoard) => {
      boardRef.current = nextBoard
      if (boardKey) {
        setBoardSnapshot({
          boardKey,
          board: nextBoard,
        })
      }

      if (debounceRef.current) clearTimeout(debounceRef.current)
      debounceRef.current = setTimeout(() => {
        void persistBoard(nextBoard)
      }, 500)
    },
    [boardKey, persistBoard],
  )

  const setIntervalField = useCallback(
    <K extends keyof SicInterval>(startHHmm: string, field: K, value: SicInterval[K]) => {
      const current = boardRef.current
      if (!current) return

      const nextIntervals = current.intervals.map((interval) =>
        interval.startHHmm === startHHmm ? { ...interval, [field]: value } : interval,
      )

      queueSave({ ...current, intervals: nextIntervals })
    },
    [queueSave],
  )

  const addAction = useCallback(
    (intervalStartHHmm: string, action: { title: string; owner: string; dueHHmm: string }) => {
      const current = boardRef.current
      if (!current) return

      const now = new Date()
      const nextAction: SicAction = {
        id: `${intervalStartHHmm}-${Date.now().toString(36)}`,
        intervalStartHHmm,
        title: action.title,
        owner: action.owner,
        dueHHmm: action.dueHHmm,
        status: "open",
        createdAt: now,
        updatedAt: now,
      }

      queueSave({ ...current, actions: [...current.actions, nextAction] })
    },
    [queueSave],
  )

  const updateAction = useCallback(
    (actionId: string, patch: Partial<Pick<SicAction, "title" | "owner" | "dueHHmm" | "status">>) => {
      const current = boardRef.current
      if (!current) return

      const nextActions = current.actions.map((action) => {
        if (action.id !== actionId) return action

        const status =
          patch.status === "open" || patch.status === "doing" || patch.status === "done"
            ? patch.status
            : action.status

        return {
          ...action,
          title: typeof patch.title === "string" ? patch.title : action.title,
          owner: typeof patch.owner === "string" ? patch.owner : action.owner,
          dueHHmm: typeof patch.dueHHmm === "string" ? patch.dueHHmm : action.dueHHmm,
          status: status as SicActionStatus,
          updatedAt: new Date(),
        }
      })

      queueSave({ ...current, actions: nextActions })
    },
    [queueSave],
  )

  const deleteAction = useCallback(
    (actionId: string) => {
      const current = boardRef.current
      if (!current) return
      queueSave({ ...current, actions: current.actions.filter((action) => action.id !== actionId) })
    },
    [queueSave],
  )

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [])

  return {
    config,
    shiftConfig,
    board,
    boardId,
    loading: loadingConfig || loadingBoard,
    saving,
    saveError,
    setIntervalField,
    addAction,
    updateAction,
    deleteAction,
  }
}
