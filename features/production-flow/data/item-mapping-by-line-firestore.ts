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
  writeBatch,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"
import { formatDateJakarta } from "@/features/production-flow/model/xlsx-preview-sanitizer"

export interface ItemMappingByLine {
  id: string
  lineCode: string
  rpItemNo: string
  rpItemName: string
  rpLines: string[]
  rpAwalItemNo: string
  rpAwalItemName: string
  rpAwalLines: string[]
  lhpItemNo: string
  lhpItemName: string
  lhpLines: string[]
  createdAt: string
}

interface ItemMappingByLineFirestore {
  lineCode: string
  rpItemNo: string
  rpItemName: string
  rpAwalItemNo: string
  rpAwalItemName: string
  lhpItemNo: string
  lhpItemName: string
  createdAt: string
}

function collectionRef(projectId: string) {
  return collection(db, "projects", projectId, "productionFlowItemMappingsByLine")
}

function normalizeLineCode(value: string): string {
  const normalized = value.trim().toUpperCase()
  const match = normalized.match(/LINE\s*0*(\d{1,2})/) ?? normalized.match(/^0*(\d{1,2})$/)
  if (!match) return normalized
  return String(Number(match[1])).padStart(2, "0")
}

function fromFirestore(id: string, data: ItemMappingByLineFirestore): ItemMappingByLine {
  const lineCode = normalizeLineCode(data.lineCode ?? "")
  return {
    id,
    lineCode,
    rpItemNo: data.rpItemNo ?? "",
    rpItemName: data.rpItemName ?? "",
    rpLines: lineCode ? [lineCode] : [],
    rpAwalItemNo: data.rpAwalItemNo ?? "",
    rpAwalItemName: data.rpAwalItemName ?? "",
    rpAwalLines: lineCode ? [lineCode] : [],
    lhpItemNo: data.lhpItemNo ?? "",
    lhpItemName: data.lhpItemName ?? "",
    lhpLines: lineCode ? [lineCode] : [],
    createdAt: data.createdAt ?? "",
  }
}

export async function addItemMappingByLine(
  projectId: string,
  mapping: Omit<ItemMappingByLine, "id" | "createdAt" | "rpLines" | "rpAwalLines" | "lhpLines">,
): Promise<string> {
  const payload: ItemMappingByLineFirestore = {
    lineCode: normalizeLineCode(mapping.lineCode),
    rpItemNo: mapping.rpItemNo,
    rpItemName: mapping.rpItemName,
    rpAwalItemNo: mapping.rpAwalItemNo,
    rpAwalItemName: mapping.rpAwalItemName,
    lhpItemNo: mapping.lhpItemNo,
    lhpItemName: mapping.lhpItemName,
    createdAt: formatDateJakarta(new Date()),
  }
  const ref = await addDoc(collectionRef(projectId), payload)
  return ref.id
}

export async function deleteItemMappingByLine(projectId: string, id: string): Promise<void> {
  await deleteDoc(doc(collectionRef(projectId), id))
}

export function subscribeItemMappingsByLine(
  projectId: string,
  callback: (mappings: ItemMappingByLine[]) => void,
): Unsubscribe {
  const q = query(collectionRef(projectId), orderBy("createdAt", "asc"))
  return onSnapshot(q, (snap) => {
    const mappings = snap.docs.map((d) => fromFirestore(d.id, d.data() as ItemMappingByLineFirestore))
    callback(mappings)
  })
}

export async function getItemMappingsByLine(projectId: string): Promise<ItemMappingByLine[]> {
  const q = query(collectionRef(projectId), orderBy("createdAt", "asc"))
  const snap = await getDocs(q)
  return snap.docs.map((d) => fromFirestore(d.id, d.data() as ItemMappingByLineFirestore))
}

export async function deleteAllItemMappingsByLine(projectId: string): Promise<{ deletedCount: number }> {
  const snap = await getDocs(collectionRef(projectId))
  if (snap.empty) {
    return { deletedCount: 0 }
  }

  const docs = snap.docs
  const chunkSize = 450
  for (let index = 0; index < docs.length; index += chunkSize) {
    const batch = writeBatch(db)
    const chunk = docs.slice(index, index + chunkSize)
    chunk.forEach((item) => {
      batch.delete(item.ref)
    })
    await batch.commit()
  }

  return { deletedCount: docs.length }
}
