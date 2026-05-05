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
  writeBatch,
  where,
  type Unsubscribe,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"
import { parseFirestoreDate } from "@/features/quick-attendance/data/firestore-date-utils"
import type { EmployeeType } from "@/features/quick-attendance/data/employee-firestore"

export interface EmployeeAssignment {
  id: string
  employeeNo: string
  employeeName: string
  employeeType: EmployeeType
  lineCode: string
  teamCode: string
  startDate: string
  endDate: string | null
  isActive: boolean
  createdAt: Date | null
  updatedAt: Date | null
}

interface EmployeeAssignmentFirestore {
  employeeNo: string
  employeeName: string
  employeeType: EmployeeType
  lineCode: string
  teamCode: string
  startDate: string
  endDate: string | null
  isActive: boolean
  createdAt?: unknown
  updatedAt?: unknown
}

export interface EmployeeAssignmentFormData {
  employeeNo: string
  employeeName: string
  employeeType: EmployeeType
  lineCode: string
  teamCode: string
  startDate: string
  endDate?: string | null
  isActive: boolean
}

export interface BulkEmployeeAssignmentInput {
  employeeNo: string
  employeeName: string
  employeeType: EmployeeType
  lineCode: string
  teamCode: string
  startDate: string
  endDate?: string | null
  isActive?: boolean
}

const COLLECTION_NAME = "quickAttendanceEmployeeAssignments"

function collectionRef(projectId: string) {
  return collection(db, "projects", projectId, COLLECTION_NAME)
}

export function buildEmployeeAssignmentId(data: {
  employeeNo: string
  lineCode: string
  teamCode: string
  startDate: string
}): string {
  return [data.employeeNo, data.lineCode, data.teamCode, data.startDate]
    .map((value) => value.trim().toUpperCase())
    .join("__")
}

function docRef(projectId: string, assignmentId: string) {
  return doc(collectionRef(projectId), assignmentId)
}

function fromFirestore(id: string, data: EmployeeAssignmentFirestore): EmployeeAssignment {
  return {
    id,
    employeeNo: typeof data.employeeNo === "string" ? data.employeeNo : "",
    employeeName: typeof data.employeeName === "string" ? data.employeeName : "",
    employeeType: data.employeeType,
    lineCode: typeof data.lineCode === "string" ? data.lineCode : "",
    teamCode: typeof data.teamCode === "string" ? data.teamCode : "",
    startDate: typeof data.startDate === "string" ? data.startDate : "",
    endDate: typeof data.endDate === "string" ? data.endDate : null,
    isActive: typeof data.isActive === "boolean" ? data.isActive : true,
    createdAt: parseFirestoreDate(data.createdAt),
    updatedAt: parseFirestoreDate(data.updatedAt),
  }
}

function isValidDateString(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value.trim())
}

export async function saveEmployeeAssignment(
  projectId: string,
  data: EmployeeAssignmentFormData,
): Promise<{ id: string | null; error: string | null }> {
  if (!data.employeeNo.trim()) {
    return { id: null, error: "Nomor TK wajib diisi." }
  }
  if (!data.lineCode.trim()) {
    return { id: null, error: "Line wajib diisi." }
  }
  if (!data.teamCode.trim()) {
    return { id: null, error: "Regu wajib diisi." }
  }
  if (!isValidDateString(data.startDate)) {
    return { id: null, error: "Tanggal mulai assignment tidak valid." }
  }
  if (data.endDate && !isValidDateString(data.endDate)) {
    return { id: null, error: "Tanggal akhir assignment tidak valid." }
  }

  const assignmentId = buildEmployeeAssignmentId(data)

  try {
    const existing = await getDoc(docRef(projectId, assignmentId))
    await setDoc(
      docRef(projectId, assignmentId),
      {
        employeeNo: data.employeeNo.trim().toUpperCase(),
        employeeName: data.employeeName.trim(),
        employeeType: data.employeeType,
        lineCode: data.lineCode.trim().toUpperCase(),
        teamCode: data.teamCode.trim().toUpperCase(),
        startDate: data.startDate.trim(),
        endDate: data.endDate?.trim() || null,
        isActive: data.isActive,
        createdAt: existing.exists() ? existing.data().createdAt ?? serverTimestamp() : serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    )

    return { id: assignmentId, error: null }
  } catch (error) {
    console.error("saveEmployeeAssignment error:", error)
    return { id: null, error: "Gagal menyimpan assignment TK." }
  }
}

export async function bulkSaveEmployeeAssignments(
  projectId: string,
  items: BulkEmployeeAssignmentInput[],
): Promise<{ createdCount: number; error: string | null }> {
  if (items.length === 0) {
    return { createdCount: 0, error: "Pilih minimal satu TK untuk di-assign." }
  }

  if (items.length > 500) {
    return { createdCount: 0, error: "Maksimal 500 assignment dalam satu batch." }
  }

  try {
    const batch = writeBatch(db)

    for (const item of items) {
      if (!item.employeeNo.trim()) {
        return { createdCount: 0, error: "Nomor TK wajib diisi." }
      }
      if (!item.lineCode.trim()) {
        return { createdCount: 0, error: "Line wajib diisi." }
      }
      if (!item.teamCode.trim()) {
        return { createdCount: 0, error: "Regu wajib diisi." }
      }
      if (!isValidDateString(item.startDate)) {
        return { createdCount: 0, error: "Tanggal mulai assignment tidak valid." }
      }
      if (item.endDate && !isValidDateString(item.endDate)) {
        return { createdCount: 0, error: "Tanggal akhir assignment tidak valid." }
      }

      const assignmentId = buildEmployeeAssignmentId({
        employeeNo: item.employeeNo,
        lineCode: item.lineCode,
        teamCode: item.teamCode,
        startDate: item.startDate,
      })

      batch.set(
        docRef(projectId, assignmentId),
        {
          employeeNo: item.employeeNo.trim().toUpperCase(),
          employeeName: item.employeeName.trim(),
          employeeType: item.employeeType,
          lineCode: item.lineCode.trim().toUpperCase(),
          teamCode: item.teamCode.trim().toUpperCase(),
          startDate: item.startDate.trim(),
          endDate: item.endDate?.trim() || null,
          isActive: item.isActive ?? true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      )
    }

    await batch.commit()

    return {
      createdCount: items.length,
      error: null,
    }
  } catch (error) {
    console.error("bulkSaveEmployeeAssignments error:", error)
    return { createdCount: 0, error: "Gagal menyimpan assignment TK secara bulk." }
  }
}

export async function deleteEmployeeAssignment(
  projectId: string,
  assignmentId: string,
): Promise<{ error: string | null }> {
  try {
    await deleteDoc(docRef(projectId, assignmentId))
    return { error: null }
  } catch (error) {
    console.error("deleteEmployeeAssignment error:", error)
    return { error: "Gagal menghapus assignment TK." }
  }
}

export async function getEmployeeAssignment(
  projectId: string,
  assignmentId: string,
): Promise<EmployeeAssignment | null> {
  const snapshot = await getDoc(docRef(projectId, assignmentId))
  if (!snapshot.exists()) return null
  return fromFirestore(snapshot.id, snapshot.data() as EmployeeAssignmentFirestore)
}

export async function getEmployeeAssignments(
  projectId: string,
): Promise<EmployeeAssignment[]> {
  const q = query(collectionRef(projectId), orderBy("employeeNo", "asc"))
  const snapshot = await getDocs(q)
  return snapshot.docs.map((item) =>
    fromFirestore(item.id, item.data() as EmployeeAssignmentFirestore),
  )
}

export async function getActiveAssignmentsByDate(
  projectId: string,
  dateKey: string,
): Promise<EmployeeAssignment[]> {
  const q = query(collectionRef(projectId), where("isActive", "==", true))
  const snapshot = await getDocs(q)
  return snapshot.docs
    .map((item) => fromFirestore(item.id, item.data() as EmployeeAssignmentFirestore))
    .filter((item) => item.startDate <= dateKey && (!item.endDate || item.endDate >= dateKey))
    .sort((first, second) => first.employeeNo.localeCompare(second.employeeNo))
}

export function subscribeEmployeeAssignments(
  projectId: string,
  callback: (assignments: EmployeeAssignment[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const q = query(collectionRef(projectId), orderBy("employeeNo", "asc"))
  return onSnapshot(q, {
    next: (snapshot) => {
      callback(
        snapshot.docs.map((item) =>
          fromFirestore(item.id, item.data() as EmployeeAssignmentFirestore),
        ),
      )
    },
    error: (error) => {
      console.error("subscribeEmployeeAssignments error:", error)
      callback([])
      onError?.(error)
    },
  })
}
