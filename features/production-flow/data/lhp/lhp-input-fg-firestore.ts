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
import type { LhpWeekMode } from "@/features/production-flow/model/presets/lhp-input-fg-extractor"

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const COLLECTION_NAME = "productionFlowLhpInputFg"
const LATEST_DOC_ID = "latest"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface LhpInputFgSavedMetadata {
  fileName: string
  presetId: MonthlyPlanPresetId
  monthKey: string | null
  weekMode: LhpWeekMode
  customEndDays: number[]
  sheetName: string
  rowCount: number
  colCount: number
}

interface LhpInputFgRawValuesMetadata {
  sheetName: string
  rowCount: number
  colCount: number
}

interface LhpInputFgSavedBy {
  uid: string
  fullName?: string
}

interface LhpInputFgSavedDocument {
  aoa: (string | number | null)[][]
  inputFgValuesAoa: (string | number | null)[][] | null
  inputFgValuesMeta: LhpInputFgRawValuesMetadata | null
  metadata: LhpInputFgSavedMetadata
  savedAt: Date | null
  savedBy: LhpInputFgSavedBy | null
}

interface SaveLhpInputFgPayload {
  aoa: (string | number | null)[][]
  inputFgValuesAoa?: (string | number | null)[][]
  inputFgValuesMeta?: LhpInputFgRawValuesMetadata
  metadata: LhpInputFgSavedMetadata
  savedBy: LhpInputFgSavedBy
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function lhpDocRef(projectId: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, LATEST_DOC_ID)
}

function lhpMonthlyDocRef(projectId: string, monthKey: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, monthKey)
}

function lhpCollectionRef(projectId: string) {
  return collection(db, "projects", projectId, COLLECTION_NAME)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function parseSavedBy(raw: unknown): LhpInputFgSavedBy | null {
  if (!isRecord(raw)) return null
  if (typeof raw.uid !== "string" || raw.uid.length === 0) return null
  return {
    uid: raw.uid,
    fullName: typeof raw.fullName === "string" ? raw.fullName : undefined,
  }
}

function parseMetadata(raw: unknown): LhpInputFgSavedMetadata {
  const fallback: LhpInputFgSavedMetadata = {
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

function parseRawValuesMetadata(raw: unknown): LhpInputFgRawValuesMetadata | null {
  if (!isRecord(raw)) return null

  const sheetName = typeof raw.sheetName === "string" ? raw.sheetName : ""
  const rowCount = typeof raw.rowCount === "number" ? raw.rowCount : 0
  const colCount = typeof raw.colCount === "number" ? raw.colCount : 0

  if (!sheetName && rowCount === 0 && colCount === 0) {
    return null
  }

  return { sheetName, rowCount, colCount }
}

function parseSerializedAoa(rawField: unknown): (string | number | null)[][] {
  const parsed: unknown = typeof rawField === "string" ? JSON.parse(rawField) : rawField
  const rawAoa = Array.isArray(parsed) ? parsed : []

  return rawAoa.map((row: unknown) =>
    Array.isArray(row)
      ? row.map((cell: unknown) => {
          if (cell === null || cell === undefined) return null
          if (typeof cell === "string") return cell
          if (typeof cell === "number") return cell
          return String(cell)
        })
      : [],
  )
}

function parseDocument(data: DocumentData): LhpInputFgSavedDocument {
  // Firestore does not support nested arrays — AoA is stored as a JSON string.
  const aoa = parseSerializedAoa(data.aoa)
  const inputFgValuesAoa = data.inputFgValuesAoa === undefined ? null : parseSerializedAoa(data.inputFgValuesAoa)

  const rawSavedAt = data.savedAt
  const savedAt = rawSavedAt instanceof Timestamp ? rawSavedAt.toDate() : null

  return {
    aoa,
    inputFgValuesAoa,
    inputFgValuesMeta: parseRawValuesMetadata(data.inputFgValuesMeta),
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

async function saveLhpInputFgLatest(
  projectId: string,
  payload: SaveLhpInputFgPayload,
): Promise<{ error: string | null }> {
  const monthKey = sanitizeMonthKey(payload.metadata.monthKey)
  if (!monthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }
  return saveLhpInputFgByMonth(projectId, monthKey, payload)
}

async function saveLhpInputFgByMonth(
  projectId: string,
  monthKey: string,
  payload: SaveLhpInputFgPayload,
): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }

  try {
    const ref = lhpMonthlyDocRef(projectId, normalizedMonthKey)
    const latestRef = lhpDocRef(projectId)
    const serializedAoa = serializeAoa(payload.aoa as unknown[][])
    const serializedInputFgValuesAoa = payload.inputFgValuesAoa ? serializeAoa(payload.inputFgValuesAoa as unknown[][]) : null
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
    const rawValuesPayload = serializedInputFgValuesAoa
      ? {
          inputFgValuesAoa: JSON.stringify(serializedInputFgValuesAoa),
          inputFgValuesMeta: {
            sheetName: payload.inputFgValuesMeta?.sheetName ?? payload.metadata.sheetName,
            rowCount: serializedInputFgValuesAoa.length,
            colCount: serializedInputFgValuesAoa[0]?.length ?? 0,
          },
        }
      : {}

    await setDoc(
      ref,
      {
        aoa: JSON.stringify(serializedAoa),
        ...rawValuesPayload,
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
        ...rawValuesPayload,
        metadata,
        savedAt: serverTimestamp(),
        savedBy,
      },
      { merge: true },
    )

    return { error: null }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menyimpan data LHP Input FG"
    return { error: message }
  }
}

function subscribeLhpInputFgLatest(
  projectId: string,
  onData: (data: LhpInputFgSavedDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const ref = lhpDocRef(projectId)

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

async function getLhpInputFgLatest(projectId: string): Promise<LhpInputFgSavedDocument | null> {
  try {
    const ref = lhpDocRef(projectId)
    const snapshot = await getDoc(ref)
    if (!snapshot.exists()) return null
    return parseDocument(snapshot.data())
  } catch {
    return null
  }
}

function subscribeLhpInputFgByMonth(
  projectId: string,
  monthKey: string,
  onData: (data: LhpInputFgSavedDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    onData(null)
    return () => {}
  }

  return onSnapshot(
    lhpMonthlyDocRef(projectId, normalizedMonthKey),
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

async function getLhpInputFgByMonth(projectId: string, monthKey: string): Promise<LhpInputFgSavedDocument | null> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) return null

  try {
    const ref = lhpMonthlyDocRef(projectId, normalizedMonthKey)
    const snapshot = await getDoc(ref)
    if (!snapshot.exists()) return null
    return parseDocument(snapshot.data())
  } catch {
    return null
  }
}

async function deleteLhpInputFgByMonth(projectId: string, monthKey: string): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }

  try {
    const ref = lhpMonthlyDocRef(projectId, normalizedMonthKey)
    await deleteDoc(ref)
    return { error: null }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menghapus data LHP Input FG"
    return { error: message }
  }
}

function subscribeLhpInputFgMonthKeys(
  projectId: string,
  onData: (monthKeys: string[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    lhpCollectionRef(projectId),
    (snapshot) => {
      onData(extractMonthKeysFromSnapshot(snapshot))
    },
    (error) => {
      onError?.(error)
      onData([])
    },
  )
}

async function listLhpInputFgMonthKeys(projectId: string): Promise<string[]> {
  try {
    const snapshot = await getDocs(lhpCollectionRef(projectId))
    return extractMonthKeysFromSnapshot(snapshot)
  } catch {
    return []
  }
}

async function deleteLhpInputFgLatest(projectId: string): Promise<{ error: string | null }> {
  try {
    const ref = lhpDocRef(projectId)
    await deleteDoc(ref)
    return { error: null }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menghapus data LHP Input FG"
    return { error: message }
  }
}

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------

export { saveLhpInputFgLatest, subscribeLhpInputFgLatest, getLhpInputFgLatest, deleteLhpInputFgLatest }
export {
  saveLhpInputFgByMonth,
  subscribeLhpInputFgByMonth,
  getLhpInputFgByMonth,
  deleteLhpInputFgByMonth,
  subscribeLhpInputFgMonthKeys,
  listLhpInputFgMonthKeys,
}
export type {
  LhpInputFgSavedDocument,
  LhpInputFgSavedMetadata,
  LhpInputFgRawValuesMetadata,
  LhpInputFgSavedBy,
  SaveLhpInputFgPayload,
}
