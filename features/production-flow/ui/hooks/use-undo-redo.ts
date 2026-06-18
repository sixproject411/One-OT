"use client"

import { useCallback, useMemo, useRef, useState } from "react"

interface UseUndoRedoOptions<T> {
  limit?: number
  getSignature: (state: T) => string
}

interface UseUndoRedoReturn<T> {
  canUndo: boolean
  canRedo: boolean
  reset: (state: T) => void
  commit: (state: T) => void
  undo: () => T | null
  redo: () => T | null
}

export function useUndoRedo<T>({
  limit = 50,
  getSignature,
}: UseUndoRedoOptions<T>): UseUndoRedoReturn<T> {
  const [past, setPast] = useState<T[]>([])
  const [present, setPresent] = useState<T | null>(null)
  const [future, setFuture] = useState<T[]>([])

  const pastRef = useRef<T[]>([])
  const presentRef = useRef<T | null>(null)
  const futureRef = useRef<T[]>([])

  const syncState = useCallback(() => {
    setPast([...pastRef.current])
    setPresent(presentRef.current)
    setFuture([...futureRef.current])
  }, [])

  const canUndo = useMemo(() => past.length > 0 && present !== null, [past.length, present])
  const canRedo = useMemo(() => future.length > 0 && present !== null, [future.length, present])

  const reset = useCallback((state: T) => {
    pastRef.current = []
    futureRef.current = []
    presentRef.current = state
    syncState()
  }, [syncState])

  const commit = useCallback(
    (state: T) => {
      const currentPresent = presentRef.current

      if (currentPresent === null) {
        pastRef.current = []
        futureRef.current = []
        presentRef.current = state
        syncState()
        return
      }

      if (getSignature(currentPresent) === getSignature(state)) {
        return
      }

      const nextPast = [...pastRef.current, currentPresent]
      pastRef.current = nextPast.length > limit ? nextPast.slice(nextPast.length - limit) : nextPast
      presentRef.current = state
      futureRef.current = []
      syncState()
    },
    [getSignature, limit, syncState],
  )

  const undo = useCallback((): T | null => {
    if (pastRef.current.length === 0) return null

    const previous = pastRef.current[pastRef.current.length - 1]
    const currentPresent = presentRef.current

    pastRef.current = pastRef.current.slice(0, -1)
    presentRef.current = previous
    if (currentPresent !== null) {
      futureRef.current = [currentPresent, ...futureRef.current]
    }

    syncState()
    return previous
  }, [syncState])

  const redo = useCallback((): T | null => {
    if (futureRef.current.length === 0) return null

    const next = futureRef.current[0]
    const currentPresent = presentRef.current

    if (currentPresent !== null) {
      const nextPast = [...pastRef.current, currentPresent]
      pastRef.current = nextPast.length > limit ? nextPast.slice(nextPast.length - limit) : nextPast
    }

    presentRef.current = next
    futureRef.current = futureRef.current.slice(1)

    syncState()
    return next
  }, [limit, syncState])

  return {
    canUndo,
    canRedo,
    reset,
    commit,
    undo,
    redo,
  }
}
