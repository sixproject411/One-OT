import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  Unsubscribe,
} from 'firebase/firestore'
import { db } from '@/lib/firebase/config'
import { formatDateJakarta } from '@/features/production-flow/model/xlsx-preview-sanitizer'

export interface ItemMapping {
  id: string
  rpItemNo: string
  rpItemName: string
  lhpItemNo: string
  lhpItemName: string
  createdAt: string
}

interface ItemMappingFirestore {
  rpItemNo: string
  rpItemName: string
  lhpItemNo: string
  lhpItemName: string
  createdAt: string
}

function collectionRef(projectId: string) {
  return collection(db, 'projects', projectId, 'productionFlowItemMappings')
}

function fromFirestore(id: string, data: ItemMappingFirestore): ItemMapping {
  return {
    id,
    rpItemNo: data.rpItemNo ?? '',
    rpItemName: data.rpItemName ?? '',
    lhpItemNo: data.lhpItemNo ?? '',
    lhpItemName: data.lhpItemName ?? '',
    createdAt: data.createdAt ?? '',
  }
}

export async function addItemMapping(
  projectId: string,
  mapping: Omit<ItemMapping, 'id' | 'createdAt'>,
): Promise<string> {
  const payload: ItemMappingFirestore = {
    ...mapping,
    createdAt: formatDateJakarta(new Date()),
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
