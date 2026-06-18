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

import type { ProductionItem } from "@/features/production-flow/data/master/production-items-firestore"
import { sanitizeMonthKey } from "@/features/production-flow/data/shared/month-key-utils"
import type { MonthlyPlanPresetId } from "@/features/production-flow/model/presets/preset-registry"
import { MPP_ITEM_SOURCE_LABELS, type MppItemSourceKey } from "@/features/production-flow/input/config"
import { db } from "@/lib/firebase/config"

const MPP_RENCANA_ITEMS_COLLECTION = "productionFlowMppRencanaItems"
const MPP_REAL_ITEMS_COLLECTION = "productionFlowMppRealItems"
const LATEST_DOC_ID = "latest"

interface SavedBy {
  uid: string
  fullName?: string
}

export interface MppItemsMetadata {
  presetId: MonthlyPlanPresetId
  fileName: string
  monthKey: string | null
  itemCount: number
  sourceKey: MppItemSourceKey
  sourceLabel: string
  sheetName: string
  identityMode: "normalized-line-item"
}

export interface MppItemsDocument {
  items: ProductionItem[]
  metadata: MppItemsMetadata
  savedAt: Date | null
  savedBy: SavedBy | null
}

export interface SaveMppItemsPayload {
  items: ProductionItem[]
  metadata: MppItemsMetadata
  savedBy: SavedBy
}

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

function parseItems(raw: unknown): ProductionItem[] {
  const parsed: unknown = typeof raw === "string" ? JSON.parse(raw) : raw
  if (!Array.isArray(parsed)) return []
  return parsed
    .filter(isRecord)
    .map((entry) => ({
      itemNo: typeof entry.itemNo === "string" ? entry.itemNo : "",
      item: typeof entry.item === "string" ? entry.item : "",
      lines: Array.isArray(entry.lines) ? entry.lines.filter((line): line is string => typeof line === "string") : [],
    }))
    .filter((entry) => entry.itemNo && entry.item)
}

function parseMetadata(raw: unknown, fallbackSourceKey: MppItemSourceKey): MppItemsMetadata {
  const fallback: MppItemsMetadata = {
    presetId: "mpp",
    fileName: "",
    monthKey: null,
    itemCount: 0,
    sourceKey: fallbackSourceKey,
    sourceLabel: MPP_ITEM_SOURCE_LABELS[fallbackSourceKey],
    sheetName: "",
    identityMode: "normalized-line-item",
  }

  if (!isRecord(raw)) {
    return fallback
  }

  const sourceKey = raw.sourceKey === "real" ? "real" : raw.sourceKey === "rencana" ? "rencana" : fallback.sourceKey

  return {
    presetId: (typeof raw.presetId === "string" ? raw.presetId : fallback.presetId) as MonthlyPlanPresetId,
    fileName: typeof raw.fileName === "string" ? raw.fileName : fallback.fileName,
    monthKey: typeof raw.monthKey === "string" ? raw.monthKey : fallback.monthKey,
    itemCount: typeof raw.itemCount === "number" ? raw.itemCount : fallback.itemCount,
    sourceKey,
    sourceLabel: typeof raw.sourceLabel === "string" ? raw.sourceLabel : MPP_ITEM_SOURCE_LABELS[sourceKey],
    sheetName: typeof raw.sheetName === "string" ? raw.sheetName : fallback.sheetName,
    identityMode: raw.identityMode === "normalized-line-item" ? raw.identityMode : fallback.identityMode,
  }
}

function parseDocument(data: DocumentData, sourceKey: MppItemSourceKey): MppItemsDocument {
  return {
    items: parseItems(data.items),
    metadata: parseMetadata(data.metadata, sourceKey),
    savedAt: data.savedAt instanceof Timestamp ? data.savedAt.toDate() : null,
    savedBy: parseSavedBy(data.savedBy),
  }
}

function resolveCollectionName(sourceKey: MppItemSourceKey): string {
  return sourceKey === "real" ? MPP_REAL_ITEMS_COLLECTION : MPP_RENCANA_ITEMS_COLLECTION
}

async function saveMppItems(
  projectId: string,
  collectionName: string,
  docId: string,
  sourceKey: MppItemSourceKey,
  payload: SaveMppItemsPayload,
): Promise<{ error: string | null }> {
  try {
    const ref = doc(db, "projects", projectId, collectionName, docId)
    await setDoc(
      ref,
      {
        items: JSON.stringify(payload.items),
        metadata: {
          presetId: payload.metadata.presetId,
          fileName: payload.metadata.fileName,
          monthKey: payload.metadata.monthKey ?? null,
          itemCount: payload.metadata.itemCount,
          sourceKey,
          sourceLabel: payload.metadata.sourceLabel,
          sheetName: payload.metadata.sheetName,
          identityMode: payload.metadata.identityMode,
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
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unknown error" }
  }
}

async function saveMppItemsByMonth(
  projectId: string,
  sourceKey: MppItemSourceKey,
  monthKey: string,
  payload: SaveMppItemsPayload,
): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }

  const collectionName = resolveCollectionName(sourceKey)
  const normalizedPayload: SaveMppItemsPayload = {
    ...payload,
    metadata: {
      ...payload.metadata,
      monthKey: normalizedMonthKey,
      sourceKey,
      sourceLabel: MPP_ITEM_SOURCE_LABELS[sourceKey],
      identityMode: "normalized-line-item",
    },
  }

  const savedMonthly = await saveMppItems(projectId, collectionName, normalizedMonthKey, sourceKey, normalizedPayload)
  if (savedMonthly.error) return savedMonthly
  return saveMppItems(projectId, collectionName, LATEST_DOC_ID, sourceKey, normalizedPayload)
}

function subscribeMppItemsByMonth(
  projectId: string,
  sourceKey: MppItemSourceKey,
  monthKey: string,
  onData: (data: MppItemsDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    onData(null)
    return () => {}
  }

  const ref = doc(db, "projects", projectId, resolveCollectionName(sourceKey), normalizedMonthKey)
  return onSnapshot(
    ref,
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null)
        return
      }

      onData(parseDocument(snapshot.data(), sourceKey))
    },
    (error) => onError?.(error),
  )
}

async function getMppItemsByMonth(projectId: string, sourceKey: MppItemSourceKey, monthKey: string): Promise<MppItemsDocument | null> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) return null

  const ref = doc(db, "projects", projectId, resolveCollectionName(sourceKey), normalizedMonthKey)
  const snapshot = await getDoc(ref)
  if (!snapshot.exists()) return null
  return parseDocument(snapshot.data(), sourceKey)
}

async function deleteMppItemsByMonth(projectId: string, sourceKey: MppItemSourceKey, monthKey: string): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    return { error: "Month tidak valid. Gunakan format YYYY-MM." }
  }

  try {
    const ref = doc(db, "projects", projectId, resolveCollectionName(sourceKey), normalizedMonthKey)
    await deleteDoc(ref)
    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unknown error" }
  }
}

export function saveMppRencanaItemsByMonth(projectId: string, monthKey: string, payload: SaveMppItemsPayload) {
  return saveMppItemsByMonth(projectId, "rencana", monthKey, payload)
}

export function subscribeMppRencanaItemsByMonth(
  projectId: string,
  monthKey: string,
  onData: (data: MppItemsDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return subscribeMppItemsByMonth(projectId, "rencana", monthKey, onData, onError)
}

export function getMppRencanaItemsByMonth(projectId: string, monthKey: string) {
  return getMppItemsByMonth(projectId, "rencana", monthKey)
}

export function deleteMppRencanaItemsByMonth(projectId: string, monthKey: string) {
  return deleteMppItemsByMonth(projectId, "rencana", monthKey)
}

export function saveMppRealItemsByMonth(projectId: string, monthKey: string, payload: SaveMppItemsPayload) {
  return saveMppItemsByMonth(projectId, "real", monthKey, payload)
}

export function subscribeMppRealItemsByMonth(
  projectId: string,
  monthKey: string,
  onData: (data: MppItemsDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return subscribeMppItemsByMonth(projectId, "real", monthKey, onData, onError)
}

export function getMppRealItemsByMonth(projectId: string, monthKey: string) {
  return getMppItemsByMonth(projectId, "real", monthKey)
}

export function deleteMppRealItemsByMonth(projectId: string, monthKey: string) {
  return deleteMppItemsByMonth(projectId, "real", monthKey)
}
