import {
  type DocumentData,
  type Unsubscribe,
  Timestamp,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from "firebase/firestore"

import { sanitizeMonthKey } from "@/features/production-flow/data/shared/month-key-utils"
import {
  DEFAULT_DT_OVEN_FIXED_COLUMN_VISIBILITY,
  type DtOvenFixedColumnVisibility,
  type DtOvenColumnLayout,
  type DtOvenProcessingDisplayMode,
} from "@/features/production-flow/ui/lib/dt-oven-processing/dt-oven-processing"
import type { Density, HeaderMode } from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import type { DateDisplayMode } from "@/features/production-flow/ui/lib/shared/date-display"
import type { BsColumnVisibility } from "@/features/production-flow/ui/lib/shared/monthly-cutoff"
import { db } from "@/lib/firebase/config"

const COLLECTION_NAME = "productionFlowDtOvenTableConfig"

export interface DtOvenTableConfigUpdatedBy {
  uid: string
  fullName?: string
}

export interface DtOvenTableConfig {
  density: Density
  headerMode: HeaderMode
  dateDisplayMode: DateDisplayMode
  cutoffDay: number | null
  columnVisibility: BsColumnVisibility
  fixedVisibility: DtOvenFixedColumnVisibility
  displayMode: DtOvenProcessingDisplayMode
  columnLayout: DtOvenColumnLayout
  periodFilter: number[]
}

export interface DtOvenTableConfigDocument {
  monthKey: string
  config: DtOvenTableConfig
  updatedAt: Date | null
  updatedBy: DtOvenTableConfigUpdatedBy | null
  metadata: {
    hasPendingWrites: boolean
    fromCache: boolean
  }
}

export interface SaveDtOvenTableConfigPayload {
  monthKey: string
  config: DtOvenTableConfig
  updatedBy: DtOvenTableConfigUpdatedBy
}

const DEFAULT_DT_OVEN_COLUMN_VISIBILITY: BsColumnVisibility = {
  daily: true,
  period: true,
  ytd: true,
  grand: true,
}

export const DEFAULT_DT_OVEN_TABLE_CONFIG: DtOvenTableConfig = {
  density: "compact",
  headerMode: "excel",
  dateDisplayMode: "full",
  cutoffDay: null,
  columnVisibility: DEFAULT_DT_OVEN_COLUMN_VISIBILITY,
  fixedVisibility: DEFAULT_DT_OVEN_FIXED_COLUMN_VISIBILITY,
  displayMode: "all",
  columnLayout: "interleaved",
  periodFilter: [],
}

function docRef(projectId: string, monthKey: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, monthKey)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function parseUpdatedBy(raw: unknown): DtOvenTableConfigUpdatedBy | null {
  if (!isRecord(raw) || typeof raw.uid !== "string" || !raw.uid.trim()) return null
  return {
    uid: raw.uid,
    fullName: typeof raw.fullName === "string" ? raw.fullName : undefined,
  }
}

function parseColumnVisibility(raw: unknown): BsColumnVisibility {
  const source = isRecord(raw) ? raw : {}
  const visibility = {
    daily: typeof source.daily === "boolean" ? source.daily : DEFAULT_DT_OVEN_COLUMN_VISIBILITY.daily,
    period: typeof source.period === "boolean" ? source.period : DEFAULT_DT_OVEN_COLUMN_VISIBILITY.period,
    ytd: typeof source.ytd === "boolean" ? source.ytd : DEFAULT_DT_OVEN_COLUMN_VISIBILITY.ytd,
    grand: typeof source.grand === "boolean" ? source.grand : DEFAULT_DT_OVEN_COLUMN_VISIBILITY.grand,
  }
  return Object.values(visibility).some(Boolean) ? visibility : { ...DEFAULT_DT_OVEN_COLUMN_VISIBILITY }
}

function parseFixedVisibility(raw: unknown): DtOvenFixedColumnVisibility {
  const source = isRecord(raw) ? raw : {}
  return {
    metric: typeof source.metric === "boolean" ? source.metric : DEFAULT_DT_OVEN_FIXED_COLUMN_VISIBILITY.metric,
    satuan: typeof source.satuan === "boolean" ? source.satuan : DEFAULT_DT_OVEN_FIXED_COLUMN_VISIBILITY.satuan,
  }
}

function parsePeriodFilter(raw: unknown): number[] {
  if (!Array.isArray(raw)) return []
  return [...new Set(raw.filter((value): value is number => typeof value === "number" && Number.isInteger(value) && value > 0))].sort((left, right) => left - right)
}

function parseConfig(raw: unknown): DtOvenTableConfig {
  if (!isRecord(raw)) return DEFAULT_DT_OVEN_TABLE_CONFIG
  const cutoff = typeof raw.cutoffDay === "number" ? Math.trunc(raw.cutoffDay) : null
  return {
    density: raw.density === "comfortable" ? "comfortable" : "compact",
    headerMode: raw.headerMode === "sequential" ? "sequential" : "excel",
    dateDisplayMode: raw.dateDisplayMode === "day" || raw.dateDisplayMode === "month" ? raw.dateDisplayMode : "full",
    cutoffDay: cutoff !== null && cutoff >= 1 && cutoff <= 31 ? cutoff : null,
    columnVisibility: parseColumnVisibility(raw.columnVisibility),
    fixedVisibility: parseFixedVisibility(raw.fixedVisibility),
    displayMode: raw.displayMode === "values" || raw.displayMode === "percent" ? raw.displayMode : "all",
    columnLayout: raw.columnLayout === "flat" ? "flat" : "interleaved",
    periodFilter: parsePeriodFilter(raw.periodFilter),
  }
}

function parseDocument(snapshot: DocumentData, monthKey: string, hasPendingWrites: boolean, fromCache: boolean): DtOvenTableConfigDocument {
  return {
    monthKey,
    config: parseConfig(snapshot.config),
    updatedAt: snapshot.updatedAt instanceof Timestamp ? snapshot.updatedAt.toDate() : null,
    updatedBy: parseUpdatedBy(snapshot.updatedBy),
    metadata: { hasPendingWrites, fromCache },
  }
}

export async function saveDtOvenTableConfig(projectId: string, payload: SaveDtOvenTableConfigPayload): Promise<{ error: string | null }> {
  const monthKey = sanitizeMonthKey(payload.monthKey)
  if (!monthKey) return { error: "Month key tidak valid." }

  try {
    await setDoc(docRef(projectId, monthKey), {
      monthKey,
      config: payload.config,
      updatedAt: serverTimestamp(),
      updatedBy: {
        uid: payload.updatedBy.uid,
        ...(payload.updatedBy.fullName ? { fullName: payload.updatedBy.fullName } : {}),
      },
    }, { merge: true })
    return { error: null }
  } catch (error) {
    console.error("saveDtOvenTableConfig error:", error)
    return { error: error instanceof Error ? error.message : "Gagal menyimpan konfigurasi Downtime Oven." }
  }
}

export function subscribeDtOvenTableConfig(
  projectId: string,
  monthKey: string,
  onData: (document: DtOvenTableConfigDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    onData(null)
    return () => {}
  }

  return onSnapshot(docRef(projectId, normalizedMonthKey), (snapshot) => {
    if (!snapshot.exists()) {
      onData(null)
      return
    }
    onData(parseDocument(snapshot.data(), normalizedMonthKey, snapshot.metadata.hasPendingWrites, snapshot.metadata.fromCache))
  }, (error) => {
    console.error("subscribeDtOvenTableConfig error:", error)
    onData(null)
    onError?.(error)
  })
}

export async function getDtOvenTableConfig(projectId: string, monthKey: string): Promise<DtOvenTableConfigDocument | null> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) return null
  const snapshot = await getDoc(docRef(projectId, normalizedMonthKey))
  if (!snapshot.exists()) return null
  return parseDocument(snapshot.data(), normalizedMonthKey, snapshot.metadata.hasPendingWrites, snapshot.metadata.fromCache)
}
