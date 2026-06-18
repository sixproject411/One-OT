import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  Unsubscribe,
} from 'firebase/firestore'
import { db } from '@/lib/firebase/config'
import { parseFirestoreDate } from '@/features/production-flow/data/shared/firestore-date-utils'

// ── Types ──────────────────────────────────────────────────────────────────────

export interface MasterItem {
  id: string
  itemNo: string
  itemName: string
  lines: number[]
  category: string
  isActive: boolean
  createdAt: Date | null
  updatedAt: Date | null
}

interface MasterItemFirestore {
  itemNo: string
  itemName: string
  lines: number[]
  category: string
  isActive: boolean
  createdAt?: unknown
  updatedAt?: unknown
}

export type MasterItemFormData = Omit<MasterItem, 'id' | 'createdAt' | 'updatedAt'>

// ── Helpers ────────────────────────────────────────────────────────────────────

const COLLECTION_NAME = 'productionFlowMasterItems'

function collectionRef(projectId: string) {
  return collection(db, 'projects', projectId, COLLECTION_NAME)
}

function fromFirestore(id: string, data: MasterItemFirestore): MasterItem {
  return {
    id,
    itemNo: data.itemNo ?? '',
    itemName: data.itemName ?? '',
    lines: Array.isArray(data.lines) ? data.lines : [],
    category: data.category ?? '',
    isActive: typeof data.isActive === 'boolean' ? data.isActive : true,
    createdAt: parseFirestoreDate(data.createdAt),
    updatedAt: parseFirestoreDate(data.updatedAt),
  }
}

// ── CRUD ───────────────────────────────────────────────────────────────────────

export async function addMasterItem(
  projectId: string,
  data: MasterItemFormData,
): Promise<{ id: string | null; error: string | null }> {
  const duplicate = await checkDuplicateItemNo(projectId, data.itemNo)
  if (duplicate) {
    return { id: null, error: `Item No "${data.itemNo}" sudah ada.` }
  }

  const payload: MasterItemFirestore = {
    itemNo: data.itemNo.trim(),
    itemName: data.itemName.trim(),
    lines: data.lines,
    category: data.category.trim(),
    isActive: data.isActive,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }

  try {
    const ref = await addDoc(collectionRef(projectId), payload)
    return { id: ref.id, error: null }
  } catch (error) {
    console.error('addMasterItem error:', error)
    return { id: null, error: 'Gagal menambah item. Silakan coba lagi.' }
  }
}

export async function updateMasterItem(
  projectId: string,
  itemId: string,
  data: MasterItemFormData,
  originalItemNo?: string,
): Promise<{ error: string | null }> {
  if (data.itemNo !== originalItemNo) {
    const duplicate = await checkDuplicateItemNo(projectId, data.itemNo)
    if (duplicate) {
      return { error: `Item No "${data.itemNo}" sudah ada.` }
    }
  }

  try {
    const docRef = doc(collectionRef(projectId), itemId)
    await updateDoc(docRef, {
      itemNo: data.itemNo.trim(),
      itemName: data.itemName.trim(),
      lines: data.lines,
      category: data.category.trim(),
      isActive: data.isActive,
      updatedAt: serverTimestamp(),
    })
    return { error: null }
  } catch (error) {
    console.error('updateMasterItem error:', error)
    return { error: 'Gagal memperbarui item. Silakan coba lagi.' }
  }
}

export async function deleteMasterItem(
  projectId: string,
  itemId: string,
): Promise<{ error: string | null }> {
  try {
    await deleteDoc(doc(collectionRef(projectId), itemId))
    return { error: null }
  } catch (error) {
    console.error('deleteMasterItem error:', error)
    return { error: 'Gagal menghapus item. Silakan coba lagi.' }
  }
}

export function subscribeMasterItems(
  projectId: string,
  callback: (items: MasterItem[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const q = query(collectionRef(projectId), orderBy('itemNo', 'asc'))
  return onSnapshot(q, {
    next: (snap) => {
      const items = snap.docs.map((d) =>
        fromFirestore(d.id, d.data() as MasterItemFirestore),
      )
      callback(items)
    },
    error: (error) => {
      console.error('subscribeMasterItems error:', error)
      callback([])
      onError?.(error)
    },
  })
}

export async function getMasterItems(projectId: string): Promise<MasterItem[]> {
  const q = query(collectionRef(projectId), orderBy('itemNo', 'asc'))
  const snap = await getDocs(q)
  return snap.docs.map((d) =>
    fromFirestore(d.id, d.data() as MasterItemFirestore),
  )
}

// ── Internal helpers ───────────────────────────────────────────────────────────

async function checkDuplicateItemNo(
  projectId: string,
  itemNo: string,
): Promise<boolean> {
  const q = query(collectionRef(projectId), where('itemNo', '==', itemNo.trim()))
  const snap = await getDocs(q)
  return !snap.empty
}
