import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"
import { parseFirestoreDate } from "@/features/quick-attendance/data/firestore-date-utils"

export type AllocationGroupName = "NORMAL" | "SUPPORT" | "OTHER" | "EXTERNAL"

export interface AllocationType {
  id: string
  code: string
  label: string
  groupName: AllocationGroupName
  requiresTargetLine: boolean
  requiresNote: boolean
  countsAsInline: boolean
  countsAsOtherAllocation: boolean
  isActive: boolean
  sortOrder: number
  createdAt: Date | null
  updatedAt: Date | null
}

interface AllocationTypeFirestore {
  code: string
  label: string
  groupName: AllocationGroupName
  requiresTargetLine: boolean
  requiresNote: boolean
  countsAsInline: boolean
  countsAsOtherAllocation: boolean
  isActive: boolean
  sortOrder: number
  createdAt?: unknown
  updatedAt?: unknown
}

export interface AllocationTypeSeedInput {
  code: string
  label: string
  groupName: AllocationGroupName
  requiresTargetLine?: boolean
  requiresNote?: boolean
  countsAsInline?: boolean
  countsAsOtherAllocation?: boolean
  isActive?: boolean
  sortOrder?: number
}

const COLLECTION_NAME = "quickAttendanceAllocationTypes"

function collectionRef(projectId: string) {
  return collection(db, "projects", projectId, COLLECTION_NAME)
}

function docRef(projectId: string, code: string) {
  return doc(collectionRef(projectId), code.trim().toUpperCase())
}

function fromFirestore(id: string, data: AllocationTypeFirestore): AllocationType {
  return {
    id,
    code: typeof data.code === "string" ? data.code : id,
    label: typeof data.label === "string" ? data.label : "",
    groupName: data.groupName,
    requiresTargetLine:
      typeof data.requiresTargetLine === "boolean" ? data.requiresTargetLine : false,
    requiresNote: typeof data.requiresNote === "boolean" ? data.requiresNote : false,
    countsAsInline:
      typeof data.countsAsInline === "boolean" ? data.countsAsInline : false,
    countsAsOtherAllocation:
      typeof data.countsAsOtherAllocation === "boolean"
        ? data.countsAsOtherAllocation
        : false,
    isActive: typeof data.isActive === "boolean" ? data.isActive : true,
    sortOrder: typeof data.sortOrder === "number" ? data.sortOrder : 0,
    createdAt: parseFirestoreDate(data.createdAt),
    updatedAt: parseFirestoreDate(data.updatedAt),
  }
}

export async function saveAllocationType(
  projectId: string,
  data: AllocationTypeSeedInput,
): Promise<{ error: string | null }> {
  const code = data.code.trim().toUpperCase()
  if (!code || !data.label.trim()) {
    return { error: "Kode dan label kegiatan wajib diisi." }
  }

  try {
    const existing = await getDoc(docRef(projectId, code))
    await setDoc(
      docRef(projectId, code),
      {
        code,
        label: data.label.trim(),
        groupName: data.groupName,
        requiresTargetLine: data.requiresTargetLine ?? false,
        requiresNote: data.requiresNote ?? false,
        countsAsInline: data.countsAsInline ?? false,
        countsAsOtherAllocation: data.countsAsOtherAllocation ?? false,
        isActive: data.isActive ?? true,
        sortOrder: data.sortOrder ?? 0,
        createdAt: existing.exists() ? existing.data().createdAt ?? serverTimestamp() : serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    )
    return { error: null }
  } catch (error) {
    console.error("saveAllocationType error:", error)
    return { error: "Gagal menyimpan kategori kegiatan." }
  }
}

export async function getAllocationType(
  projectId: string,
  code: string,
): Promise<AllocationType | null> {
  const snapshot = await getDoc(docRef(projectId, code))
  if (!snapshot.exists()) return null
  return fromFirestore(snapshot.id, snapshot.data() as AllocationTypeFirestore)
}

export async function getAllocationTypes(projectId: string): Promise<AllocationType[]> {
  const q = query(collectionRef(projectId), orderBy("sortOrder", "asc"))
  const snapshot = await getDocs(q)
  return snapshot.docs.map((item) =>
    fromFirestore(item.id, item.data() as AllocationTypeFirestore),
  )
}

export async function deleteAllocationType(
  projectId: string,
  code: string,
): Promise<{ error: string | null }> {
  try {
    await deleteDoc(docRef(projectId, code))
    return { error: null }
  } catch (error) {
    console.error("deleteAllocationType error:", error)
    return { error: "Gagal menghapus kategori kegiatan." }
  }
}

export function subscribeAllocationTypes(
  projectId: string,
  callback: (allocationTypes: AllocationType[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const q = query(collectionRef(projectId), orderBy("sortOrder", "asc"))
  return onSnapshot(q, {
    next: (snapshot) => {
      callback(
        snapshot.docs.map((item) =>
          fromFirestore(item.id, item.data() as AllocationTypeFirestore),
        ),
      )
    },
    error: (error) => {
      console.error("subscribeAllocationTypes error:", error)
      callback([])
      onError?.(error)
    },
  })
}
