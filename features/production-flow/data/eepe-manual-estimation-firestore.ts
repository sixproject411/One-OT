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

const COLLECTION_NAME = "productionFlowEepeManualEstimations"

interface EepeManualEstimationSavedBy {
  uid: string
  fullName?: string
}

interface EepeManualEstimationDocument {
  monthKey: string
  totalsByLine: Record<string, number>
  updatedAt: Date | null
  updatedBy: EepeManualEstimationSavedBy | null
}

interface SaveEepeManualEstimationPayload {
  monthKey: string
  totalsByLine: Record<string, number>
  updatedBy: EepeManualEstimationSavedBy
}

function estimationDocRef(projectId: string, monthKey: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, monthKey)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function parseSavedBy(raw: unknown): EepeManualEstimationSavedBy | null {
  if (!isRecord(raw)) return null
  if (typeof raw.uid !== "string" || raw.uid.length === 0) return null
  return {
    uid: raw.uid,
    fullName: typeof raw.fullName === "string" ? raw.fullName : undefined,
  }
}

function parseDocument(data: DocumentData): EepeManualEstimationDocument {
  const monthKey = typeof data.monthKey === "string" ? data.monthKey : ""
  const rawTotals = isRecord(data.totalsByLine) ? data.totalsByLine : {}
  const totalsByLine: Record<string, number> = {}

  Object.entries(rawTotals).forEach(([line, value]) => {
    if (typeof value === "number" && Number.isFinite(value)) {
      totalsByLine[line] = value
    }
  })

  const updatedAt = data.updatedAt instanceof Timestamp ? data.updatedAt.toDate() : null

  return {
    monthKey,
    totalsByLine,
    updatedAt,
    updatedBy: parseSavedBy(data.updatedBy),
  }
}

async function saveEepeManualEstimations(
  projectId: string,
  payload: SaveEepeManualEstimationPayload,
): Promise<{ error: string | null }> {
  try {
    await setDoc(
      estimationDocRef(projectId, payload.monthKey),
      {
        monthKey: payload.monthKey,
        totalsByLine: payload.totalsByLine,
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

function subscribeEepeManualEstimations(
  projectId: string,
  monthKey: string,
  onData: (data: EepeManualEstimationDocument | null) => void,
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

async function getEepeManualEstimations(projectId: string, monthKey: string) {
  const snap = await getDoc(estimationDocRef(projectId, monthKey))
  if (!snap.exists()) return null
  return parseDocument(snap.data())
}

async function deleteEepeManualEstimations(projectId: string, monthKey: string): Promise<{ error: string | null }> {
  try {
    await deleteDoc(estimationDocRef(projectId, monthKey))
    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unknown error" }
  }
}

export {
  saveEepeManualEstimations,
  subscribeEepeManualEstimations,
  getEepeManualEstimations,
  deleteEepeManualEstimations,
}
export type {
  EepeManualEstimationDocument,
  EepeManualEstimationSavedBy,
  SaveEepeManualEstimationPayload,
}
