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

import { db } from "@/lib/firebase/config"
import { sanitizeMonthKey } from "@/features/production-flow/data/shared/month-key-utils"
import type { BpDisplayMode, BpSectionMode } from "@/features/production-flow/ui/lib/bp-bs/bp-bs-processing"
import type { Density, HeaderMode } from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import type { DateDisplayMode } from "@/features/production-flow/ui/lib/shared/date-display"
import type { BsColumnVisibility } from "@/features/production-flow/ui/lib/shared/monthly-cutoff"

const COLLECTION_NAME = "productionFlowBsBpTableConfig"

interface BsBpTableConfigUpdatedBy {
  uid: string
  fullName?: string
}

interface BsBpTableConfig {
  density: Density
  headerMode: HeaderMode
  dateDisplayMode: DateDisplayMode
  hideEmptyRows: boolean
  showBpLineSeparator: boolean
  showBpSummaryMetrics: boolean
  bpDisplayMode: BpDisplayMode
  sectionModeLine: BpSectionMode
  sectionModeTotal: BpSectionMode
  cutoffDay: number | null
  columnVisibility: BsColumnVisibility
}

interface BsBpTableConfigDocument {
  monthKey: string
  config: BsBpTableConfig
  updatedAt: Date | null
  updatedBy: BsBpTableConfigUpdatedBy | null
  metadata: {
    hasPendingWrites: boolean
    fromCache: boolean
  }
}

interface SaveBsBpTableConfigPayload {
  monthKey: string
  config: BsBpTableConfig
  updatedBy: BsBpTableConfigUpdatedBy
}

const DEFAULT_BS_BP_COLUMN_VISIBILITY: BsColumnVisibility = {
  daily: true,
  period: true,
  ytd: true,
  grand: true,
}

const DEFAULT_BS_BP_TABLE_CONFIG: BsBpTableConfig = {
  density: "compact",
  headerMode: "excel",
  dateDisplayMode: "full",
  hideEmptyRows: false,
  showBpLineSeparator: true,
  showBpSummaryMetrics: true,
  bpDisplayMode: "all",
  sectionModeLine: "all",
  sectionModeTotal: "all",
  cutoffDay: null,
  columnVisibility: DEFAULT_BS_BP_COLUMN_VISIBILITY,
}

function docRef(projectId: string, monthKey: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, monthKey)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function parseUpdatedBy(raw: unknown): BsBpTableConfigUpdatedBy | null {
  if (!isRecord(raw)) return null
  if (typeof raw.uid !== "string" || raw.uid.trim().length === 0) return null

  return {
    uid: raw.uid,
    fullName: typeof raw.fullName === "string" ? raw.fullName : undefined,
  }
}

function parseDensity(raw: unknown): Density {
  return raw === "comfortable" ? "comfortable" : "compact"
}

function parseHeaderMode(raw: unknown): HeaderMode {
  return raw === "sequential" ? "sequential" : "excel"
}

function parseDateDisplayMode(raw: unknown): DateDisplayMode {
  if (raw === "day" || raw === "month") return raw
  return "full"
}

function parseBoolean(raw: unknown, fallback: boolean): boolean {
  return typeof raw === "boolean" ? raw : fallback
}

function parseCutoffDay(raw: unknown): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null
  const normalized = Math.trunc(raw)
  return normalized >= 1 && normalized <= 31 ? normalized : null
}

function parseBpDisplayMode(raw: unknown): BpDisplayMode {
  return raw === "values" || raw === "percent" ? raw : "all"
}

function parseBpSectionMode(raw: unknown): BpSectionMode {
  return raw === "total" || raw === "gramasi" ? raw : "all"
}

function parseColumnVisibility(raw: unknown): BsColumnVisibility {
  const source = isRecord(raw) ? raw : {}
  const next = {
    daily: parseBoolean(source.daily, DEFAULT_BS_BP_COLUMN_VISIBILITY.daily),
    period: parseBoolean(source.period, DEFAULT_BS_BP_COLUMN_VISIBILITY.period),
    ytd: parseBoolean(source.ytd, DEFAULT_BS_BP_COLUMN_VISIBILITY.ytd),
    grand: parseBoolean(source.grand, DEFAULT_BS_BP_COLUMN_VISIBILITY.grand),
  }

  if (Object.values(next).some(Boolean)) {
    return next
  }

  return { ...DEFAULT_BS_BP_COLUMN_VISIBILITY }
}

function parseConfig(raw: unknown): BsBpTableConfig {
  if (!isRecord(raw)) return DEFAULT_BS_BP_TABLE_CONFIG

  return {
    density: parseDensity(raw.density),
    headerMode: parseHeaderMode(raw.headerMode),
    dateDisplayMode: parseDateDisplayMode(raw.dateDisplayMode),
    hideEmptyRows: parseBoolean(raw.hideEmptyRows, DEFAULT_BS_BP_TABLE_CONFIG.hideEmptyRows),
    showBpLineSeparator: parseBoolean(
      raw.showBpLineSeparator,
      DEFAULT_BS_BP_TABLE_CONFIG.showBpLineSeparator,
    ),
    showBpSummaryMetrics: parseBoolean(
      raw.showBpSummaryMetrics,
      DEFAULT_BS_BP_TABLE_CONFIG.showBpSummaryMetrics,
    ),
    bpDisplayMode: parseBpDisplayMode(raw.bpDisplayMode),
    sectionModeLine: parseBpSectionMode(raw.sectionModeLine),
    sectionModeTotal: parseBpSectionMode(raw.sectionModeTotal),
    cutoffDay: parseCutoffDay(raw.cutoffDay),
    columnVisibility: parseColumnVisibility(raw.columnVisibility),
  }
}

function parseDocument(
  snapshot: DocumentData,
  monthKey: string,
  hasPendingWrites: boolean,
  fromCache: boolean,
): BsBpTableConfigDocument {
  return {
    monthKey,
    config: parseConfig(snapshot.config),
    updatedAt: snapshot.updatedAt instanceof Timestamp ? snapshot.updatedAt.toDate() : null,
    updatedBy: parseUpdatedBy(snapshot.updatedBy),
    metadata: {
      hasPendingWrites,
      fromCache,
    },
  }
}

async function saveBsBpTableConfig(
  projectId: string,
  payload: SaveBsBpTableConfigPayload,
): Promise<{ error: string | null }> {
  const monthKey = sanitizeMonthKey(payload.monthKey)
  if (!monthKey) {
    return { error: "Month key tidak valid." }
  }

  try {
    await setDoc(
      docRef(projectId, monthKey),
      {
        monthKey,
        config: payload.config,
        updatedAt: serverTimestamp(),
        updatedBy: {
          uid: payload.updatedBy.uid,
          ...(payload.updatedBy.fullName ? { fullName: payload.updatedBy.fullName } : {}),
        },
      },
      { merge: true },
    )

    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unknown error" }
  }
}

function subscribeBsBpTableConfig(
  projectId: string,
  monthKey: string,
  onData: (doc: BsBpTableConfigDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    onData(null)
    return () => {}
  }

  return onSnapshot(
    docRef(projectId, normalizedMonthKey),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null)
        return
      }

      onData(
        parseDocument(
          snapshot.data(),
          normalizedMonthKey,
          snapshot.metadata.hasPendingWrites,
          snapshot.metadata.fromCache,
        ),
      )
    },
    (error) => {
      onData(null)
      onError?.(error)
    },
  )
}

async function getBsBpTableConfig(
  projectId: string,
  monthKey: string,
): Promise<BsBpTableConfigDocument | null> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    return null
  }

  const snapshot = await getDoc(docRef(projectId, normalizedMonthKey))
  if (!snapshot.exists()) {
    return null
  }

  return parseDocument(
    snapshot.data(),
    normalizedMonthKey,
    snapshot.metadata.hasPendingWrites,
    snapshot.metadata.fromCache,
  )
}

export {
  DEFAULT_BS_BP_TABLE_CONFIG,
  getBsBpTableConfig,
  saveBsBpTableConfig,
  subscribeBsBpTableConfig,
}
export type { BsBpTableConfig, BsBpTableConfigDocument, BsBpTableConfigUpdatedBy }
