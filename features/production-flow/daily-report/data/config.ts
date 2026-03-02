import { doc, onSnapshot, serverTimestamp, setDoc, Unsubscribe } from "firebase/firestore"

import { db } from "@/lib/firebase/config"
import { MP_CODE_REGEX } from "@/features/production-flow/daily-report/model/schema"

const CONFIG_COLLECTION = "productionFlowDailyReportConfig"
const CONFIG_DOC_ID = "latest"

export interface ProductionFlowDailyReportConfig {
  mpCodes: string[]
  productNames: string[]
  updatedAt: Date | null
  updatedBy: {
    uid: string
    fullName?: string
  } | null
}

interface SaveConfigInput {
  projectId: string
  mpCodes: string[]
  productNames: string[]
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
        mpCodes: normalizeMpCodeList(Array.isArray(raw.mpCodes) ? raw.mpCodes.map((item) => String(item)) : []),
        productNames: normalizeItemList(Array.isArray(raw.productNames) ? raw.productNames.map((item) => String(item)) : []),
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
    await setDoc(
      configRef(input.projectId),
      {
        mpCodes: normalizeMpCodeList(input.mpCodes),
        productNames: normalizeItemList(input.productNames),
        updatedAt: serverTimestamp(),
        updatedBy: input.updatedBy,
      },
      { merge: true },
    )
    return { error: null }
  } catch (error) {
    console.error("saveProductionFlowDailyReportConfigLatest error:", error)
    return { error: "Gagal menyimpan konfigurasi Daily Report." }
  }
}
