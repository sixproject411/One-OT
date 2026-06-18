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
  Unsubscribe,
} from 'firebase/firestore'
import { db } from '@/lib/firebase/config'
import { parseFirestoreDate } from '@/features/production-flow/data/shared/firestore-date-utils'

export interface ItemMapping {
  id: string
  // Legacy + RP Update (default)
  rpItemNo: string
  rpItemName: string
  rpLines: string[]
  // RP Awal
  rpAwalItemNo: string
  rpAwalItemName: string
  rpAwalLines: string[]
  lhpItemNo: string
  lhpItemName: string
  lhpLines: string[]
  createdAt: Date | null
}

interface ItemMappingFirestore {
  // Legacy + RP Update
  rpItemNo: string
  rpItemName: string
  rpLines: string[]
  // RP Awal
  rpAwalItemNo?: string
  rpAwalItemName?: string
  rpAwalLines?: string[]
  lhpItemNo: string
  lhpItemName: string
  lhpLines: string[]
  createdAt?: unknown
}

function collectionRef(projectId: string) {
  return collection(db, 'projects', projectId, 'productionFlowItemMappings')
}

function fromFirestore(id: string, data: ItemMappingFirestore): ItemMapping {
  return {
    id,
    rpItemNo: data.rpItemNo ?? '',
    rpItemName: data.rpItemName ?? '',
    rpLines: Array.isArray(data.rpLines) ? data.rpLines : [],
    rpAwalItemNo: data.rpAwalItemNo ?? '',
    rpAwalItemName: data.rpAwalItemName ?? '',
    rpAwalLines: Array.isArray(data.rpAwalLines) ? data.rpAwalLines : [],
    lhpItemNo: data.lhpItemNo ?? '',
    lhpItemName: data.lhpItemName ?? '',
    lhpLines: Array.isArray(data.lhpLines) ? data.lhpLines : [],
    createdAt: parseFirestoreDate(data.createdAt),
  }
}

export async function addItemMapping(
  projectId: string,
  mapping: Omit<ItemMapping, 'id' | 'createdAt'>,
): Promise<string> {
  const payload: ItemMappingFirestore = {
    ...mapping,
    createdAt: serverTimestamp(),
  }
  const ref = await addDoc(collectionRef(projectId), payload)
  return ref.id
}

export async function deleteItemMapping(
  projectId: string,
  id: string,
): Promise<void> {
  await deleteDoc(doc(collectionRef(projectId), id))
}

export function subscribeItemMappings(
  projectId: string,
  callback: (mappings: ItemMapping[]) => void,
): Unsubscribe {
  const q = query(collectionRef(projectId), orderBy('createdAt', 'asc'))
  return onSnapshot(q, (snap) => {
    const mappings = snap.docs.map((d) =>
      fromFirestore(d.id, d.data() as ItemMappingFirestore),
    )
    callback(mappings)
  })
}

export async function getItemMappings(projectId: string): Promise<ItemMapping[]> {
  const q = query(collectionRef(projectId), orderBy('createdAt', 'asc'))
  const snap = await getDocs(q)
  return snap.docs.map((d) =>
    fromFirestore(d.id, d.data() as ItemMappingFirestore),
  )
}
