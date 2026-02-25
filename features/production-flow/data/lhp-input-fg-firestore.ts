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
import type { LhpWeekMode } from "@/features/production-flow/model/presets/lhp-input-fg-extractor"

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const COLLECTION_NAME = "productionFlowLhpInputFg"
const DOC_ID = "latest"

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

interface LhpInputFgSavedBy {
  uid: string
  fullName?: string
}

interface LhpInputFgSavedDocument {
  aoa: (string | number | null)[][]
  metadata: LhpInputFgSavedMetadata
  savedAt: Date | null
  savedBy: LhpInputFgSavedBy | null
}

interface SaveLhpInputFgPayload {
  aoa: (string | number | null)[][]
  metadata: LhpInputFgSavedMetadata
  savedBy: LhpInputFgSavedBy
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function lhpDocRef(projectId: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, DOC_ID)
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

function parseDocument(data: DocumentData): LhpInputFgSavedDocument {
  // Firestore does not support nested arrays — AoA is stored as a JSON string.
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

// ---------------------------------------------------------------------------
// CRUD Operations
// ---------------------------------------------------------------------------

async function saveLhpInputFgLatest(
  projectId: string,
  payload: SaveLhpInputFgPayload,
): Promise<{ error: string | null }> {
  try {
    const ref = lhpDocRef(projectId)
    const serializedAoa = serializeAoa(payload.aoa as unknown[][])

    await setDoc(
      ref,
      {
        aoa: JSON.stringify(serializedAoa),
        metadata: {
          fileName: payload.metadata.fileName,
          presetId: payload.metadata.presetId,
          monthKey: payload.metadata.monthKey,
          weekMode: payload.metadata.weekMode,
          customEndDays: payload.metadata.customEndDays,
          sheetName: payload.metadata.sheetName,
          rowCount: serializedAoa.length,
          colCount: serializedAoa.length > 0 ? serializedAoa[0].length : 0,
        },
        savedAt: serverTimestamp(),
        savedBy: {
          uid: payload.savedBy.uid,
          ...(payload.savedBy.fullName ? { fullName: payload.savedBy.fullName } : {}),
        },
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
export type { LhpInputFgSavedDocument, LhpInputFgSavedMetadata, LhpInputFgSavedBy, SaveLhpInputFgPayload }
