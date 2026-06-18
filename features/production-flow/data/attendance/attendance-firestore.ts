import {
  collection,
  type DocumentData,
  type QuerySnapshot,
  type Unsubscribe,
  Timestamp,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"

import { compressAoaForFirestore, parseAoaFromFirestore } from "@/features/production-flow/data/shared/aoa-compression"
import { isValidMonthKey, sanitizeMonthKey, sortMonthKeysDesc } from "@/features/production-flow/data/shared/month-key-utils"
import { serializeAoa } from "@/features/production-flow/data/rp-wafer/rp-wafer-firestore"
import type { MonthlyPlanPresetId } from "@/features/production-flow/model/presets/preset-registry"

const COLLECTION_NAME = "productionFlowAttendance"
const LATEST_DOC_ID = "latest"

interface AttendanceSavedMetadata {
  fileName: string
  presetId: MonthlyPlanPresetId
  monthKey: string | null
  weekMode: "auto"
  customEndDays: number[]
  sheetName: string
  rowCount: number
  colCount: number
}

interface AttendanceSavedBy {
  uid: string
  fullName?: string
}

interface AttendanceSavedDocument {
  aoa: (string | number | null)[][]
  metadata: AttendanceSavedMetadata
  savedAt: Date | null
  savedBy: AttendanceSavedBy | null
}

interface SaveAttendancePayload {
  aoa: (string | number | null)[][]
  metadata: AttendanceSavedMetadata
  savedBy: AttendanceSavedBy
}

function attendanceDocRef(projectId: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, LATEST_DOC_ID)
}

function attendanceMonthlyDocRef(projectId: string, monthKey: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, monthKey)
}

function attendanceCollectionRef(projectId: string) {
  return collection(db, "projects", projectId, COLLECTION_NAME)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function parseSavedBy(raw: unknown): AttendanceSavedBy | null {
  if (!isRecord(raw)) return null
  if (typeof raw.uid !== "string" || raw.uid.length === 0) return null
  return {
    uid: raw.uid,
    fullName: typeof raw.fullName === "string" ? raw.fullName : undefined,
  }
}

function parseMetadata(raw: unknown): AttendanceSavedMetadata {
  const fallback: AttendanceSavedMetadata = {
    fileName: "",
    presetId: "none",
    monthKey: null,
    weekMode: "auto",
    customEndDays: [],
    sheetName: "",
    rowCount: 0,
    colCount: 0,
  }
  if (!isRecord(raw)) return fallback
  return {
    fileName: typeof raw.fileName === "string" ? raw.fileName : fallback.fileName,
    presetId: typeof raw.presetId === "string" ? (raw.presetId as MonthlyPlanPresetId) : fallback.presetId,
    monthKey: typeof raw.monthKey === "string" ? raw.monthKey : fallback.monthKey,
    weekMode: "auto",
    customEndDays: Array.isArray(raw.customEndDays)
      ? raw.customEndDays.filter((v): v is number => typeof v === "number")
      : fallback.customEndDays,
    sheetName: typeof raw.sheetName === "string" ? raw.sheetName : fallback.sheetName,
    rowCount: typeof raw.rowCount === "number" ? raw.rowCount : fallback.rowCount,
    colCount: typeof raw.colCount === "number" ? raw.colCount : fallback.colCount,
  }
}

function parseDocument(data: DocumentData): AttendanceSavedDocument {
  const rawAoa = parseAoaFromFirestore(data)

  const aoa: (string | number | null)[][] = rawAoa.map((row: unknown) =>
    Array.isArray(row)
      ? row.map((cell: unknown) => {
          if (cell === null || cell === undefined) return null
          if (typeof cell === "string") return cell
          if (typeof cell === "number") return cell
          return String(cell)
        })
      : [],
  )

  const rawSavedAt = data.savedAt
  const savedAt = rawSavedAt instanceof Timestamp ? rawSavedAt.toDate() : null

  return {
    aoa,
    metadata: parseMetadata(data.metadata),
    savedAt,
    savedBy: parseSavedBy(data.savedBy),
  }
}

function extractMonthKeysFromSnapshot(snapshot: QuerySnapshot<DocumentData>): string[] {
  const months = new Set<string>()
  snapshot.docs.forEach((docSnapshot) => {
    const docId = docSnapshot.id
    if (isValidMonthKey(docId)) {
      months.add(docId)
      return
    }
    const parsedMonthKey = sanitizeMonthKey(docSnapshot.data().metadata?.monthKey)
    if (parsedMonthKey) months.add(parsedMonthKey)
  })
  return sortMonthKeysDesc(Array.from(months))
}

async function saveAttendanceLatest(
  projectId: string,
  payload: SaveAttendancePayload,
): Promise<{ error: string | null }> {
  const monthKey = sanitizeMonthKey(payload.metadata.monthKey)
  if (!monthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }
  return saveAttendanceByMonth(projectId, monthKey, payload)
}

async function saveAttendanceByMonth(
  projectId: string,
  monthKey: string,
  payload: SaveAttendancePayload,
): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }

  try {
    const ref = attendanceMonthlyDocRef(projectId, normalizedMonthKey)
    const latestRef = attendanceDocRef(projectId)
    const serializedAoa = serializeAoa(payload.aoa as unknown[][])
    const storedAoa = compressAoaForFirestore(serializedAoa)
    const metadata = {
      fileName: payload.metadata.fileName,
      presetId: payload.metadata.presetId,
      monthKey: normalizedMonthKey,
      weekMode: "auto" as const,
      customEndDays: payload.metadata.customEndDays,
      sheetName: payload.metadata.sheetName,
      rowCount: serializedAoa.length,
      colCount: serializedAoa.length > 0 ? serializedAoa[0].length : 0,
    }
    const savedBy = {
      uid: payload.savedBy.uid,
      ...(payload.savedBy.fullName ? { fullName: payload.savedBy.fullName } : {}),
    }

    await setDoc(
      ref,
      {
        ...storedAoa,
        metadata,
        savedAt: serverTimestamp(),
        savedBy,
      },
      { merge: true },
    )

    await setDoc(
      latestRef,
      {
        ...storedAoa,
        metadata,
        savedAt: serverTimestamp(),
        savedBy,
      },
      { merge: true },
    )

    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal menyimpan Attendance" }
  }
}

function subscribeAttendanceLatest(
  projectId: string,
  callback: (doc: AttendanceSavedDocument | null) => void,
): Unsubscribe {
  return onSnapshot(attendanceDocRef(projectId), (snapshot) => {
    if (!snapshot.exists()) {
      callback(null)
      return
    }
    callback(parseDocument(snapshot.data()))
  })
}

function subscribeAttendanceByMonth(
  projectId: string,
  monthKey: string,
  callback: (doc: AttendanceSavedDocument | null) => void,
): Unsubscribe {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    callback(null)
    return () => undefined
  }

  return onSnapshot(attendanceMonthlyDocRef(projectId, normalizedMonthKey), (snapshot) => {
    if (!snapshot.exists()) {
      callback(null)
      return
    }
    callback(parseDocument(snapshot.data()))
  })
}

function subscribeAttendanceMonthKeys(
  projectId: string,
  callback: (monthKeys: string[]) => void,
): Unsubscribe {
  return onSnapshot(attendanceCollectionRef(projectId), (snapshot) => {
    callback(extractMonthKeysFromSnapshot(snapshot))
  })
}

async function listAttendanceMonthKeys(projectId: string): Promise<string[]> {
  const snapshot = await getDocs(attendanceCollectionRef(projectId))
  return extractMonthKeysFromSnapshot(snapshot)
}

async function getAttendanceByMonth(
  projectId: string,
  monthKey: string,
): Promise<AttendanceSavedDocument | null> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) return null

  const snapshot = await getDoc(attendanceMonthlyDocRef(projectId, normalizedMonthKey))
  if (!snapshot.exists()) return null

  return parseDocument(snapshot.data())
}

async function deleteAttendanceByMonth(
  projectId: string,
  monthKey: string,
): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }

  try {
    await deleteDoc(attendanceMonthlyDocRef(projectId, normalizedMonthKey))

    const latestSnapshot = await getDoc(attendanceDocRef(projectId))
    if (latestSnapshot.exists()) {
      const latestMonthKey = sanitizeMonthKey(latestSnapshot.data().metadata?.monthKey)
      if (latestMonthKey === normalizedMonthKey) {
        await deleteDoc(attendanceDocRef(projectId))
      }
    }

    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal menghapus Attendance" }
  }
}

export {
  saveAttendanceLatest,
  saveAttendanceByMonth,
  subscribeAttendanceLatest,
  subscribeAttendanceByMonth,
  subscribeAttendanceMonthKeys,
  listAttendanceMonthKeys,
  getAttendanceByMonth,
  deleteAttendanceByMonth,
}

export type {
  AttendanceSavedBy,
  AttendanceSavedDocument,
  AttendanceSavedMetadata,
  SaveAttendancePayload,
}
