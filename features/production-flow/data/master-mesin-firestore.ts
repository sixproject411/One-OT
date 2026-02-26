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
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore'
import { db } from '@/lib/firebase/config'
import { formatDateJakarta } from '@/features/production-flow/model/xlsx-preview-sanitizer'

// ── Types ──────────────────────────────────────────────────────────────────────

export interface MasterMesin {
  id: string
  mesinCode: string
  mesinName: string
  lineNumber: number
  mesinType: string
  sortOrder: number
  color: string
  isActive: boolean
  createdAt: string
  updatedAt: string
}

interface MasterMesinFirestore {
  mesinCode: string
  mesinName: string
  lineNumber: number
  mesinType: string
  sortOrder: number
  color: string
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export type MasterMesinFormData = Omit<MasterMesin, 'id' | 'createdAt' | 'updatedAt'>

// ── Helpers ────────────────────────────────────────────────────────────────────

const COLLECTION_NAME = 'productionFlowMasterMesins'

function collectionRef(projectId: string) {
  return collection(db, 'projects', projectId, COLLECTION_NAME)
}

function fromFirestore(id: string, data: MasterMesinFirestore): MasterMesin {
  return {
    id,
    mesinCode: data.mesinCode ?? '',
    mesinName: data.mesinName ?? '',
    lineNumber: typeof data.lineNumber === 'number' ? data.lineNumber : 0,
    mesinType: data.mesinType ?? '',
    sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 0,
    color: data.color ?? '',
    isActive: typeof data.isActive === 'boolean' ? data.isActive : true,
    createdAt: data.createdAt ?? '',
    updatedAt: data.updatedAt ?? '',
  }
}

// ── CRUD ───────────────────────────────────────────────────────────────────────

export async function addMasterMesin(
  projectId: string,
  data: MasterMesinFormData,
): Promise<{ id: string | null; error: string | null }> {
  const duplicate = await checkDuplicateMesinCode(projectId, data.mesinCode)
  if (duplicate) {
    return { id: null, error: `Kode mesin "${data.mesinCode}" sudah ada.` }
  }

  const now = formatDateJakarta(new Date())
  const payload: MasterMesinFirestore = {
    mesinCode: data.mesinCode.trim(),
    mesinName: data.mesinName.trim(),
    lineNumber: data.lineNumber,
    mesinType: data.mesinType.trim(),
    sortOrder: data.sortOrder,
    color: data.color,
    isActive: data.isActive,
    createdAt: now,
    updatedAt: now,
  }

  try {
    const ref = await addDoc(collectionRef(projectId), payload)
    return { id: ref.id, error: null }
  } catch (error) {
    console.error('addMasterMesin error:', error)
    return { id: null, error: 'Gagal menambah mesin. Silakan coba lagi.' }
  }
}

export async function updateMasterMesin(
  projectId: string,
  mesinId: string,
  data: MasterMesinFormData,
  originalMesinCode?: string,
): Promise<{ error: string | null }> {
  if (data.mesinCode !== originalMesinCode) {
    const duplicate = await checkDuplicateMesinCode(projectId, data.mesinCode)
    if (duplicate) {
      return { error: `Kode mesin "${data.mesinCode}" sudah ada.` }
    }
  }

  try {
    const docRef = doc(collectionRef(projectId), mesinId)
    await updateDoc(docRef, {
      mesinCode: data.mesinCode.trim(),
      mesinName: data.mesinName.trim(),
      lineNumber: data.lineNumber,
      mesinType: data.mesinType.trim(),
      sortOrder: data.sortOrder,
      color: data.color,
      isActive: data.isActive,
      updatedAt: formatDateJakarta(new Date()),
    })
    return { error: null }
  } catch (error) {
    console.error('updateMasterMesin error:', error)
    return { error: 'Gagal memperbarui mesin. Silakan coba lagi.' }
  }
}

export async function deleteMasterMesin(
  projectId: string,
  mesinId: string,
): Promise<{ error: string | null }> {
  try {
    await deleteDoc(doc(collectionRef(projectId), mesinId))
    return { error: null }
  } catch (error) {
    console.error('deleteMasterMesin error:', error)
    return { error: 'Gagal menghapus mesin. Silakan coba lagi.' }
  }
}

export function subscribeMasterMesins(
  projectId: string,
  callback: (mesins: MasterMesin[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const q = query(collectionRef(projectId), orderBy('sortOrder', 'asc'))
  return onSnapshot(q, {
    next: (snap) => {
      const mesins = snap.docs.map((d) =>
        fromFirestore(d.id, d.data() as MasterMesinFirestore),
      )
      callback(mesins)
    },
    error: (error) => {
      console.error('subscribeMasterMesins error:', error)
      callback([])
      onError?.(error)
    },
  })
}

export async function getMasterMesins(projectId: string): Promise<MasterMesin[]> {
  const q = query(collectionRef(projectId), orderBy('sortOrder', 'asc'))
  const snap = await getDocs(q)
  return snap.docs.map((d) =>
    fromFirestore(d.id, d.data() as MasterMesinFirestore),
  )
}

// ── Internal helpers ───────────────────────────────────────────────────────────

async function checkDuplicateMesinCode(
  projectId: string,
  mesinCode: string,
): Promise<boolean> {
  const q = query(collectionRef(projectId), where('mesinCode', '==', mesinCode.trim()))
  const snap = await getDocs(q)
  return !snap.empty
}

// ── Batch operations ───────────────────────────────────────────────────────────

/** Batch-update sortOrder for multiple mesins (used after drag & drop reorder) */
export async function batchUpdateSortOrders(
  projectId: string,
  updates: { id: string; sortOrder: number }[],
): Promise<{ error: string | null }> {
  if (updates.length === 0) return { error: null }

  try {
    const batch = writeBatch(db)
    const now = formatDateJakarta(new Date())
    for (const { id, sortOrder } of updates) {
      const docRef = doc(collectionRef(projectId), id)
      batch.update(docRef, { sortOrder, updatedAt: now })
    }
    await batch.commit()
    return { error: null }
  } catch (error) {
    console.error('batchUpdateSortOrders error:', error)
    return { error: 'Gagal menyimpan urutan mesin. Silakan coba lagi.' }
  }
}
