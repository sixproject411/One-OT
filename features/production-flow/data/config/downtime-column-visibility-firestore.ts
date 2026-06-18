import {
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"
import { parseFirestoreDate } from "@/features/production-flow/data/shared/firestore-date-utils"

const COLLECTION = "productionFlowDowntimeColumnVisibility"

export interface DowntimeColumnVisibilityDoc {
  monthKey: string
  visibleColumnKeys: string[]
  updatedAt: Date | null
  updatedBy: {
    uid: string
    fullName?: string
  } | null
}

function docRef(projectId: string, monthKey: string) {
  return doc(db, "projects", projectId, COLLECTION, monthKey)
}

function fromFirestore(data: Record<string, unknown>): DowntimeColumnVisibilityDoc {
  return {
    monthKey: String(data.monthKey ?? ""),
    visibleColumnKeys: Array.isArray(data.visibleColumnKeys)
      ? data.visibleColumnKeys.map(String)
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

export function subscribeDowntimeColumnVisibility(
  projectId: string,
  monthKey: string,
  callback: (doc: DowntimeColumnVisibilityDoc | null) => void,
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
      console.error("subscribeDowntimeColumnVisibility error:", error)
      callback(null)
    },
  )
}

export async function saveDowntimeColumnVisibility(
  projectId: string,
  monthKey: string,
  visibleColumnKeys: string[],
  updatedBy: { uid: string; fullName?: string },
): Promise<{ error: string | null }> {
  try {
    await setDoc(docRef(projectId, monthKey), {
      monthKey,
      visibleColumnKeys,
      updatedAt: serverTimestamp(),
      updatedBy: {
        uid: updatedBy.uid,
        ...(updatedBy.fullName != null ? { fullName: updatedBy.fullName } : {}),
      },
    })
    return { error: null }
  } catch (err) {
    console.error("saveDowntimeColumnVisibility error:", err)
    return { error: "Gagal menyimpan pengaturan kolom." }
  }
}
