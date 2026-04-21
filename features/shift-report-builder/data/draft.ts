import {
  Timestamp,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
} from "firebase/firestore"

import {
  createDefaultShiftReportValues,
  shiftReportFormSchema,
  type ShiftReportFormValues,
} from "@/features/shift-report-builder/model/schema"
import { db } from "@/lib/firebase/config"

const DRAFT_COLLECTION = "shiftReportBuilderDraft"
const DRAFT_DOC_ID = "latest"

export interface SharedShiftReportDraft {
  data: ShiftReportFormValues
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
  values: ShiftReportFormValues
  updatedBy: {
    uid: string
    fullName?: string
  }
}

function draftDocRef(projectId: string) {
  return doc(db, "projects", projectId, DRAFT_COLLECTION, DRAFT_DOC_ID)
}

export function subscribeShiftReportBuilderDraftLatest(
  projectId: string,
  onData: (draft: SharedShiftReportDraft | null) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    draftDocRef(projectId),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null)
        return
      }

      const raw = snapshot.data() as Record<string, unknown>
      const parsed = shiftReportFormSchema.safeParse(raw.data ?? createDefaultShiftReportValues())
      const updatedBy = raw.updatedBy

      onData({
        data: parsed.success ? parsed.data : createDefaultShiftReportValues(),
        updatedAt: raw.updatedAt instanceof Timestamp ? raw.updatedAt.toDate() : null,
        updatedBy:
          updatedBy && typeof updatedBy === "object" && typeof (updatedBy as { uid?: unknown }).uid === "string"
            ? {
                uid: (updatedBy as { uid: string }).uid,
                fullName:
                  typeof (updatedBy as { fullName?: unknown }).fullName === "string"
                    ? (updatedBy as { fullName: string }).fullName
                    : undefined,
              }
            : null,
        metadata: {
          hasPendingWrites: snapshot.metadata.hasPendingWrites,
          fromCache: snapshot.metadata.fromCache,
        },
      })
    },
    (error) => onError?.(error)
  )
}

export async function saveShiftReportBuilderDraftLatest({
  projectId,
  values,
  updatedBy,
}: SaveDraftInput): Promise<void> {
  await setDoc(
    draftDocRef(projectId),
    {
      data: shiftReportFormSchema.parse(values),
      updatedAt: serverTimestamp(),
      updatedBy,
    },
    { merge: true }
  )
}
