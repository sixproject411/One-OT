import { doc, onSnapshot, serverTimestamp, setDoc, Unsubscribe } from "firebase/firestore"

import { type DailyReportValues } from "@/features/production-flow/daily-report/model/schema"
import {
  deserializeDailyReportValues,
  serializeDailyReportValues,
} from "@/features/production-flow/daily-report/model/serialization"
import { db } from "@/lib/firebase/config"

const DRAFT_COLLECTION = "productionFlowDailyReportDraft"

export interface ProductionFlowDailyReportDraft {
  values: DailyReportValues
  updatedAt: Date | null
  updatedBy: {
    uid: string
    fullName?: string
  } | null
  metadata: {
    hasPendingWrites: boolean
    fromCache: boolean
  }
}

interface SaveDraftInput {
  projectId: string
  monthKey: string
  values: DailyReportValues
  updatedBy: {
    uid: string
    fullName?: string
  }
}

function draftRef(projectId: string, monthKey: string) {
  return doc(db, "projects", projectId, DRAFT_COLLECTION, monthKey)
}

export function subscribeProductionFlowDailyReportDraft(
  projectId: string,
  monthKey: string,
  onData: (draft: ProductionFlowDailyReportDraft | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(draftRef(projectId, monthKey), {
    next: (snap) => {
      if (!snap.exists()) {
        onData(null)
        return
      }

      const raw = snap.data() as Record<string, unknown>
      const rawValues = raw.values
      const updatedByRaw = raw.updatedBy && typeof raw.updatedBy === "object" ? (raw.updatedBy as Record<string, unknown>) : null
      const normalizedValues = deserializeDailyReportValues(rawValues)
      if (!normalizedValues) {
        onData(null)
        return
      }

      onData({
        values: normalizedValues,
        updatedAt:
          raw.updatedAt && typeof raw.updatedAt === "object" && "toDate" in raw.updatedAt
            ? (raw.updatedAt as { toDate: () => Date }).toDate()
            : null,
        updatedBy: updatedByRaw
          ? {
              uid: typeof updatedByRaw.uid === "string" ? updatedByRaw.uid : "",
              fullName: typeof updatedByRaw.fullName === "string" ? updatedByRaw.fullName : undefined,
            }
          : null,
        metadata: {
          hasPendingWrites: snap.metadata.hasPendingWrites,
          fromCache: snap.metadata.fromCache,
        },
      })
    },
    error: (error) => {
      console.error("subscribeProductionFlowDailyReportDraft error:", error)
      onData(null)
      onError?.(error)
    },
  })
}

export async function saveProductionFlowDailyReportDraft(input: SaveDraftInput): Promise<{ error: string | null }> {
  try {
    await setDoc(
      draftRef(input.projectId, input.monthKey),
        {
          values: serializeDailyReportValues(input.values),
          updatedAt: serverTimestamp(),
          updatedBy: input.updatedBy,
        },
      { merge: true },
    )
    return { error: null }
  } catch (error) {
    console.error("saveProductionFlowDailyReportDraft error:", error)
    return { error: "Gagal menyimpan draft Daily Report." }
  }
}
