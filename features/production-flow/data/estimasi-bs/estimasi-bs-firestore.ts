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
import type { MonthlyPlanPresetId } from "@/features/production-flow/model/presets/preset-registry"

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const COLLECTION_NAME = "productionFlowEstimasiBs"
const LATEST_DOC_ID = "latest"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface EstimasiBsSavedMetadata {
  fileName: string
  presetId: MonthlyPlanPresetId
  monthKey: string | null
  sheetName: string
  rowCount: number
  colCount: number
}

interface EstimasiBsSavedBy {
  uid: string
  fullName?: string
}

interface EstimasiBsSavedDocument {
  aoa: (string | number | null)[][]
  metadata: EstimasiBsSavedMetadata
  savedAt: Date | null
  savedBy: EstimasiBsSavedBy | null
}

interface SaveEstimasiBsPayload {
  aoa: (string | number | null)[][]
  metadata: EstimasiBsSavedMetadata
  savedBy: EstimasiBsSavedBy
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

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

function serializeAoa(aoa: unknown[][]): (string | number | null)[][] {
  return aoa.map((row) =>
    row.map((cell) => {
      if (cell === null || cell === undefined) return null
      if (typeof cell === "number") return Number.isFinite(cell) ? cell : null
      if (typeof cell === "string") return cell
      return String(cell)
    }),
  )
}

function parseSavedBy(raw: unknown): EstimasiBsSavedBy | null {
  if (!isRecord(raw)) return null
  if (typeof raw.uid !== "string" || raw.uid.length === 0) return null
  return {
    uid: raw.uid,
    fullName: typeof raw.fullName === "string" ? raw.fullName : undefined,
  }
}

function parseMetadata(raw: unknown): EstimasiBsSavedMetadata {
  const fallback: EstimasiBsSavedMetadata = {
    fileName: "",
    presetId: "none",
    monthKey: null,
    sheetName: "",
    rowCount: 0,
    colCount: 0,
  }
  if (!isRecord(raw)) return fallback
  return {
    fileName: typeof raw.fileName === "string" ? raw.fileName : fallback.fileName,
    presetId: typeof raw.presetId === "string" ? (raw.presetId as MonthlyPlanPresetId) : fallback.presetId,
    monthKey: typeof raw.monthKey === "string" ? raw.monthKey : fallback.monthKey,
    sheetName: typeof raw.sheetName === "string" ? raw.sheetName : fallback.sheetName,
    rowCount: typeof raw.rowCount === "number" ? raw.rowCount : fallback.rowCount,
    colCount: typeof raw.colCount === "number" ? raw.colCount : fallback.colCount,
  }
}

function parseDocument(data: DocumentData): EstimasiBsSavedDocument {
  const rawField = data.aoa
  const parsed: unknown = typeof rawField === "string" ? JSON.parse(rawField) : rawField
  const rawAoa = Array.isArray(parsed) ? parsed : []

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

// ---------------------------------------------------------------------------
// CRUD Operations
// ---------------------------------------------------------------------------

async function saveEstimasiBsLatest(
  projectId: string,
  payload: SaveEstimasiBsPayload,
): Promise<{ error: string | null }> {
  const monthKey = sanitizeMonthKey(payload.metadata.monthKey)
  if (!monthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }
  return saveEstimasiBsByMonth(projectId, monthKey, payload)
}

async function saveEstimasiBsByMonth(
  projectId: string,
  monthKey: string,
  payload: SaveEstimasiBsPayload,
): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }

  try {
    const serializedAoa = serializeAoa(payload.aoa)
    const metadata = {
      ...payload.metadata,
      monthKey: normalizedMonthKey,
      rowCount: serializedAoa.length,
      colCount: serializedAoa.length > 0 ? serializedAoa[0].length : 0,
    }

    await setDoc(monthlyDocRef(projectId, normalizedMonthKey), {
      aoa: JSON.stringify(serializedAoa),
      metadata,
      savedBy: payload.savedBy,
      savedAt: serverTimestamp(),
    })

    await setDoc(
      docRef(projectId),
      {
        aoa: JSON.stringify(serializedAoa),
        metadata,
        savedBy: payload.savedBy,
        savedAt: serverTimestamp(),
      },
      { merge: true },
    )

    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unknown error" }
  }
}

function subscribeEstimasiBsLatest(
  projectId: string,
  onData: (data: EstimasiBsSavedDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    docRef(projectId),
    (snap) => {
      if (!snap.exists()) {
        onData(null)
        return
      }
      onData(parseDocument(snap.data()))
    },
    (error) => {
      onData(null)
      onError?.(error)
    },
  )
}

async function getEstimasiBsLatest(projectId: string) {
  const snap = await getDoc(docRef(projectId))
  if (!snap.exists()) return null
  return parseDocument(snap.data())
}

function subscribeEstimasiBsByMonth(
  projectId: string,
  monthKey: string,
  onData: (data: EstimasiBsSavedDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    onData(null)
    return () => {}
  }

  return onSnapshot(
    monthlyDocRef(projectId, normalizedMonthKey),
    (snap) => {
      if (!snap.exists()) {
        onData(null)
        return
      }
      onData(parseDocument(snap.data()))
    },
    (error) => {
      onData(null)
      onError?.(error)
    },
  )
}

async function getEstimasiBsByMonth(projectId: string, monthKey: string) {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) return null
  const snap = await getDoc(monthlyDocRef(projectId, normalizedMonthKey))
  if (!snap.exists()) return null
  return parseDocument(snap.data())
}

async function deleteEstimasiBsByMonth(projectId: string, monthKey: string): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }

  try {
    await deleteDoc(monthlyDocRef(projectId, normalizedMonthKey))
    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unknown error" }
  }
}

function subscribeEstimasiBsMonthKeys(
  projectId: string,
  onData: (monthKeys: string[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    collectionRef(projectId),
    (snapshot) => {
      onData(extractMonthKeysFromSnapshot(snapshot))
    },
    (error) => {
      onError?.(error)
      onData([])
    },
  )
}

async function listEstimasiBsMonthKeys(projectId: string): Promise<string[]> {
  try {
    const snapshot = await getDocs(collectionRef(projectId))
    return extractMonthKeysFromSnapshot(snapshot)
  } catch {
    return []
  }
}

async function deleteEstimasiBsLatest(projectId: string): Promise<{ error: string | null }> {
  try {
    await deleteDoc(docRef(projectId))
    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unknown error" }
  }
}

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------

export {
  saveEstimasiBsLatest,
  subscribeEstimasiBsLatest,
  getEstimasiBsLatest,
  deleteEstimasiBsLatest,
  saveEstimasiBsByMonth,
  subscribeEstimasiBsByMonth,
  getEstimasiBsByMonth,
  deleteEstimasiBsByMonth,
  subscribeEstimasiBsMonthKeys,
  listEstimasiBsMonthKeys,
}
export type { EstimasiBsSavedDocument, EstimasiBsSavedMetadata, EstimasiBsSavedBy, SaveEstimasiBsPayload }
