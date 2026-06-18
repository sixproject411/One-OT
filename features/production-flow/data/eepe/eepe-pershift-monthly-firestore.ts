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
import type { MonthlyPlanPresetId } from "@/features/production-flow/model/presets/preset-registry"
import type { EepeWeekMode } from "@/features/production-flow/model/presets/eepe-monthly-pivot"

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const COLLECTION_NAME = "productionFlowEepePershiftMonthly"
const LATEST_DOC_ID = "latest"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface EepePershiftSavedMetadata {
  fileName: string
  presetId: MonthlyPlanPresetId
  monthKey: string | null
  weekMode: EepeWeekMode
  customEndDays: number[]
  sheetName: string
  rowCount: number
  colCount: number
}

interface EepePershiftSavedBy {
  uid: string
  fullName?: string
}

interface EepePershiftSavedDocument {
  aoa: (string | number | null)[][]
  metadata: EepePershiftSavedMetadata
  savedAt: Date | null
  savedBy: EepePershiftSavedBy | null
}

interface SaveEepePershiftPayload {
  aoa: (string | number | null)[][]
  metadata: EepePershiftSavedMetadata
  savedBy: EepePershiftSavedBy
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function eepeDocRef(projectId: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, LATEST_DOC_ID)
}

function eepeMonthlyDocRef(projectId: string, monthKey: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, monthKey)
}

function eepeCollectionRef(projectId: string) {
  return collection(db, "projects", projectId, COLLECTION_NAME)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function parseSavedBy(raw: unknown): EepePershiftSavedBy | null {
  if (!isRecord(raw)) return null
  if (typeof raw.uid !== "string" || raw.uid.length === 0) return null
  return {
    uid: raw.uid,
    fullName: typeof raw.fullName === "string" ? raw.fullName : undefined,
  }
}

function parseMetadata(raw: unknown): EepePershiftSavedMetadata {
  const fallback: EepePershiftSavedMetadata = {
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
    weekMode: raw.weekMode === "auto" || raw.weekMode === "custom" ? raw.weekMode : fallback.weekMode,
    customEndDays: Array.isArray(raw.customEndDays) ? raw.customEndDays.filter((v): v is number => typeof v === "number") : fallback.customEndDays,
    sheetName: typeof raw.sheetName === "string" ? raw.sheetName : fallback.sheetName,
    rowCount: typeof raw.rowCount === "number" ? raw.rowCount : fallback.rowCount,
    colCount: typeof raw.colCount === "number" ? raw.colCount : fallback.colCount,
  }
}

function parseDocument(data: DocumentData): EepePershiftSavedDocument {
  // Firestore does not support nested arrays — AoA is stored as a JSON string.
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

async function saveEepePershiftMonthlyLatest(
  projectId: string,
  payload: SaveEepePershiftPayload,
): Promise<{ error: string | null }> {
  const monthKey = sanitizeMonthKey(payload.metadata.monthKey)
  if (!monthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }
  return saveEepePershiftMonthlyByMonth(projectId, monthKey, payload)
}

async function saveEepePershiftMonthlyByMonth(
  projectId: string,
  monthKey: string,
  payload: SaveEepePershiftPayload,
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

    await setDoc(eepeMonthlyDocRef(projectId, normalizedMonthKey), {
      aoa: JSON.stringify(serializedAoa),
      metadata,
      savedBy: payload.savedBy,
      savedAt: serverTimestamp(),
    })

    await setDoc(
      eepeDocRef(projectId),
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

function subscribeEepePershiftMonthlyLatest(
  projectId: string,
  onData: (data: EepePershiftSavedDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    eepeDocRef(projectId),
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

async function getEepePershiftMonthlyLatest(projectId: string) {
  const snap = await getDoc(eepeDocRef(projectId))
  if (!snap.exists()) return null
  return parseDocument(snap.data())
}

function subscribeEepePershiftMonthlyByMonth(
  projectId: string,
  monthKey: string,
  onData: (data: EepePershiftSavedDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    onData(null)
    return () => {}
  }

  return onSnapshot(
    eepeMonthlyDocRef(projectId, normalizedMonthKey),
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

async function getEepePershiftMonthlyByMonth(projectId: string, monthKey: string) {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) return null
  const snap = await getDoc(eepeMonthlyDocRef(projectId, normalizedMonthKey))
  if (!snap.exists()) return null
  return parseDocument(snap.data())
}

async function deleteEepePershiftMonthlyByMonth(projectId: string, monthKey: string): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }

  try {
    await deleteDoc(eepeMonthlyDocRef(projectId, normalizedMonthKey))
    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unknown error" }
  }
}

function subscribeEepePershiftMonthKeys(
  projectId: string,
  onData: (monthKeys: string[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    eepeCollectionRef(projectId),
    (snapshot) => {
      onData(extractMonthKeysFromSnapshot(snapshot))
    },
    (error) => {
      onError?.(error)
      onData([])
    },
  )
}

async function listEepePershiftMonthKeys(projectId: string): Promise<string[]> {
  try {
    const snapshot = await getDocs(eepeCollectionRef(projectId))
    return extractMonthKeysFromSnapshot(snapshot)
  } catch {
    return []
  }
}

async function deleteEepePershiftMonthlyLatest(projectId: string): Promise<{ error: string | null }> {
  try {
    await deleteDoc(eepeDocRef(projectId))
    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unknown error" }
  }
}

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------

export {
  saveEepePershiftMonthlyLatest,
  subscribeEepePershiftMonthlyLatest,
  getEepePershiftMonthlyLatest,
  deleteEepePershiftMonthlyLatest,
  saveEepePershiftMonthlyByMonth,
  subscribeEepePershiftMonthlyByMonth,
  getEepePershiftMonthlyByMonth,
  deleteEepePershiftMonthlyByMonth,
  subscribeEepePershiftMonthKeys,
  listEepePershiftMonthKeys,
}
export type {
  EepePershiftSavedDocument,
  EepePershiftSavedMetadata,
  EepePershiftSavedBy,
  SaveEepePershiftPayload,
}
