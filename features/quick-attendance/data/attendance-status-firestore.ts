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

export type AttendanceStatusCategory = "PRESENT" | "ABSENT" | "LEAVE" | "OFF"

export interface AttendanceStatus {
  id: string
  code: string
  label: string
  category: AttendanceStatusCategory
  defaultWorkingHours: number
  requiresAttachment: boolean
  requiresNote: boolean
  countsAsPresent: boolean
  isActive: boolean
  sortOrder: number
  createdAt: Date | null
  updatedAt: Date | null
}

interface AttendanceStatusFirestore {
  code: string
  label: string
  category: AttendanceStatusCategory
  defaultWorkingHours: number
  requiresAttachment: boolean
  requiresNote: boolean
  countsAsPresent: boolean
  isActive: boolean
  sortOrder: number
  createdAt?: unknown
  updatedAt?: unknown
}

export interface AttendanceStatusSeedInput {
  code: string
  label: string
  category: AttendanceStatusCategory
  defaultWorkingHours?: number
  requiresAttachment?: boolean
  requiresNote?: boolean
  countsAsPresent?: boolean
  isActive?: boolean
  sortOrder?: number
}

const COLLECTION_NAME = "quickAttendanceStatuses"

function collectionRef(projectId: string) {
  return collection(db, "projects", projectId, COLLECTION_NAME)
}

function docRef(projectId: string, code: string) {
  return doc(collectionRef(projectId), code.trim().toUpperCase())
}

function fromFirestore(id: string, data: AttendanceStatusFirestore): AttendanceStatus {
  return {
    id,
    code: typeof data.code === "string" ? data.code : id,
    label: typeof data.label === "string" ? data.label : "",
    category: data.category,
    defaultWorkingHours:
      typeof data.defaultWorkingHours === "number" ? data.defaultWorkingHours : 0,
    requiresAttachment:
      typeof data.requiresAttachment === "boolean" ? data.requiresAttachment : false,
    requiresNote: typeof data.requiresNote === "boolean" ? data.requiresNote : false,
    countsAsPresent:
      typeof data.countsAsPresent === "boolean" ? data.countsAsPresent : false,
    isActive: typeof data.isActive === "boolean" ? data.isActive : true,
    sortOrder: typeof data.sortOrder === "number" ? data.sortOrder : 0,
    createdAt: parseFirestoreDate(data.createdAt),
    updatedAt: parseFirestoreDate(data.updatedAt),
  }
}

export async function saveAttendanceStatus(
  projectId: string,
  data: AttendanceStatusSeedInput,
): Promise<{ error: string | null }> {
  const code = data.code.trim().toUpperCase()
  if (!code || !data.label.trim()) {
    return { error: "Kode dan label status wajib diisi." }
  }

  try {
    const existing = await getDoc(docRef(projectId, code))
    await setDoc(
      docRef(projectId, code),
      {
        code,
        label: data.label.trim(),
        category: data.category,
        defaultWorkingHours: data.defaultWorkingHours ?? 0,
        requiresAttachment: data.requiresAttachment ?? false,
        requiresNote: data.requiresNote ?? false,
        countsAsPresent: data.countsAsPresent ?? false,
        isActive: data.isActive ?? true,
        sortOrder: data.sortOrder ?? 0,
        createdAt: existing.exists() ? existing.data().createdAt ?? serverTimestamp() : serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    )
    return { error: null }
  } catch (error) {
    console.error("saveAttendanceStatus error:", error)
    return { error: "Gagal menyimpan status absensi." }
  }
}

export async function getAttendanceStatus(
  projectId: string,
  code: string,
): Promise<AttendanceStatus | null> {
  const snapshot = await getDoc(docRef(projectId, code))
  if (!snapshot.exists()) return null
  return fromFirestore(snapshot.id, snapshot.data() as AttendanceStatusFirestore)
}

export async function getAttendanceStatuses(projectId: string): Promise<AttendanceStatus[]> {
  const q = query(collectionRef(projectId), orderBy("sortOrder", "asc"))
  const snapshot = await getDocs(q)
  return snapshot.docs.map((item) =>
    fromFirestore(item.id, item.data() as AttendanceStatusFirestore),
  )
}

export async function deleteAttendanceStatus(
  projectId: string,
  code: string,
): Promise<{ error: string | null }> {
  try {
    await deleteDoc(docRef(projectId, code))
    return { error: null }
  } catch (error) {
    console.error("deleteAttendanceStatus error:", error)
    return { error: "Gagal menghapus status absensi." }
  }
}

export function subscribeAttendanceStatuses(
  projectId: string,
  callback: (statuses: AttendanceStatus[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const q = query(collectionRef(projectId), orderBy("sortOrder", "asc"))
  return onSnapshot(q, {
    next: (snapshot) => {
      callback(
        snapshot.docs.map((item) =>
          fromFirestore(item.id, item.data() as AttendanceStatusFirestore),
        ),
      )
    },
    error: (error) => {
      console.error("subscribeAttendanceStatuses error:", error)
      callback([])
      onError?.(error)
    },
  })
}
