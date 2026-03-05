import {
  type DocumentData,
  type Unsubscribe,
  Timestamp,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"

import { serializeAoa } from "@/features/production-flow/data/rp-wafer-firestore"
import type { MonthlyPlanPresetId } from "@/features/production-flow/model/presets/preset-registry"
import type { EepeWeekMode } from "@/features/production-flow/model/presets/eepe-monthly-pivot"

const COLLECTION_NAME = "productionFlowEepeManualMonthly"
const DOC_ID = "latest"

interface EepeManualSavedMetadata {
  fileName: string
  presetId: MonthlyPlanPresetId
  monthKey: string | null
  weekMode: EepeWeekMode
  customEndDays: number[]
  sheetName: string
  rowCount: number
  colCount: number
}

interface EepeManualSavedBy {
  uid: string
  fullName?: string
}

interface EepeManualSavedDocument {
  aoa: (string | number | null)[][]
  metadata: EepeManualSavedMetadata
  savedAt: Date | null
  savedBy: EepeManualSavedBy | null
}

interface SaveEepeManualPayload {
  aoa: (string | number | null)[][]
  metadata: EepeManualSavedMetadata
  savedBy: EepeManualSavedBy
}

function eepeManualDocRef(projectId: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, DOC_ID)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function parseSavedBy(raw: unknown): EepeManualSavedBy | null {
  if (!isRecord(raw)) return null
  if (typeof raw.uid !== "string" || raw.uid.length === 0) return null
  return {
    uid: raw.uid,
    fullName: typeof raw.fullName === "string" ? raw.fullName : undefined,
  }
}

function parseMetadata(raw: unknown): EepeManualSavedMetadata {
  const fallback: EepeManualSavedMetadata = {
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

function parseDocument(data: DocumentData): EepeManualSavedDocument {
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

async function saveEepeManualMonthlyLatest(
  projectId: string,
  payload: SaveEepeManualPayload,
): Promise<{ error: string | null }> {
  try {
    const serializedAoa = serializeAoa(payload.aoa)
    await setDoc(eepeManualDocRef(projectId), {
      aoa: JSON.stringify(serializedAoa),
      metadata: {
        ...payload.metadata,
        rowCount: serializedAoa.length,
        colCount: serializedAoa.length > 0 ? serializedAoa[0].length : 0,
      },
      savedBy: payload.savedBy,
      savedAt: serverTimestamp(),
    })
    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unknown error" }
  }
}

function subscribeEepeManualMonthlyLatest(
  projectId: string,
  onData: (data: EepeManualSavedDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    eepeManualDocRef(projectId),
    (snap) => {
      if (!snap.exists()) {
        onData(null)
        return
      }
      onData(parseDocument(snap.data()))
    },
    (error) => {
      onData(null)
      onError?.(error)
    },
  )
}

async function getEepeManualMonthlyLatest(projectId: string) {
  const snap = await getDoc(eepeManualDocRef(projectId))
  if (!snap.exists()) return null
  return parseDocument(snap.data())
}

async function deleteEepeManualMonthlyLatest(projectId: string): Promise<{ error: string | null }> {
  try {
    await deleteDoc(eepeManualDocRef(projectId))
    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unknown error" }
  }
}

export {
  saveEepeManualMonthlyLatest,
  subscribeEepeManualMonthlyLatest,
  getEepeManualMonthlyLatest,
  deleteEepeManualMonthlyLatest,
}
export type {
  EepeManualSavedDocument,
  EepeManualSavedMetadata,
  EepeManualSavedBy,
  SaveEepeManualPayload,
}
