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

import { isValidMonthKey, sanitizeMonthKey, sortMonthKeysDesc } from "@/features/production-flow/data/shared/month-key-utils"
import { serializeAoa } from "@/features/production-flow/data/rp-wafer/rp-wafer-firestore"

const COLLECTION_NAME = "productionFlowMppReal"
const LATEST_DOC_ID = "latest"

export interface MppRealSavedMetadata {
  fileName: string
  presetId: string
  monthKey: string | null
  weekMode: string
  customEndDays: number[]
  sheetName: string
  rowCount: number
  colCount: number
}

export interface MppRealSavedBy {
  uid: string
  fullName?: string
}

export interface MppRealSavedDocument {
  aoa: (string | number | null)[][]
  metadata: MppRealSavedMetadata
  savedAt: Date | null
  savedBy: MppRealSavedBy | null
}

export interface SaveMppRealPayload {
  aoa: (string | number | null)[][]
  metadata: Omit<MppRealSavedMetadata, "weekMode" | "customEndDays"> & Partial<Pick<MppRealSavedMetadata, "weekMode" | "customEndDays">>
  savedBy: MppRealSavedBy
}

function latestDocRef(projectId: string) {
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

function parseSavedBy(raw: unknown): MppRealSavedBy | null {
  if (!isRecord(raw)) return null
  if (typeof raw.uid !== "string" || raw.uid.length === 0) return null
  return { uid: raw.uid, fullName: typeof raw.fullName === "string" ? raw.fullName : undefined }
}

function parseMetadata(raw: unknown): MppRealSavedMetadata {
  const fallback: MppRealSavedMetadata = { fileName: "", presetId: "", monthKey: null, weekMode: "", customEndDays: [], sheetName: "", rowCount: 0, colCount: 0 }
  if (!isRecord(raw)) return fallback
  return {
    fileName: typeof raw.fileName === "string" ? raw.fileName : fallback.fileName,
    presetId: typeof raw.presetId === "string" ? raw.presetId : fallback.presetId,
    monthKey: typeof raw.monthKey === "string" ? raw.monthKey : fallback.monthKey,
    weekMode: typeof raw.weekMode === "string" ? raw.weekMode : fallback.weekMode,
    customEndDays: Array.isArray(raw.customEndDays) ? raw.customEndDays.filter((day): day is number => typeof day === "number") : fallback.customEndDays,
    sheetName: typeof raw.sheetName === "string" ? raw.sheetName : fallback.sheetName,
    rowCount: typeof raw.rowCount === "number" ? raw.rowCount : fallback.rowCount,
    colCount: typeof raw.colCount === "number" ? raw.colCount : fallback.colCount,
  }
}

function parseDocument(data: DocumentData): MppRealSavedDocument {
  const parsed: unknown = typeof data.aoa === "string" ? JSON.parse(data.aoa) : data.aoa
  const rawAoa = Array.isArray(parsed) ? parsed : []
  const aoa = rawAoa.map((row: unknown) =>
    Array.isArray(row)
      ? row.map((cell: unknown) => {
          if (cell === null || cell === undefined) return null
          if (typeof cell === "string") return cell
          if (typeof cell === "number") return cell
          return String(cell)
        })
      : [],
  )

  return { aoa, metadata: parseMetadata(data.metadata), savedAt: data.savedAt instanceof Timestamp ? data.savedAt.toDate() : null, savedBy: parseSavedBy(data.savedBy) }
}

function extractMonthKeysFromSnapshot(snapshot: QuerySnapshot<DocumentData>): string[] {
  const months = new Set<string>()
  snapshot.docs.forEach((docSnapshot) => {
    if (isValidMonthKey(docSnapshot.id)) {
      months.add(docSnapshot.id)
      return
    }
    const parsedMonthKey = sanitizeMonthKey(docSnapshot.data().metadata?.monthKey)
    if (parsedMonthKey) months.add(parsedMonthKey)
  })
  return sortMonthKeysDesc(Array.from(months))
}

async function saveMppRealLatest(projectId: string, payload: SaveMppRealPayload): Promise<{ error: string | null }> {
  const monthKey = sanitizeMonthKey(payload.metadata.monthKey)
  if (!monthKey) return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  return saveMppRealByMonth(projectId, monthKey, payload)
}

async function saveMppRealByMonth(projectId: string, monthKey: string, payload: SaveMppRealPayload): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) return { error: "Month tidak valid. Gunakan format YYYY-MM." }

  try {
    const serializedAoa = serializeAoa(payload.aoa)
    const metadata: MppRealSavedMetadata = {
      ...payload.metadata,
      monthKey: normalizedMonthKey,
      weekMode: payload.metadata.weekMode ?? "",
      customEndDays: payload.metadata.customEndDays ?? [],
      rowCount: serializedAoa.length,
      colCount: serializedAoa[0]?.length ?? 0,
    }
    const docData = { aoa: JSON.stringify(serializedAoa), metadata, savedBy: payload.savedBy, savedAt: serverTimestamp() }

    await setDoc(monthlyDocRef(projectId, normalizedMonthKey), docData)
    await setDoc(latestDocRef(projectId), docData, { merge: true })
    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unknown error" }
  }
}

function subscribeMppRealLatest(projectId: string, onData: (data: MppRealSavedDocument | null) => void, onError?: (error: Error) => void): Unsubscribe {
  return onSnapshot(latestDocRef(projectId), (snapshot) => {
    if (!snapshot.exists()) { onData(null); return }
    onData(parseDocument(snapshot.data()))
  }, (error) => { onData(null); onError?.(error) })
}

async function getMppRealLatest(projectId: string): Promise<MppRealSavedDocument | null> {
  const snapshot = await getDoc(latestDocRef(projectId))
  if (!snapshot.exists()) return null
  return parseDocument(snapshot.data())
}

function subscribeMppRealByMonth(projectId: string, monthKey: string, onData: (data: MppRealSavedDocument | null) => void, onError?: (error: Error) => void): Unsubscribe {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) { onData(null); return () => {} }
  return onSnapshot(monthlyDocRef(projectId, normalizedMonthKey), (snapshot) => {
    if (!snapshot.exists()) { onData(null); return }
    onData(parseDocument(snapshot.data()))
  }, (error) => { onData(null); onError?.(error) })
}

async function getMppRealByMonth(projectId: string, monthKey: string): Promise<MppRealSavedDocument | null> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) return null
  const snapshot = await getDoc(monthlyDocRef(projectId, normalizedMonthKey))
  if (!snapshot.exists()) return null
  return parseDocument(snapshot.data())
}

async function deleteMppRealByMonth(projectId: string, monthKey: string): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  try {
    await deleteDoc(monthlyDocRef(projectId, normalizedMonthKey))
    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unknown error" }
  }
}

function subscribeMppRealMonthKeys(projectId: string, onData: (monthKeys: string[]) => void, onError?: (error: Error) => void): Unsubscribe {
  return onSnapshot(collectionRef(projectId), (snapshot) => onData(extractMonthKeysFromSnapshot(snapshot)), (error) => { onError?.(error); onData([]) })
}

async function listMppRealMonthKeys(projectId: string): Promise<string[]> {
  try {
    const snapshot = await getDocs(collectionRef(projectId))
    return extractMonthKeysFromSnapshot(snapshot)
  } catch {
    return []
  }
}

async function deleteMppRealLatest(projectId: string): Promise<{ error: string | null }> {
  try {
    await deleteDoc(latestDocRef(projectId))
    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unknown error" }
  }
}

export { saveMppRealLatest, subscribeMppRealLatest, getMppRealLatest, deleteMppRealLatest }
export { saveMppRealByMonth, subscribeMppRealByMonth, getMppRealByMonth, deleteMppRealByMonth, subscribeMppRealMonthKeys, listMppRealMonthKeys }
