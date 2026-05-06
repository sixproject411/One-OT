import {
  collection,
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

export type DailyAttendanceHeaderStatus = "DRAFT" | "SUBMITTED"

export interface DailyAttendanceUserRef {
  uid: string
  fullName?: string
}

export interface DailyAttendanceHeader {
  id: string
  attendanceDate: string
  shiftCode: string
  teamCode: string
  lineCode: string
  status: DailyAttendanceHeaderStatus
  createdBy: DailyAttendanceUserRef | null
  submittedBy: DailyAttendanceUserRef | null
  submittedAt: Date | null
  createdAt: Date | null
  updatedAt: Date | null
}

interface DailyAttendanceHeaderFirestore {
  attendanceDate: string
  shiftCode: string
  teamCode: string
  lineCode: string
  status: DailyAttendanceHeaderStatus
  createdBy?: DailyAttendanceUserRef | null
  submittedBy?: DailyAttendanceUserRef | null
  submittedAt?: unknown
  createdAt?: unknown
  updatedAt?: unknown
}

export interface DailyAttendanceHeaderFormData {
  attendanceDate: string
  shiftCode: string
  teamCode: string
  lineCode: string
  status: DailyAttendanceHeaderStatus
  createdBy?: DailyAttendanceUserRef | null
  submittedBy?: DailyAttendanceUserRef | null
}

const COLLECTION_NAME = "quickAttendanceDailyHeaders"

function collectionRef(projectId: string) {
  return collection(db, "projects", projectId, COLLECTION_NAME)
}

export function buildDailyAttendanceHeaderId(data: {
  attendanceDate: string
  shiftCode: string
  teamCode: string
  lineCode: string
}): string {
  return [data.attendanceDate, data.shiftCode, data.teamCode, data.lineCode]
    .map((value) => value.trim().toUpperCase())
    .join("__")
}

function docRef(projectId: string, headerId: string) {
  return doc(collectionRef(projectId), headerId)
}

function fromFirestore(id: string, data: DailyAttendanceHeaderFirestore): DailyAttendanceHeader {
  return {
    id,
    attendanceDate: typeof data.attendanceDate === "string" ? data.attendanceDate : "",
    shiftCode: typeof data.shiftCode === "string" ? data.shiftCode : "",
    teamCode: typeof data.teamCode === "string" ? data.teamCode : "",
    lineCode: typeof data.lineCode === "string" ? data.lineCode : "",
    status: data.status === "SUBMITTED" ? "SUBMITTED" : "DRAFT",
    createdBy: data.createdBy && typeof data.createdBy.uid === "string" ? data.createdBy : null,
    submittedBy:
      data.submittedBy && typeof data.submittedBy.uid === "string" ? data.submittedBy : null,
    submittedAt: parseFirestoreDate(data.submittedAt),
    createdAt: parseFirestoreDate(data.createdAt),
    updatedAt: parseFirestoreDate(data.updatedAt),
  }
}

function isValidDateString(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value.trim())
}

export async function saveDailyAttendanceHeader(
  projectId: string,
  data: DailyAttendanceHeaderFormData,
): Promise<{ id: string | null; error: string | null }> {
  if (!isValidDateString(data.attendanceDate)) {
    return { id: null, error: "Tanggal absensi tidak valid." }
  }
  if (!data.shiftCode.trim()) {
    return { id: null, error: "Shift wajib diisi." }
  }
  if (!data.teamCode.trim()) {
    return { id: null, error: "Regu wajib diisi." }
  }
  if (!data.lineCode.trim()) {
    return { id: null, error: "Line wajib diisi." }
  }

  const headerId = buildDailyAttendanceHeaderId(data)

  try {
    const existing = await getDoc(docRef(projectId, headerId))
    await setDoc(
      docRef(projectId, headerId),
      {
        attendanceDate: data.attendanceDate.trim(),
        shiftCode: data.shiftCode.trim().toUpperCase(),
        teamCode: data.teamCode.trim().toUpperCase(),
        lineCode: data.lineCode.trim().toUpperCase(),
        status: data.status,
        createdBy: data.createdBy ?? null,
        submittedBy: data.status === "SUBMITTED" ? data.submittedBy ?? null : null,
        submittedAt: data.status === "SUBMITTED" ? serverTimestamp() : null,
        createdAt:
          existing.exists() ? existing.data().createdAt ?? serverTimestamp() : serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    )

    return { id: headerId, error: null }
  } catch (error) {
    console.error("saveDailyAttendanceHeader error:", error)
    return { id: null, error: "Gagal menyimpan header absensi harian." }
  }
}

export async function getDailyAttendanceHeader(
  projectId: string,
  headerId: string,
): Promise<DailyAttendanceHeader | null> {
  const snapshot = await getDoc(docRef(projectId, headerId))
  if (!snapshot.exists()) return null
  return fromFirestore(snapshot.id, snapshot.data() as DailyAttendanceHeaderFirestore)
}

export async function getDailyAttendanceHeaderByScope(
  projectId: string,
  data: {
    attendanceDate: string
    shiftCode: string
    teamCode: string
    lineCode: string
  },
): Promise<DailyAttendanceHeader | null> {
  return getDailyAttendanceHeader(projectId, buildDailyAttendanceHeaderId(data))
}

export async function getDailyAttendanceHeadersByDate(
  projectId: string,
  attendanceDate: string,
): Promise<DailyAttendanceHeader[]> {
  const q = query(
    collectionRef(projectId),
    where("attendanceDate", "==", attendanceDate.trim()),
    orderBy("shiftCode", "asc"),
  )
  const snapshot = await getDocs(q)
  return snapshot.docs.map((item) =>
    fromFirestore(item.id, item.data() as DailyAttendanceHeaderFirestore),
  )
}

export function subscribeDailyAttendanceHeader(
  projectId: string,
  headerId: string,
  callback: (header: DailyAttendanceHeader | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(docRef(projectId, headerId), {
    next: (snapshot) => {
      if (!snapshot.exists()) {
        callback(null)
        return
      }
      callback(fromFirestore(snapshot.id, snapshot.data() as DailyAttendanceHeaderFirestore))
    },
    error: (error) => {
      console.error("subscribeDailyAttendanceHeader error:", error)
      callback(null)
      onError?.(error)
    },
  })
}

export function subscribeDailyAttendanceHeadersByDate(
  projectId: string,
  attendanceDate: string,
  callback: (headers: DailyAttendanceHeader[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const q = query(
    collectionRef(projectId),
    where("attendanceDate", "==", attendanceDate.trim()),
    orderBy("shiftCode", "asc"),
  )
  return onSnapshot(q, {
    next: (snapshot) => {
      callback(
        snapshot.docs.map((item) =>
          fromFirestore(item.id, item.data() as DailyAttendanceHeaderFirestore),
        ),
      )
    },
    error: (error) => {
      console.error("subscribeDailyAttendanceHeadersByDate error:", error)
      callback([])
      onError?.(error)
    },
  })
}
