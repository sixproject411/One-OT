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
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"
import { parseFirestoreDate } from "@/features/production-flow/data/shared/firestore-date-utils"

export interface ItemMappingByLine {
  id: string
  lineCode: string
  groupName: string
  rpItemNos: string[]
  rpItemNames: string[]
  rpItemNo: string
  rpItemName: string
  rpLines: string[]
  rpAwalItemNos: string[]
  rpAwalItemNames: string[]
  rpAwalItemNo: string
  rpAwalItemName: string
  rpAwalLines: string[]
  lhpItemNos: string[]
  lhpItemNames: string[]
  lhpItemNo: string
  lhpItemName: string
  lhpLines: string[]
  monthKey: string
  createdAt: Date | null
}

interface ItemMappingByLineFirestore {
  lineCode: string
  groupName?: string
  rpItemNos?: string[]
  rpItemNames?: string[]
  rpItemNo: string
  rpItemName: string
  rpAwalItemNos?: string[]
  rpAwalItemNames?: string[]
  rpAwalItemNo: string
  rpAwalItemName: string
  lhpItemNos?: string[]
  lhpItemNames?: string[]
  lhpItemNo: string
  lhpItemName: string
  monthKey: string
  createdAt?: unknown
}

export interface ItemMappingByLinePatch {
  lineCode?: string
  groupName?: string
  rpItemNos?: string[]
  rpItemNames?: string[]
  rpItemNo?: string
  rpItemName?: string
  rpAwalItemNos?: string[]
  rpAwalItemNames?: string[]
  rpAwalItemNo?: string
  rpAwalItemName?: string
  lhpItemNos?: string[]
  lhpItemNames?: string[]
  lhpItemNo?: string
  lhpItemName?: string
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

function normalizeStringArray(values: unknown): string[] {
  if (!Array.isArray(values)) return []
  return values
    .map((value) => (typeof value === "string" ? value.trim() : ""))
    .filter(Boolean)
}

function pickFirst(values: string[], fallback: string): string {
  return values[0] ?? fallback ?? ""
}

function sanitizePatchValue(value: unknown): string | string[] {
  if (Array.isArray(value)) return normalizeStringArray(value)
  return typeof value === "string" ? value : ""
}

function enrichGroupPatch(input: ItemMappingByLinePatch): Record<string, string | string[]> {
  const payload = Object.fromEntries(
    Object.entries(input).map(([key, value]) => [key, sanitizePatchValue(value)]),
  ) as Record<string, string | string[]>

  if ("lineCode" in input) {
    payload.lineCode = normalizeLineCode(String(payload.lineCode ?? ""))
  }

  if ("rpItemNos" in input) {
    const values = normalizeStringArray(payload.rpItemNos)
    payload.rpItemNos = values
    payload.rpItemNo = pickFirst(values, "")
  }
  if ("rpItemNames" in input) {
    const values = normalizeStringArray(payload.rpItemNames)
    payload.rpItemNames = values
    payload.rpItemName = pickFirst(values, "")
  }

  if ("rpAwalItemNos" in input) {
    const values = normalizeStringArray(payload.rpAwalItemNos)
    payload.rpAwalItemNos = values
    payload.rpAwalItemNo = pickFirst(values, "")
  }
  if ("rpAwalItemNames" in input) {
    const values = normalizeStringArray(payload.rpAwalItemNames)
    payload.rpAwalItemNames = values
    payload.rpAwalItemName = pickFirst(values, "")
  }

  if ("lhpItemNos" in input) {
    const values = normalizeStringArray(payload.lhpItemNos)
    payload.lhpItemNos = values
    payload.lhpItemNo = pickFirst(values, "")
  }
  if ("lhpItemNames" in input) {
    const values = normalizeStringArray(payload.lhpItemNames)
    payload.lhpItemNames = values
    payload.lhpItemName = pickFirst(values, "")
  }

  return payload
}

function fromFirestore(id: string, data: ItemMappingByLineFirestore): ItemMappingByLine {
  const lineCode = normalizeLineCode(data.lineCode ?? "")
  const rpItemNos = normalizeStringArray(data.rpItemNos).length > 0
    ? normalizeStringArray(data.rpItemNos)
    : (data.rpItemNo ? [data.rpItemNo] : [])
  const rpItemNames = normalizeStringArray(data.rpItemNames).length > 0
    ? normalizeStringArray(data.rpItemNames)
    : (data.rpItemName ? [data.rpItemName] : [])
  const rpAwalItemNos = normalizeStringArray(data.rpAwalItemNos).length > 0
    ? normalizeStringArray(data.rpAwalItemNos)
    : (data.rpAwalItemNo ? [data.rpAwalItemNo] : [])
  const rpAwalItemNames = normalizeStringArray(data.rpAwalItemNames).length > 0
    ? normalizeStringArray(data.rpAwalItemNames)
    : (data.rpAwalItemName ? [data.rpAwalItemName] : [])
  const lhpItemNos = normalizeStringArray(data.lhpItemNos).length > 0
    ? normalizeStringArray(data.lhpItemNos)
    : (data.lhpItemNo ? [data.lhpItemNo] : [])
  const lhpItemNames = normalizeStringArray(data.lhpItemNames).length > 0
    ? normalizeStringArray(data.lhpItemNames)
    : (data.lhpItemName ? [data.lhpItemName] : [])

  return {
    id,
    lineCode,
    groupName: (data.groupName ?? "").trim() || "Group",
    rpItemNos,
    rpItemNames,
    rpItemNo: pickFirst(rpItemNos, data.rpItemNo ?? ""),
    rpItemName: pickFirst(rpItemNames, data.rpItemName ?? ""),
    rpLines: lineCode ? [lineCode] : [],
    rpAwalItemNos,
    rpAwalItemNames,
    rpAwalItemNo: pickFirst(rpAwalItemNos, data.rpAwalItemNo ?? ""),
    rpAwalItemName: pickFirst(rpAwalItemNames, data.rpAwalItemName ?? ""),
    rpAwalLines: lineCode ? [lineCode] : [],
    lhpItemNos,
    lhpItemNames,
    lhpItemNo: pickFirst(lhpItemNos, data.lhpItemNo ?? ""),
    lhpItemName: pickFirst(lhpItemNames, data.lhpItemName ?? ""),
    lhpLines: lineCode ? [lineCode] : [],
    monthKey: data.monthKey ?? "",
    createdAt: parseFirestoreDate(data.createdAt),
  }
}

export async function addItemMappingByLine(
  projectId: string,
  monthKey: string,
  mapping: Omit<ItemMappingByLine, "id" | "createdAt" | "rpLines" | "rpAwalLines" | "lhpLines" | "monthKey">,
): Promise<string> {
  const rpItemNos = mapping.rpItemNos?.length ? mapping.rpItemNos : (mapping.rpItemNo ? [mapping.rpItemNo] : [])
  const rpItemNames = mapping.rpItemNames?.length ? mapping.rpItemNames : (mapping.rpItemName ? [mapping.rpItemName] : [])
  const rpAwalItemNos = mapping.rpAwalItemNos?.length ? mapping.rpAwalItemNos : (mapping.rpAwalItemNo ? [mapping.rpAwalItemNo] : [])
  const rpAwalItemNames = mapping.rpAwalItemNames?.length ? mapping.rpAwalItemNames : (mapping.rpAwalItemName ? [mapping.rpAwalItemName] : [])
  const lhpItemNos = mapping.lhpItemNos?.length ? mapping.lhpItemNos : (mapping.lhpItemNo ? [mapping.lhpItemNo] : [])
  const lhpItemNames = mapping.lhpItemNames?.length ? mapping.lhpItemNames : (mapping.lhpItemName ? [mapping.lhpItemName] : [])

  const payload: ItemMappingByLineFirestore = {
    lineCode: normalizeLineCode(mapping.lineCode),
    groupName: mapping.groupName?.trim() || "Group",
    rpItemNos,
    rpItemNames,
    rpItemNo: pickFirst(rpItemNos, ""),
    rpItemName: pickFirst(rpItemNames, ""),
    rpAwalItemNos,
    rpAwalItemNames,
    rpAwalItemNo: pickFirst(rpAwalItemNos, ""),
    rpAwalItemName: pickFirst(rpAwalItemNames, ""),
    lhpItemNos,
    lhpItemNames,
    lhpItemNo: pickFirst(lhpItemNos, ""),
    lhpItemName: pickFirst(lhpItemNames, ""),
    monthKey,
    createdAt: serverTimestamp(),
  }
  const ref = await addDoc(collectionRef(projectId), payload)
  return ref.id
}

export async function deleteItemMappingByLine(projectId: string, _monthKey: string, id: string): Promise<void> {
  await deleteDoc(doc(collectionRef(projectId), id))
}

export async function updateItemMappingByLine(
  projectId: string,
  _monthKey: string,
  id: string,
  patch: ItemMappingByLinePatch,
): Promise<void> {
  const payload = enrichGroupPatch(patch)
  await updateDoc(doc(collectionRef(projectId), id), payload)
}

export async function updateItemMappingsByLineBatch(
  projectId: string,
  _monthKey: string,
  updates: Array<{ id: string; patch: ItemMappingByLinePatch }>,
): Promise<void> {
  if (updates.length === 0) return
  const batch = writeBatch(db)
  updates.forEach(({ id, patch }) => {
    const payload = enrichGroupPatch(patch)
    batch.update(doc(collectionRef(projectId), id), payload)
  })
  await batch.commit()
}

export async function addItemMappingGroup(
  projectId: string,
  monthKey: string,
  mapping: {
    lineCode: string
    groupName: string
    rpItemNos: string[]
    rpItemNames: string[]
    rpAwalItemNos: string[]
    rpAwalItemNames: string[]
    lhpItemNos: string[]
    lhpItemNames: string[]
  },
): Promise<string> {
  return addItemMappingByLine(projectId, monthKey, {
    lineCode: mapping.lineCode,
    groupName: mapping.groupName,
    rpItemNos: mapping.rpItemNos,
    rpItemNames: mapping.rpItemNames,
    rpItemNo: "",
    rpItemName: "",
    rpAwalItemNos: mapping.rpAwalItemNos,
    rpAwalItemNames: mapping.rpAwalItemNames,
    rpAwalItemNo: "",
    rpAwalItemName: "",
    lhpItemNos: mapping.lhpItemNos,
    lhpItemNames: mapping.lhpItemNames,
    lhpItemNo: "",
    lhpItemName: "",
  })
}

export async function updateItemMappingGroup(
  projectId: string,
  monthKey: string,
  id: string,
  patch: ItemMappingByLinePatch,
): Promise<void> {
  await updateItemMappingByLine(projectId, monthKey, id, patch)
}

export async function deleteItemMappingGroup(projectId: string, monthKey: string, id: string): Promise<void> {
  await deleteItemMappingByLine(projectId, monthKey, id)
}

export async function deleteAllItemMappingGroups(projectId: string, monthKey: string): Promise<{ deletedCount: number }> {
  return deleteAllItemMappingsByLine(projectId, monthKey)
}

export function subscribeItemMappingGroups(
  projectId: string,
  monthKey: string,
  callback: (mappings: ItemMappingByLine[]) => void,
): Unsubscribe {
  return subscribeItemMappingsByLine(projectId, monthKey, callback)
}

export function subscribeItemMappingsByLine(
  projectId: string,
  monthKey: string,
  callback: (mappings: ItemMappingByLine[]) => void,
): Unsubscribe {
  const q = query(
    collectionRef(projectId),
    where("monthKey", "==", monthKey),
    orderBy("createdAt", "asc"),
  )
  return onSnapshot(q, (snap) => {
    const mappings = snap.docs.map((d) => fromFirestore(d.id, d.data() as ItemMappingByLineFirestore))
    callback(mappings)
  })
}

export async function getItemMappingsByLine(projectId: string, monthKey: string): Promise<ItemMappingByLine[]> {
  const q = query(
    collectionRef(projectId),
    where("monthKey", "==", monthKey),
    orderBy("createdAt", "asc"),
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => fromFirestore(d.id, d.data() as ItemMappingByLineFirestore))
}

export async function deleteAllItemMappingsByLine(projectId: string, monthKey: string): Promise<{ deletedCount: number }> {
  const q = query(collectionRef(projectId), where("monthKey", "==", monthKey))
  const snap = await getDocs(q)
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
