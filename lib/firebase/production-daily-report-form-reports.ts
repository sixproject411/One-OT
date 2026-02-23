import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type DocumentData,
  type Unsubscribe,
} from "firebase/firestore"

import type { ReportFormValues } from "@/components/dashboard/production-daily-report-form/schema"
import { db } from "@/lib/firebase/config"
import {
  deserializeReportFormValues,
  serializeReportFormValues,
} from "@/lib/firebase/production-daily-report-form-draft"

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

export interface ProductionDailyReportSavedRangeResult {
  reports: ProductionDailyReportSavedItem[]
  error: string | null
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

export async function deleteProductionDailyReportReportByDate(
  projectId: string,
  dateKey: string
): Promise<{ error: string | null }> {
  try {
    await deleteDoc(reportDocRef(projectId, dateKey))
    return { error: null }
  } catch (error) {
    console.error("Error deleting production daily report by date:", error)
    return { error: "Failed to delete saved report" }
  }
}

export async function deleteAllProductionDailyReportReports(
  projectId: string
): Promise<{ error: string | null; deletedCount: number }> {
  try {
    const reportsSnapshot = await getDocs(reportsCollectionRef(projectId))
    if (reportsSnapshot.empty) {
      return { error: null, deletedCount: 0 }
    }

    const refs = reportsSnapshot.docs.map((item) => item.ref)
    const chunkSize = 450
    let deletedCount = 0

    for (let index = 0; index < refs.length; index += chunkSize) {
      const chunk = refs.slice(index, index + chunkSize)
      const batch = writeBatch(db)
      chunk.forEach((ref) => batch.delete(ref))
      await batch.commit()
      deletedCount += chunk.length
    }

    return { error: null, deletedCount }
  } catch (error) {
    console.error("Error deleting all saved production daily reports:", error)
    return { error: "Failed to delete all saved reports", deletedCount: 0 }
  }
}

export async function getProductionDailyReportReportsInRange(
  projectId: string,
  startDateKey: string,
  endDateKey: string
): Promise<ProductionDailyReportSavedRangeResult> {
  try {
    const rangeQuery = query(
      reportsCollectionRef(projectId),
      where("dateKey", ">=", startDateKey),
      where("dateKey", "<=", endDateKey),
      orderBy("dateKey", "asc")
    )

    const snapshot = await getDocs(rangeQuery)
    const reports: ProductionDailyReportSavedItem[] = []

    snapshot.docs.forEach((docSnapshot) => {
      const rawData = docSnapshot.data() as DocumentData
      const mappedData = deserializeReportFormValues(rawData.data)
      if (!mappedData) {
        return
      }

      reports.push({
        dateKey: typeof rawData.dateKey === "string" ? rawData.dateKey : docSnapshot.id,
        data: mappedData,
        updatedAt: rawData.updatedAt instanceof Timestamp ? rawData.updatedAt.toDate() : null,
        updatedBy: parseUpdatedBy(rawData.updatedBy),
      })
    })

    return {
      reports,
      error: null,
    }
  } catch (error) {
    console.error("Error fetching saved production daily reports in range:", error)
    return {
      reports: [],
      error: "Failed to fetch saved reports for accumulation",
    }
  }
}
