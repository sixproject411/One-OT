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

const COLLECTION_NAME = "productionFlowMppRencana"
const LATEST_DOC_ID = "latest"

export interface MppRencanaSavedMetadata {
  fileName: string
  presetId: string
  monthKey: string | null
  weekMode: string
  customEndDays: number[]
  sheetName: string
  rowCount: number
  colCount: number
}

export interface MppRencanaSavedBy {
  uid: string
  fullName?: string
}

export interface MppRencanaSavedDocument {
  aoa: (string | number | null)[][]
  metadata: MppRencanaSavedMetadata
  savedAt: Date | null
  savedBy: MppRencanaSavedBy | null
}

export interface SaveMppRencanaPayload {
  aoa: (string | number | null)[][]
  metadata: Omit<MppRencanaSavedMetadata, "weekMode" | "customEndDays"> & Partial<Pick<MppRencanaSavedMetadata, "weekMode" | "customEndDays">>
  savedBy: MppRencanaSavedBy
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

function parseSavedBy(raw: unknown): MppRencanaSavedBy | null {
  if (!isRecord(raw)) return null
  if (typeof raw.uid !== "string" || raw.uid.length === 0) return null
  return { uid: raw.uid, fullName: typeof raw.fullName === "string" ? raw.fullName : undefined }
}

function parseMetadata(raw: unknown): MppRencanaSavedMetadata {
  const fallback: MppRencanaSavedMetadata = {
    fileName: "",
    presetId: "",
    monthKey: null,
    weekMode: "",
    customEndDays: [],
    sheetName: "",
    rowCount: 0,
    colCount: 0,
  }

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

function parseDocument(data: DocumentData): MppRencanaSavedDocument {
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

  return {
    aoa,
    metadata: parseMetadata(data.metadata),
    savedAt: data.savedAt instanceof Timestamp ? data.savedAt.toDate() : null,
    savedBy: parseSavedBy(data.savedBy),
  }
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

async function saveMppRencanaLatest(projectId: string, payload: SaveMppRencanaPayload): Promise<{ error: string | null }> {
  const monthKey = sanitizeMonthKey(payload.metadata.monthKey)
  if (!monthKey) return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  return saveMppRencanaByMonth(projectId, monthKey, payload)
}

async function saveMppRencanaByMonth(projectId: string, monthKey: string, payload: SaveMppRencanaPayload): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) return { error: "Month tidak valid. Gunakan format YYYY-MM." }

  try {
    const serializedAoa = serializeAoa(payload.aoa)
    const metadata: MppRencanaSavedMetadata = {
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

function subscribeMppRencanaLatest(projectId: string, onData: (data: MppRencanaSavedDocument | null) => void, onError?: (error: Error) => void): Unsubscribe {
  return onSnapshot(latestDocRef(projectId), (snapshot) => {
    if (!snapshot.exists()) {
      onData(null)
      return
    }
    onData(parseDocument(snapshot.data()))
  }, (error) => { onData(null); onError?.(error) })
}

async function getMppRencanaLatest(projectId: string): Promise<MppRencanaSavedDocument | null> {
  const snapshot = await getDoc(latestDocRef(projectId))
  if (!snapshot.exists()) return null
  return parseDocument(snapshot.data())
}

function subscribeMppRencanaByMonth(projectId: string, monthKey: string, onData: (data: MppRencanaSavedDocument | null) => void, onError?: (error: Error) => void): Unsubscribe {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    onData(null)
    return () => {}
  }

  return onSnapshot(monthlyDocRef(projectId, normalizedMonthKey), (snapshot) => {
    if (!snapshot.exists()) {
      onData(null)
      return
    }
    onData(parseDocument(snapshot.data()))
  }, (error) => { onData(null); onError?.(error) })
}

async function getMppRencanaByMonth(projectId: string, monthKey: string): Promise<MppRencanaSavedDocument | null> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) return null
  const snapshot = await getDoc(monthlyDocRef(projectId, normalizedMonthKey))
  if (!snapshot.exists()) return null
  return parseDocument(snapshot.data())
}

async function deleteMppRencanaByMonth(projectId: string, monthKey: string): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  try {
    await deleteDoc(monthlyDocRef(projectId, normalizedMonthKey))
    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unknown error" }
  }
}

function subscribeMppRencanaMonthKeys(projectId: string, onData: (monthKeys: string[]) => void, onError?: (error: Error) => void): Unsubscribe {
  return onSnapshot(collectionRef(projectId), (snapshot) => onData(extractMonthKeysFromSnapshot(snapshot)), (error) => { onError?.(error); onData([]) })
}

async function listMppRencanaMonthKeys(projectId: string): Promise<string[]> {
  try {
    const snapshot = await getDocs(collectionRef(projectId))
    return extractMonthKeysFromSnapshot(snapshot)
  } catch {
    return []
  }
}

async function deleteMppRencanaLatest(projectId: string): Promise<{ error: string | null }> {
  try {
    await deleteDoc(latestDocRef(projectId))
    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unknown error" }
  }
}

export { saveMppRencanaLatest, subscribeMppRencanaLatest, getMppRencanaLatest, deleteMppRencanaLatest }
export { saveMppRencanaByMonth, subscribeMppRencanaByMonth, getMppRencanaByMonth, deleteMppRencanaByMonth, subscribeMppRencanaMonthKeys, listMppRencanaMonthKeys }
