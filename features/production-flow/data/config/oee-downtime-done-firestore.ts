import { doc, onSnapshot, serverTimestamp, setDoc, Timestamp, type Unsubscribe } from "firebase/firestore"

import { db } from "@/lib/firebase/config"

export interface OeeDowntimeDoneState {
  doneKeys: Record<string, boolean>
  updatedAt: Date | null
}

const COLLECTION_NAME = "productionFlowOeeDowntimeDone"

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

function parseState(raw: unknown): OeeDowntimeDoneState {
  if (!isRecord(raw)) {
    return { doneKeys: {}, updatedAt: null }
  }

  return {
    doneKeys: parseDoneKeys(raw.doneKeys),
    updatedAt: raw.updatedAt instanceof Timestamp ? raw.updatedAt.toDate() : null,
  }
}

export function subscribeOeeDowntimeDoneState(
  projectId: string,
  monthKey: string,
  callback: (state: OeeDowntimeDoneState) => void,
  onError?: (error: Error) => void,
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
      console.error("subscribeOeeDowntimeDoneState error:", error)
      callback({ doneKeys: {}, updatedAt: null })
      onError?.(error as Error)
    },
  })
}

export async function toggleOeeDowntimeDoneKey(
  projectId: string,
  monthKey: string,
  rowKey: string,
  isDone: boolean,
): Promise<{ error: string | null }> {
  try {
    await setDoc(
      docRef(projectId, monthKey),
      {
        doneKeys: { [rowKey]: isDone },
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    )
    return { error: null }
  } catch (error) {
    console.error("toggleOeeDowntimeDoneKey error:", error)
    return { error: "Gagal menyimpan status done downtime." }
  }
}

export async function resetOeeDowntimeDoneState(
  projectId: string,
  monthKey: string,
): Promise<{ error: string | null }> {
  try {
    await setDoc(
      docRef(projectId, monthKey),
      {
        doneKeys: {},
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    )
    return { error: null }
  } catch (error) {
    console.error("resetOeeDowntimeDoneState error:", error)
    return { error: "Gagal mereset status done downtime." }
  }
}
