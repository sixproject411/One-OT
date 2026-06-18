import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"
import { parseFirestoreDate } from "@/features/production-flow/data/shared/firestore-date-utils"

const COLLECTION = "productionFlowBsMetricVisibility"

export interface BpMetricVisibilityDoc {
  monthKey: string
  disabledMetrics: string[]
  updatedAt: Date | null
  updatedBy: {
    uid: string
    fullName?: string
  } | null
}

function docRef(projectId: string, monthKey: string) {
  return doc(db, "projects", projectId, COLLECTION, monthKey)
}

function fromFirestore(data: Record<string, unknown>): BpMetricVisibilityDoc {
  return {
    monthKey: String(data.monthKey ?? ""),
    disabledMetrics: Array.isArray(data.disabledMetrics)
      ? data.disabledMetrics.map(String)
      : [],
    updatedAt: parseFirestoreDate(data.updatedAt),
    updatedBy:
      data.updatedBy && typeof data.updatedBy === "object"
        ? {
            uid: String((data.updatedBy as Record<string, unknown>).uid ?? ""),
            fullName:
              (data.updatedBy as Record<string, unknown>).fullName != null
                ? String((data.updatedBy as Record<string, unknown>).fullName)
                : undefined,
          }
        : null,
  }
}

export function subscribeBpMetricVisibility(
  projectId: string,
  monthKey: string,
  callback: (doc: BpMetricVisibilityDoc | null) => void,
): Unsubscribe {
  return onSnapshot(
    docRef(projectId, monthKey),
    (snap) => {
      if (!snap.exists()) {
        callback(null)
        return
      }
      callback(fromFirestore(snap.data() as Record<string, unknown>))
    },
    (error) => {
      console.error("subscribeBpMetricVisibility error:", error)
      callback(null)
    },
  )
}

export async function getBpMetricVisibility(
  projectId: string,
  monthKey: string,
): Promise<BpMetricVisibilityDoc | null> {
  const snap = await getDoc(docRef(projectId, monthKey))
  if (!snap.exists()) {
    return null
  }

  return fromFirestore(snap.data() as Record<string, unknown>)
}

export async function saveBpMetricVisibility(
  projectId: string,
  monthKey: string,
  disabledMetrics: string[],
  updatedBy: { uid: string; fullName?: string },
): Promise<{ error: string | null }> {
  try {
    await setDoc(docRef(projectId, monthKey), {
      monthKey,
      disabledMetrics,
      updatedAt: serverTimestamp(),
      updatedBy: {
        uid: updatedBy.uid,
        ...(updatedBy.fullName != null ? { fullName: updatedBy.fullName } : {}),
      },
    })
    return { error: null }
  } catch (err) {
    console.error("saveBpMetricVisibility error:", err)
    return { error: "Gagal menyimpan pengaturan metric." }
  }
}
