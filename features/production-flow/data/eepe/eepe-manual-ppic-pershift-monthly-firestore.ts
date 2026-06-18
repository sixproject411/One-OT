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

const COLLECTION_NAME = "productionFlowEepeManualPpicPershiftMonthly"
const LATEST_DOC_ID = "latest"

interface EepeManualPpicPershiftSavedMetadata {
  fileName: string
  presetId: MonthlyPlanPresetId
  monthKey: string | null
  weekMode: EepeWeekMode
  customEndDays: number[]
  sheetName: string
  rowCount: number
  colCount: number
}

interface EepeManualPpicPershiftSavedBy {
  uid: string
  fullName?: string
}

interface EepeManualPpicPershiftSavedDocument {
  aoa: (string | number | null)[][]
  metadata: EepeManualPpicPershiftSavedMetadata
  savedAt: Date | null
  savedBy: EepeManualPpicPershiftSavedBy | null
}

interface SaveEepeManualPpicPershiftPayload {
  aoa: (string | number | null)[][]
  metadata: EepeManualPpicPershiftSavedMetadata
  savedBy: EepeManualPpicPershiftSavedBy
}

function monthlyDocRef(projectId: string, monthKey: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, monthKey)
}

function latestDocRef(projectId: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, LATEST_DOC_ID)
}

function collectionRef(projectId: string) {
  return collection(db, "projects", projectId, COLLECTION_NAME)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function parseSavedBy(raw: unknown): EepeManualPpicPershiftSavedBy | null {
  if (!isRecord(raw)) return null
  if (typeof raw.uid !== "string" || raw.uid.length === 0) return null
  return {
    uid: raw.uid,
    fullName: typeof raw.fullName === "string" ? raw.fullName : undefined,
  }
}

function parseMetadata(raw: unknown): EepeManualPpicPershiftSavedMetadata {
  const fallback: EepeManualPpicPershiftSavedMetadata = {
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
    customEndDays: Array.isArray(raw.customEndDays) ? raw.customEndDays.filter((value): value is number => typeof value === "number") : [],
    sheetName: typeof raw.sheetName === "string" ? raw.sheetName : fallback.sheetName,
    rowCount: typeof raw.rowCount === "number" ? raw.rowCount : fallback.rowCount,
    colCount: typeof raw.colCount === "number" ? raw.colCount : fallback.colCount,
  }
}

function parseDocument(data: DocumentData): EepeManualPpicPershiftSavedDocument {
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

async function saveEepeManualPpicPershiftMonthlyByMonth(
  projectId: string,
  monthKey: string,
  payload: SaveEepeManualPpicPershiftPayload,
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
      colCount: serializedAoa[0]?.length ?? 0,
    }

    const docData = {
      aoa: JSON.stringify(serializedAoa),
      metadata,
      savedBy: payload.savedBy,
      savedAt: serverTimestamp(),
    }

    await setDoc(monthlyDocRef(projectId, normalizedMonthKey), docData)
    await setDoc(latestDocRef(projectId), docData, { merge: true })
    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unknown error" }
  }
}

function subscribeEepeManualPpicPershiftMonthlyByMonth(
  projectId: string,
  monthKey: string,
  onData: (data: EepeManualPpicPershiftSavedDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    onData(null)
    return () => {}
  }

  return onSnapshot(
    monthlyDocRef(projectId, normalizedMonthKey),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null)
        return
      }
      onData(parseDocument(snapshot.data()))
    },
    (error) => {
      onData(null)
      onError?.(error)
    },
  )
}

function subscribeEepeManualPpicPershiftMonthKeys(
  projectId: string,
  onData: (monthKeys: string[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    collectionRef(projectId),
    (snapshot) => onData(extractMonthKeysFromSnapshot(snapshot)),
    (error) => {
      onError?.(error)
      onData([])
    },
  )
}

async function getEepeManualPpicPershiftMonthlyByMonth(projectId: string, monthKey: string) {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) return null
  const snapshot = await getDoc(monthlyDocRef(projectId, normalizedMonthKey))
  if (!snapshot.exists()) return null
  return parseDocument(snapshot.data())
}

async function getEepeManualPpicPershiftMonthlyLatest(projectId: string) {
  const snapshot = await getDoc(latestDocRef(projectId))
  if (!snapshot.exists()) return null
  return parseDocument(snapshot.data())
}

function subscribeEepeManualPpicPershiftMonthlyLatest(
  projectId: string,
  onData: (data: EepeManualPpicPershiftSavedDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    latestDocRef(projectId),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null)
        return
      }
      onData(parseDocument(snapshot.data()))
    },
    (error) => {
      onData(null)
      onError?.(error)
    },
  )
}

async function deleteEepeManualPpicPershiftMonthlyByMonth(projectId: string, monthKey: string): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }

  try {
    await deleteDoc(monthlyDocRef(projectId, normalizedMonthKey))
    const latestSnapshot = await getDoc(latestDocRef(projectId))
    if (latestSnapshot.exists()) {
      const latestMonthKey = sanitizeMonthKey(latestSnapshot.data().metadata?.monthKey)
      if (latestMonthKey === normalizedMonthKey) {
        await deleteDoc(latestDocRef(projectId))
      }
    }
    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unknown error" }
  }
}

async function deleteEepeManualPpicPershiftMonthlyLatest(projectId: string): Promise<{ error: string | null }> {
  try {
    await deleteDoc(latestDocRef(projectId))
    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unknown error" }
  }
}

async function listEepeManualPpicPershiftMonthKeys(projectId: string): Promise<string[]> {
  const snapshot = await getDocs(collectionRef(projectId))
  return extractMonthKeysFromSnapshot(snapshot)
}

export {
  deleteEepeManualPpicPershiftMonthlyByMonth,
  deleteEepeManualPpicPershiftMonthlyLatest,
  getEepeManualPpicPershiftMonthlyByMonth,
  getEepeManualPpicPershiftMonthlyLatest,
  listEepeManualPpicPershiftMonthKeys,
  saveEepeManualPpicPershiftMonthlyByMonth,
  subscribeEepeManualPpicPershiftMonthKeys,
  subscribeEepeManualPpicPershiftMonthlyByMonth,
  subscribeEepeManualPpicPershiftMonthlyLatest,
}
export type {
  EepeManualPpicPershiftSavedBy,
  EepeManualPpicPershiftSavedDocument,
  EepeManualPpicPershiftSavedMetadata,
  SaveEepeManualPpicPershiftPayload,
}
