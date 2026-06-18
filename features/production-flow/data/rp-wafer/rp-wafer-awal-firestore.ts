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
import type { RpWaferWeekMode } from "@/features/production-flow/model/presets/rp-wafer-preset"

const COLLECTION_NAME = "productionFlowRpWaferAwal"
const LATEST_DOC_ID = "latest"

interface RpWaferAwalSavedMetadata {
  fileName: string
  presetId: MonthlyPlanPresetId
  monthKey: string | null
  weekMode: RpWaferWeekMode
  customEndDays: number[]
  sheetName: string
  rowCount: number
  colCount: number
}

interface RpWaferAwalSavedBy {
  uid: string
  fullName?: string
}

interface RpWaferAwalSavedDocument {
  aoa: (string | number | null)[][]
  metadata: RpWaferAwalSavedMetadata
  savedAt: Date | null
  savedBy: RpWaferAwalSavedBy | null
}

interface SaveRpWaferAwalPayload {
  aoa: (string | number | null)[][]
  metadata: RpWaferAwalSavedMetadata
  savedBy: RpWaferAwalSavedBy
}

const DATE_KEY_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})

function rpWaferAwalDocRef(projectId: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, LATEST_DOC_ID)
}

function rpWaferAwalMonthlyDocRef(projectId: string, monthKey: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, monthKey)
}

function rpWaferAwalCollectionRef(projectId: string) {
  return collection(db, "projects", projectId, COLLECTION_NAME)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function serializeAoa(aoa: unknown[][]): (string | number | null)[][] {
  return aoa.map((row) =>
    row.map((cell) => {
      if (cell === null || cell === undefined) return null
      if (cell instanceof Date) return DATE_KEY_FORMATTER.format(cell)
      if (typeof cell === "boolean") return cell ? "true" : "false"
      if (typeof cell === "number") return Number.isFinite(cell) ? cell : null
      if (typeof cell === "string") return cell
      return String(cell)
    }),
  )
}

function parseSavedBy(raw: unknown): RpWaferAwalSavedBy | null {
  if (!isRecord(raw)) return null
  if (typeof raw.uid !== "string" || raw.uid.length === 0) return null
  return {
    uid: raw.uid,
    fullName: typeof raw.fullName === "string" ? raw.fullName : undefined,
  }
}

function parseMetadata(raw: unknown): RpWaferAwalSavedMetadata {
  const fallback: RpWaferAwalSavedMetadata = {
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

function parseDocument(data: DocumentData): RpWaferAwalSavedDocument {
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

async function saveRpWaferAwalLatest(
  projectId: string,
  payload: SaveRpWaferAwalPayload,
): Promise<{ error: string | null }> {
  const monthKey = sanitizeMonthKey(payload.metadata.monthKey)
  if (!monthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }
  return saveRpWaferAwalByMonth(projectId, monthKey, payload)
}

async function saveRpWaferAwalByMonth(
  projectId: string,
  monthKey: string,
  payload: SaveRpWaferAwalPayload,
): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }

  try {
    const ref = rpWaferAwalMonthlyDocRef(projectId, normalizedMonthKey)
    const latestRef = rpWaferAwalDocRef(projectId)
    const serializedAoa = serializeAoa(payload.aoa)
    const metadata = {
      fileName: payload.metadata.fileName,
      presetId: payload.metadata.presetId,
      monthKey: normalizedMonthKey,
      weekMode: payload.metadata.weekMode,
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
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menyimpan data RP Awal"
    return { error: message }
  }
}

function subscribeRpWaferAwalLatest(
  projectId: string,
  onData: (data: RpWaferAwalSavedDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const ref = rpWaferAwalDocRef(projectId)

  return onSnapshot(
    ref,
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null)
        return
      }
      onData(parseDocument(snapshot.data()))
    },
    (error) => {
      onError?.(error)
      onData(null)
    },
  )
}

async function getRpWaferAwalLatest(projectId: string): Promise<RpWaferAwalSavedDocument | null> {
  try {
    const ref = rpWaferAwalDocRef(projectId)
    const snapshot = await getDoc(ref)
    if (!snapshot.exists()) return null
    return parseDocument(snapshot.data())
  } catch {
    return null
  }
}

function subscribeRpWaferAwalByMonth(
  projectId: string,
  monthKey: string,
  onData: (data: RpWaferAwalSavedDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    onData(null)
    return () => {}
  }

  return onSnapshot(
    rpWaferAwalMonthlyDocRef(projectId, normalizedMonthKey),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null)
        return
      }
      onData(parseDocument(snapshot.data()))
    },
    (error) => {
      onError?.(error)
      onData(null)
    },
  )
}

async function getRpWaferAwalByMonth(projectId: string, monthKey: string): Promise<RpWaferAwalSavedDocument | null> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) return null

  try {
    const ref = rpWaferAwalMonthlyDocRef(projectId, normalizedMonthKey)
    const snapshot = await getDoc(ref)
    if (!snapshot.exists()) return null
    return parseDocument(snapshot.data())
  } catch {
    return null
  }
}

async function deleteRpWaferAwalByMonth(projectId: string, monthKey: string): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }

  try {
    const ref = rpWaferAwalMonthlyDocRef(projectId, normalizedMonthKey)
    await deleteDoc(ref)
    return { error: null }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menghapus data RP Awal"
    return { error: message }
  }
}

function subscribeRpWaferAwalMonthKeys(
  projectId: string,
  onData: (monthKeys: string[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    rpWaferAwalCollectionRef(projectId),
    (snapshot) => {
      onData(extractMonthKeysFromSnapshot(snapshot))
    },
    (error) => {
      onError?.(error)
      onData([])
    },
  )
}

async function listRpWaferAwalMonthKeys(projectId: string): Promise<string[]> {
  try {
    const snapshot = await getDocs(rpWaferAwalCollectionRef(projectId))
    return extractMonthKeysFromSnapshot(snapshot)
  } catch {
    return []
  }
}

async function deleteRpWaferAwalLatest(projectId: string): Promise<{ error: string | null }> {
  try {
    const ref = rpWaferAwalDocRef(projectId)
    await deleteDoc(ref)
    return { error: null }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menghapus data RP Awal"
    return { error: message }
  }
}

export { saveRpWaferAwalLatest, subscribeRpWaferAwalLatest, getRpWaferAwalLatest, deleteRpWaferAwalLatest }
export {
  saveRpWaferAwalByMonth,
  subscribeRpWaferAwalByMonth,
  getRpWaferAwalByMonth,
  deleteRpWaferAwalByMonth,
  subscribeRpWaferAwalMonthKeys,
  listRpWaferAwalMonthKeys,
}
export type { RpWaferAwalSavedDocument, RpWaferAwalSavedMetadata, RpWaferAwalSavedBy, SaveRpWaferAwalPayload }
