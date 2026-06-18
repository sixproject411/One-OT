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

const COLLECTION_NAME = "productionFlowEepeManualMonthly"
const LATEST_DOC_ID = "latest"

interface EepeManualSavedMetadata {
  fileName: string
  presetId: MonthlyPlanPresetId
  monthKey: string | null
  weekMode: EepeWeekMode
  customEndDays: number[]
  sheetName: string
  rowCount: number
  colCount: number
}

interface EepeManualSavedBy {
  uid: string
  fullName?: string
}

interface EepeManualSavedDocument {
  aoa: (string | number | null)[][]
  metadata: EepeManualSavedMetadata
  savedAt: Date | null
  savedBy: EepeManualSavedBy | null
}

interface SaveEepeManualPayload {
  aoa: (string | number | null)[][]
  metadata: EepeManualSavedMetadata
  savedBy: EepeManualSavedBy
}

function eepeManualDocRef(projectId: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, LATEST_DOC_ID)
}

function eepeManualMonthlyDocRef(projectId: string, monthKey: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, monthKey)
}

function eepeManualCollectionRef(projectId: string) {
  return collection(db, "projects", projectId, COLLECTION_NAME)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function parseSavedBy(raw: unknown): EepeManualSavedBy | null {
  if (!isRecord(raw)) return null
  if (typeof raw.uid !== "string" || raw.uid.length === 0) return null
  return {
    uid: raw.uid,
    fullName: typeof raw.fullName === "string" ? raw.fullName : undefined,
  }
}

function parseMetadata(raw: unknown): EepeManualSavedMetadata {
  const fallback: EepeManualSavedMetadata = {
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

function parseDocument(data: DocumentData): EepeManualSavedDocument {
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

async function saveEepeManualMonthlyLatest(
  projectId: string,
  payload: SaveEepeManualPayload,
): Promise<{ error: string | null }> {
  const monthKey = sanitizeMonthKey(payload.metadata.monthKey)
  if (!monthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }
  return saveEepeManualMonthlyByMonth(projectId, monthKey, payload)
}

async function saveEepeManualMonthlyByMonth(
  projectId: string,
  monthKey: string,
  payload: SaveEepeManualPayload,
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

    await setDoc(eepeManualMonthlyDocRef(projectId, normalizedMonthKey), {
      aoa: JSON.stringify(serializedAoa),
      metadata,
      savedBy: payload.savedBy,
      savedAt: serverTimestamp(),
    })

    await setDoc(
      eepeManualDocRef(projectId),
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

function subscribeEepeManualMonthlyLatest(
  projectId: string,
  onData: (data: EepeManualSavedDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    eepeManualDocRef(projectId),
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

async function getEepeManualMonthlyLatest(projectId: string) {
  const snap = await getDoc(eepeManualDocRef(projectId))
  if (!snap.exists()) return null
  return parseDocument(snap.data())
}

function subscribeEepeManualMonthlyByMonth(
  projectId: string,
  monthKey: string,
  onData: (data: EepeManualSavedDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    onData(null)
    return () => {}
  }

  return onSnapshot(
    eepeManualMonthlyDocRef(projectId, normalizedMonthKey),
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

async function getEepeManualMonthlyByMonth(projectId: string, monthKey: string) {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) return null
  const snap = await getDoc(eepeManualMonthlyDocRef(projectId, normalizedMonthKey))
  if (!snap.exists()) return null
  return parseDocument(snap.data())
}

async function deleteEepeManualMonthlyByMonth(projectId: string, monthKey: string): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }

  try {
    await deleteDoc(eepeManualMonthlyDocRef(projectId, normalizedMonthKey))
    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unknown error" }
  }
}

function subscribeEepeManualMonthKeys(
  projectId: string,
  onData: (monthKeys: string[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    eepeManualCollectionRef(projectId),
    (snapshot) => {
      onData(extractMonthKeysFromSnapshot(snapshot))
    },
    (error) => {
      onError?.(error)
      onData([])
    },
  )
}

async function listEepeManualMonthKeys(projectId: string): Promise<string[]> {
  try {
    const snapshot = await getDocs(eepeManualCollectionRef(projectId))
    return extractMonthKeysFromSnapshot(snapshot)
  } catch {
    return []
  }
}

async function deleteEepeManualMonthlyLatest(projectId: string): Promise<{ error: string | null }> {
  try {
    await deleteDoc(eepeManualDocRef(projectId))
    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unknown error" }
  }
}

export {
  saveEepeManualMonthlyLatest,
  subscribeEepeManualMonthlyLatest,
  getEepeManualMonthlyLatest,
  deleteEepeManualMonthlyLatest,
  saveEepeManualMonthlyByMonth,
  subscribeEepeManualMonthlyByMonth,
  getEepeManualMonthlyByMonth,
  deleteEepeManualMonthlyByMonth,
  subscribeEepeManualMonthKeys,
  listEepeManualMonthKeys,
}
export type {
  EepeManualSavedDocument,
  EepeManualSavedMetadata,
  EepeManualSavedBy,
  SaveEepeManualPayload,
}
