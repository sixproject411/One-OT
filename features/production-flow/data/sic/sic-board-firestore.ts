import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Unsubscribe,
  where,
} from 'firebase/firestore'

import {
  type SicAction,
  type SicActionStatus,
  type SicBoard,
  type SicInterval,
  type SicShiftId,
} from '@/features/production-flow/data/shared/sic-types'
import { db } from '@/lib/firebase/config'

const COLLECTION_NAME = 'productionFlowSicBoards'

export interface SaveSicBoardInput {
  dateKey: string
  shiftId: SicShiftId
  lineNumber: number
  intervalMinutes: number
  shiftStartHHmm: string
  shiftEndHHmm: string
  intervals: SicInterval[]
  actions: SicAction[]
  updatedBy: {
    uid: string
    fullName: string
  } | null
}

function docRef(projectId: string, boardId: string) {
  return doc(db, 'projects', projectId, COLLECTION_NAME, boardId)
}

function parseNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function parseDate(value: unknown): Date | null {
  if (value instanceof Date) return value
  if (value && typeof value === 'object' && 'toDate' in value) {
    try {
      const parsed = (value as { toDate: () => Date }).toDate()
      return parsed instanceof Date ? parsed : null
    } catch {
      return null
    }
  }
  return null
}

function parseActionStatus(value: unknown): SicActionStatus {
  return value === 'doing' || value === 'done' ? value : 'open'
}

function parseIntervals(raw: unknown): SicInterval[] {
  if (!Array.isArray(raw)) return []

  return raw.map((interval) => {
    const source = interval && typeof interval === 'object' ? (interval as Record<string, unknown>) : {}
    return {
      startHHmm: typeof source.startHHmm === 'string' ? source.startHHmm : '',
      targetQty: parseNumber(source.targetQty),
      actualQty: parseNumber(source.actualQty),
      downtimeMin: parseNumber(source.downtimeMin),
      scrapQty: parseNumber(source.scrapQty),
      reasonCode: typeof source.reasonCode === 'string' ? source.reasonCode : '',
      notes: typeof source.notes === 'string' ? source.notes : '',
    }
  }).filter((interval) => interval.startHHmm)
}

function parseActions(raw: unknown): SicAction[] {
  if (!Array.isArray(raw)) return []

  return raw.map((action) => {
    const source = action && typeof action === 'object' ? (action as Record<string, unknown>) : {}
    return {
      id: typeof source.id === 'string' ? source.id : '',
      intervalStartHHmm: typeof source.intervalStartHHmm === 'string' ? source.intervalStartHHmm : '',
      title: typeof source.title === 'string' ? source.title : '',
      owner: typeof source.owner === 'string' ? source.owner : '',
      dueHHmm: typeof source.dueHHmm === 'string' ? source.dueHHmm : '',
      status: parseActionStatus(source.status),
      createdAt: parseDate(source.createdAt),
      updatedAt: parseDate(source.updatedAt),
    }
  }).filter((action) => action.id && action.intervalStartHHmm)
}

function parseBoard(boardId: string, data: Record<string, unknown>): SicBoard {
  const updatedBySource =
    data.updatedBy && typeof data.updatedBy === 'object' ? (data.updatedBy as Record<string, unknown>) : null

  return {
    id: boardId,
    dateKey: typeof data.dateKey === 'string' ? data.dateKey : '',
    shiftId: data.shiftId === 'S2' || data.shiftId === 'S3' ? data.shiftId : 'S1',
    lineNumber: typeof data.lineNumber === 'number' ? data.lineNumber : 0,
    intervalMinutes: typeof data.intervalMinutes === 'number' ? data.intervalMinutes : 60,
    shiftStartHHmm: typeof data.shiftStartHHmm === 'string' ? data.shiftStartHHmm : '06:00',
    shiftEndHHmm: typeof data.shiftEndHHmm === 'string' ? data.shiftEndHHmm : '14:00',
    intervals: parseIntervals(data.intervals),
    actions: parseActions(data.actions),
    updatedAt: parseDate(data.updatedAt),
    updatedBy: updatedBySource
      ? {
          uid: typeof updatedBySource.uid === 'string' ? updatedBySource.uid : '',
          fullName: typeof updatedBySource.fullName === 'string' ? updatedBySource.fullName : '',
        }
      : null,
  }
}

export function buildSicBoardId(dateKey: string, shiftId: SicShiftId, lineNumber: number) {
  return `${dateKey}_${shiftId}_LINE${String(lineNumber).padStart(2, '0')}`
}

export async function saveSicBoard(
  projectId: string,
  boardId: string,
  payload: SaveSicBoardInput,
): Promise<{ error: string | null }> {
  try {
    await setDoc(docRef(projectId, boardId), {
      ...payload,
      actions: payload.actions.map((action) => ({
        ...action,
        createdAt: action.createdAt ?? serverTimestamp(),
        updatedAt: serverTimestamp(),
      })),
      updatedAt: serverTimestamp(),
    }, { merge: true })

    return { error: null }
  } catch (error) {
    console.error('saveSicBoard error:', error)
    return { error: 'Gagal menyimpan board SIC.' }
  }
}

export function subscribeSicBoard(
  projectId: string,
  boardId: string,
  callback: (board: SicBoard | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(docRef(projectId, boardId), {
    next: (snap) => {
      if (!snap.exists()) {
        callback(null)
        return
      }
      callback(parseBoard(boardId, snap.data() as Record<string, unknown>))
    },
    error: (error) => {
      console.error('subscribeSicBoard error:', error)
      callback(null)
      onError?.(error)
    },
  })
}

export async function getSicBoard(projectId: string, boardId: string): Promise<SicBoard | null> {
  const snap = await getDoc(docRef(projectId, boardId))
  if (!snap.exists()) return null
  return parseBoard(boardId, snap.data() as Record<string, unknown>)
}

export async function deleteSicBoard(projectId: string, boardId: string): Promise<{ error: string | null }> {
  try {
    await deleteDoc(docRef(projectId, boardId))
    return { error: null }
  } catch (error) {
    console.error('deleteSicBoard error:', error)
    return { error: 'Gagal menghapus board SIC.' }
  }
}

export async function listSicBoardsByDateRange(
  projectId: string,
  fromDateKey: string,
  toDateKey: string,
): Promise<SicBoard[]> {
  try {
    const ref = collection(db, 'projects', projectId, COLLECTION_NAME)
    const q = query(
      ref,
      where('dateKey', '>=', fromDateKey),
      where('dateKey', '<=', toDateKey),
      orderBy('dateKey', 'asc'),
    )

    const snap = await getDocs(q)
    return snap.docs.map((item) => parseBoard(item.id, item.data() as Record<string, unknown>))
  } catch (error) {
    console.error('listSicBoardsByDateRange error:', error)
    return []
  }
}
