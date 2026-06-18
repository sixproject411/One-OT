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
import { sanitizeMonthKey } from "@/features/production-flow/data/shared/month-key-utils"
import type { MppItemSourceKey } from "@/features/production-flow/input/config"

export type { MppItemSourceKey }

export interface MppItemMapping {
  id: string
  lineCode: string
  sourceKey: MppItemSourceKey
  itemNo: string
  itemName: string
  masterItemId: string
  masterItemNo: string
  masterItemName: string
  monthKey: string
  createdAt: Date | null
}

interface MppItemMappingFirestore {
  lineCode: string
  sourceKey: MppItemSourceKey
  itemNo: string
  itemName: string
  masterItemId: string
  masterItemNo: string
  masterItemName: string
  monthKey: string
  createdAt?: unknown
}

export interface MppItemMappingInput {
  lineCode: string
  sourceKey: MppItemSourceKey
  itemNo: string
  itemName: string
  masterItemId: string
  masterItemNo: string
  masterItemName: string
}

export interface MppItemMappingPatch {
  lineCode?: string
  sourceKey?: MppItemSourceKey
  itemNo?: string
  itemName?: string
  masterItemId?: string
  masterItemNo?: string
  masterItemName?: string
}

const COLLECTION_NAME = "productionFlowMppItemMappings"

function collectionRef(projectId: string) {
  return collection(db, "projects", projectId, COLLECTION_NAME)
}

function normalizeLineCode(value: string): string {
  const normalized = value.trim().toUpperCase()
  const match = normalized.match(/LINE\s*0*(\d{1,2})/) ?? normalized.match(/^0*(\d{1,2})$/)
  if (!match) return normalized
  return String(Number(match[1])).padStart(2, "0")
}

function normalizeSourceKey(value: string): MppItemSourceKey {
  return value === "real" ? "real" : "rencana"
}

function fromFirestore(id: string, data: MppItemMappingFirestore): MppItemMapping {
  return {
    id,
    lineCode: normalizeLineCode(data.lineCode ?? ""),
    sourceKey: normalizeSourceKey(data.sourceKey ?? "rencana"),
    itemNo: data.itemNo ?? "",
    itemName: data.itemName ?? "",
    masterItemId: data.masterItemId ?? "",
    masterItemNo: data.masterItemNo ?? "",
    masterItemName: data.masterItemName ?? "",
    monthKey: data.monthKey ?? "",
    createdAt: parseFirestoreDate(data.createdAt),
  }
}

function buildQuery(projectId: string, monthKey: string, sourceKey?: MppItemSourceKey) {
  const filters = [where("monthKey", "==", monthKey)]
  if (sourceKey) {
    filters.push(where("sourceKey", "==", sourceKey))
  }
  return query(collectionRef(projectId), ...filters, orderBy("createdAt", "asc"))
}

export async function addMppItemMapping(
  projectId: string,
  monthKey: string,
  mapping: MppItemMappingInput,
): Promise<string> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    throw new Error("Month tidak valid. Gunakan format YYYY-MM.")
  }

  const payload: MppItemMappingFirestore = {
    lineCode: normalizeLineCode(mapping.lineCode),
    sourceKey: normalizeSourceKey(mapping.sourceKey),
    itemNo: mapping.itemNo.trim(),
    itemName: mapping.itemName.trim(),
    masterItemId: mapping.masterItemId.trim(),
    masterItemNo: mapping.masterItemNo.trim(),
    masterItemName: mapping.masterItemName.trim(),
    monthKey: normalizedMonthKey,
    createdAt: serverTimestamp(),
  }

  const ref = await addDoc(collectionRef(projectId), payload)
  return ref.id
}

export async function deleteMppItemMapping(projectId: string, _monthKey: string, id: string): Promise<void> {
  await deleteDoc(doc(collectionRef(projectId), id))
}

export async function updateMppItemMapping(
  projectId: string,
  _monthKey: string,
  id: string,
  patch: MppItemMappingPatch,
): Promise<void> {
  const payload = Object.fromEntries(
    Object.entries(patch).map(([key, value]) => [key, typeof value === "string" ? value : ""]),
  )
  if (typeof patch.lineCode === "string") {
    payload.lineCode = normalizeLineCode(patch.lineCode)
  }
  if (typeof patch.sourceKey === "string") {
    payload.sourceKey = normalizeSourceKey(patch.sourceKey)
  }
  await updateDoc(doc(collectionRef(projectId), id), payload)
}

export async function updateMppItemMappingsBatch(
  projectId: string,
  _monthKey: string,
  updates: Array<{ id: string; patch: MppItemMappingPatch }>,
): Promise<void> {
  if (updates.length === 0) return
  const batch = writeBatch(db)
  updates.forEach(({ id, patch }) => {
    const payload = Object.fromEntries(
      Object.entries(patch).map(([key, value]) => [key, typeof value === "string" ? value : ""]),
    )
    if (typeof patch.lineCode === "string") {
      payload.lineCode = normalizeLineCode(patch.lineCode)
    }
    if (typeof patch.sourceKey === "string") {
      payload.sourceKey = normalizeSourceKey(patch.sourceKey)
    }
    batch.update(doc(collectionRef(projectId), id), payload)
  })
  await batch.commit()
}

export function subscribeMppItemMappings(
  projectId: string,
  monthKey: string,
  callback: (mappings: MppItemMapping[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    callback([])
    return () => {}
  }

  const q = buildQuery(projectId, normalizedMonthKey)
  return onSnapshot(
    q,
    (snap) => {
      const mappings = snap.docs.map((d) => fromFirestore(d.id, d.data() as MppItemMappingFirestore))
      callback(mappings)
    },
    (error) => onError?.(error),
  )
}

export async function getMppItemMappings(projectId: string, monthKey: string): Promise<MppItemMapping[]> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) return []

  const snap = await getDocs(buildQuery(projectId, normalizedMonthKey))
  return snap.docs.map((d) => fromFirestore(d.id, d.data() as MppItemMappingFirestore))
}

export function subscribeMppItemMappingsBySource(
  projectId: string,
  monthKey: string,
  sourceKey: MppItemSourceKey,
  callback: (mappings: MppItemMapping[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    callback([])
    return () => {}
  }

  const q = buildQuery(projectId, normalizedMonthKey, sourceKey)
  return onSnapshot(
    q,
    (snap) => {
      const mappings = snap.docs.map((d) => fromFirestore(d.id, d.data() as MppItemMappingFirestore))
      callback(mappings)
    },
    (error) => onError?.(error),
  )
}

export async function getMppItemMappingsBySource(
  projectId: string,
  monthKey: string,
  sourceKey: MppItemSourceKey,
): Promise<MppItemMapping[]> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) return []

  const snap = await getDocs(buildQuery(projectId, normalizedMonthKey, sourceKey))
  return snap.docs.map((d) => fromFirestore(d.id, d.data() as MppItemMappingFirestore))
}

export async function deleteAllMppItemMappings(projectId: string, monthKey: string): Promise<{ deletedCount: number }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) return { deletedCount: 0 }

  const snap = await getDocs(query(collectionRef(projectId), where("monthKey", "==", normalizedMonthKey)))
  if (snap.empty) return { deletedCount: 0 }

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
