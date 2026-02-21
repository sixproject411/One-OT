import {
  Timestamp,
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  type DocumentData,
  type Unsubscribe,
} from "firebase/firestore"

import type { ReportFormValues } from "@/components/dashboard/production-daily-report/schema"
import { db } from "@/lib/firebase/config"
import {
  deserializeReportFormValues,
  serializeReportFormValues,
} from "@/lib/firebase/production-daily-report-draft"

const REPORTS_COLLECTION = "productionDailyReportReports"

export interface ProductionDailyReportSavedListItem {
  dateKey: string
  updatedAt: Date | null
  updatedBy: {
    uid: string
    fullName?: string
  } | null
}

export interface ProductionDailyReportSavedItem {
  dateKey: string
  data: ReportFormValues
  updatedAt: Date | null
  updatedBy: {
    uid: string
    fullName?: string
  } | null
}

interface SaveReportByDateInput {
  projectId: string
  dateKey: string
  values: ReportFormValues
  updatedBy: {
    uid: string
    fullName?: string
  }
}

function reportDocRef(projectId: string, dateKey: string) {
  return doc(db, "projects", projectId, REPORTS_COLLECTION, dateKey)
}

function reportsCollectionRef(projectId: string) {
  return collection(db, "projects", projectId, REPORTS_COLLECTION)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function parseUpdatedBy(value: unknown): { uid: string; fullName?: string } | null {
  if (!isRecord(value) || typeof value.uid !== "string") {
    return null
  }

  return {
    uid: value.uid,
    fullName: typeof value.fullName === "string" ? value.fullName : undefined,
  }
}

export async function saveProductionDailyReportReportByDate({
  projectId,
  dateKey,
  values,
  updatedBy,
}: SaveReportByDateInput): Promise<{ error: string | null }> {
  try {
    const targetRef = reportDocRef(projectId, dateKey)
    const existingSnapshot = await getDoc(targetRef)

    const payload: Record<string, unknown> = {
      dateKey,
      date: Timestamp.fromDate(values.meta.date),
      data: serializeReportFormValues(values),
      updatedAt: serverTimestamp(),
      updatedBy: {
        uid: updatedBy.uid,
        ...(updatedBy.fullName ? { fullName: updatedBy.fullName } : {}),
      },
    }

    if (!existingSnapshot.exists()) {
      payload.createdAt = serverTimestamp()
      payload.createdBy = {
        uid: updatedBy.uid,
        ...(updatedBy.fullName ? { fullName: updatedBy.fullName } : {}),
      }
    }

    await setDoc(targetRef, payload, { merge: true })

    return { error: null }
  } catch (error) {
    console.error("Error saving production daily report by date:", error)
    return { error: "Failed to save report by date" }
  }
}

export function subscribeProductionDailyReportReports(
  projectId: string,
  onData: (reports: ProductionDailyReportSavedListItem[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const listQuery = query(reportsCollectionRef(projectId), orderBy("dateKey", "desc"))

  return onSnapshot(
    listQuery,
    (snapshot) => {
      const mapped = snapshot.docs.map((reportDoc) => {
        const rawData = reportDoc.data() as DocumentData
        return {
          dateKey: typeof rawData.dateKey === "string" ? rawData.dateKey : reportDoc.id,
          updatedAt: rawData.updatedAt instanceof Timestamp ? rawData.updatedAt.toDate() : null,
          updatedBy: parseUpdatedBy(rawData.updatedBy),
        }
      })

      onData(mapped)
    },
    (error) => {
      onError?.(error)
    }
  )
}

export async function getProductionDailyReportReportByDate(
  projectId: string,
  dateKey: string
): Promise<ProductionDailyReportSavedItem | null> {
  const snapshot = await getDoc(reportDocRef(projectId, dateKey))
  if (!snapshot.exists()) {
    return null
  }

  const rawData = snapshot.data() as DocumentData
  const mappedData = deserializeReportFormValues(rawData.data)
  if (!mappedData) {
    return null
  }

  return {
    dateKey,
    data: mappedData,
    updatedAt: rawData.updatedAt instanceof Timestamp ? rawData.updatedAt.toDate() : null,
    updatedBy: parseUpdatedBy(rawData.updatedBy),
  }
}
