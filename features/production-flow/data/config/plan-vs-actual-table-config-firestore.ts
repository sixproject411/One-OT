import {
  type DocumentData,
  type Unsubscribe,
  Timestamp,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"
import { sanitizeMonthKey } from "@/features/production-flow/data/shared/month-key-utils"
import type { Density, HeaderMode } from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import type { DateDisplayMode } from "@/features/production-flow/ui/lib/shared/date-display"

const COLLECTION_NAME = "productionFlowPlanVsActualTableConfig"

type PlanVsActualTableConfigView = "pva" | "cluster" | "gramasi" | "berat"

type PlanVsActualDecimalPlacesByView = Record<PlanVsActualTableConfigView, number>

interface PlanVsActualTableConfigUpdatedBy {
  uid: string
  fullName?: string
}

interface PlanVsActualTableConfig {
  density: Density
  headerMode: HeaderMode
  dateDisplayMode: DateDisplayMode
  hideAwalMeta: boolean
  hideUpdateMeta: boolean
  hideLhpMeta: boolean
  hideDailyAwalColumns: boolean
  hideDailyUpdateColumns: boolean
  hideDailyActualColumns: boolean
  hideDailyPctAwalColumns: boolean
  hideDailyPctUpdateColumns: boolean
  hidePeriodColumns: boolean
  hideYtdColumns: boolean
  hideGrandColumns: boolean
  cutoffDay: number | null
  decimalPlaces: number
  percentDecimalPlaces: number
  decimalPlacesByView: PlanVsActualDecimalPlacesByView
  percentDecimalPlacesByView: PlanVsActualDecimalPlacesByView
}

interface PlanVsActualTableConfigDocument {
  monthKey: string
  config: PlanVsActualTableConfig
  updatedAt: Date | null
  updatedBy: PlanVsActualTableConfigUpdatedBy | null
  metadata: {
    hasPendingWrites: boolean
    fromCache: boolean
  }
}

interface SavePlanVsActualTableConfigPayload {
  monthKey: string
  config: PlanVsActualTableConfig
  updatedBy: PlanVsActualTableConfigUpdatedBy
}

const DEFAULT_DECIMAL_PLACES_BY_VIEW: PlanVsActualDecimalPlacesByView = {
  pva: 2,
  cluster: 2,
  gramasi: 2,
  berat: 2,
}

const DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG: PlanVsActualTableConfig = {
  density: "compact",
  headerMode: "excel",
  dateDisplayMode: "full",
  hideAwalMeta: false,
  hideUpdateMeta: false,
  hideLhpMeta: false,
  hideDailyAwalColumns: false,
  hideDailyUpdateColumns: false,
  hideDailyActualColumns: false,
  hideDailyPctAwalColumns: false,
  hideDailyPctUpdateColumns: false,
  hidePeriodColumns: false,
  hideYtdColumns: false,
  hideGrandColumns: false,
  cutoffDay: null,
  decimalPlaces: 2,
  percentDecimalPlaces: 2,
  decimalPlacesByView: DEFAULT_DECIMAL_PLACES_BY_VIEW,
  percentDecimalPlacesByView: DEFAULT_DECIMAL_PLACES_BY_VIEW,
}

function docRef(projectId: string, monthKey: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, monthKey)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function parseUpdatedBy(raw: unknown): PlanVsActualTableConfigUpdatedBy | null {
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

function parseDecimalPlaces(raw: unknown, fallback: number): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return fallback
  const normalized = Math.trunc(raw)
  return normalized >= 0 && normalized <= 6 ? normalized : fallback
}

function parseDecimalPlacesByView(
  raw: unknown,
  fallback: PlanVsActualDecimalPlacesByView,
  legacyFallback: number,
): PlanVsActualDecimalPlacesByView {
  if (!isRecord(raw)) {
    return {
      pva: legacyFallback,
      cluster: legacyFallback,
      gramasi: legacyFallback,
      berat: legacyFallback,
    }
  }

  return {
    pva: parseDecimalPlaces(raw.pva, fallback.pva),
    cluster: parseDecimalPlaces(raw.cluster, fallback.cluster),
    gramasi: parseDecimalPlaces(raw.gramasi, fallback.gramasi),
    berat: parseDecimalPlaces(raw.berat, fallback.berat),
  }
}

function parseConfig(raw: unknown): PlanVsActualTableConfig {
  if (!isRecord(raw)) return DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG

  const decimalPlaces = parseDecimalPlaces(
    raw.decimalPlaces,
    DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.decimalPlaces,
  )
  const percentDecimalPlaces = parseDecimalPlaces(
    raw.percentDecimalPlaces,
    DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.percentDecimalPlaces,
  )

  return {
    density: parseDensity(raw.density),
    headerMode: parseHeaderMode(raw.headerMode),
    dateDisplayMode: parseDateDisplayMode(raw.dateDisplayMode),
    hideAwalMeta: parseBoolean(
      raw.hideAwalMeta,
      DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.hideAwalMeta,
    ),
    hideUpdateMeta: parseBoolean(
      raw.hideUpdateMeta,
      DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.hideUpdateMeta,
    ),
    hideLhpMeta: parseBoolean(
      raw.hideLhpMeta,
      DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.hideLhpMeta,
    ),
    hideDailyAwalColumns: parseBoolean(
      raw.hideDailyAwalColumns,
      DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.hideDailyAwalColumns,
    ),
    hideDailyUpdateColumns: parseBoolean(
      raw.hideDailyUpdateColumns,
      DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.hideDailyUpdateColumns,
    ),
    hideDailyActualColumns: parseBoolean(
      raw.hideDailyActualColumns,
      DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.hideDailyActualColumns,
    ),
    hideDailyPctAwalColumns: parseBoolean(
      raw.hideDailyPctAwalColumns,
      DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.hideDailyPctAwalColumns,
    ),
    hideDailyPctUpdateColumns: parseBoolean(
      raw.hideDailyPctUpdateColumns,
      DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.hideDailyPctUpdateColumns,
    ),
    hidePeriodColumns: parseBoolean(
      raw.hidePeriodColumns,
      DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.hidePeriodColumns,
    ),
    hideYtdColumns: parseBoolean(
      raw.hideYtdColumns,
      DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.hideYtdColumns,
    ),
    hideGrandColumns: parseBoolean(
      raw.hideGrandColumns,
      DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.hideGrandColumns,
    ),
    cutoffDay: parseCutoffDay(raw.cutoffDay),
    decimalPlaces,
    percentDecimalPlaces,
    decimalPlacesByView: parseDecimalPlacesByView(
      raw.decimalPlacesByView,
      DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.decimalPlacesByView,
      decimalPlaces,
    ),
    percentDecimalPlacesByView: parseDecimalPlacesByView(
      raw.percentDecimalPlacesByView,
      DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.percentDecimalPlacesByView,
      percentDecimalPlaces,
    ),
  }
}

function parseDocument(
  snapshot: DocumentData,
  monthKey: string,
  hasPendingWrites: boolean,
  fromCache: boolean,
): PlanVsActualTableConfigDocument {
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

async function savePlanVsActualTableConfig(
  projectId: string,
  payload: SavePlanVsActualTableConfigPayload,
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

function subscribePlanVsActualTableConfig(
  projectId: string,
  monthKey: string,
  onData: (doc: PlanVsActualTableConfigDocument | null) => void,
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

export {
  DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG,
  savePlanVsActualTableConfig,
  subscribePlanVsActualTableConfig,
}
export type {
  PlanVsActualDecimalPlacesByView,
  PlanVsActualTableConfig,
  PlanVsActualTableConfigDocument,
  PlanVsActualTableConfigView,
  PlanVsActualTableConfigUpdatedBy,
}
