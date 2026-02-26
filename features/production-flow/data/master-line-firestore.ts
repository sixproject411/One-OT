import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  where,
  Unsubscribe,
} from 'firebase/firestore'
import { db } from '@/lib/firebase/config'
import { formatDateJakarta } from '@/features/production-flow/model/xlsx-preview-sanitizer'

// ── Types ──────────────────────────────────────────────────────────────────────

export interface MasterLine {
  id: string
  lineNumber: number
  lineName: string
  category: string
  isActive: boolean
  createdAt: string
  updatedAt: string
}

interface MasterLineFirestore {
  lineNumber: number
  lineName: string
  category: string
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export type MasterLineFormData = Omit<MasterLine, 'id' | 'createdAt' | 'updatedAt'>

// ── Helpers ────────────────────────────────────────────────────────────────────

const COLLECTION_NAME = 'productionFlowMasterLines'

function collectionRef(projectId: string) {
  return collection(db, 'projects', projectId, COLLECTION_NAME)
}

function fromFirestore(id: string, data: MasterLineFirestore): MasterLine {
  return {
    id,
    lineNumber: typeof data.lineNumber === 'number' ? data.lineNumber : 0,
    lineName: data.lineName ?? '',
    category: data.category ?? '',
    isActive: typeof data.isActive === 'boolean' ? data.isActive : true,
    createdAt: data.createdAt ?? '',
    updatedAt: data.updatedAt ?? '',
  }
}

// ── CRUD ───────────────────────────────────────────────────────────────────────

export async function addMasterLine(
  projectId: string,
  data: MasterLineFormData,
): Promise<{ id: string | null; error: string | null }> {
  const duplicate = await checkDuplicateLineNumber(projectId, data.lineNumber)
  if (duplicate) {
    return { id: null, error: `LINE ${data.lineNumber} sudah ada.` }
  }

  const now = formatDateJakarta(new Date())
  const payload: MasterLineFirestore = {
    lineNumber: data.lineNumber,
    lineName: data.lineName.trim(),
    category: data.category.trim(),
    isActive: data.isActive,
    createdAt: now,
    updatedAt: now,
  }

  try {
    const ref = await addDoc(collectionRef(projectId), payload)
    return { id: ref.id, error: null }
  } catch (error) {
    console.error('addMasterLine error:', error)
    return { id: null, error: 'Gagal menambah LINE. Silakan coba lagi.' }
  }
}

export async function updateMasterLine(
  projectId: string,
  lineId: string,
  data: MasterLineFormData,
  originalLineNumber?: number,
): Promise<{ error: string | null }> {
  if (data.lineNumber !== originalLineNumber) {
    const duplicate = await checkDuplicateLineNumber(projectId, data.lineNumber)
    if (duplicate) {
      return { error: `LINE ${data.lineNumber} sudah ada.` }
    }
  }

  try {
    const docRef = doc(collectionRef(projectId), lineId)
    await updateDoc(docRef, {
      lineNumber: data.lineNumber,
      lineName: data.lineName.trim(),
      category: data.category.trim(),
      isActive: data.isActive,
      updatedAt: formatDateJakarta(new Date()),
    })
    return { error: null }
  } catch (error) {
    console.error('updateMasterLine error:', error)
    return { error: 'Gagal memperbarui LINE. Silakan coba lagi.' }
  }
}

export async function deleteMasterLine(
  projectId: string,
  lineId: string,
): Promise<{ error: string | null }> {
  try {
    await deleteDoc(doc(collectionRef(projectId), lineId))
    return { error: null }
  } catch (error) {
    console.error('deleteMasterLine error:', error)
    return { error: 'Gagal menghapus LINE. Silakan coba lagi.' }
  }
}

export function subscribeMasterLines(
  projectId: string,
  callback: (lines: MasterLine[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const q = query(collectionRef(projectId), orderBy('lineNumber', 'asc'))
  return onSnapshot(q, {
    next: (snap) => {
      const lines = snap.docs.map((d) =>
        fromFirestore(d.id, d.data() as MasterLineFirestore),
      )
      callback(lines)
    },
    error: (error) => {
      console.error('subscribeMasterLines error:', error)
      callback([])
      onError?.(error)
    },
  })
}

export async function getMasterLines(projectId: string): Promise<MasterLine[]> {
  const q = query(collectionRef(projectId), orderBy('lineNumber', 'asc'))
  const snap = await getDocs(q)
  return snap.docs.map((d) =>
    fromFirestore(d.id, d.data() as MasterLineFirestore),
  )
}

// ── Internal helpers ───────────────────────────────────────────────────────────

async function checkDuplicateLineNumber(
  projectId: string,
  lineNumber: number,
): Promise<boolean> {
  const q = query(collectionRef(projectId), where('lineNumber', '==', lineNumber))
  const snap = await getDocs(q)
  return !snap.empty
}
