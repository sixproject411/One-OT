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
import type { EepeManualTotalPlacement } from "@/features/production-flow/data/config/bs-processing-style-firestore"
import type { Density, HeaderMode } from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import type { DateDisplayMode } from "@/features/production-flow/ui/lib/shared/date-display"
import type {
  EepeManualProcessingDisplayMode,
  EepeManualRasaMode,
} from "@/features/production-flow/ui/lib/eepe/eepe-manual-bs-processing"
import type { BsColumnVisibility } from "@/features/production-flow/ui/lib/shared/monthly-cutoff"

const COLLECTION_NAME = "productionFlowBsEepeTableConfig"

type BsEepeComparisonStatusFilter = "all" | "gap" | "missing" | "duplicate-note" | "match"

interface BsEepeTableConfigUpdatedBy {
  uid: string
  fullName?: string
}

interface BsEepeRejectComparisonConfig {
  comparisonStatusFilter: BsEepeComparisonStatusFilter
  hideMatchedRows: boolean
  hideZeroRows: boolean
}

interface BsEepeTableConfig {
  density: Density
  headerMode: HeaderMode
  dateDisplayMode: DateDisplayMode
  hideEmptyRows: boolean
  eepeDisplayMode: EepeManualProcessingDisplayMode
  eepeRasaMode: EepeManualRasaMode
  showEepeInputOutput: boolean
  showEepeLineSeparator: boolean
  eepeTotalPlacement: EepeManualTotalPlacement
  cutoffDay: number | null
  columnVisibility: BsColumnVisibility
  rejectComparison: BsEepeRejectComparisonConfig
}

interface BsEepeTableConfigDocument {
  monthKey: string
  config: BsEepeTableConfig
  updatedAt: Date | null
  updatedBy: BsEepeTableConfigUpdatedBy | null
  metadata: {
    hasPendingWrites: boolean
    fromCache: boolean
  }
}

interface SaveBsEepeTableConfigPayload {
  sourceKey?: string
  monthKey: string
  config: BsEepeTableConfig
  updatedBy: BsEepeTableConfigUpdatedBy
}

const DEFAULT_BS_EEPE_COLUMN_VISIBILITY: BsColumnVisibility = {
  daily: true,
  period: true,
  ytd: true,
  grand: true,
}

const DEFAULT_BS_EEPE_TABLE_CONFIG: BsEepeTableConfig = {
  density: "compact",
  headerMode: "excel",
  dateDisplayMode: "full",
  hideEmptyRows: false,
  eepeDisplayMode: "all",
  eepeRasaMode: "detail",
  showEepeInputOutput: true,
  showEepeLineSeparator: true,
  eepeTotalPlacement: "bottom",
  cutoffDay: null,
  columnVisibility: DEFAULT_BS_EEPE_COLUMN_VISIBILITY,
  rejectComparison: {
    comparisonStatusFilter: "all",
    hideMatchedRows: false,
    hideZeroRows: false,
  },
}

function normalizeSourceKey(sourceKey?: string) {
  return sourceKey?.trim() || "eepe-manual"
}

function buildDocId(monthKey: string, sourceKey?: string) {
  const normalizedSourceKey = normalizeSourceKey(sourceKey)
  return normalizedSourceKey === "eepe-manual"
    ? monthKey
    : `${normalizedSourceKey}__${monthKey}`
}

function docRef(projectId: string, monthKey: string, sourceKey?: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, buildDocId(monthKey, sourceKey))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function parseUpdatedBy(raw: unknown): BsEepeTableConfigUpdatedBy | null {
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

function parseEepeDisplayMode(raw: unknown): EepeManualProcessingDisplayMode {
  return raw === "values" || raw === "percent" ? raw : "all"
}

function parseEepeRasaMode(raw: unknown): EepeManualRasaMode {
  return raw === "total" ? "total" : "detail"
}

function parseEepeTotalPlacement(raw: unknown): EepeManualTotalPlacement {
  return raw === "top" ? "top" : "bottom"
}

function parseComparisonStatusFilter(raw: unknown): BsEepeComparisonStatusFilter {
  return raw === "gap" || raw === "missing" || raw === "duplicate-note" || raw === "match"
    ? raw
    : "all"
}

function parseColumnVisibility(raw: unknown): BsColumnVisibility {
  const source = isRecord(raw) ? raw : {}
  const next = {
    daily: parseBoolean(source.daily, DEFAULT_BS_EEPE_COLUMN_VISIBILITY.daily),
    period: parseBoolean(source.period, DEFAULT_BS_EEPE_COLUMN_VISIBILITY.period),
    ytd: parseBoolean(source.ytd, DEFAULT_BS_EEPE_COLUMN_VISIBILITY.ytd),
    grand: parseBoolean(source.grand, DEFAULT_BS_EEPE_COLUMN_VISIBILITY.grand),
  }

  if (Object.values(next).some(Boolean)) {
    return next
  }

  return { ...DEFAULT_BS_EEPE_COLUMN_VISIBILITY }
}

function parseRejectComparisonConfig(raw: unknown): BsEepeRejectComparisonConfig {
  const source = isRecord(raw) ? raw : {}
  return {
    comparisonStatusFilter: parseComparisonStatusFilter(source.comparisonStatusFilter),
    hideMatchedRows: parseBoolean(
      source.hideMatchedRows,
      DEFAULT_BS_EEPE_TABLE_CONFIG.rejectComparison.hideMatchedRows,
    ),
    hideZeroRows: parseBoolean(
      source.hideZeroRows,
      DEFAULT_BS_EEPE_TABLE_CONFIG.rejectComparison.hideZeroRows,
    ),
  }
}

function parseConfig(raw: unknown): BsEepeTableConfig {
  if (!isRecord(raw)) return DEFAULT_BS_EEPE_TABLE_CONFIG

  return {
    density: parseDensity(raw.density),
    headerMode: parseHeaderMode(raw.headerMode),
    dateDisplayMode: parseDateDisplayMode(raw.dateDisplayMode),
    hideEmptyRows: parseBoolean(raw.hideEmptyRows, DEFAULT_BS_EEPE_TABLE_CONFIG.hideEmptyRows),
    eepeDisplayMode: parseEepeDisplayMode(raw.eepeDisplayMode),
    eepeRasaMode: parseEepeRasaMode(raw.eepeRasaMode),
    showEepeInputOutput: parseBoolean(
      raw.showEepeInputOutput,
      DEFAULT_BS_EEPE_TABLE_CONFIG.showEepeInputOutput,
    ),
    showEepeLineSeparator: parseBoolean(
      raw.showEepeLineSeparator,
      DEFAULT_BS_EEPE_TABLE_CONFIG.showEepeLineSeparator,
    ),
    eepeTotalPlacement: parseEepeTotalPlacement(raw.eepeTotalPlacement),
    cutoffDay: parseCutoffDay(raw.cutoffDay),
    columnVisibility: parseColumnVisibility(raw.columnVisibility),
    rejectComparison: parseRejectComparisonConfig(raw.rejectComparison),
  }
}

function parseDocument(
  snapshot: DocumentData,
  monthKey: string,
  hasPendingWrites: boolean,
  fromCache: boolean,
): BsEepeTableConfigDocument {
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

async function saveBsEepeTableConfig(
  projectId: string,
  payload: SaveBsEepeTableConfigPayload,
): Promise<{ error: string | null }> {
  const monthKey = sanitizeMonthKey(payload.monthKey)
  const sourceKey = normalizeSourceKey(payload.sourceKey)
  if (!monthKey) {
    return { error: "Month key tidak valid." }
  }

  try {
    await setDoc(
      docRef(projectId, monthKey, sourceKey),
      {
        sourceKey,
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

function subscribeBsEepeTableConfig(
  projectId: string,
  monthKey: string,
  sourceKey: string | undefined,
  onData: (doc: BsEepeTableConfigDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  const normalizedSourceKey = normalizeSourceKey(sourceKey)
  if (!normalizedMonthKey) {
    onData(null)
    return () => {}
  }

  return onSnapshot(
    docRef(projectId, normalizedMonthKey, normalizedSourceKey),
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

async function getBsEepeTableConfig(
  projectId: string,
  monthKey: string,
  sourceKey?: string,
): Promise<BsEepeTableConfigDocument | null> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  const normalizedSourceKey = normalizeSourceKey(sourceKey)
  if (!normalizedMonthKey) {
    return null
  }

  const snapshot = await getDoc(docRef(projectId, normalizedMonthKey, normalizedSourceKey))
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
  DEFAULT_BS_EEPE_TABLE_CONFIG,
  getBsEepeTableConfig,
  saveBsEepeTableConfig,
  subscribeBsEepeTableConfig,
}
export type {
  BsEepeComparisonStatusFilter,
  BsEepeTableConfig,
  BsEepeTableConfigDocument,
  BsEepeTableConfigUpdatedBy,
}
