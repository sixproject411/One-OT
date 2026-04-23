import {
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
  Unsubscribe,
  where,
  writeBatch,
} from "firebase/firestore"

import { deleteDailyReportAttachments } from "@/features/production-flow/daily-report/data/storage"
import { listDailyReportAttachments, type DailyReportValues } from "@/features/production-flow/daily-report/model/schema"
import {
  deserializeDailyReportValues,
  serializeDailyReportValues,
} from "@/features/production-flow/daily-report/model/serialization"
import { db } from "@/lib/firebase/config"

const REPORTS_COLLECTION = "productionFlowDailyReportReports"

export interface ProductionFlowSavedReportListItem {
  dateKey: string
  updatedAt: Date | null
  updatedBy: {
    uid: string
    fullName?: string
  } | null
}

export interface ProductionFlowSavedReportItem {
  dateKey: string
  values: DailyReportValues
  previewText?: string
  updatedAt: Date | null
  updatedBy: {
    uid: string
    fullName?: string
  } | null
}

interface SaveReportInput {
  projectId: string
  dateKey: string
  values: DailyReportValues
  previewText: string
  updatedBy: {
    uid: string
    fullName?: string
  }
}

function reportsCol(projectId: string) {
  return collection(db, "projects", projectId, REPORTS_COLLECTION)
}

function reportDoc(projectId: string, dateKey: string) {
  return doc(db, "projects", projectId, REPORTS_COLLECTION, dateKey)
}

function parseDate(raw: unknown): Date | null {
  if (raw && typeof raw === "object" && "toDate" in raw) {
    return (raw as { toDate: () => Date }).toDate()
  }
  return null
}

function listAttachmentPaths(values: DailyReportValues): string[] {
  return listDailyReportAttachments(values)
    .flatMap((attachment) => [attachment.storagePath, attachment.thumbnailStoragePath].filter((value): value is string => Boolean(value)))
    .sort((a, b) => a.localeCompare(b))
}

async function deleteAttachmentsForValues(values: DailyReportValues): Promise<void> {
  await deleteDailyReportAttachments(listDailyReportAttachments(values))
}

export async function saveProductionFlowDailyReportByDate(input: SaveReportInput): Promise<{ error: string | null }> {
  try {
    const existingSnap = await getDoc(reportDoc(input.projectId, input.dateKey))
    const existingValues = existingSnap.exists()
      ? deserializeDailyReportValues((existingSnap.data() as Record<string, unknown>).values)
      : null

    await setDoc(
      reportDoc(input.projectId, input.dateKey),
        {
          dateKey: input.dateKey,
          values: serializeDailyReportValues(input.values),
          previewText: input.previewText,
        updatedAt: serverTimestamp(),
        updatedBy: input.updatedBy,
      },
      { merge: true },
    )

    if (existingValues) {
      const nextPaths = new Set(listAttachmentPaths(input.values))
      const staleAttachments = listDailyReportAttachments(existingValues).filter((attachment) => !nextPaths.has(attachment.storagePath))
      if (staleAttachments.length > 0) {
        await deleteDailyReportAttachments(staleAttachments)
      }
    }

    return { error: null }
  } catch (error) {
    console.error("saveProductionFlowDailyReportByDate error:", error)
    return { error: "Gagal menyimpan report harian." }
  }
}

export function subscribeProductionFlowDailyReports(
  projectId: string,
  onData: (items: ProductionFlowSavedReportListItem[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const q = query(reportsCol(projectId), orderBy("dateKey", "desc"))
  return onSnapshot(q, {
    next: (snap) => {
      onData(
        snap.docs.map((entry) => {
          const raw = entry.data() as Record<string, unknown>
          const updatedByRaw = raw.updatedBy && typeof raw.updatedBy === "object" ? (raw.updatedBy as Record<string, unknown>) : null
          return {
            dateKey: typeof raw.dateKey === "string" ? raw.dateKey : entry.id,
            updatedAt: parseDate(raw.updatedAt),
            updatedBy: updatedByRaw
              ? {
                  uid: typeof updatedByRaw.uid === "string" ? updatedByRaw.uid : "",
                  fullName: typeof updatedByRaw.fullName === "string" ? updatedByRaw.fullName : undefined,
                }
              : null,
          }
        }),
      )
    },
    error: (error) => {
      console.error("subscribeProductionFlowDailyReports error:", error)
      onData([])
      onError?.(error)
    },
  })
}

export function subscribeProductionFlowDailyReportsInRange(
  projectId: string,
  startDateKey: string,
  endDateKey: string,
  onData: (items: ProductionFlowSavedReportListItem[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const q = query(
    reportsCol(projectId),
    where("dateKey", ">=", startDateKey),
    where("dateKey", "<=", endDateKey),
    orderBy("dateKey", "desc"),
  )
  return onSnapshot(q, {
    next: (snap) => {
      onData(
        snap.docs.map((entry) => {
          const raw = entry.data() as Record<string, unknown>
          const updatedByRaw = raw.updatedBy && typeof raw.updatedBy === "object" ? (raw.updatedBy as Record<string, unknown>) : null
          return {
            dateKey: typeof raw.dateKey === "string" ? raw.dateKey : entry.id,
            updatedAt: parseDate(raw.updatedAt),
            updatedBy: updatedByRaw
              ? {
                  uid: typeof updatedByRaw.uid === "string" ? updatedByRaw.uid : "",
                  fullName: typeof updatedByRaw.fullName === "string" ? updatedByRaw.fullName : undefined,
                }
              : null,
          }
        }),
      )
    },
    error: (error) => {
      console.error("subscribeProductionFlowDailyReportsInRange error:", error)
      onData([])
      onError?.(error)
    },
  })
}

export async function getProductionFlowDailyReportByDate(
  projectId: string,
  dateKey: string,
): Promise<ProductionFlowSavedReportItem | null> {
  const snap = await getDoc(reportDoc(projectId, dateKey))
  if (!snap.exists()) return null
  const raw = snap.data() as Record<string, unknown>
  const updatedByRaw = raw.updatedBy && typeof raw.updatedBy === "object" ? (raw.updatedBy as Record<string, unknown>) : null

  const normalizedValues = deserializeDailyReportValues(raw.values)
  if (!normalizedValues) return null
  return {
    dateKey,
    values: normalizedValues,
    previewText: typeof raw.previewText === "string" ? raw.previewText : undefined,
    updatedAt: parseDate(raw.updatedAt),
    updatedBy: updatedByRaw
      ? {
          uid: typeof updatedByRaw.uid === "string" ? updatedByRaw.uid : "",
          fullName: typeof updatedByRaw.fullName === "string" ? updatedByRaw.fullName : undefined,
        }
      : null,
  }
}

export async function deleteProductionFlowDailyReportByDate(projectId: string, dateKey: string): Promise<{ error: string | null }> {
  try {
    const existing = await getProductionFlowDailyReportByDate(projectId, dateKey)
    if (existing) {
      await deleteAttachmentsForValues(existing.values)
    }
    await deleteDoc(reportDoc(projectId, dateKey))
    return { error: null }
  } catch (error) {
    console.error("deleteProductionFlowDailyReportByDate error:", error)
    return { error: "Gagal menghapus report harian." }
  }
}

export async function deleteAllProductionFlowDailyReportReports(
  projectId: string,
): Promise<{ error: string | null; deletedCount: number }> {
  try {
    const reportsSnapshot = await getDocs(reportsCol(projectId))
    if (reportsSnapshot.empty) {
      return { error: null, deletedCount: 0 }
    }

    const refs = reportsSnapshot.docs.map((item) => item.ref)
    const valuesList = reportsSnapshot.docs
      .map((item) => deserializeDailyReportValues((item.data() as Record<string, unknown>).values))
      .filter((item): item is DailyReportValues => item !== null)
    const chunkSize = 450
    let deletedCount = 0

    for (const values of valuesList) {
      await deleteAttachmentsForValues(values)
    }

    for (let index = 0; index < refs.length; index += chunkSize) {
      const chunk = refs.slice(index, index + chunkSize)
      const batch = writeBatch(db)
      chunk.forEach((ref) => batch.delete(ref))
      await batch.commit()
      deletedCount += chunk.length
    }

    return { error: null, deletedCount }
  } catch (error) {
    console.error("deleteAllProductionFlowDailyReportReports error:", error)
    return { error: "Gagal menghapus semua report harian.", deletedCount: 0 }
  }
}

export async function deleteProductionFlowDailyReportReportsInRange(
  projectId: string,
  startDateKey: string,
  endDateKey: string,
): Promise<{ error: string | null; deletedCount: number }> {
  try {
    const q = query(
      reportsCol(projectId),
      where("dateKey", ">=", startDateKey),
      where("dateKey", "<=", endDateKey),
      orderBy("dateKey", "asc"),
    )
    const reportsSnapshot = await getDocs(q)
    if (reportsSnapshot.empty) {
      return { error: null, deletedCount: 0 }
    }

    const refs = reportsSnapshot.docs.map((item) => item.ref)
    const valuesList = reportsSnapshot.docs
      .map((item) => deserializeDailyReportValues((item.data() as Record<string, unknown>).values))
      .filter((item): item is DailyReportValues => item !== null)
    const chunkSize = 450
    let deletedCount = 0

    for (const values of valuesList) {
      await deleteAttachmentsForValues(values)
    }

    for (let index = 0; index < refs.length; index += chunkSize) {
      const chunk = refs.slice(index, index + chunkSize)
      const batch = writeBatch(db)
      chunk.forEach((ref) => batch.delete(ref))
      await batch.commit()
      deletedCount += chunk.length
    }

    return { error: null, deletedCount }
  } catch (error) {
    console.error("deleteProductionFlowDailyReportReportsInRange error:", error)
    return { error: "Gagal menghapus report harian pada rentang bulan.", deletedCount: 0 }
  }
}

export async function getProductionFlowDailyReportsInRange(
  projectId: string,
  startDateKey: string,
  endDateKey: string,
): Promise<ProductionFlowSavedReportItem[]> {
  try {
    const q = query(
      reportsCol(projectId),
      where("dateKey", ">=", startDateKey),
      where("dateKey", "<=", endDateKey),
      orderBy("dateKey", "asc"),
    )

    const snap = await getDocs(q)
    const items: ProductionFlowSavedReportItem[] = []
    for (const entry of snap.docs) {
      const raw = entry.data() as Record<string, unknown>
      const normalizedValues = deserializeDailyReportValues(raw.values)
      if (!normalizedValues) continue
      const updatedByRaw = raw.updatedBy && typeof raw.updatedBy === "object" ? (raw.updatedBy as Record<string, unknown>) : null
      items.push({
        dateKey: typeof raw.dateKey === "string" ? raw.dateKey : entry.id,
        values: normalizedValues,
        updatedAt: parseDate(raw.updatedAt),
        updatedBy: updatedByRaw
          ? {
              uid: typeof updatedByRaw.uid === "string" ? updatedByRaw.uid : "",
              fullName: typeof updatedByRaw.fullName === "string" ? updatedByRaw.fullName : undefined,
            }
          : null,
      })
    }
    return items
  } catch (error) {
    console.error("getProductionFlowDailyReportsInRange error:", error)
    return []
  }
}
