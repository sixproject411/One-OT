import { doc, onSnapshot, serverTimestamp, setDoc, Unsubscribe } from "firebase/firestore"

import { db } from "@/lib/firebase/config"
import { MP_CODE_REGEX } from "@/features/production-flow/daily-report/model/schema"

const CONFIG_COLLECTION = "productionFlowDailyReportConfig"
const CONFIG_DOC_ID = "latest"

export interface ProductionFlowDailyReportConfig {
  productNames: string[]
  lineMpCodesByLineNumber: Record<string, string[]>
  updatedAt: Date | null
  updatedBy: {
    uid: string
    fullName?: string
  } | null
}

interface SaveConfigInput {
  projectId: string
  productNames: string[]
  lineMpCodesByLineNumber?: Record<string, string[]>
  updatedBy: {
    uid: string
    fullName?: string
  }
}

function configRef(projectId: string) {
  return doc(db, "projects", projectId, CONFIG_COLLECTION, CONFIG_DOC_ID)
}

export function normalizeItemList(items: string[]): string[] {
  return Array.from(
    new Set(
      items
        .map((item) => item.trim().replace(/\s+/g, " "))
        .filter(Boolean),
    ),
  ).sort((a, b) => a.localeCompare(b))
}

export function normalizeMpCodeList(items: string[]): string[] {
  return Array.from(
    new Set(
      items
        .map((item) => item.trim().replace(/\s+/g, "").toUpperCase())
        .filter((item) => MP_CODE_REGEX.test(item)),
    ),
  ).sort((a, b) => a.localeCompare(b))
}

export function normalizeLineMpCodesByLineNumber(
  value: unknown,
): Record<string, string[]> {
  if (!value || typeof value !== "object") return {}

  const source = value as Record<string, unknown>
  const result: Record<string, string[]> = {}

  for (const [lineNumberRaw, mpCodesRaw] of Object.entries(source)) {
    const lineNumber = Number(lineNumberRaw)
    if (!Number.isFinite(lineNumber) || lineNumber <= 0) continue
    if (!Array.isArray(mpCodesRaw)) continue

    const normalizedMpCodes = normalizeMpCodeList(mpCodesRaw.map((item) => String(item)))
    result[String(lineNumber)] = normalizedMpCodes
  }

  return result
}

export function subscribeProductionFlowDailyReportConfigLatest(
  projectId: string,
  onData: (config: ProductionFlowDailyReportConfig | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(configRef(projectId), {
    next: (snap) => {
      if (!snap.exists()) {
        onData(null)
        return
      }
      const raw = snap.data() as Record<string, unknown>
      const updatedByRaw = raw.updatedBy && typeof raw.updatedBy === "object" ? (raw.updatedBy as Record<string, unknown>) : null
      onData({
        productNames: normalizeItemList(Array.isArray(raw.productNames) ? raw.productNames.map((item) => String(item)) : []),
        lineMpCodesByLineNumber: normalizeLineMpCodesByLineNumber(raw.lineMpCodesByLineNumber),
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
      })
    },
    error: (error) => {
      console.error("subscribeProductionFlowDailyReportConfigLatest error:", error)
      onData(null)
      onError?.(error)
    },
  })
}

export async function saveProductionFlowDailyReportConfigLatest(input: SaveConfigInput): Promise<{ error: string | null }> {
  try {
    const payload: Record<string, unknown> = {
      productNames: normalizeItemList(input.productNames),
      updatedAt: serverTimestamp(),
      updatedBy: input.updatedBy,
    }

    if (input.lineMpCodesByLineNumber !== undefined) {
      payload.lineMpCodesByLineNumber = normalizeLineMpCodesByLineNumber(input.lineMpCodesByLineNumber)
    }

    await setDoc(
      configRef(input.projectId),
      payload,
      { merge: true },
    )
    return { error: null }
  } catch (error) {
    console.error("saveProductionFlowDailyReportConfigLatest error:", error)
    return { error: "Gagal menyimpan konfigurasi Daily Report." }
  }
}
