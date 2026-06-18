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

const COLLECTION_NAME = "productionFlowOeeMasterCapacity"
const LATEST_DOC_ID = "latest"

interface OeeMasterCapacitySavedMetadata {
  fileName: string
  presetId: MonthlyPlanPresetId
  monthKey: string | null
  sheetName: string
  rowCount: number
  colCount: number
}

interface OeeMasterCapacitySavedBy {
  uid: string
  fullName?: string
}

interface OeeMasterCapacitySavedDocument {
  aoa: (string | number | null)[][]
  metadata: OeeMasterCapacitySavedMetadata
  savedAt: Date | null
  savedBy: OeeMasterCapacitySavedBy | null
}

interface SaveOeeMasterCapacityPayload {
  aoa: (string | number | null)[][]
  metadata: OeeMasterCapacitySavedMetadata
  savedBy: OeeMasterCapacitySavedBy
}

function oeeMasterCapacityDocRef(projectId: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, LATEST_DOC_ID)
}

function oeeMasterCapacityMonthlyDocRef(projectId: string, monthKey: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, monthKey)
}

function oeeMasterCapacityCollectionRef(projectId: string) {
  return collection(db, "projects", projectId, COLLECTION_NAME)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function parseSavedBy(raw: unknown): OeeMasterCapacitySavedBy | null {
  if (!isRecord(raw)) return null
  if (typeof raw.uid !== "string" || raw.uid.length === 0) return null
  return {
    uid: raw.uid,
    fullName: typeof raw.fullName === "string" ? raw.fullName : undefined,
  }
}

function parseMetadata(raw: unknown): OeeMasterCapacitySavedMetadata {
  const fallback: OeeMasterCapacitySavedMetadata = {
    fileName: "",
    presetId: "none" as MonthlyPlanPresetId,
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

function parseDocument(data: DocumentData): OeeMasterCapacitySavedDocument {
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

async function saveOeeMasterCapacityByMonth(
  projectId: string,
  monthKey: string,
  payload: SaveOeeMasterCapacityPayload,
): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }

  try {
    const ref = oeeMasterCapacityMonthlyDocRef(projectId, normalizedMonthKey)
    const latestRef = oeeMasterCapacityDocRef(projectId)
    const serializedAoa = serializeAoa(payload.aoa as unknown[][])
    const metadata = {
      fileName: payload.metadata.fileName,
      presetId: payload.metadata.presetId,
      monthKey: normalizedMonthKey,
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
    return { error: error instanceof Error ? error.message : "Gagal menyimpan OEE Master Capacity" }
  }
}

function subscribeOeeMasterCapacityByMonth(
  projectId: string,
  monthKey: string,
  callback: (doc: OeeMasterCapacitySavedDocument | null) => void,
): Unsubscribe {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    callback(null)
    return () => undefined
  }

  return onSnapshot(oeeMasterCapacityMonthlyDocRef(projectId, normalizedMonthKey), (snapshot) => {
    if (!snapshot.exists()) {
      callback(null)
      return
    }
    callback(parseDocument(snapshot.data()))
  })
}

function subscribeOeeMasterCapacityMonthKeys(
  projectId: string,
  callback: (monthKeys: string[]) => void,
): Unsubscribe {
  return onSnapshot(oeeMasterCapacityCollectionRef(projectId), (snapshot) => {
    callback(extractMonthKeysFromSnapshot(snapshot))
  })
}

async function listOeeMasterCapacityMonthKeys(projectId: string): Promise<string[]> {
  const snapshot = await getDocs(oeeMasterCapacityCollectionRef(projectId))
  return extractMonthKeysFromSnapshot(snapshot)
}

async function getOeeMasterCapacityByMonth(projectId: string, monthKey: string): Promise<OeeMasterCapacitySavedDocument | null> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) return null

  const snapshot = await getDoc(oeeMasterCapacityMonthlyDocRef(projectId, normalizedMonthKey))
  if (!snapshot.exists()) return null

  return parseDocument(snapshot.data())
}

async function deleteOeeMasterCapacityByMonth(projectId: string, monthKey: string): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }

  try {
    await deleteDoc(oeeMasterCapacityMonthlyDocRef(projectId, normalizedMonthKey))

    const latestSnapshot = await getDoc(oeeMasterCapacityDocRef(projectId))
    if (latestSnapshot.exists()) {
      const latestMonthKey = sanitizeMonthKey(latestSnapshot.data().metadata?.monthKey)
      if (latestMonthKey === normalizedMonthKey) {
        await deleteDoc(oeeMasterCapacityDocRef(projectId))
      }
    }

    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal menghapus OEE Master Capacity" }
  }
}

export {
  saveOeeMasterCapacityByMonth,
  subscribeOeeMasterCapacityByMonth,
  subscribeOeeMasterCapacityMonthKeys,
  listOeeMasterCapacityMonthKeys,
  getOeeMasterCapacityByMonth,
  deleteOeeMasterCapacityByMonth,
}

export type { OeeMasterCapacitySavedBy, OeeMasterCapacitySavedDocument, OeeMasterCapacitySavedMetadata, SaveOeeMasterCapacityPayload }
