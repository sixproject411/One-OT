import {
  type DocumentData,
  type Unsubscribe,
  Timestamp,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"
import { sanitizeMonthKey } from "@/features/production-flow/data/shared/month-key-utils"
import {
  DEFAULT_WEEKLY_OEE_LINE_ANALYSIS,
  DEFAULT_WEEKLY_REPORT_VALUES,
  type WeeklyOeeKendalaEntry,
  type WeeklyOeeLineAnalysis,
  type WeeklyReportDocument,
  type WeeklyReportUser,
  type WeeklyReportValues,
} from "@/features/production-flow/ui/lib/weekly/weekly-report-types"

const COLLECTION_NAME = "productionFlowWeeklyReports"
const WEEK_KEY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-P([1-9]\d*)$/

interface SaveWeeklyReportInput {
  weekKey: string
  monthKey: string
  periodNumber: number
  startDateKey: string
  endDateKey: string
  values: WeeklyReportValues
  updatedBy?: WeeklyReportUser | null
}

function docRef(projectId: string, weekKey: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, weekKey)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export function sanitizeWeekKey(weekKey: string | null | undefined): string | null {
  if (typeof weekKey !== "string") return null
  const trimmed = weekKey.trim()
  if (!trimmed) return null
  return WEEK_KEY_PATTERN.test(trimmed) ? trimmed : null
}

function sanitizeKendalaEntry(raw: unknown): WeeklyOeeKendalaEntry | null {
  if (!isRecord(raw)) return null
  const id = typeof raw.id === "string" && raw.id.trim().length > 0 ? raw.id : null
  if (!id) return null

  return {
    id,
    tanggal: typeof raw.tanggal === "string" ? raw.tanggal : "",
    stopOven: typeof raw.stopOven === "string" ? raw.stopOven : "",
    areaMesin: typeof raw.areaMesin === "string" ? raw.areaMesin : "",
    kendala: typeof raw.kendala === "string" ? raw.kendala : "",
    lossOutput: typeof raw.lossOutput === "string" ? raw.lossOutput : "",
  }
}

function sanitizeLineAnalysis(raw: unknown): WeeklyOeeLineAnalysis {
  if (!isRecord(raw)) {
    return { ...DEFAULT_WEEKLY_OEE_LINE_ANALYSIS }
  }

  return {
    asIs: typeof raw.asIs === "string" ? raw.asIs : "",
    kendala: Array.isArray(raw.kendala) ? raw.kendala.map(sanitizeKendalaEntry).filter((value): value is WeeklyOeeKendalaEntry => value !== null) : [],
    polaMasalah: typeof raw.polaMasalah === "string" ? raw.polaMasalah : "",
    correctiveAction: typeof raw.correctiveAction === "string" ? raw.correctiveAction : "",
    preventiveAction: typeof raw.preventiveAction === "string" ? raw.preventiveAction : "",
  }
}

function sanitizeWeeklyReportValues(raw: unknown): WeeklyReportValues {
  if (!isRecord(raw)) return DEFAULT_WEEKLY_REPORT_VALUES

  const perLineRaw = isRecord(raw.analisaOee) && isRecord(raw.analisaOee.perLine) ? raw.analisaOee.perLine : {}
  const perLine = Object.entries(perLineRaw).reduce<Record<string, WeeklyOeeLineAnalysis>>((acc, [lineKey, value]) => {
    acc[lineKey] = sanitizeLineAnalysis(value)
    return acc
  }, {})

  return {
    analisaOee: {
      perLine,
    },
  }
}

function parseUpdatedBy(raw: unknown): WeeklyReportUser | null {
  if (!isRecord(raw)) return null
  if (typeof raw.uid !== "string" || raw.uid.trim().length === 0) return null

  return {
    uid: raw.uid,
    fullName: typeof raw.fullName === "string" && raw.fullName.trim().length > 0 ? raw.fullName : undefined,
  }
}

function parseDocument(data: DocumentData): WeeklyReportDocument {
  const weekKey = sanitizeWeekKey(typeof data.weekKey === "string" ? data.weekKey : null) ?? ""
  const monthKey = sanitizeMonthKey(typeof data.monthKey === "string" ? data.monthKey : null) ?? ""
  const periodNumber = typeof data.periodNumber === "number" && Number.isFinite(data.periodNumber)
    ? Math.max(1, Math.trunc(data.periodNumber))
    : 1
  const startDateKey = typeof data.startDateKey === "string" ? data.startDateKey : ""
  const endDateKey = typeof data.endDateKey === "string" ? data.endDateKey : ""

  return {
    weekKey,
    monthKey,
    periodNumber,
    startDateKey,
    endDateKey,
    values: sanitizeWeeklyReportValues(data.values),
    updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt.toDate() : null,
    updatedBy: parseUpdatedBy(data.updatedBy),
  }
}

export async function saveWeeklyReport(
  projectId: string,
  input: SaveWeeklyReportInput,
): Promise<{ error: string | null }> {
  try {
    const weekKey = sanitizeWeekKey(input.weekKey)
    const monthKey = sanitizeMonthKey(input.monthKey)
    if (!weekKey || !monthKey) {
      return { error: "Week key atau month key tidak valid." }
    }

    await setDoc(
      docRef(projectId, weekKey),
      {
        weekKey,
        monthKey,
        periodNumber: Math.max(1, Math.trunc(input.periodNumber)),
        startDateKey: input.startDateKey,
        endDateKey: input.endDateKey,
        values: sanitizeWeeklyReportValues(input.values),
        updatedAt: serverTimestamp(),
        updatedBy: input.updatedBy ?? null,
      },
      { merge: true },
    )

    return { error: null }
  } catch (error) {
    console.error("saveWeeklyReport error:", error)
    return { error: "Gagal menyimpan weekly report." }
  }
}

export async function getWeeklyReport(projectId: string, weekKey: string): Promise<WeeklyReportDocument | null> {
  try {
    const sanitizedWeekKey = sanitizeWeekKey(weekKey)
    if (!sanitizedWeekKey) return null
    const snapshot = await getDoc(docRef(projectId, sanitizedWeekKey))
    if (!snapshot.exists()) return null
    return parseDocument(snapshot.data())
  } catch (error) {
    console.error("getWeeklyReport error:", error)
    return null
  }
}

export function subscribeWeeklyReport(
  projectId: string,
  weekKey: string,
  callback: (doc: WeeklyReportDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const sanitizedWeekKey = sanitizeWeekKey(weekKey)
  if (!sanitizedWeekKey) {
    callback(null)
    return () => undefined
  }

  return onSnapshot(docRef(projectId, sanitizedWeekKey), {
    next: (snapshot) => {
      if (!snapshot.exists()) {
        callback(null)
        return
      }
      callback(parseDocument(snapshot.data()))
    },
    error: (error) => {
      console.error("subscribeWeeklyReport error:", error)
      callback(null)
      onError?.(error)
    },
  })
}

export async function deleteWeeklyReport(projectId: string, weekKey: string): Promise<{ error: string | null }> {
  try {
    const sanitizedWeekKey = sanitizeWeekKey(weekKey)
    if (!sanitizedWeekKey) {
      return { error: "Week key tidak valid." }
    }
    await deleteDoc(docRef(projectId, sanitizedWeekKey))
    return { error: null }
  } catch (error) {
    console.error("deleteWeeklyReport error:", error)
    return { error: "Gagal menghapus weekly report." }
  }
}
