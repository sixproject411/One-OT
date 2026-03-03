import {
  type DocumentData,
  type Unsubscribe,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"
import type { MonthlyPlanPresetId } from "@/features/production-flow/model/presets/preset-registry"

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const RP_ITEMS_COLLECTION = "productionFlowRpWaferItems"
const RP_AWAL_ITEMS_COLLECTION = "productionFlowRpWaferAwalItems"
const LHP_ITEMS_COLLECTION = "productionFlowLhpInputFgItems"
const DOC_ID = "latest"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ProductionItem {
  itemNo: string
  item: string
  lines: string[]
}

export interface ProductionItemsMetadata {
  presetId: MonthlyPlanPresetId
  fileName: string
  monthKey: string | null
  itemCount: number
}

interface SavedBy {
  uid: string
  fullName?: string
}

export interface ProductionItemsDocument {
  items: ProductionItem[]
  metadata: ProductionItemsMetadata
  savedAt: Date | null
  savedBy: SavedBy | null
}

export interface SaveProductionItemsPayload {
  items: ProductionItem[]
  metadata: ProductionItemsMetadata
  savedBy: SavedBy
}

// ---------------------------------------------------------------------------
// Extraction helper
// ---------------------------------------------------------------------------

/**
 * Extract unique (ITEM NO, ITEM) pairs from a serialized AoA pivot table.
 *
 * Expected AoA layout:
 *   Row 0: TGL header row
 *   Row 1: HARI header row
 *   Row 2: LINE | ITEM NO | ITEM | ... (column headers)
 *   Row 3+: data rows
 *
 * Returns items sorted by ITEM NO ascending.
 */
export function extractUniqueItems(aoa: (string | number | null)[][]): ProductionItem[] {
  const seen = new Set<string>()
  const itemMap = new Map<string, ProductionItem>()
  for (let i = 3; i < aoa.length; i++) {
    const row = aoa[i]
    if (!row) continue
    const lineVal = String(row[0] ?? "").trim()
    const itemNo = String(row[1] ?? "").trim()
    const item = String(row[2] ?? "").trim()
    if (!itemNo && !item) continue
    const key = `${itemNo}||${item}`
    if (seen.has(key)) {
      // merge LINE into existing entry
      const existing = itemMap.get(key)!
      if (lineVal && !existing.lines.includes(lineVal)) {
        existing.lines.push(lineVal)
      }
    } else {
      seen.add(key)
      const entry: ProductionItem = { itemNo, item, lines: lineVal ? [lineVal] : [] }
      itemMap.set(key, entry)
    }
  }
  return Array.from(itemMap.values()).sort((a, b) => {
    const lineA = a.lines[0] ?? "zzz"
    const lineB = b.lines[0] ?? "zzz"
    const cmp = lineA.localeCompare(lineB, undefined, { numeric: true })
    return cmp !== 0 ? cmp : a.itemNo.localeCompare(b.itemNo)
  })
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function parseSavedBy(raw: unknown): SavedBy | null {
  if (!isRecord(raw)) return null
  const uid = typeof raw.uid === "string" ? raw.uid : ""
  if (!uid) return null
  const fullName = typeof raw.fullName === "string" ? raw.fullName : undefined
  return { uid, fullName }
}

function parseMetadata(raw: unknown): ProductionItemsMetadata {
  if (!isRecord(raw)) {
    return { presetId: "none", fileName: "", monthKey: null, itemCount: 0 }
  }
  return {
    presetId: (typeof raw.presetId === "string" ? raw.presetId : "none") as MonthlyPlanPresetId,
    fileName: typeof raw.fileName === "string" ? raw.fileName : "",
    monthKey: typeof raw.monthKey === "string" ? raw.monthKey : null,
    itemCount: typeof raw.itemCount === "number" ? raw.itemCount : 0,
  }
}

function parseItems(raw: unknown): ProductionItem[] {
  // Items are stored as JSON string (same pattern as AoA)
  const parsed: unknown = typeof raw === "string" ? JSON.parse(raw) : raw
  if (!Array.isArray(parsed)) return []
  return parsed
    .filter(isRecord)
    .map((entry) => ({
      itemNo: typeof entry.itemNo === "string" ? entry.itemNo : "",
      item: typeof entry.item === "string" ? entry.item : "",
      // backward-compat: old data won't have lines field
      lines: Array.isArray(entry.lines)
        ? entry.lines.filter((l: unknown) => typeof l === "string")
        : [],
    }))
    .filter((entry) => entry.itemNo || entry.item)
}

function parseDocument(data: DocumentData): ProductionItemsDocument {
  const items = parseItems(data.items)
  const metadata = parseMetadata(data.metadata)
  const savedAt = data.savedAt instanceof Timestamp ? data.savedAt.toDate() : null
  const savedBy = parseSavedBy(data.savedBy)
  return { items, metadata, savedAt, savedBy }
}

// ---------------------------------------------------------------------------
// Generic CRUD (used by both RP and LHP)
// ---------------------------------------------------------------------------

async function saveItems(
  projectId: string,
  collectionName: string,
  payload: SaveProductionItemsPayload,
): Promise<{ error: string | null }> {
  try {
    const ref = doc(db, "projects", projectId, collectionName, DOC_ID)
    await setDoc(
      ref,
      {
        items: JSON.stringify(payload.items),
        metadata: {
          presetId: payload.metadata.presetId,
          fileName: payload.metadata.fileName,
          monthKey: payload.metadata.monthKey ?? null,
          itemCount: payload.metadata.itemCount,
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
    return { error: err instanceof Error ? err.message : "Unknown error" }
  }
}

function subscribeItems(
  projectId: string,
  collectionName: string,
  onData: (data: ProductionItemsDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const ref = doc(db, "projects", projectId, collectionName, DOC_ID)
  return onSnapshot(
    ref,
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null)
        return
      }
      onData(parseDocument(snapshot.data()))
    },
    (error) => onError?.(error),
  )
}

async function deleteItems(projectId: string, collectionName: string): Promise<{ error: string | null }> {
  try {
    const ref = doc(db, "projects", projectId, collectionName, DOC_ID)
    await deleteDoc(ref)
    return { error: null }
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Unknown error" }
  }
}

async function getItems(projectId: string, collectionName: string): Promise<ProductionItemsDocument | null> {
  const ref = doc(db, "projects", projectId, collectionName, DOC_ID)
  const snapshot = await getDoc(ref)
  if (!snapshot.exists()) return null
  return parseDocument(snapshot.data())
}

// ---------------------------------------------------------------------------
// RP Wafer Items — Public API
// ---------------------------------------------------------------------------

export function saveRpWaferItems(projectId: string, payload: SaveProductionItemsPayload) {
  return saveItems(projectId, RP_ITEMS_COLLECTION, payload)
}

export function subscribeRpWaferItems(
  projectId: string,
  onData: (data: ProductionItemsDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return subscribeItems(projectId, RP_ITEMS_COLLECTION, onData, onError)
}

export function deleteRpWaferItems(projectId: string) {
  return deleteItems(projectId, RP_ITEMS_COLLECTION)
}

export function getRpWaferItems(projectId: string) {
  return getItems(projectId, RP_ITEMS_COLLECTION)
}

export function saveRpWaferAwalItems(projectId: string, payload: SaveProductionItemsPayload) {
  return saveItems(projectId, RP_AWAL_ITEMS_COLLECTION, payload)
}

export function subscribeRpWaferAwalItems(
  projectId: string,
  onData: (data: ProductionItemsDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return subscribeItems(projectId, RP_AWAL_ITEMS_COLLECTION, onData, onError)
}

export function deleteRpWaferAwalItems(projectId: string) {
  return deleteItems(projectId, RP_AWAL_ITEMS_COLLECTION)
}

export function getRpWaferAwalItems(projectId: string) {
  return getItems(projectId, RP_AWAL_ITEMS_COLLECTION)
}

// ---------------------------------------------------------------------------
// LHP Input FG Items — Public API
// ---------------------------------------------------------------------------

export function saveLhpInputFgItems(projectId: string, payload: SaveProductionItemsPayload) {
  return saveItems(projectId, LHP_ITEMS_COLLECTION, payload)
}

export function subscribeLhpInputFgItems(
  projectId: string,
  onData: (data: ProductionItemsDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return subscribeItems(projectId, LHP_ITEMS_COLLECTION, onData, onError)
}

export function deleteLhpInputFgItems(projectId: string) {
  return deleteItems(projectId, LHP_ITEMS_COLLECTION)
}

export function getLhpInputFgItems(projectId: string) {
  return getItems(projectId, LHP_ITEMS_COLLECTION)
}
