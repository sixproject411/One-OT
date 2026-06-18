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
import type { EepeWeekMode } from "@/features/production-flow/model/presets/eepe-monthly-pivot"
import type { MonthlyPlanPresetId } from "@/features/production-flow/model/presets/preset-registry"

const COLLECTION_NAME = "productionFlowEepePerGramasiMonthly"
const LATEST_DOC_ID = "latest"

interface EepePerGramasiSavedMetadata {
  fileName: string
  presetId: MonthlyPlanPresetId
  monthKey: string | null
  weekMode: EepeWeekMode
  customEndDays: number[]
  sheetName: string
  rowCount: number
  colCount: number
}

interface EepePerGramasiSavedBy {
  uid: string
  fullName?: string
}

interface EepePerGramasiSavedDocument {
  aoa: (string | number | null)[][]
  metadata: EepePerGramasiSavedMetadata
  savedAt: Date | null
  savedBy: EepePerGramasiSavedBy | null
}

interface SaveEepePerGramasiPayload {
  aoa: (string | number | null)[][]
  metadata: EepePerGramasiSavedMetadata
  savedBy: EepePerGramasiSavedBy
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

function parseSavedBy(raw: unknown): EepePerGramasiSavedBy | null {
  if (!isRecord(raw) || typeof raw.uid !== "string" || raw.uid.length === 0) return null
  return {
    uid: raw.uid,
    fullName: typeof raw.fullName === "string" ? raw.fullName : undefined,
  }
}

function parseMetadata(raw: unknown): EepePerGramasiSavedMetadata {
  const fallback: EepePerGramasiSavedMetadata = {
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
    customEndDays: Array.isArray(raw.customEndDays) ? raw.customEndDays.filter((value): value is number => typeof value === "number") : fallback.customEndDays,
    sheetName: typeof raw.sheetName === "string" ? raw.sheetName : fallback.sheetName,
    rowCount: typeof raw.rowCount === "number" ? raw.rowCount : fallback.rowCount,
    colCount: typeof raw.colCount === "number" ? raw.colCount : fallback.colCount,
  }
}

function parseDocument(data: DocumentData): EepePerGramasiSavedDocument {
  const rawField = data.aoa
  const parsed = typeof rawField === "string" ? JSON.parse(rawField) : rawField
  const rawAoa = Array.isArray(parsed) ? parsed : []

  const aoa: (string | number | null)[][] = rawAoa.map((row: unknown) =>
    Array.isArray(row)
      ? row.map((cell: unknown) => {
          if (cell === null || cell === undefined) return null
          if (typeof cell === "string" || typeof cell === "number") return cell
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
    if (parsedMonthKey) {
      months.add(parsedMonthKey)
    }
  })

  return sortMonthKeysDesc(Array.from(months))
}

async function saveEepePerGramasiMonthlyLatest(projectId: string, payload: SaveEepePerGramasiPayload) {
  const monthKey = sanitizeMonthKey(payload.metadata.monthKey)
  if (!monthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }

  return saveEepePerGramasiMonthlyByMonth(projectId, monthKey, payload)
}

async function saveEepePerGramasiMonthlyByMonth(projectId: string, monthKey: string, payload: SaveEepePerGramasiPayload) {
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
      colCount: serializedAoa[0]?.length ?? 0,
    }

    const docPayload = {
      aoa: JSON.stringify(serializedAoa),
      metadata,
      savedBy: payload.savedBy,
      savedAt: serverTimestamp(),
    }

    await setDoc(monthlyDocRef(projectId, normalizedMonthKey), docPayload)
    await setDoc(docRef(projectId), docPayload, { merge: true })

    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unknown error" }
  }
}

function subscribeEepePerGramasiMonthlyLatest(
  projectId: string,
  onData: (data: EepePerGramasiSavedDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    docRef(projectId),
    (snap) => {
      onData(snap.exists() ? parseDocument(snap.data()) : null)
    },
    (error) => {
      onData(null)
      onError?.(error)
    },
  )
}

async function getEepePerGramasiMonthlyLatest(projectId: string) {
  const snap = await getDoc(docRef(projectId))
  return snap.exists() ? parseDocument(snap.data()) : null
}

function subscribeEepePerGramasiMonthlyByMonth(
  projectId: string,
  monthKey: string,
  onData: (data: EepePerGramasiSavedDocument | null) => void,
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
      onData(snap.exists() ? parseDocument(snap.data()) : null)
    },
    (error) => {
      onData(null)
      onError?.(error)
    },
  )
}

async function getEepePerGramasiMonthlyByMonth(projectId: string, monthKey: string) {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) return null
  const snap = await getDoc(monthlyDocRef(projectId, normalizedMonthKey))
  return snap.exists() ? parseDocument(snap.data()) : null
}

async function deleteEepePerGramasiMonthlyByMonth(projectId: string, monthKey: string) {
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

function subscribeEepePerGramasiMonthKeys(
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
      onData([])
      onError?.(error)
    },
  )
}

async function listEepePerGramasiMonthKeys(projectId: string) {
  try {
    const snapshot = await getDocs(collectionRef(projectId))
    return extractMonthKeysFromSnapshot(snapshot)
  } catch {
    return []
  }
}

async function deleteEepePerGramasiMonthlyLatest(projectId: string) {
  try {
    await deleteDoc(docRef(projectId))
    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unknown error" }
  }
}

export {
  saveEepePerGramasiMonthlyLatest,
  subscribeEepePerGramasiMonthlyLatest,
  getEepePerGramasiMonthlyLatest,
  deleteEepePerGramasiMonthlyLatest,
  saveEepePerGramasiMonthlyByMonth,
  subscribeEepePerGramasiMonthlyByMonth,
  getEepePerGramasiMonthlyByMonth,
  deleteEepePerGramasiMonthlyByMonth,
  subscribeEepePerGramasiMonthKeys,
  listEepePerGramasiMonthKeys,
}
export type {
  EepePerGramasiSavedDocument,
  EepePerGramasiSavedMetadata,
  EepePerGramasiSavedBy,
  SaveEepePerGramasiPayload,
}
