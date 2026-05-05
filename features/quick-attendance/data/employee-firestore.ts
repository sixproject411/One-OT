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

export type EmployeeType = "HK" | "HL" | "HT"
export type EmployeeEmploymentStatus = "ACTIVE" | "RESIGN" | "MUTATION" | "INACTIVE"

export interface AttendanceEmployee {
  id: string
  employeeNo: string
  employeeName: string
  employeeType: EmployeeType
  employmentStatus: EmployeeEmploymentStatus
  isActive: boolean
  createdAt: Date | null
  updatedAt: Date | null
}

interface AttendanceEmployeeFirestore {
  employeeNo: string
  employeeName: string
  employeeType: EmployeeType
  employmentStatus: EmployeeEmploymentStatus
  isActive: boolean
  createdAt?: unknown
  updatedAt?: unknown
}

export interface AttendanceEmployeeFormData {
  employeeNo: string
  employeeName: string
  employeeType: EmployeeType
  employmentStatus: EmployeeEmploymentStatus
  isActive: boolean
}

const COLLECTION_NAME = "quickAttendanceEmployees"

function collectionRef(projectId: string) {
  return collection(db, "projects", projectId, COLLECTION_NAME)
}

function docRef(projectId: string, employeeNo: string) {
  return doc(collectionRef(projectId), employeeNo.trim().toUpperCase())
}

function fromFirestore(id: string, data: AttendanceEmployeeFirestore): AttendanceEmployee {
  return {
    id,
    employeeNo: typeof data.employeeNo === "string" ? data.employeeNo : id,
    employeeName: typeof data.employeeName === "string" ? data.employeeName : "",
    employeeType: data.employeeType,
    employmentStatus: data.employmentStatus,
    isActive: typeof data.isActive === "boolean" ? data.isActive : true,
    createdAt: parseFirestoreDate(data.createdAt),
    updatedAt: parseFirestoreDate(data.updatedAt),
  }
}

async function hasDuplicateEmployeeNo(projectId: string, employeeNo: string): Promise<boolean> {
  const q = query(
    collectionRef(projectId),
    where("employeeNo", "==", employeeNo.trim().toUpperCase()),
  )
  const snapshot = await getDocs(q)
  return !snapshot.empty
}

export async function saveAttendanceEmployee(
  projectId: string,
  data: AttendanceEmployeeFormData,
): Promise<{ error: string | null }> {
  const employeeNo = data.employeeNo.trim().toUpperCase()
  if (!employeeNo) {
    return { error: "Nomor TK wajib diisi." }
  }

  if (!data.employeeName.trim()) {
    return { error: "Nama TK wajib diisi." }
  }

  try {
    const existing = await getDoc(docRef(projectId, employeeNo))
    if (!existing.exists()) {
      const duplicate = await hasDuplicateEmployeeNo(projectId, employeeNo)
      if (duplicate) {
        return { error: `Nomor TK ${employeeNo} sudah ada.` }
      }
    }

    await setDoc(
      docRef(projectId, employeeNo),
      {
        employeeNo,
        employeeName: data.employeeName.trim(),
        employeeType: data.employeeType,
        employmentStatus: data.employmentStatus,
        isActive: data.isActive,
        createdAt: existing.exists() ? existing.data().createdAt ?? serverTimestamp() : serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    )

    return { error: null }
  } catch (error) {
    console.error("saveAttendanceEmployee error:", error)
    return { error: "Gagal menyimpan master TK." }
  }
}

export async function deleteAttendanceEmployee(
  projectId: string,
  employeeNo: string,
): Promise<{ error: string | null }> {
  try {
    await deleteDoc(docRef(projectId, employeeNo))
    return { error: null }
  } catch (error) {
    console.error("deleteAttendanceEmployee error:", error)
    return { error: "Gagal menghapus master TK." }
  }
}

export async function getAttendanceEmployee(
  projectId: string,
  employeeNo: string,
): Promise<AttendanceEmployee | null> {
  const snapshot = await getDoc(docRef(projectId, employeeNo))
  if (!snapshot.exists()) return null
  return fromFirestore(snapshot.id, snapshot.data() as AttendanceEmployeeFirestore)
}

export async function getAttendanceEmployees(
  projectId: string,
): Promise<AttendanceEmployee[]> {
  const q = query(collectionRef(projectId), orderBy("employeeNo", "asc"))
  const snapshot = await getDocs(q)
  return snapshot.docs.map((item) =>
    fromFirestore(item.id, item.data() as AttendanceEmployeeFirestore),
  )
}

export function subscribeAttendanceEmployees(
  projectId: string,
  callback: (employees: AttendanceEmployee[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const q = query(collectionRef(projectId), orderBy("employeeNo", "asc"))
  return onSnapshot(q, {
    next: (snapshot) => {
      callback(
        snapshot.docs.map((item) =>
          fromFirestore(item.id, item.data() as AttendanceEmployeeFirestore),
        ),
      )
    },
    error: (error) => {
      console.error("subscribeAttendanceEmployees error:", error)
      callback([])
      onError?.(error)
    },
  })
}
