import {
  Timestamp,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type DocumentData,
  type Unsubscribe,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"
import { createEmptyAccumulation, MP_CODE_REGEX } from "@/components/dashboard/production-daily-report-form/schema"
import type {
  IssueCategory,
  ReportFormValues,
} from "@/components/dashboard/production-daily-report-form/schema"

const DRAFT_COLLECTION = "productionDailyReportDraft"
const DRAFT_DOC_ID = "latest"

interface SerializedDraftProductEntry {
  id: string
  kind: "product"
  name: string
  plan: number | null
  actual: number | null
}

interface SerializedDraftNoteEntry {
  id: string
  kind: "note"
  text: string
}

interface SerializedReportFormValues {
  meta: {
    siteTitle: string
    date: Timestamp
  }
  lines: Array<{
    id: string
    lineNumber: number
    isOff: boolean
    mpCodes: string[]
    entries: Array<SerializedDraftProductEntry | SerializedDraftNoteEntry>
    waste: {
      bb: number | null
      allu: number | null
      karton: number | null
    }
    issues: Array<{
      id: string
      category: string
      mpCode?: string
      ovenTextStart: string
      ovenTextEnd: string
      ovenStops: Array<{
        id: string
        mode: "minutes" | "range"
        showStopOvenText: boolean
        minutes?: number | null
        start?: string
        end?: string
        targetPerHourCtn: number | null
        reason: string
      }>
      text: string
    }>
  }>
  summaryOverrides?: {
    totalEnabled: boolean
    totalPlan: number | null
    totalActual: number | null
    wasteBb: number | null
    wasteAllu: number | null
    wasteKarton: number | null
  }
  additionalNotes?: string
  accumulation?: {
    enabled: boolean
    startDate: Timestamp
    endDate: Timestamp
    generatedAt: Timestamp | null
    sourceCount: number
    totalPlan: number
    totalActual: number
    lines: Array<{
      lineNumber: number
      products: Array<{
        name: string
        plan: number
        actual: number
      }>
    }>
  }
}

export interface SharedProductionDailyReportDraft {
  data: ReportFormValues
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
  values: ReportFormValues
  updatedBy: {
    uid: string
    fullName?: string
  }
}

function draftDocRef(projectId: string) {
  return doc(db, "projects", projectId, DRAFT_COLLECTION, DRAFT_DOC_ID)
}

function toNullableNumber(value: number | null | undefined): number | null {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return null
  }

  return value
}

function toDate(value: unknown): Date {
  if (value instanceof Date) {
    return value
  }

  if (value instanceof Timestamp) {
    return value.toDate()
  }

  return new Date()
}

function toNullableWastePercent(value: unknown): number {
  if (typeof value === "number") {
    return Number.isNaN(value) ? Number.NaN : value
  }

  if (typeof value === "string") {
    const normalized = value.trim().replace(",", ".")
    if (!normalized) {
      return Number.NaN
    }

    const parsed = Number.parseFloat(normalized)
    return Number.isFinite(parsed) ? parsed : Number.NaN
  }

  return Number.NaN
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

export function serializeReportFormValues(values: ReportFormValues): SerializedReportFormValues {
  return {
    meta: {
      siteTitle: values.meta.siteTitle,
      date: Timestamp.fromDate(values.meta.date),
    },
    lines: values.lines.map((line) => ({
      id: line.id,
      lineNumber: line.lineNumber,
      isOff: line.isOff,
      mpCodes: line.mpCodes,
      entries: line.entries.map((entry) => {
        if (entry.kind === "product") {
          return {
            id: entry.id,
            kind: "product" as const,
            name: entry.name,
            plan: toNullableNumber(entry.plan),
            actual: toNullableNumber(entry.actual),
          }
        }

        return {
          id: entry.id,
          kind: "note" as const,
          text: entry.text,
        }
      }),
      waste: {
        bb: toNullableNumber(line.waste.bb),
        allu: toNullableNumber(line.waste.allu),
        karton: toNullableNumber(line.waste.karton),
      },
      issues: line.issues.map((issue) => ({
        id: issue.id,
        category: issue.category,
        ...(issue.mpCode ? { mpCode: issue.mpCode } : {}),
        ovenStops: issue.ovenStops.map((stop) =>
          stop.mode === "minutes"
              ? {
                  id: stop.id,
                  mode: "minutes" as const,
                  showStopOvenText: stop.showStopOvenText ?? true,
                  minutes: toNullableNumber(stop.minutes),
                  targetPerHourCtn: toNullableNumber(stop.targetPerHourCtn),
                  reason: stop.reason,
                }
              : {
                  id: stop.id,
                  mode: "range" as const,
                  showStopOvenText: stop.showStopOvenText ?? true,
                  start: stop.start ?? "",
                  end: stop.end ?? "",
                  targetPerHourCtn: toNullableNumber(stop.targetPerHourCtn),
                  reason: stop.reason,
                }
        ),
        ovenTextStart: issue.ovenTextStart,
        ovenTextEnd: issue.ovenTextEnd,
        text: issue.text,
      })),
    })),
    summaryOverrides: {
      totalEnabled: Boolean(values.summaryOverrides?.totalEnabled),
      totalPlan: toNullableNumber(values.summaryOverrides?.totalPlan),
      totalActual: toNullableNumber(values.summaryOverrides?.totalActual),
      wasteBb: toNullableNumber(values.summaryOverrides?.wasteBb),
      wasteAllu: toNullableNumber(values.summaryOverrides?.wasteAllu),
      wasteKarton: toNullableNumber(values.summaryOverrides?.wasteKarton),
    },
    additionalNotes: values.additionalNotes ?? "",
    accumulation: {
      enabled: Boolean(values.accumulation?.enabled),
      startDate: Timestamp.fromDate(values.accumulation?.startDate ?? values.meta.date),
      endDate: Timestamp.fromDate(values.accumulation?.endDate ?? values.meta.date),
      generatedAt: values.accumulation?.generatedAt ? Timestamp.fromDate(values.accumulation.generatedAt) : null,
      sourceCount: typeof values.accumulation?.sourceCount === "number" ? Math.max(0, Math.trunc(values.accumulation.sourceCount)) : 0,
      totalPlan: typeof values.accumulation?.totalPlan === "number" && Number.isFinite(values.accumulation.totalPlan)
        ? Math.max(0, values.accumulation.totalPlan)
        : 0,
      totalActual: typeof values.accumulation?.totalActual === "number" && Number.isFinite(values.accumulation.totalActual)
        ? Math.max(0, values.accumulation.totalActual)
        : 0,
      lines: Array.isArray(values.accumulation?.lines)
        ? values.accumulation.lines.map((line) => ({
            lineNumber: line.lineNumber,
            products: line.products.map((product) => ({
              name: product.name,
              plan: Number.isFinite(product.plan) ? Math.max(0, product.plan) : 0,
              actual: Number.isFinite(product.actual) ? Math.max(0, product.actual) : 0,
            })),
          }))
        : [],
    },
  }
}

export function deserializeReportFormValues(data: unknown): ReportFormValues | null {
  if (!isRecord(data) || !isRecord(data.meta) || !Array.isArray(data.lines)) {
    return null
  }

  const siteTitle = typeof data.meta.siteTitle === "string" ? data.meta.siteTitle : "Hasil Produksi Wafer UPA Pandaan"
  const date = toDate(data.meta.date)

  const lines: ReportFormValues["lines"] = data.lines
    .filter((line): line is Record<string, unknown> => isRecord(line))
    .map((line) => {
      const entriesArray = Array.isArray(line.entries) ? line.entries : []
      const issuesArray = Array.isArray(line.issues) ? line.issues : []
      const mpCodesArray = Array.isArray(line.mpCodes) ? line.mpCodes : []
      const wasteRecord = isRecord(line.waste) ? line.waste : {}
      const legacyLineTargetPerHourCtn = typeof line.targetPerHourCtn === "number" ? line.targetPerHourCtn : Number.NaN

      const entries = entriesArray
        .filter((entry): entry is Record<string, unknown> => isRecord(entry))
        .map((entry) => {
          if (entry.kind === "note") {
            return {
              id: typeof entry.id === "string" ? entry.id : crypto.randomUUID(),
              kind: "note" as const,
              text: typeof entry.text === "string" ? entry.text : "",
            }
          }

          return {
            id: typeof entry.id === "string" ? entry.id : crypto.randomUUID(),
            kind: "product" as const,
            name: typeof entry.name === "string" ? entry.name : "",
            plan: typeof entry.plan === "number" ? entry.plan : Number.NaN,
            actual: typeof entry.actual === "number" ? entry.actual : Number.NaN,
          }
        })

      const issues = issuesArray
        .filter((issue): issue is Record<string, unknown> => isRecord(issue))
        .map((issue) => {
          const category: IssueCategory =
            issue.category === "Oven" ||
            issue.category === "Sheet" ||
            issue.category === "Book" ||
            issue.category === "MP" ||
            issue.category === "Other"
              ? issue.category
              : "Other"

          const legacyText = typeof issue.text === "string" ? issue.text : ""
          const ovenTextStart = typeof issue.ovenTextStart === "string" ? issue.ovenTextStart : ""
          const ovenTextEnd =
            typeof issue.ovenTextEnd === "string" ? issue.ovenTextEnd : category === "Oven" ? legacyText : ""

          const ovenStopsArray = Array.isArray(issue.ovenStops) ? issue.ovenStops : []

          const ovenStops = ovenStopsArray
            .filter((stop): stop is Record<string, unknown> => isRecord(stop))
            .map((stop) => {
              if (stop.mode === "range") {
                return {
                  id: typeof stop.id === "string" ? stop.id : crypto.randomUUID(),
                  mode: "range" as const,
                  showStopOvenText: typeof stop.showStopOvenText === "boolean" ? stop.showStopOvenText : true,
                  start: typeof stop.start === "string" ? stop.start : "",
                  end: typeof stop.end === "string" ? stop.end : "",
                  targetPerHourCtn:
                    typeof stop.targetPerHourCtn === "number"
                      ? stop.targetPerHourCtn
                      : legacyLineTargetPerHourCtn,
                  reason: typeof stop.reason === "string" ? stop.reason : "",
                }
              }

              return {
                id: typeof stop.id === "string" ? stop.id : crypto.randomUUID(),
                mode: "minutes" as const,
                showStopOvenText: typeof stop.showStopOvenText === "boolean" ? stop.showStopOvenText : true,
                minutes: typeof stop.minutes === "number" ? stop.minutes : Number.NaN,
                targetPerHourCtn:
                  typeof stop.targetPerHourCtn === "number"
                    ? stop.targetPerHourCtn
                    : legacyLineTargetPerHourCtn,
                reason: typeof stop.reason === "string" ? stop.reason : "",
              }
            })

          return {
            id: typeof issue.id === "string" ? issue.id : crypto.randomUUID(),
            category,
            mpCode: typeof issue.mpCode === "string" ? issue.mpCode.trim().toUpperCase() : "",
            ovenStops,
            ovenTextStart,
            ovenTextEnd,
            text: legacyText,
          }
        })

      const mpCodes = mpCodesArray
        .filter((value): value is string => typeof value === "string")
        .map((value) => value.trim().toUpperCase())

      const issueMpCodes = issues
        .filter((issue) => issue.category === "MP")
        .map((issue) => issue.mpCode.trim().toUpperCase())
        .filter((value) => MP_CODE_REGEX.test(value))

      const mergedMpCodes = Array.from(new Set([...mpCodes, ...issueMpCodes]))
        .filter((value) => MP_CODE_REGEX.test(value))
        .sort((first, second) => first.localeCompare(second))

      return {
        id: typeof line.id === "string" ? line.id : crypto.randomUUID(),
        lineNumber: typeof line.lineNumber === "number" ? line.lineNumber : 0,
        isOff: Boolean(line.isOff),
        mpCodes: mergedMpCodes,
        entries,
        waste: {
          bb: toNullableWastePercent(wasteRecord.bb),
          allu: toNullableWastePercent(wasteRecord.allu),
          karton: toNullableWastePercent(wasteRecord.karton),
        },
        issues,
      }
    })

  const summaryOverridesRecord = isRecord(data.summaryOverrides) ? data.summaryOverrides : {}
  const accumulationRecord = isRecord(data.accumulation) ? data.accumulation : null

  const defaultAccumulation = createEmptyAccumulation(date)
  const accumulationLines = Array.isArray(accumulationRecord?.lines)
    ? accumulationRecord.lines
        .filter((line): line is Record<string, unknown> => isRecord(line))
        .map((line) => ({
          lineNumber: typeof line.lineNumber === "number" ? line.lineNumber : 0,
          products: Array.isArray(line.products)
            ? line.products
                .filter((product): product is Record<string, unknown> => isRecord(product))
                .map((product) => ({
                  name: typeof product.name === "string" ? product.name : "",
                  plan: typeof product.plan === "number" && Number.isFinite(product.plan) ? Math.max(0, product.plan) : 0,
                  actual: typeof product.actual === "number" && Number.isFinite(product.actual) ? Math.max(0, product.actual) : 0,
                }))
            : [],
        }))
    : []

  return {
    meta: {
      siteTitle,
      date,
    },
    lines,
    summaryOverrides: {
      totalEnabled: Boolean(summaryOverridesRecord.totalEnabled),
      totalPlan: typeof summaryOverridesRecord.totalPlan === "number" ? summaryOverridesRecord.totalPlan : Number.NaN,
      totalActual: typeof summaryOverridesRecord.totalActual === "number" ? summaryOverridesRecord.totalActual : Number.NaN,
      wasteBb: toNullableWastePercent(summaryOverridesRecord.wasteBb),
      wasteAllu: toNullableWastePercent(summaryOverridesRecord.wasteAllu),
      wasteKarton: toNullableWastePercent(summaryOverridesRecord.wasteKarton),
    },
    additionalNotes: typeof data.additionalNotes === "string" ? data.additionalNotes : "",
    accumulation: accumulationRecord
      ? {
          enabled: Boolean(accumulationRecord.enabled),
          startDate: toDate(accumulationRecord.startDate),
          endDate: toDate(accumulationRecord.endDate),
          generatedAt: accumulationRecord.generatedAt instanceof Timestamp ? accumulationRecord.generatedAt.toDate() : null,
          sourceCount:
            typeof accumulationRecord.sourceCount === "number" && Number.isFinite(accumulationRecord.sourceCount)
              ? Math.max(0, Math.trunc(accumulationRecord.sourceCount))
              : 0,
          totalPlan:
            typeof accumulationRecord.totalPlan === "number" && Number.isFinite(accumulationRecord.totalPlan)
              ? Math.max(0, accumulationRecord.totalPlan)
              : 0,
          totalActual:
            typeof accumulationRecord.totalActual === "number" && Number.isFinite(accumulationRecord.totalActual)
              ? Math.max(0, accumulationRecord.totalActual)
              : 0,
          lines: accumulationLines,
        }
      : defaultAccumulation,
  }
}

export function subscribeProductionDailyReportDraftLatest(
  projectId: string,
  onData: (draft: SharedProductionDailyReportDraft | null) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    draftDocRef(projectId),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null)
        return
      }

      const rawData = snapshot.data() as DocumentData
      const mappedData = deserializeReportFormValues(rawData.data)

      if (!mappedData) {
        onData(null)
        return
      }

      const updatedBy = isRecord(rawData.updatedBy) && typeof rawData.updatedBy.uid === "string"
        ? {
            uid: rawData.updatedBy.uid,
            fullName: typeof rawData.updatedBy.fullName === "string" ? rawData.updatedBy.fullName : undefined,
          }
        : null

      onData({
        data: mappedData,
        updatedAt: rawData.updatedAt instanceof Timestamp ? rawData.updatedAt.toDate() : null,
        updatedBy,
        metadata: {
          hasPendingWrites: snapshot.metadata.hasPendingWrites,
          fromCache: snapshot.metadata.fromCache,
        },
      })
    },
    (error) => {
      onError?.(error)
    }
  )
}

export async function saveProductionDailyReportDraftLatest({
  projectId,
  values,
  updatedBy,
}: SaveDraftInput): Promise<{ error: string | null }> {
  try {
    await setDoc(
      draftDocRef(projectId),
      {
        data: serializeReportFormValues(values),
        updatedAt: serverTimestamp(),
        updatedBy: {
          uid: updatedBy.uid,
          ...(updatedBy.fullName ? { fullName: updatedBy.fullName } : {}),
        },
      },
      { merge: true }
    )

    return { error: null }
  } catch (error) {
    console.error("Error saving production daily report draft:", error)
    return { error: "Failed to save report draft" }
  }
}
