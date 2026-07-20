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

const COLLECTION_NAME = "productionFlowDowntimeOven"

interface DtOvenSavedMetadata {
  fileName: string
  presetId: MonthlyPlanPresetId
  monthKey: string | null
  sheetName: string
  rowCount: number
  colCount: number
}

interface DtOvenSavedBy {
  uid: string
  fullName?: string
}

interface DtOvenSavedDocument {
  aoa: (string | number | null)[][]
  metadata: DtOvenSavedMetadata
  savedAt: Date | null
  savedBy: DtOvenSavedBy | null
}

interface SaveDtOvenPayload {
  aoa: (string | number | null)[][]
  metadata: DtOvenSavedMetadata
  savedBy: DtOvenSavedBy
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
  return aoa.map((row) => row.map((cell) => {
    if (cell === null || cell === undefined) return null
    if (typeof cell === "number") return Number.isFinite(cell) ? cell : null
    return typeof cell === "string" ? cell : String(cell)
  }))
}

function parseMetadata(raw: unknown): DtOvenSavedMetadata {
  const fallback: DtOvenSavedMetadata = {
    fileName: "",
    presetId: "downtime",
    monthKey: null,
    sheetName: "DT Oven",
    rowCount: 0,
    colCount: 0,
  }
  if (!isRecord(raw)) return fallback
  return {
    fileName: typeof raw.fileName === "string" ? raw.fileName : fallback.fileName,
    presetId: typeof raw.presetId === "string" ? raw.presetId as MonthlyPlanPresetId : fallback.presetId,
    monthKey: typeof raw.monthKey === "string" ? raw.monthKey : fallback.monthKey,
    sheetName: typeof raw.sheetName === "string" ? raw.sheetName : fallback.sheetName,
    rowCount: typeof raw.rowCount === "number" ? raw.rowCount : fallback.rowCount,
    colCount: typeof raw.colCount === "number" ? raw.colCount : fallback.colCount,
  }
}

function parseSavedBy(raw: unknown): DtOvenSavedBy | null {
  if (!isRecord(raw) || typeof raw.uid !== "string" || !raw.uid) return null
  return {
    uid: raw.uid,
    fullName: typeof raw.fullName === "string" ? raw.fullName : undefined,
  }
}

function parseDocument(data: DocumentData): DtOvenSavedDocument {
  const parsed: unknown = typeof data.aoa === "string" ? JSON.parse(data.aoa) : data.aoa
  const aoa = Array.isArray(parsed)
    ? parsed.map((row) => Array.isArray(row) ? row.map((cell) => {
      if (cell === null || cell === undefined) return null
      return typeof cell === "string" || typeof cell === "number" ? cell : String(cell)
    }) : [])
    : []
  return {
    aoa,
    metadata: parseMetadata(data.metadata),
    savedAt: data.savedAt instanceof Timestamp ? data.savedAt.toDate() : null,
    savedBy: parseSavedBy(data.savedBy),
  }
}

function extractMonthKeys(snapshot: QuerySnapshot<DocumentData>): string[] {
  const monthKeys = new Set<string>()
  snapshot.docs.forEach((snapshot) => {
    if (isValidMonthKey(snapshot.id)) {
      monthKeys.add(snapshot.id)
      return
    }
    const monthKey = sanitizeMonthKey(snapshot.data().metadata?.monthKey)
    if (monthKey) monthKeys.add(monthKey)
  })
  return sortMonthKeysDesc([...monthKeys])
}

async function saveDtOvenByMonth(
  projectId: string,
  monthKey: string,
  payload: SaveDtOvenPayload,
): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) return { error: "Month tidak valid. Gunakan format YYYY-MM." }

  try {
    const aoa = serializeAoa(payload.aoa)
    await setDoc(monthlyDocRef(projectId, normalizedMonthKey), {
      aoa: JSON.stringify(aoa),
      metadata: {
        ...payload.metadata,
        monthKey: normalizedMonthKey,
        rowCount: aoa.length,
        colCount: aoa[0]?.length ?? 0,
      },
      savedAt: serverTimestamp(),
      savedBy: payload.savedBy,
    })
    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal menyimpan data Downtime Oven" }
  }
}

function subscribeDtOvenByMonth(
  projectId: string,
  monthKey: string,
  onData: (data: DtOvenSavedDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    onData(null)
    return () => {}
  }
  return onSnapshot(monthlyDocRef(projectId, normalizedMonthKey), (snapshot) => {
    onData(snapshot.exists() ? parseDocument(snapshot.data()) : null)
  }, (error) => {
    onData(null)
    onError?.(error)
  })
}

async function getDtOvenByMonth(projectId: string, monthKey: string): Promise<DtOvenSavedDocument | null> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) return null
  const snapshot = await getDoc(monthlyDocRef(projectId, normalizedMonthKey))
  return snapshot.exists() ? parseDocument(snapshot.data()) : null
}

async function deleteDtOvenByMonth(projectId: string, monthKey: string): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  try {
    await deleteDoc(monthlyDocRef(projectId, normalizedMonthKey))
    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal menghapus data Downtime Oven" }
  }
}

async function listDtOvenMonthKeys(projectId: string): Promise<string[]> {
  try {
    return extractMonthKeys(await getDocs(collectionRef(projectId)))
  } catch {
    return []
  }
}

async function listDtOvenMonthlyDocuments(
  projectId: string,
): Promise<Array<{ monthKey: string; data: DtOvenSavedDocument }>> {
  try {
    const documents = await getDocs(collectionRef(projectId))
    const byMonthKey = new Map<string, DtOvenSavedDocument>()
    documents.docs.forEach((snapshot) => {
      const data = parseDocument(snapshot.data())
      const monthKey = sanitizeMonthKey(snapshot.id) ?? sanitizeMonthKey(data.metadata.monthKey)
      if (monthKey) byMonthKey.set(monthKey, data)
    })
    return sortMonthKeysDesc([...byMonthKey.keys()]).map((monthKey) => ({
      monthKey,
      data: byMonthKey.get(monthKey) as DtOvenSavedDocument,
    }))
  } catch {
    return []
  }
}

function subscribeDtOvenMonthKeys(
  projectId: string,
  onData: (monthKeys: string[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(collectionRef(projectId), (snapshot) => {
    onData(extractMonthKeys(snapshot))
  }, (error) => {
    onData([])
    onError?.(error)
  })
}

export {
  deleteDtOvenByMonth,
  getDtOvenByMonth,
  listDtOvenMonthlyDocuments,
  listDtOvenMonthKeys,
  saveDtOvenByMonth,
  subscribeDtOvenByMonth,
  subscribeDtOvenMonthKeys,
}
export type { DtOvenSavedBy, DtOvenSavedDocument, DtOvenSavedMetadata, SaveDtOvenPayload }
