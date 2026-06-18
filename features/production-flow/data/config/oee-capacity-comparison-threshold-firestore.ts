import { doc, onSnapshot, serverTimestamp, setDoc, Timestamp, type Unsubscribe } from "firebase/firestore"

import { db } from "@/lib/firebase/config"
import {
  DEFAULT_OEE_CAPACITY_COMPARISON_THRESHOLDS,
  OEE_CAPACITY_THRESHOLD_KEYS,
  sanitizeOeeCapacityThresholds,
  type OeeCapacityComparisonThresholds,
} from "@/features/production-flow/ui/lib/oee/oee-capacity-comparison"

export interface OeeCapacityComparisonThresholdConfig {
  thresholds: OeeCapacityComparisonThresholds
  updatedAt: Date | null
}

const COLLECTION_NAME = "productionFlowOeeCapacityComparisonConfig"
const DOC_ID = "latest"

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

function parseThresholds(raw: unknown): OeeCapacityComparisonThresholds {
  const source = isRecord(raw) ? raw : {}
  return OEE_CAPACITY_THRESHOLD_KEYS.reduce<OeeCapacityComparisonThresholds>(
    (acc, key) => {
      acc[key] = clampThreshold(source[key], DEFAULT_OEE_CAPACITY_COMPARISON_THRESHOLDS[key])
      return acc
    },
    { ...DEFAULT_OEE_CAPACITY_COMPARISON_THRESHOLDS },
  )
}

function parseConfig(raw: unknown): OeeCapacityComparisonThresholdConfig {
  if (!isRecord(raw)) {
    return {
      thresholds: { ...DEFAULT_OEE_CAPACITY_COMPARISON_THRESHOLDS },
      updatedAt: null,
    }
  }
  return {
    thresholds: parseThresholds(raw.thresholds),
    updatedAt: raw.updatedAt instanceof Timestamp ? raw.updatedAt.toDate() : null,
  }
}

export async function saveOeeCapacityComparisonThresholdConfig(
  projectId: string,
  thresholds: Partial<OeeCapacityComparisonThresholds>,
): Promise<{ error: string | null }> {
  try {
    await setDoc(
      docRef(projectId),
      {
        thresholds: sanitizeOeeCapacityThresholds(thresholds),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    )
    return { error: null }
  } catch (error) {
    console.error("saveOeeCapacityComparisonThresholdConfig error:", error)
    return { error: "Gagal menyimpan threshold OEE Capacity." }
  }
}

export function subscribeOeeCapacityComparisonThresholdConfig(
  projectId: string,
  callback: (config: OeeCapacityComparisonThresholdConfig) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(docRef(projectId), {
    next: (snap) => {
      if (!snap.exists()) {
        callback({
          thresholds: { ...DEFAULT_OEE_CAPACITY_COMPARISON_THRESHOLDS },
          updatedAt: null,
        })
        return
      }
      callback(parseConfig(snap.data()))
    },
    error: (error) => {
      console.error("subscribeOeeCapacityComparisonThresholdConfig error:", error)
      callback({
        thresholds: { ...DEFAULT_OEE_CAPACITY_COMPARISON_THRESHOLDS },
        updatedAt: null,
      })
      onError?.(error)
    },
  })
}
