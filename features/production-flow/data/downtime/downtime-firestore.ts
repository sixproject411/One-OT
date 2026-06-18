import {
  collection,
  type DocumentData,
  type QuerySnapshot,
  query,
  type Unsubscribe,
  Timestamp,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  where,
  serverTimestamp,
  setDoc,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"
import { isValidMonthKey, sanitizeMonthKey, sortMonthKeysDesc } from "@/features/production-flow/data/shared/month-key-utils"

import type { MonthlyPlanPresetId } from "@/features/production-flow/model/presets/preset-registry"

const COLLECTION_NAME = "productionFlowDowntime"
const LATEST_DOC_ID = "latest"

interface DowntimeSavedMetadata {
  fileName: string
  presetId: MonthlyPlanPresetId
  monthKey: string | null
  weekMode: string
  sheetName: string
  rowCount: number
  colCount: number
}

interface DowntimeSavedBy {
  uid: string
  fullName?: string
}

interface DowntimeSavedDocument {
  aoa: (string | number | null)[][]
  metadata: DowntimeSavedMetadata
  savedAt: Date | null
  savedBy: DowntimeSavedBy | null
}

interface SaveDowntimePayload {
  aoa: (string | number | null)[][]
  metadata: DowntimeSavedMetadata
  savedBy: DowntimeSavedBy
}

type DowntimeSavedDocumentList = DowntimeSavedDocument[]

function downtimeDocRef(projectId: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, LATEST_DOC_ID)
}

function buildDowntimeDocId(monthKey: string, sheetName: string) {
  const normalizedSheet = sheetName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
  return `${monthKey}__${normalizedSheet || "sheet"}`
}

function downtimeSheetDocRef(projectId: string, monthKey: string, sheetName: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, buildDowntimeDocId(monthKey, sheetName))
}

function downtimeCollectionRef(projectId: string) {
  return collection(db, "projects", projectId, COLLECTION_NAME)
}

function downtimeMonthQuery(projectId: string, monthKey: string) {
  return query(downtimeCollectionRef(projectId), where("metadata.monthKey", "==", monthKey))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function serializeAoa(aoa: unknown[][]): (string | number | null)[][] {
  return aoa.map((row) =>
    row.map((cell) => {
      if (cell === null || cell === undefined) return null
      if (typeof cell === "number") return Number.isFinite(cell) ? cell : null
      if (typeof cell === "string") return cell
      return String(cell)
    }),
  )
}

function parseSavedBy(raw: unknown): DowntimeSavedBy | null {
  if (!isRecord(raw)) return null
  if (typeof raw.uid !== "string" || raw.uid.length === 0) return null
  return {
    uid: raw.uid,
    fullName: typeof raw.fullName === "string" ? raw.fullName : undefined,
  }
}

function parseMetadata(raw: unknown): DowntimeSavedMetadata {
  const fallback: DowntimeSavedMetadata = {
    fileName: "",
    presetId: "downtime",
    monthKey: null,
    weekMode: "auto",
    sheetName: "",
    rowCount: 0,
    colCount: 0,
  }
  if (!isRecord(raw)) return fallback
  return {
    fileName: typeof raw.fileName === "string" ? raw.fileName : fallback.fileName,
    presetId: typeof raw.presetId === "string" ? (raw.presetId as MonthlyPlanPresetId) : fallback.presetId,
    monthKey: typeof raw.monthKey === "string" ? raw.monthKey : fallback.monthKey,
    weekMode: typeof raw.weekMode === "string" ? raw.weekMode : fallback.weekMode,
    sheetName: typeof raw.sheetName === "string" ? raw.sheetName : fallback.sheetName,
    rowCount: typeof raw.rowCount === "number" ? raw.rowCount : fallback.rowCount,
    colCount: typeof raw.colCount === "number" ? raw.colCount : fallback.colCount,
  }
}

function parseDocument(data: DocumentData): DowntimeSavedDocument {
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

function getDowntimeDocumentsForMonth(snapshot: QuerySnapshot<DocumentData>, monthKey: string): DowntimeSavedDocumentList {
  return snapshot.docs
    .filter((docSnapshot) => docSnapshot.id !== LATEST_DOC_ID)
    .map((docSnapshot) => parseDocument(docSnapshot.data()))
    .filter((document) => sanitizeMonthKey(document.metadata.monthKey) === monthKey)
    .sort((left, right) => left.metadata.sheetName.localeCompare(right.metadata.sheetName))
}

async function saveDowntimeLatest(
  projectId: string,
  payload: SaveDowntimePayload,
): Promise<{ error: string | null }> {
  const monthKey = sanitizeMonthKey(payload.metadata.monthKey)
  if (!monthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }
  return saveDowntimeByMonth(projectId, monthKey, payload)
}

async function saveDowntimeByMonth(
  projectId: string,
  monthKey: string,
  payload: SaveDowntimePayload,
): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }

  try {
    const ref = downtimeSheetDocRef(projectId, normalizedMonthKey, payload.metadata.sheetName)
    const latestRef = downtimeDocRef(projectId)
    const serializedAoa = serializeAoa(payload.aoa)
    const metadata = {
      fileName: payload.metadata.fileName,
      presetId: payload.metadata.presetId,
      monthKey: normalizedMonthKey,
      weekMode: payload.metadata.weekMode || "auto",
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
    const message = err instanceof Error ? err.message : "Gagal menyimpan data Downtime"
    return { error: message }
  }
}

async function getDowntimeLatest(projectId: string): Promise<DowntimeSavedDocument | null> {
  const snapshot = await getDoc(downtimeDocRef(projectId))
  if (!snapshot.exists()) return null
  return parseDocument(snapshot.data())
}

async function getDowntimeByMonth(projectId: string, monthKey: string): Promise<DowntimeSavedDocumentList> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) return []

  const snapshot = await getDocs(downtimeMonthQuery(projectId, normalizedMonthKey))
  return getDowntimeDocumentsForMonth(snapshot, normalizedMonthKey)
}

async function deleteDowntimeLatest(projectId: string): Promise<{ error: string | null }> {
  try {
    await deleteDoc(downtimeDocRef(projectId))
    return { error: null }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menghapus data"
    return { error: message }
  }
}

async function deleteDowntimeByMonth(projectId: string, monthKey: string, sheetName?: string): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    return { error: "Month tidak valid." }
  }

  try {
    if (sheetName) {
      await deleteDoc(downtimeSheetDocRef(projectId, normalizedMonthKey, sheetName))

      const latestSnapshot = await getDoc(downtimeDocRef(projectId))
      if (latestSnapshot.exists()) {
        const latestMetadata = parseMetadata(latestSnapshot.data().metadata)
        const latestMonthKey = sanitizeMonthKey(latestMetadata.monthKey)
        if (latestMonthKey === normalizedMonthKey && latestMetadata.sheetName === sheetName) {
          await deleteDoc(downtimeDocRef(projectId))
        }
      }

      return { error: null }
    }

    const snapshot = await getDocs(downtimeMonthQuery(projectId, normalizedMonthKey))
    const matchingDocs = snapshot.docs.filter(
      (docSnapshot) =>
        docSnapshot.id !== LATEST_DOC_ID && sanitizeMonthKey(docSnapshot.data().metadata?.monthKey) === normalizedMonthKey,
    )
    await Promise.all(matchingDocs.map((docSnapshot) => deleteDoc(docSnapshot.ref)))

    const latestSnapshot = await getDoc(downtimeDocRef(projectId))
    if (latestSnapshot.exists()) {
      const latestMonthKey = sanitizeMonthKey(latestSnapshot.data().metadata?.monthKey)
      if (latestMonthKey === normalizedMonthKey) {
        await deleteDoc(downtimeDocRef(projectId))
      }
    }

    return { error: null }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menghapus data"
    return { error: message }
  }
}

async function listDowntimeMonthKeys(projectId: string): Promise<string[]> {
  const snapshot = await getDocs(downtimeCollectionRef(projectId))
  return extractMonthKeysFromSnapshot(snapshot)
}

function subscribeDowntimeLatest(
  projectId: string,
  onData: (data: DowntimeSavedDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const ref = downtimeDocRef(projectId)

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

function subscribeDowntimeByMonth(
  projectId: string,
  monthKey: string,
  onData: (data: DowntimeSavedDocumentList) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    onData([])
    return () => {}
  }

  return onSnapshot(
    downtimeMonthQuery(projectId, normalizedMonthKey),
    (snapshot) => {
      onData(getDowntimeDocumentsForMonth(snapshot, normalizedMonthKey))
    },
    (error) => {
      onError?.(error)
      onData([])
    },
  )
}

function subscribeDowntimeMonthKeys(
  projectId: string,
  onData: (monthKeys: string[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    downtimeCollectionRef(projectId),
    (snapshot) => {
      onData(extractMonthKeysFromSnapshot(snapshot))
    },
    (error) => {
      onError?.(error)
      onData([])
    },
  )
}

export {
  saveDowntimeLatest,
  subscribeDowntimeLatest,
  getDowntimeLatest,
  deleteDowntimeLatest,
  saveDowntimeByMonth,
  subscribeDowntimeByMonth,
  getDowntimeByMonth,
  deleteDowntimeByMonth,
  subscribeDowntimeMonthKeys,
  listDowntimeMonthKeys,
}
export type { DowntimeSavedDocument, DowntimeSavedMetadata, DowntimeSavedBy, SaveDowntimePayload }
