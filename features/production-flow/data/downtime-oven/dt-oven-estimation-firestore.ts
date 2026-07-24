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
import { db } from "@/lib/firebase/config"

const COLLECTION_NAME = "productionFlowDtOvenEstimations"

interface DtOvenEstimationSavedBy {
  uid: string
  fullName?: string
}

interface DtOvenEstimationDocument {
  monthKey: string
  targetsByLine: Record<number, number>
  totalTarget: number | null
  updatedAt: Date | null
  updatedBy: DtOvenEstimationSavedBy | null
}

function estimationDocRef(projectId: string, monthKey: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, monthKey)
}

function parseTargets(value: unknown): Record<number, number> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {}
  return Object.entries(value).reduce<Record<number, number>>((targets, [line, target]) => {
    const lineNumber = Number(line)
    if (Number.isInteger(lineNumber) && lineNumber > 0 && typeof target === "number" && Number.isFinite(target) && target >= 0) {
      targets[lineNumber] = target
    }
    return targets
  }, {})
}

function parseTarget(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null
}

function parseDocument(data: DocumentData): DtOvenEstimationDocument {
  const rawSavedBy = data.updatedBy
  const updatedBy = rawSavedBy && typeof rawSavedBy === "object" && typeof rawSavedBy.uid === "string"
    ? { uid: rawSavedBy.uid, fullName: typeof rawSavedBy.fullName === "string" ? rawSavedBy.fullName : undefined }
    : null
  return {
    monthKey: typeof data.monthKey === "string" ? data.monthKey : "",
    targetsByLine: parseTargets(data.targetsByLine),
    totalTarget: parseTarget(data.totalTarget),
    updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt.toDate() : null,
    updatedBy,
  }
}

async function saveDtOvenEstimations(
  projectId: string,
  monthKey: string,
  targetsByLine: Record<number, number>,
  totalTarget: number | null,
  updatedBy: DtOvenEstimationSavedBy,
): Promise<{ error: string | null }> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) return { error: "Month tidak valid." }
  try {
    await setDoc(estimationDocRef(projectId, normalizedMonthKey), {
      monthKey: normalizedMonthKey,
      targetsByLine,
      totalTarget,
      updatedAt: serverTimestamp(),
      updatedBy,
    })
    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Gagal menyimpan estimasi Downtime Oven" }
  }
}

function subscribeDtOvenEstimations(
  projectId: string,
  monthKey: string,
  onData: (data: DtOvenEstimationDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) {
    onData(null)
    return () => {}
  }
  return onSnapshot(estimationDocRef(projectId, normalizedMonthKey), (snapshot) => {
    onData(snapshot.exists() ? parseDocument(snapshot.data()) : null)
  }, (error) => {
    onData(null)
    onError?.(error)
  })
}

async function getDtOvenEstimations(
  projectId: string,
  monthKey: string,
): Promise<DtOvenEstimationDocument | null> {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) return null
  const snapshot = await getDoc(estimationDocRef(projectId, normalizedMonthKey))
  return snapshot.exists() ? parseDocument(snapshot.data()) : null
}

export { getDtOvenEstimations, saveDtOvenEstimations, subscribeDtOvenEstimations }
export type { DtOvenEstimationDocument, DtOvenEstimationSavedBy }
