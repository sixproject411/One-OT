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

const COLLECTION_NAME = "productionFlowOeeEntry"
const LATEST_DOC_ID = "latest"

interface OeeEntrySavedMetadata {
  fileName: string
  presetId: MonthlyPlanPresetId
  monthKey: string | null
  weekMode: "auto"
  customEndDays: number[]
  sheetName: string
  rowCount: number
  colCount: number
}

interface OeeEntrySavedBy {
  uid: string
  fullName?: string
}

interface OeeEntrySavedDocument {
  aoa: (string | number | null)[][]
  metadata: OeeEntrySavedMetadata
  savedAt: Date | null
  savedBy: OeeEntrySavedBy | null
}

interface SaveOeeEntryPayload {
  aoa: (string | number | null)[][]
  metadata: OeeEntrySavedMetadata
  savedBy: OeeEntrySavedBy
}

function oeeDocRef(projectId: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, LATEST_DOC_ID)
}

function oeeMonthlyDocRef(projectId: string, monthKey: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, monthKey)
}

function oeeCollectionRef(projectId: string) {
  return collection(db, "projects", projectId, COLLECTION_NAME)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function parseSavedBy(raw: unknown): OeeEntrySavedBy | null {
  if (!isRecord(raw)) return null
  if (typeof raw.uid !== "string" || raw.uid.length === 0) return null
  return {
    uid: raw.uid,
    fullName: typeof raw.fullName === "string" ? raw.fullName : undefined,
  }
}

function parseMetadata(raw: unknown): OeeEntrySavedMetadata {
  const fallback: OeeEntrySavedMetadata = {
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

function parseDocument(data: DocumentData): OeeEntrySavedDocument {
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

async function saveOeeEntryLatest(
  projectId: string,
  payload: SaveOeeEntryPayload,
): Promise<{ error: string | null }> {
  const monthKey = sanitizeMonthKey(payload.metadata.monthKey)
  if (!monthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }
  return saveOeeEntryByMonth(projectId, monthKey, payload)
}

async function saveOeeEntryByMonth(
  projectId: string,
  monthKey: string,
  payload: SaveOeeEntryPayload,
): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }

  try {
    const ref = oeeMonthlyDocRef(projectId, normalizedMonthKey)
    const latestRef = oeeDocRef(projectId)
    const serializedAoa = serializeAoa(payload.aoa as unknown[][])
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
        aoa: JSON.stringify(serializedAoa),
        metadata,
        savedAt: serverTimestamp(),
        savedBy,
      },
      { merge: true },
    )

    await setDoc(
      latestRef,
      {
        aoa: JSON.stringify(serializedAoa),
        metadata,
        savedAt: serverTimestamp(),
        savedBy,
      },
      { merge: true },
    )

    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal menyimpan OEE Entry" }
  }
}

function subscribeOeeEntryLatest(
  projectId: string,
  callback: (doc: OeeEntrySavedDocument | null) => void,
): Unsubscribe {
  return onSnapshot(oeeDocRef(projectId), (snapshot) => {
    if (!snapshot.exists()) {
      callback(null)
      return
    }
    callback(parseDocument(snapshot.data()))
  })
}

function subscribeOeeEntryByMonth(
  projectId: string,
  monthKey: string,
  callback: (doc: OeeEntrySavedDocument | null) => void,
): Unsubscribe {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    callback(null)
    return () => undefined
  }

  return onSnapshot(oeeMonthlyDocRef(projectId, normalizedMonthKey), (snapshot) => {
    if (!snapshot.exists()) {
      callback(null)
      return
    }
    callback(parseDocument(snapshot.data()))
  })
}

function subscribeOeeEntryMonthKeys(
  projectId: string,
  callback: (monthKeys: string[]) => void,
): Unsubscribe {
  return onSnapshot(oeeCollectionRef(projectId), (snapshot) => {
    callback(extractMonthKeysFromSnapshot(snapshot))
  })
}

async function listOeeEntryMonthKeys(projectId: string): Promise<string[]> {
  const snapshot = await getDocs(oeeCollectionRef(projectId))
  return extractMonthKeysFromSnapshot(snapshot)
}

async function getOeeEntryByMonth(projectId: string, monthKey: string): Promise<OeeEntrySavedDocument | null> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    return null
  }

  const snapshot = await getDoc(oeeMonthlyDocRef(projectId, normalizedMonthKey))
  if (!snapshot.exists()) {
    return null
  }

  return parseDocument(snapshot.data())
}

async function deleteOeeEntryByMonth(projectId: string, monthKey: string): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }

  try {
    await deleteDoc(oeeMonthlyDocRef(projectId, normalizedMonthKey))

    const latestSnapshot = await getDoc(oeeDocRef(projectId))
    if (latestSnapshot.exists()) {
      const latestMonthKey = sanitizeMonthKey(latestSnapshot.data().metadata?.monthKey)
      if (latestMonthKey === normalizedMonthKey) {
        await deleteDoc(oeeDocRef(projectId))
      }
    }

    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal menghapus OEE Entry" }
  }
}

export {
  saveOeeEntryLatest,
  saveOeeEntryByMonth,
  subscribeOeeEntryLatest,
  subscribeOeeEntryByMonth,
  subscribeOeeEntryMonthKeys,
  listOeeEntryMonthKeys,
  getOeeEntryByMonth,
  deleteOeeEntryByMonth,
}

export type { OeeEntrySavedBy, OeeEntrySavedDocument, OeeEntrySavedMetadata, SaveOeeEntryPayload }
