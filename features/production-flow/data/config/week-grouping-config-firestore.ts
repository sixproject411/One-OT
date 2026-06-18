import {
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
  type Unsubscribe,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"
import { sanitizeMonthKey } from "@/features/production-flow/data/shared/month-key-utils"

const COLLECTION_NAME = "productionFlowWeekGroupingConfig"

export type GlobalWeekGroupingMode = "auto" | "custom"

export interface WeekGroupingConfigUser {
  uid: string
  fullName?: string
}

export interface ProductionFlowWeekGroupingConfig {
  mode: GlobalWeekGroupingMode
  customEndDays: number[]
  updatedAt: Date | null
  updatedBy: WeekGroupingConfigUser | null
}

export interface SaveProductionFlowWeekGroupingConfigInput {
  mode: GlobalWeekGroupingMode
  customEndDays?: number[]
  updatedBy?: WeekGroupingConfigUser | null
}

export const DEFAULT_PRODUCTION_FLOW_WEEK_GROUPING_CONFIG: ProductionFlowWeekGroupingConfig = {
  mode: "auto",
  customEndDays: [],
  updatedAt: null,
  updatedBy: null,
}

function docRef(projectId: string, monthKey: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, monthKey)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export function sanitizeWeekGroupingCustomEndDays(values: number[] | undefined): number[] {
  if (!Array.isArray(values)) {
    return []
  }

  return Array.from(
    new Set(
      values
        .filter((value) => Number.isFinite(value) && Number.isInteger(value))
        .map((value) => Math.min(31, Math.max(1, value)))
    )
  )
    .sort((left, right) => left - right)
    .slice(0, 4)
}

export function sanitizeProductionFlowWeekGroupingConfig(
  input?: Partial<SaveProductionFlowWeekGroupingConfigInput>
): ProductionFlowWeekGroupingConfig {
  const mode = input?.mode === "custom" ? "custom" : "auto"
  return {
    mode,
    customEndDays: mode === "custom" ? sanitizeWeekGroupingCustomEndDays(input?.customEndDays) : [],
    updatedAt: null,
    updatedBy: input?.updatedBy ?? null,
  }
}

function parseUpdatedBy(raw: unknown): WeekGroupingConfigUser | null {
  if (!isRecord(raw)) {
    return null
  }

  if (typeof raw.uid !== "string" || raw.uid.trim().length === 0) {
    return null
  }

  return {
    uid: raw.uid,
    fullName: typeof raw.fullName === "string" && raw.fullName.trim().length > 0 ? raw.fullName : undefined,
  }
}

function parseConfig(raw: unknown): ProductionFlowWeekGroupingConfig {
  if (!isRecord(raw)) {
    return DEFAULT_PRODUCTION_FLOW_WEEK_GROUPING_CONFIG
  }

  const mode = raw.mode === "custom" ? "custom" : "auto"

  return {
    mode,
    customEndDays: mode === "custom" ? sanitizeWeekGroupingCustomEndDays(raw.customEndDays as number[] | undefined) : [],
    updatedAt: raw.updatedAt instanceof Timestamp ? raw.updatedAt.toDate() : null,
    updatedBy: parseUpdatedBy(raw.updatedBy),
  }
}

export async function saveProductionFlowWeekGroupingConfig(
  projectId: string,
  monthKey: string,
  input: SaveProductionFlowWeekGroupingConfigInput
): Promise<{ error: string | null }> {
  try {
    const sanitized = sanitizeProductionFlowWeekGroupingConfig(input)
    const sanitizedMonthKey = sanitizeMonthKey(monthKey) || "default"
    await setDoc(
      docRef(projectId, sanitizedMonthKey),
      {
        mode: sanitized.mode,
        customEndDays: sanitized.customEndDays,
        updatedAt: serverTimestamp(),
        updatedBy: sanitized.updatedBy,
      },
      { merge: true }
    )
    return { error: null }
  } catch (error) {
    console.error("saveProductionFlowWeekGroupingConfig error:", error)
    return { error: "Gagal menyimpan konfigurasi week grouping." }
  }
}

export function subscribeProductionFlowWeekGroupingConfig(
  projectId: string,
  monthKey: string,
  callback: (config: ProductionFlowWeekGroupingConfig) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const sanitizedMonthKey = sanitizeMonthKey(monthKey) || "default"
  return onSnapshot(docRef(projectId, sanitizedMonthKey), {
    next: (snapshot) => {
      if (!snapshot.exists()) {
        callback(DEFAULT_PRODUCTION_FLOW_WEEK_GROUPING_CONFIG)
        return
      }

      callback(parseConfig(snapshot.data()))
    },
    error: (error) => {
      console.error("subscribeProductionFlowWeekGroupingConfig error:", error)
      callback(DEFAULT_PRODUCTION_FLOW_WEEK_GROUPING_CONFIG)
      onError?.(error)
    },
  })
}
