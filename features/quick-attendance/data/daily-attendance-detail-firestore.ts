import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"
import type { EmployeeType } from "@/features/quick-attendance/data/employee-firestore"
import { parseFirestoreDate } from "@/features/quick-attendance/data/firestore-date-utils"

export interface DailyAttendanceDetail {
  id: string
  headerKey: string
  employeeNo: string
  employeeName: string
  employeeType: EmployeeType
  homeLineCode: string
  attendanceStatusCode: string
  workingHours: number
  allocationCode: string | null
  targetLineCode: string | null
  note: string
  isException: boolean
  createdAt: Date | null
  updatedAt: Date | null
}

interface DailyAttendanceDetailFirestore {
  headerKey: string
  employeeNo: string
  employeeName: string
  employeeType: EmployeeType
  homeLineCode: string
  attendanceStatusCode: string
  workingHours: number
  allocationCode: string | null
  targetLineCode: string | null
  note: string
  isException: boolean
  createdAt?: unknown
  updatedAt?: unknown
}

export interface DailyAttendanceDetailFormData {
  headerKey: string
  employeeNo: string
  employeeName: string
  employeeType: EmployeeType
  homeLineCode: string
  attendanceStatusCode: string
  workingHours: number
  allocationCode: string | null
  targetLineCode: string | null
  note: string
  isException: boolean
}

const COLLECTION_NAME = "quickAttendanceDailyDetails"

function collectionRef(projectId: string) {
  return collection(db, "projects", projectId, COLLECTION_NAME)
}

export function buildDailyAttendanceDetailId(data: {
  headerKey: string
  employeeNo: string
}): string {
  return [data.headerKey, data.employeeNo].map((value) => value.trim().toUpperCase()).join("__")
}

function docRef(projectId: string, detailId: string) {
  return doc(collectionRef(projectId), detailId)
}

function fromFirestore(id: string, data: DailyAttendanceDetailFirestore): DailyAttendanceDetail {
  return {
    id,
    headerKey: typeof data.headerKey === "string" ? data.headerKey : "",
    employeeNo: typeof data.employeeNo === "string" ? data.employeeNo : "",
    employeeName: typeof data.employeeName === "string" ? data.employeeName : "",
    employeeType: data.employeeType,
    homeLineCode: typeof data.homeLineCode === "string" ? data.homeLineCode : "",
    attendanceStatusCode:
      typeof data.attendanceStatusCode === "string" ? data.attendanceStatusCode : "HADIR",
    workingHours: typeof data.workingHours === "number" ? data.workingHours : 0,
    allocationCode: typeof data.allocationCode === "string" ? data.allocationCode : null,
    targetLineCode: typeof data.targetLineCode === "string" ? data.targetLineCode : null,
    note: typeof data.note === "string" ? data.note : "",
    isException: typeof data.isException === "boolean" ? data.isException : false,
    createdAt: parseFirestoreDate(data.createdAt),
    updatedAt: parseFirestoreDate(data.updatedAt),
  }
}

export async function saveDailyAttendanceDetailsBulk(
  projectId: string,
  details: DailyAttendanceDetailFormData[],
): Promise<{ savedCount: number; error: string | null }> {
  if (details.length === 0) {
    return { savedCount: 0, error: "Tidak ada detail absensi untuk disimpan." }
  }

  if (details.length > 500) {
    return { savedCount: 0, error: "Maksimal 500 detail absensi dalam satu batch." }
  }

  const headerKey = details[0]?.headerKey.trim().toUpperCase()
  if (!headerKey) {
    return { savedCount: 0, error: "Header absensi tidak valid." }
  }

  try {
    const existingSnapshot = await getDocs(
      query(collectionRef(projectId), where("headerKey", "==", headerKey)),
    )
    const existingCreatedAtById = new Map<string, unknown>()
    existingSnapshot.docs.forEach((item) => {
      existingCreatedAtById.set(item.id, item.data().createdAt)
    })

    const batch = writeBatch(db)
    for (const detail of details) {
      if (!detail.employeeNo.trim()) {
        return { savedCount: 0, error: "Nomor TK wajib diisi pada detail absensi." }
      }

      const detailId = buildDailyAttendanceDetailId({
        headerKey: detail.headerKey,
        employeeNo: detail.employeeNo,
      })

      batch.set(
        docRef(projectId, detailId),
        {
          headerKey,
          employeeNo: detail.employeeNo.trim().toUpperCase(),
          employeeName: detail.employeeName.trim(),
          employeeType: detail.employeeType,
          homeLineCode: detail.homeLineCode.trim().toUpperCase(),
          attendanceStatusCode: detail.attendanceStatusCode.trim().toUpperCase(),
          workingHours: detail.workingHours,
          allocationCode: detail.allocationCode?.trim().toUpperCase() || null,
          targetLineCode: detail.targetLineCode?.trim().toUpperCase() || null,
          note: detail.note.trim(),
          isException: detail.isException,
          createdAt: existingCreatedAtById.get(detailId) ?? serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      )
    }

    await batch.commit()
    return { savedCount: details.length, error: null }
  } catch (error) {
    console.error("saveDailyAttendanceDetailsBulk error:", error)
    return { savedCount: 0, error: "Gagal menyimpan detail absensi harian." }
  }
}

export async function getDailyAttendanceDetailsByHeaderKey(
  projectId: string,
  headerKey: string,
): Promise<DailyAttendanceDetail[]> {
  const q = query(collectionRef(projectId), where("headerKey", "==", headerKey.trim().toUpperCase()))
  const snapshot = await getDocs(q)
  return snapshot.docs
    .map((item) => fromFirestore(item.id, item.data() as DailyAttendanceDetailFirestore))
    .sort((first, second) => first.employeeNo.localeCompare(second.employeeNo))
}

export function subscribeDailyAttendanceDetailsByHeaderKey(
  projectId: string,
  headerKey: string,
  callback: (details: DailyAttendanceDetail[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const q = query(collectionRef(projectId), where("headerKey", "==", headerKey.trim().toUpperCase()))
  return onSnapshot(q, {
    next: (snapshot) => {
      callback(
        snapshot.docs
          .map((item) => fromFirestore(item.id, item.data() as DailyAttendanceDetailFirestore))
          .sort((first, second) => first.employeeNo.localeCompare(second.employeeNo)),
      )
    },
    error: (error) => {
      console.error("subscribeDailyAttendanceDetailsByHeaderKey error:", error)
      callback([])
      onError?.(error)
    },
  })
}
