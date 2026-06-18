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

const COLLECTION_NAME = "productionFlowOeeReport"
const LATEST_DOC_ID = "latest"

interface OeeReportSavedMetadata {
  fileName: string
  presetId: MonthlyPlanPresetId
  monthKey: string | null
  weekMode: "auto"
  customEndDays: number[]
  sheetName: string
  rowCount: number
  colCount: number
}

interface OeeReportSavedBy {
  uid: string
  fullName?: string
}

interface OeeReportSavedDocument {
  aoa: (string | number | null)[][]
  metadata: OeeReportSavedMetadata
  savedAt: Date | null
  savedBy: OeeReportSavedBy | null
}

interface SaveOeeReportPayload {
  aoa: (string | number | null)[][]
  metadata: OeeReportSavedMetadata
  savedBy: OeeReportSavedBy
}

function oeeReportDocRef(projectId: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, LATEST_DOC_ID)
}

function oeeReportMonthlyDocRef(projectId: string, monthKey: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, monthKey)
}

function oeeReportCollectionRef(projectId: string) {
  return collection(db, "projects", projectId, COLLECTION_NAME)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function parseSavedBy(raw: unknown): OeeReportSavedBy | null {
  if (!isRecord(raw)) return null
  if (typeof raw.uid !== "string" || raw.uid.length === 0) return null
  return {
    uid: raw.uid,
    fullName: typeof raw.fullName === "string" ? raw.fullName : undefined,
  }
}

function parseMetadata(raw: unknown): OeeReportSavedMetadata {
  const fallback: OeeReportSavedMetadata = {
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

function parseDocument(data: DocumentData): OeeReportSavedDocument {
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

async function saveOeeReportLatest(
  projectId: string,
  payload: SaveOeeReportPayload,
): Promise<{ error: string | null }> {
  const monthKey = sanitizeMonthKey(payload.metadata.monthKey)
  if (!monthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }
  return saveOeeReportByMonth(projectId, monthKey, payload)
}

async function saveOeeReportByMonth(
  projectId: string,
  monthKey: string,
  payload: SaveOeeReportPayload,
): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }

  try {
    const ref = oeeReportMonthlyDocRef(projectId, normalizedMonthKey)
    const latestRef = oeeReportDocRef(projectId)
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
    return { error: error instanceof Error ? error.message : "Gagal menyimpan OEE Report" }
  }
}

function subscribeOeeReportLatest(
  projectId: string,
  callback: (doc: OeeReportSavedDocument | null) => void,
): Unsubscribe {
  return onSnapshot(oeeReportDocRef(projectId), (snapshot) => {
    if (!snapshot.exists()) {
      callback(null)
      return
    }
    callback(parseDocument(snapshot.data()))
  })
}

function subscribeOeeReportByMonth(
  projectId: string,
  monthKey: string,
  callback: (doc: OeeReportSavedDocument | null) => void,
): Unsubscribe {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    callback(null)
    return () => undefined
  }

  return onSnapshot(oeeReportMonthlyDocRef(projectId, normalizedMonthKey), (snapshot) => {
    if (!snapshot.exists()) {
      callback(null)
      return
    }
    callback(parseDocument(snapshot.data()))
  })
}

function subscribeOeeReportMonthKeys(
  projectId: string,
  callback: (monthKeys: string[]) => void,
): Unsubscribe {
  return onSnapshot(oeeReportCollectionRef(projectId), (snapshot) => {
    callback(extractMonthKeysFromSnapshot(snapshot))
  })
}

async function listOeeReportMonthKeys(projectId: string): Promise<string[]> {
  const snapshot = await getDocs(oeeReportCollectionRef(projectId))
  return extractMonthKeysFromSnapshot(snapshot)
}

async function getOeeReportByMonth(projectId: string, monthKey: string): Promise<OeeReportSavedDocument | null> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    return null
  }

  const snapshot = await getDoc(oeeReportMonthlyDocRef(projectId, normalizedMonthKey))
  if (!snapshot.exists()) {
    return null
  }

  return parseDocument(snapshot.data())
}

async function deleteOeeReportByMonth(projectId: string, monthKey: string): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }

  try {
    await deleteDoc(oeeReportMonthlyDocRef(projectId, normalizedMonthKey))

    const latestSnapshot = await getDoc(oeeReportDocRef(projectId))
    if (latestSnapshot.exists()) {
      const latestMonthKey = sanitizeMonthKey(latestSnapshot.data().metadata?.monthKey)
      if (latestMonthKey === normalizedMonthKey) {
        await deleteDoc(oeeReportDocRef(projectId))
      }
    }

    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal menghapus OEE Report" }
  }
}

export {
  saveOeeReportLatest,
  saveOeeReportByMonth,
  subscribeOeeReportLatest,
  subscribeOeeReportByMonth,
  subscribeOeeReportMonthKeys,
  listOeeReportMonthKeys,
  getOeeReportByMonth,
  deleteOeeReportByMonth,
}

export type { OeeReportSavedBy, OeeReportSavedDocument, OeeReportSavedMetadata, SaveOeeReportPayload }
