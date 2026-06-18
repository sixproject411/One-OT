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
import type { EepeManualTotalPlacement } from "@/features/production-flow/data/config/bs-processing-style-firestore"
import { sanitizeMonthKey } from "@/features/production-flow/data/shared/month-key-utils"
import type { Density, HeaderMode } from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import type { DateDisplayMode } from "@/features/production-flow/ui/lib/shared/date-display"
import type { BsColumnVisibility } from "@/features/production-flow/ui/lib/shared/monthly-cutoff"

const COLLECTION_NAME = "productionFlowBsEepePerGramasiTableConfig"

type PerGramasiCoverageFilter = "all" | "tandem"

interface BsEepePerGramasiTableConfigUpdatedBy {
  uid: string
  fullName?: string
}

interface BsEepePerGramasiTableConfig {
  density: Density
  headerMode: HeaderMode
  dateDisplayMode: DateDisplayMode
  hideEmptyRows: boolean
  eepeDisplayMode: "all" | "values" | "percent"
  eepeRasaMode: "detail" | "total"
  showEepeInputOutput: boolean
  showEepeLineSeparator: boolean
  eepeTotalPlacement: EepeManualTotalPlacement
  cutoffDay: number | null
  columnVisibility: BsColumnVisibility
  coverageFilter: PerGramasiCoverageFilter
}

interface BsEepePerGramasiTableConfigDocument {
  monthKey: string
  config: BsEepePerGramasiTableConfig
  updatedAt: Date | null
  updatedBy: BsEepePerGramasiTableConfigUpdatedBy | null
  metadata: {
    hasPendingWrites: boolean
    fromCache: boolean
  }
}

interface SaveBsEepePerGramasiTableConfigPayload {
  monthKey: string
  config: BsEepePerGramasiTableConfig
  updatedBy: BsEepePerGramasiTableConfigUpdatedBy
}

const DEFAULT_BS_EEPE_PER_GRAMASI_COLUMN_VISIBILITY: BsColumnVisibility = {
  daily: true,
  period: true,
  ytd: true,
  grand: true,
}

const DEFAULT_BS_EEPE_PER_GRAMASI_TABLE_CONFIG: BsEepePerGramasiTableConfig = {
  density: "compact",
  headerMode: "excel",
  dateDisplayMode: "full",
  hideEmptyRows: true,
  eepeDisplayMode: "all",
  eepeRasaMode: "detail",
  showEepeInputOutput: true,
  showEepeLineSeparator: true,
  eepeTotalPlacement: "bottom",
  cutoffDay: null,
  columnVisibility: DEFAULT_BS_EEPE_PER_GRAMASI_COLUMN_VISIBILITY,
  coverageFilter: "all",
}

function docRef(projectId: string, monthKey: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, monthKey)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function parseUpdatedBy(raw: unknown): BsEepePerGramasiTableConfigUpdatedBy | null {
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

function parseEepeDisplayMode(raw: unknown): BsEepePerGramasiTableConfig["eepeDisplayMode"] {
  return raw === "values" || raw === "percent" ? raw : "all"
}

function parseEepeRasaMode(raw: unknown): BsEepePerGramasiTableConfig["eepeRasaMode"] {
  return raw === "total" ? "total" : "detail"
}

function parseEepeTotalPlacement(raw: unknown): EepeManualTotalPlacement {
  return raw === "top" ? "top" : "bottom"
}

function parseCoverageFilter(raw: unknown): PerGramasiCoverageFilter {
  return raw === "tandem" ? "tandem" : "all"
}

function parseColumnVisibility(raw: unknown): BsColumnVisibility {
  const source = isRecord(raw) ? raw : {}
  const next = {
    daily: parseBoolean(source.daily, DEFAULT_BS_EEPE_PER_GRAMASI_COLUMN_VISIBILITY.daily),
    period: parseBoolean(source.period, DEFAULT_BS_EEPE_PER_GRAMASI_COLUMN_VISIBILITY.period),
    ytd: parseBoolean(source.ytd, DEFAULT_BS_EEPE_PER_GRAMASI_COLUMN_VISIBILITY.ytd),
    grand: parseBoolean(source.grand, DEFAULT_BS_EEPE_PER_GRAMASI_COLUMN_VISIBILITY.grand),
  }

  if (Object.values(next).some(Boolean)) {
    return next
  }

  return { ...DEFAULT_BS_EEPE_PER_GRAMASI_COLUMN_VISIBILITY }
}

function parseConfig(raw: unknown): BsEepePerGramasiTableConfig {
  if (!isRecord(raw)) return DEFAULT_BS_EEPE_PER_GRAMASI_TABLE_CONFIG

  return {
    density: parseDensity(raw.density),
    headerMode: parseHeaderMode(raw.headerMode),
    dateDisplayMode: parseDateDisplayMode(raw.dateDisplayMode),
    hideEmptyRows: parseBoolean(
      raw.hideEmptyRows,
      DEFAULT_BS_EEPE_PER_GRAMASI_TABLE_CONFIG.hideEmptyRows,
    ),
    eepeDisplayMode: parseEepeDisplayMode(raw.eepeDisplayMode),
    eepeRasaMode: parseEepeRasaMode(raw.eepeRasaMode),
    showEepeInputOutput: parseBoolean(
      raw.showEepeInputOutput,
      DEFAULT_BS_EEPE_PER_GRAMASI_TABLE_CONFIG.showEepeInputOutput,
    ),
    showEepeLineSeparator: parseBoolean(
      raw.showEepeLineSeparator,
      DEFAULT_BS_EEPE_PER_GRAMASI_TABLE_CONFIG.showEepeLineSeparator,
    ),
    eepeTotalPlacement: parseEepeTotalPlacement(raw.eepeTotalPlacement),
    cutoffDay: parseCutoffDay(raw.cutoffDay),
    columnVisibility: parseColumnVisibility(raw.columnVisibility),
    coverageFilter: parseCoverageFilter(raw.coverageFilter),
  }
}

function parseDocument(
  snapshot: DocumentData,
  monthKey: string,
  hasPendingWrites: boolean,
  fromCache: boolean,
): BsEepePerGramasiTableConfigDocument {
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

async function saveBsEepePerGramasiTableConfig(
  projectId: string,
  payload: SaveBsEepePerGramasiTableConfigPayload,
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

function subscribeBsEepePerGramasiTableConfig(
  projectId: string,
  monthKey: string,
  onData: (doc: BsEepePerGramasiTableConfigDocument | null) => void,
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

async function getBsEepePerGramasiTableConfig(
  projectId: string,
  monthKey: string,
): Promise<BsEepePerGramasiTableConfigDocument | null> {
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
  DEFAULT_BS_EEPE_PER_GRAMASI_TABLE_CONFIG,
  getBsEepePerGramasiTableConfig,
  saveBsEepePerGramasiTableConfig,
  subscribeBsEepePerGramasiTableConfig,
}
export type {
  BsEepePerGramasiTableConfig,
  BsEepePerGramasiTableConfigDocument,
  BsEepePerGramasiTableConfigUpdatedBy,
  PerGramasiCoverageFilter,
}
