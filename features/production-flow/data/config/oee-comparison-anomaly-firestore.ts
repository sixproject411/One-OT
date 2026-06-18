import { doc, onSnapshot, serverTimestamp, setDoc, Timestamp, type Unsubscribe } from "firebase/firestore"

import { db } from "@/lib/firebase/config"

export interface OeeComparisonAnomalyMarker {
  isAnomaly: boolean
  note: string
  updatedAt: Date | null
}

export interface OeeComparisonAnomalyState {
  anomalyMarkers: Record<string, OeeComparisonAnomalyMarker>
  updatedAt: Date | null
}

const COLLECTION_NAME = "productionFlowOeeComparisonAnomaly"

function docRef(projectId: string, monthKey: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, monthKey)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function parseMarker(raw: unknown): OeeComparisonAnomalyMarker | null {
  if (!isRecord(raw) || typeof raw.isAnomaly !== "boolean") return null

  return {
    isAnomaly: raw.isAnomaly,
    note: typeof raw.note === "string" ? raw.note.trim() : "",
    updatedAt: raw.updatedAt instanceof Timestamp ? raw.updatedAt.toDate() : null,
  }
}

function parseAnomalyMarkers(raw: unknown): Record<string, OeeComparisonAnomalyMarker> {
  if (!isRecord(raw)) return {}

  const result: Record<string, OeeComparisonAnomalyMarker> = {}
  for (const [key, value] of Object.entries(raw)) {
    const marker = parseMarker(value)
    if (marker?.isAnomaly) {
      result[key] = marker
    }
  }
  return result
}

function parseState(raw: unknown): OeeComparisonAnomalyState {
  if (!isRecord(raw)) {
    return { anomalyMarkers: {}, updatedAt: null }
  }

  return {
    anomalyMarkers: parseAnomalyMarkers(raw.anomalyMarkers),
    updatedAt: raw.updatedAt instanceof Timestamp ? raw.updatedAt.toDate() : null,
  }
}

export function subscribeOeeComparisonAnomalyState(
  projectId: string,
  monthKey: string,
  callback: (state: OeeComparisonAnomalyState) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  return onSnapshot(docRef(projectId, monthKey), {
    next: (snap) => {
      if (!snap.exists()) {
        callback({ anomalyMarkers: {}, updatedAt: null })
        return
      }

      callback(parseState(snap.data()))
    },
    error: (error) => {
      console.error("subscribeOeeComparisonAnomalyState error:", error)
      callback({ anomalyMarkers: {}, updatedAt: null })
      onError?.(error as Error)
    },
  })
}

export async function saveOeeComparisonAnomalyMarker(
  projectId: string,
  monthKey: string,
  rowKey: string,
  note: string
): Promise<{ error: string | null }> {
  const sanitizedNote = note.trim()
  if (!sanitizedNote) {
    return { error: "Catatan anomali wajib diisi." }
  }

  try {
    await setDoc(
      docRef(projectId, monthKey),
      {
        anomalyMarkers: {
          [rowKey]: {
            isAnomaly: true,
            note: sanitizedNote,
            updatedAt: serverTimestamp(),
          },
        },
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    )

    return { error: null }
  } catch (error) {
    console.error("saveOeeComparisonAnomalyMarker error:", error)
    return { error: "Gagal menyimpan catatan anomali." }
  }
}

export async function clearOeeComparisonAnomalyMarker(
  projectId: string,
  monthKey: string,
  rowKey: string
): Promise<{ error: string | null }> {
  try {
    await setDoc(
      docRef(projectId, monthKey),
      {
        anomalyMarkers: {
          [rowKey]: {
            isAnomaly: false,
            note: "",
            updatedAt: serverTimestamp(),
          },
        },
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    )

    return { error: null }
  } catch (error) {
    console.error("clearOeeComparisonAnomalyMarker error:", error)
    return { error: "Gagal menghapus tanda anomali." }
  }
}

export async function resetOeeComparisonAnomalyState(
  projectId: string,
  monthKey: string
): Promise<{ error: string | null }> {
  try {
    await setDoc(
      docRef(projectId, monthKey),
      {
        anomalyMarkers: {},
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    )

    return { error: null }
  } catch (error) {
    console.error("resetOeeComparisonAnomalyState error:", error)
    return { error: "Gagal mereset catatan anomali." }
  }
}
