import {
  type DocumentData,
  type Unsubscribe,
  Timestamp,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"

const COLLECTION_NAME = "productionFlowBpBsEstimations"

interface BpBsEstimationSavedBy {
  uid: string
  fullName?: string
}

interface BpBsEstimationDocument {
  monthKey: string
  alluThresholdPct: number
  nonAlluThresholdPct: number
  updatedAt: Date | null
  updatedBy: BpBsEstimationSavedBy | null
}

interface SaveBpBsEstimationPayload {
  monthKey: string
  alluThresholdPct: number
  nonAlluThresholdPct: number
  updatedBy: BpBsEstimationSavedBy
}

function estimationDocRef(projectId: string, monthKey: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, monthKey)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function parseSavedBy(raw: unknown): BpBsEstimationSavedBy | null {
  if (!isRecord(raw)) return null
  if (typeof raw.uid !== "string" || raw.uid.length === 0) return null
  return {
    uid: raw.uid,
    fullName: typeof raw.fullName === "string" ? raw.fullName : undefined,
  }
}

function parseDocument(data: DocumentData): BpBsEstimationDocument {
  const monthKey = typeof data.monthKey === "string" ? data.monthKey : ""
  const alluThresholdPct =
    typeof data.alluThresholdPct === "number" && Number.isFinite(data.alluThresholdPct)
      ? data.alluThresholdPct
      : 3
  const nonAlluThresholdPct =
    typeof data.nonAlluThresholdPct === "number" && Number.isFinite(data.nonAlluThresholdPct)
      ? data.nonAlluThresholdPct
      : 0.5

  const updatedAt = data.updatedAt instanceof Timestamp ? data.updatedAt.toDate() : null

  return {
    monthKey,
    alluThresholdPct,
    nonAlluThresholdPct,
    updatedAt,
    updatedBy: parseSavedBy(data.updatedBy),
  }
}

async function saveBpBsEstimations(
  projectId: string,
  payload: SaveBpBsEstimationPayload,
): Promise<{ error: string | null }> {
  try {
    await setDoc(
      estimationDocRef(projectId, payload.monthKey),
      {
        monthKey: payload.monthKey,
        alluThresholdPct: payload.alluThresholdPct,
        nonAlluThresholdPct: payload.nonAlluThresholdPct,
        updatedAt: serverTimestamp(),
        updatedBy: payload.updatedBy,
      },
      { merge: true },
    )

    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unknown error" }
  }
}

function subscribeBpBsEstimations(
  projectId: string,
  monthKey: string,
  onData: (data: BpBsEstimationDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    estimationDocRef(projectId, monthKey),
    (snap) => {
      if (!snap.exists()) {
        onData(null)
        return
      }

      onData(parseDocument(snap.data()))
    },
    (error) => {
      onData(null)
      onError?.(error)
    },
  )
}

async function getBpBsEstimations(projectId: string, monthKey: string) {
  const snap = await getDoc(estimationDocRef(projectId, monthKey))
  if (!snap.exists()) return null
  return parseDocument(snap.data())
}

async function deleteBpBsEstimations(projectId: string, monthKey: string): Promise<{ error: string | null }> {
  try {
    await deleteDoc(estimationDocRef(projectId, monthKey))
    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unknown error" }
  }
}

export { saveBpBsEstimations, subscribeBpBsEstimations, getBpBsEstimations, deleteBpBsEstimations }
export type { BpBsEstimationDocument, BpBsEstimationSavedBy, SaveBpBsEstimationPayload }
