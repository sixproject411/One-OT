import { doc, onSnapshot, serverTimestamp, setDoc, Timestamp, type Unsubscribe } from "firebase/firestore"

import { db } from "@/lib/firebase/config"

export interface OeeComparisonDoneState {
  doneKeys: Record<string, boolean>
  updatedAt: Date | null
}

const COLLECTION_NAME = "productionFlowOeeComparisonDone"

function docRef(projectId: string, monthKey: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, monthKey)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function parseDoneKeys(raw: unknown): Record<string, boolean> {
  if (!isRecord(raw)) return {}
  const result: Record<string, boolean> = {}
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === "boolean") {
      result[key] = value
    }
  }
  return result
}

function parseState(raw: unknown): OeeComparisonDoneState {
  if (!isRecord(raw)) {
    return { doneKeys: {}, updatedAt: null }
  }
  return {
    doneKeys: parseDoneKeys(raw.doneKeys),
    updatedAt: raw.updatedAt instanceof Timestamp ? raw.updatedAt.toDate() : null,
  }
}

export function subscribeOeeComparisonDoneState(
  projectId: string,
  monthKey: string,
  callback: (state: OeeComparisonDoneState) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  return onSnapshot(docRef(projectId, monthKey), {
    next: (snap) => {
      if (!snap.exists()) {
        callback({ doneKeys: {}, updatedAt: null })
        return
      }
      callback(parseState(snap.data()))
    },
    error: (error) => {
      console.error("subscribeOeeComparisonDoneState error:", error)
      callback({ doneKeys: {}, updatedAt: null })
      onError?.(error as Error)
    },
  })
}

export async function toggleOeeComparisonDoneKey(
  projectId: string,
  monthKey: string,
  rowKey: string,
  isDone: boolean
): Promise<{ error: string | null }> {
  try {
    await setDoc(
      docRef(projectId, monthKey),
      {
        doneKeys: { [rowKey]: isDone },
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    )
    return { error: null }
  } catch (error) {
    console.error("toggleOeeComparisonDoneKey error:", error)
    return { error: "Gagal menyimpan status done." }
  }
}

export async function resetOeeComparisonDoneState(
  projectId: string,
  monthKey: string
): Promise<{ error: string | null }> {
  try {
    await setDoc(
      docRef(projectId, monthKey),
      {
        doneKeys: {},
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    )
    return { error: null }
  } catch (error) {
    console.error("resetOeeComparisonDoneState error:", error)
    return { error: "Gagal mereset status done." }
  }
}
