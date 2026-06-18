import { doc, onSnapshot, serverTimestamp, setDoc, Timestamp, type Unsubscribe } from "firebase/firestore"

import { db } from "@/lib/firebase/config"

export type OeeComparisonThresholdKey =
  | "noOrder"
  | "breakTime"
  | "maintenance"
  | "trial"
  | "calendarTime"
  | "calendarTimeRule"
  | "scheduleLoss"
  | "plannedDt"
  | "unplannedDt"
  | "standardOutput"
  | "goodOutputKg"
  | "actualOutput"

export interface OeeComparisonThresholds {
  noOrder: number
  breakTime: number
  maintenance: number
  trial: number
  calendarTime: number
  calendarTimeRule: number
  scheduleLoss: number
  plannedDt: number
  unplannedDt: number
  standardOutput: number
  goodOutputKg: number
  actualOutput: number
}

export interface OeeComparisonThresholdConfig {
  thresholds: OeeComparisonThresholds
  calendarTimeRuleEnabled: boolean
  updatedAt: Date | null
}

const COLLECTION_NAME = "productionFlowOeeComparisonConfig"
const DOC_ID = "latest"

export const DEFAULT_OEE_COMPARISON_THRESHOLDS: OeeComparisonThresholds = {
  noOrder: 0,
  breakTime: 0,
  maintenance: 0,
  trial: 0,
  calendarTime: 0.001,
  calendarTimeRule: 0.001,
  scheduleLoss: 0.001,
  plannedDt: 0.001,
  unplannedDt: 0.001,
  standardOutput: 2,
  goodOutputKg: 0.5,
  actualOutput: 2,
}

const THRESHOLD_KEYS: OeeComparisonThresholdKey[] = [
  "noOrder",
  "breakTime",
  "maintenance",
  "trial",
  "calendarTime",
  "calendarTimeRule",
  "scheduleLoss",
  "plannedDt",
  "unplannedDt",
  "standardOutput",
  "goodOutputKg",
  "actualOutput",
]

function docRef(projectId: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, DOC_ID)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function clampThreshold(value: unknown, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return fallback
  }
  return value
}

function parseBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback
}

function parseThresholds(raw: unknown): OeeComparisonThresholds {
  const source = isRecord(raw) ? raw : {}
  return {
    noOrder: clampThreshold(source.noOrder, DEFAULT_OEE_COMPARISON_THRESHOLDS.noOrder),
    breakTime: clampThreshold(source.breakTime, DEFAULT_OEE_COMPARISON_THRESHOLDS.breakTime),
    maintenance: clampThreshold(source.maintenance, DEFAULT_OEE_COMPARISON_THRESHOLDS.maintenance),
    trial: clampThreshold(source.trial, DEFAULT_OEE_COMPARISON_THRESHOLDS.trial),
    calendarTime: clampThreshold(source.calendarTime, DEFAULT_OEE_COMPARISON_THRESHOLDS.calendarTime),
    calendarTimeRule: clampThreshold(source.calendarTimeRule, DEFAULT_OEE_COMPARISON_THRESHOLDS.calendarTimeRule),
    scheduleLoss: clampThreshold(source.scheduleLoss, DEFAULT_OEE_COMPARISON_THRESHOLDS.scheduleLoss),
    plannedDt: clampThreshold(source.plannedDt, DEFAULT_OEE_COMPARISON_THRESHOLDS.plannedDt),
    unplannedDt: clampThreshold(source.unplannedDt, DEFAULT_OEE_COMPARISON_THRESHOLDS.unplannedDt),
    standardOutput: clampThreshold(source.standardOutput, DEFAULT_OEE_COMPARISON_THRESHOLDS.standardOutput),
    goodOutputKg: clampThreshold(source.goodOutputKg, DEFAULT_OEE_COMPARISON_THRESHOLDS.goodOutputKg),
    actualOutput: clampThreshold(source.actualOutput, DEFAULT_OEE_COMPARISON_THRESHOLDS.actualOutput),
  }
}

function parseConfig(raw: unknown): OeeComparisonThresholdConfig {
  if (!isRecord(raw)) {
    return {
      thresholds: DEFAULT_OEE_COMPARISON_THRESHOLDS,
      calendarTimeRuleEnabled: false,
      updatedAt: null,
    }
  }
  return {
    thresholds: parseThresholds(raw.thresholds),
    calendarTimeRuleEnabled: parseBoolean(raw.calendarTimeRuleEnabled, false),
    updatedAt: raw.updatedAt instanceof Timestamp ? raw.updatedAt.toDate() : null,
  }
}

export function sanitizeOeeComparisonThresholds(
  input?: Partial<OeeComparisonThresholds>
): OeeComparisonThresholds {
  if (!input) return DEFAULT_OEE_COMPARISON_THRESHOLDS
  return THRESHOLD_KEYS.reduce<OeeComparisonThresholds>((acc, key) => {
    const value = input[key]
    acc[key] = clampThreshold(value, DEFAULT_OEE_COMPARISON_THRESHOLDS[key])
    return acc
  }, { ...DEFAULT_OEE_COMPARISON_THRESHOLDS })
}

export async function saveOeeComparisonThresholdConfig(
  projectId: string,
  config: {
    thresholds: Partial<OeeComparisonThresholds>
    calendarTimeRuleEnabled: boolean
  }
): Promise<{ error: string | null }> {
  try {
    await setDoc(
      docRef(projectId),
      {
        thresholds: sanitizeOeeComparisonThresholds(config.thresholds),
        calendarTimeRuleEnabled: config.calendarTimeRuleEnabled,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    )
    return { error: null }
  } catch (error) {
    console.error("saveOeeComparisonThresholdConfig error:", error)
    return { error: "Gagal menyimpan threshold OEE." }
  }
}

export function subscribeOeeComparisonThresholdConfig(
  projectId: string,
  callback: (config: OeeComparisonThresholdConfig) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  return onSnapshot(docRef(projectId), {
    next: (snap) => {
      if (!snap.exists()) {
        callback({
          thresholds: DEFAULT_OEE_COMPARISON_THRESHOLDS,
          calendarTimeRuleEnabled: false,
          updatedAt: null,
        })
        return
      }
      callback(parseConfig(snap.data()))
    },
    error: (error) => {
      console.error("subscribeOeeComparisonThresholdConfig error:", error)
      callback({
        thresholds: DEFAULT_OEE_COMPARISON_THRESHOLDS,
        calendarTimeRuleEnabled: false,
        updatedAt: null,
      })
      onError?.(error)
    },
  })
}
