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

const COLLECTION_NAME = "productionFlowLhpCodingGr"
const LATEST_DOC_ID = "latest"

interface LhpCodingGrSavedMetadata {
  fileName: string
  presetId: MonthlyPlanPresetId
  monthKey: string | null
  sheetName: string
  rowCount: number
  colCount: number
}

interface LhpCodingGrSavedBy {
  uid: string
  fullName?: string
}

interface LhpCodingGrSavedDocument {
  aoa: (string | number | null)[][]
  metadata: LhpCodingGrSavedMetadata
  savedAt: Date | null
  savedBy: LhpCodingGrSavedBy | null
}

interface SaveLhpCodingGrPayload {
  aoa: (string | number | null)[][]
  metadata: LhpCodingGrSavedMetadata
  savedBy: LhpCodingGrSavedBy
}

function latestDocRef(projectId: string) {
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

function parseSavedBy(raw: unknown): LhpCodingGrSavedBy | null {
  if (!isRecord(raw)) return null
  if (typeof raw.uid !== "string" || raw.uid.length === 0) return null
  return {
    uid: raw.uid,
    fullName: typeof raw.fullName === "string" ? raw.fullName : undefined,
  }
}

function parseMetadata(raw: unknown): LhpCodingGrSavedMetadata {
  const fallback: LhpCodingGrSavedMetadata = {
    fileName: "",
    presetId: "none",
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

function parseDocument(data: DocumentData): LhpCodingGrSavedDocument {
  const rawSavedAt = data.savedAt
  const savedAt = rawSavedAt instanceof Timestamp ? rawSavedAt.toDate() : null

  return {
    aoa: parseSerializedAoa(data.aoa),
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

async function saveLhpCodingGrByMonth(
  projectId: string,
  monthKey: string,
  payload: SaveLhpCodingGrPayload,
): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }

  try {
    const serializedAoa = serializeAoa(payload.aoa as unknown[][])
    const metadata = {
      fileName: payload.metadata.fileName,
      presetId: payload.metadata.presetId,
      monthKey: normalizedMonthKey,
      sheetName: payload.metadata.sheetName,
      rowCount: serializedAoa.length,
      colCount: serializedAoa[0]?.length ?? 0,
    }
    const savedBy = {
      uid: payload.savedBy.uid,
      ...(payload.savedBy.fullName ? { fullName: payload.savedBy.fullName } : {}),
    }

    await setDoc(
      monthlyDocRef(projectId, normalizedMonthKey),
      {
        aoa: JSON.stringify(serializedAoa),
        metadata,
        savedAt: serverTimestamp(),
        savedBy,
      },
      { merge: true },
    )

    await setDoc(
      latestDocRef(projectId),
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
    return { error: err instanceof Error ? err.message : "Gagal menyimpan data LHP Coding GR" }
  }
}

function subscribeLhpCodingGrByMonth(
  projectId: string,
  monthKey: string,
  onData: (data: LhpCodingGrSavedDocument | null) => void,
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
      onError?.(error)
      onData(null)
    },
  )
}

async function getLhpCodingGrByMonth(projectId: string, monthKey: string): Promise<LhpCodingGrSavedDocument | null> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) return null

  try {
    const snapshot = await getDoc(monthlyDocRef(projectId, normalizedMonthKey))
    if (!snapshot.exists()) return null
    return parseDocument(snapshot.data())
  } catch {
    return null
  }
}

async function deleteLhpCodingGrByMonth(projectId: string, monthKey: string): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }

  try {
    await deleteDoc(monthlyDocRef(projectId, normalizedMonthKey))
    return { error: null }
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Gagal menghapus data LHP Coding GR" }
  }
}

function subscribeLhpCodingGrMonthKeys(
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
      onError?.(error)
      onData([])
    },
  )
}

async function listLhpCodingGrMonthKeys(projectId: string): Promise<string[]> {
  try {
    const snapshot = await getDocs(collectionRef(projectId))
    return extractMonthKeysFromSnapshot(snapshot)
  } catch {
    return []
  }
}

export {
  saveLhpCodingGrByMonth,
  subscribeLhpCodingGrByMonth,
  getLhpCodingGrByMonth,
  deleteLhpCodingGrByMonth,
  subscribeLhpCodingGrMonthKeys,
  listLhpCodingGrMonthKeys,
}
export type { LhpCodingGrSavedDocument, LhpCodingGrSavedMetadata, LhpCodingGrSavedBy, SaveLhpCodingGrPayload }
