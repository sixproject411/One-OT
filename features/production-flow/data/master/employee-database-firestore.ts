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

const COLLECTION_NAME = "productionFlowEmployeeDatabase"
const LATEST_DOC_ID = "latest"

interface EmployeeDatabaseSavedMetadata {
  fileName: string
  presetId: MonthlyPlanPresetId
  monthKey: string | null
  weekMode: "auto"
  customEndDays: number[]
  sheetName: string
  rowCount: number
  colCount: number
}

interface EmployeeDatabaseSavedBy {
  uid: string
  fullName?: string
}

interface EmployeeDatabaseSavedDocument {
  aoa: (string | number | null)[][]
  metadata: EmployeeDatabaseSavedMetadata
  savedAt: Date | null
  savedBy: EmployeeDatabaseSavedBy | null
}

interface SaveEmployeeDatabasePayload {
  aoa: (string | number | null)[][]
  metadata: EmployeeDatabaseSavedMetadata
  savedBy: EmployeeDatabaseSavedBy
}

function docRef(projectId: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, LATEST_DOC_ID)
}

function monthlyDocRef(projectId: string, monthKey: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, monthKey)
}

function collectionRef(projectId: string) {
  return collection(db, "projects", projectId, COLLECTION_NAME)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function parseSavedBy(raw: unknown): EmployeeDatabaseSavedBy | null {
  if (!isRecord(raw)) return null
  if (typeof raw.uid !== "string" || raw.uid.length === 0) return null
  return {
    uid: raw.uid,
    fullName: typeof raw.fullName === "string" ? raw.fullName : undefined,
  }
}

function parseMetadata(raw: unknown): EmployeeDatabaseSavedMetadata {
  const fallback: EmployeeDatabaseSavedMetadata = {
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
      ? raw.customEndDays.filter((value): value is number => typeof value === "number")
      : fallback.customEndDays,
    sheetName: typeof raw.sheetName === "string" ? raw.sheetName : fallback.sheetName,
    rowCount: typeof raw.rowCount === "number" ? raw.rowCount : fallback.rowCount,
    colCount: typeof raw.colCount === "number" ? raw.colCount : fallback.colCount,
  }
}

function parseDocument(data: DocumentData): EmployeeDatabaseSavedDocument {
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

async function saveEmployeeDatabaseByMonth(
  projectId: string,
  monthKey: string,
  payload: SaveEmployeeDatabasePayload,
): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }

  try {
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
      colCount: serializedAoa[0]?.length ?? 0,
    }
    const savedBy = {
      uid: payload.savedBy.uid,
      ...(payload.savedBy.fullName ? { fullName: payload.savedBy.fullName } : {}),
    }

    await setDoc(monthlyDocRef(projectId, normalizedMonthKey), {
      ...storedAoa,
      metadata,
      savedAt: serverTimestamp(),
      savedBy,
    }, { merge: true })

    await setDoc(docRef(projectId), {
      ...storedAoa,
      metadata,
      savedAt: serverTimestamp(),
      savedBy,
    }, { merge: true })

    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal menyimpan Employee Database" }
  }
}

function subscribeEmployeeDatabaseByMonth(
  projectId: string,
  monthKey: string,
  callback: (doc: EmployeeDatabaseSavedDocument | null) => void,
): Unsubscribe {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    callback(null)
    return () => undefined
  }

  return onSnapshot(monthlyDocRef(projectId, normalizedMonthKey), (snapshot) => {
    if (!snapshot.exists()) {
      callback(null)
      return
    }
    callback(parseDocument(snapshot.data()))
  })
}

async function deleteEmployeeDatabaseByMonth(
  projectId: string,
  monthKey: string,
): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }

  try {
    await deleteDoc(monthlyDocRef(projectId, normalizedMonthKey))

    const latestSnapshot = await getDoc(docRef(projectId))
    if (latestSnapshot.exists()) {
      const latestMonthKey = sanitizeMonthKey(latestSnapshot.data().metadata?.monthKey)
      if (latestMonthKey === normalizedMonthKey) {
        await deleteDoc(docRef(projectId))
      }
    }

    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal menghapus Employee Database" }
  }
}

function subscribeEmployeeDatabaseLatest(
  projectId: string,
  callback: (doc: EmployeeDatabaseSavedDocument | null) => void,
): Unsubscribe {
  return onSnapshot(docRef(projectId), (snapshot) => {
    if (!snapshot.exists()) {
      callback(null)
      return
    }
    callback(parseDocument(snapshot.data()))
  })
}

function subscribeEmployeeDatabaseMonthKeys(
  projectId: string,
  callback: (monthKeys: string[]) => void,
): Unsubscribe {
  return onSnapshot(collectionRef(projectId), (snapshot) => {
    callback(extractMonthKeysFromSnapshot(snapshot))
  })
}

async function listEmployeeDatabaseMonthKeys(projectId: string): Promise<string[]> {
  const snapshot = await getDocs(collectionRef(projectId))
  return extractMonthKeysFromSnapshot(snapshot)
}

async function getEmployeeDatabaseByMonth(projectId: string, monthKey: string): Promise<EmployeeDatabaseSavedDocument | null> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) return null
  const snapshot = await getDoc(monthlyDocRef(projectId, normalizedMonthKey))
  if (!snapshot.exists()) return null
  return parseDocument(snapshot.data())
}

export {
  saveEmployeeDatabaseByMonth,
  subscribeEmployeeDatabaseByMonth,
  deleteEmployeeDatabaseByMonth,
  subscribeEmployeeDatabaseLatest,
  subscribeEmployeeDatabaseMonthKeys,
  listEmployeeDatabaseMonthKeys,
  getEmployeeDatabaseByMonth,
}

export type {
  EmployeeDatabaseSavedBy,
  EmployeeDatabaseSavedDocument,
  EmployeeDatabaseSavedMetadata,
  SaveEmployeeDatabasePayload,
}
