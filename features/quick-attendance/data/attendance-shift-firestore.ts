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
  where,
  type Unsubscribe,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"
import { parseFirestoreDate } from "@/features/quick-attendance/data/firestore-date-utils"

export interface AttendanceShift {
  id: string
  shiftCode: string
  shiftName: string
  startTime: string
  endTime: string
  defaultWorkingHours: number
  isActive: boolean
  createdAt: Date | null
  updatedAt: Date | null
}

interface AttendanceShiftFirestore {
  shiftCode: string
  shiftName: string
  startTime: string
  endTime: string
  defaultWorkingHours: number
  isActive: boolean
  createdAt?: unknown
  updatedAt?: unknown
}

export interface AttendanceShiftFormData {
  shiftCode: string
  shiftName: string
  startTime: string
  endTime: string
  defaultWorkingHours: number
  isActive: boolean
}

const COLLECTION_NAME = "quickAttendanceShifts"

function collectionRef(projectId: string) {
  return collection(db, "projects", projectId, COLLECTION_NAME)
}

function docRef(projectId: string, shiftCode: string) {
  return doc(collectionRef(projectId), shiftCode.trim().toUpperCase())
}

function fromFirestore(id: string, data: AttendanceShiftFirestore): AttendanceShift {
  return {
    id,
    shiftCode: typeof data.shiftCode === "string" ? data.shiftCode : id,
    shiftName: typeof data.shiftName === "string" ? data.shiftName : "",
    startTime: typeof data.startTime === "string" ? data.startTime : "",
    endTime: typeof data.endTime === "string" ? data.endTime : "",
    defaultWorkingHours:
      typeof data.defaultWorkingHours === "number" ? data.defaultWorkingHours : 0,
    isActive: typeof data.isActive === "boolean" ? data.isActive : true,
    createdAt: parseFirestoreDate(data.createdAt),
    updatedAt: parseFirestoreDate(data.updatedAt),
  }
}

async function hasDuplicateShiftCode(projectId: string, shiftCode: string): Promise<boolean> {
  const q = query(
    collectionRef(projectId),
    where("shiftCode", "==", shiftCode.trim().toUpperCase()),
  )
  const snapshot = await getDocs(q)
  return !snapshot.empty
}

export async function saveAttendanceShift(
  projectId: string,
  data: AttendanceShiftFormData,
): Promise<{ error: string | null }> {
  const shiftCode = data.shiftCode.trim().toUpperCase()
  if (!shiftCode) {
    return { error: "Kode shift wajib diisi." }
  }

  if (!data.shiftName.trim()) {
    return { error: "Nama shift wajib diisi." }
  }

  try {
    const existing = await getDoc(docRef(projectId, shiftCode))
    if (!existing.exists()) {
      const duplicate = await hasDuplicateShiftCode(projectId, shiftCode)
      if (duplicate) {
        return { error: `Shift ${shiftCode} sudah ada.` }
      }
    }

    await setDoc(
      docRef(projectId, shiftCode),
      {
        shiftCode,
        shiftName: data.shiftName.trim(),
        startTime: data.startTime.trim(),
        endTime: data.endTime.trim(),
        defaultWorkingHours: data.defaultWorkingHours,
        isActive: data.isActive,
        createdAt: existing.exists() ? existing.data().createdAt ?? serverTimestamp() : serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    )

    return { error: null }
  } catch (error) {
    console.error("saveAttendanceShift error:", error)
    return { error: "Gagal menyimpan shift." }
  }
}

export async function deleteAttendanceShift(
  projectId: string,
  shiftCode: string,
): Promise<{ error: string | null }> {
  try {
    await deleteDoc(docRef(projectId, shiftCode))
    return { error: null }
  } catch (error) {
    console.error("deleteAttendanceShift error:", error)
    return { error: "Gagal menghapus shift." }
  }
}

export async function getAttendanceShift(
  projectId: string,
  shiftCode: string,
): Promise<AttendanceShift | null> {
  const snapshot = await getDoc(docRef(projectId, shiftCode))
  if (!snapshot.exists()) return null
  return fromFirestore(snapshot.id, snapshot.data() as AttendanceShiftFirestore)
}

export async function getAttendanceShifts(projectId: string): Promise<AttendanceShift[]> {
  const q = query(collectionRef(projectId), orderBy("shiftCode", "asc"))
  const snapshot = await getDocs(q)
  return snapshot.docs.map((item) =>
    fromFirestore(item.id, item.data() as AttendanceShiftFirestore),
  )
}

export function subscribeAttendanceShifts(
  projectId: string,
  callback: (shifts: AttendanceShift[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const q = query(collectionRef(projectId), orderBy("shiftCode", "asc"))
  return onSnapshot(q, {
    next: (snapshot) => {
      callback(
        snapshot.docs.map((item) =>
          fromFirestore(item.id, item.data() as AttendanceShiftFirestore),
        ),
      )
    },
    error: (error) => {
      console.error("subscribeAttendanceShifts error:", error)
      callback([])
      onError?.(error)
    },
  })
}
