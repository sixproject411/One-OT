import {
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type DocumentData,
  type Unsubscribe,
} from "firebase/firestore"

import { MP_CODE_REGEX } from "@/components/dashboard/production-daily-report/schema"
import { db } from "@/lib/firebase/config"

const CONFIG_COLLECTION = "productionDailyReportConfig"
const CONFIG_DOC_ID = "latest"

export interface SharedProductionDailyReportConfig {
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
  mpCodes?: string[]
  productNames?: string[]
  updatedBy: {
    uid: string
    fullName?: string
  }
}

function configDocRef(projectId: string) {
  return doc(db, "projects", projectId, CONFIG_COLLECTION, CONFIG_DOC_ID)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

export function normalizeMpCodes(mpCodes: string[]): string[] {
  const seen = new Set<string>()
  const normalized = mpCodes
    .map((code) => code.trim().toUpperCase())
    .filter((code) => MP_CODE_REGEX.test(code))
    .filter((code) => {
      if (seen.has(code)) {
        return false
      }

      seen.add(code)
      return true
    })

  return normalized.sort((first, second) => first.localeCompare(second))
}

export function normalizeProductNames(productNames: string[]): string[] {
  const seen = new Set<string>()
  const normalized: string[] = []

  productNames.forEach((name) => {
    const collapsed = name.trim().replace(/\s+/g, " ")
    if (!collapsed) {
      return
    }

    const key = collapsed.toLocaleLowerCase()
    if (seen.has(key)) {
      return
    }

    seen.add(key)
    normalized.push(collapsed)
  })

  return normalized.sort((first, second) => first.localeCompare(second, undefined, { sensitivity: "base" }))
}

export function subscribeProductionDailyReportConfigLatest(
  projectId: string,
  onData: (config: SharedProductionDailyReportConfig | null) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    configDocRef(projectId),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null)
        return
      }

      const rawData = snapshot.data() as DocumentData
      const mpCodes = Array.isArray(rawData.mpCodes)
        ? normalizeMpCodes(rawData.mpCodes.filter((value): value is string => typeof value === "string"))
        : []
      const productNames = Array.isArray(rawData.productNames)
        ? normalizeProductNames(rawData.productNames.filter((value): value is string => typeof value === "string"))
        : []

      const updatedBy = isRecord(rawData.updatedBy) && typeof rawData.updatedBy.uid === "string"
        ? {
            uid: rawData.updatedBy.uid,
            fullName: typeof rawData.updatedBy.fullName === "string" ? rawData.updatedBy.fullName : undefined,
          }
        : null

      const updatedAt =
        rawData.updatedAt && typeof rawData.updatedAt.toDate === "function"
          ? rawData.updatedAt.toDate()
          : null

      onData({
        mpCodes,
        productNames,
        updatedAt,
        updatedBy,
      })
    },
    (error) => {
      onError?.(error)
    }
  )
}

export async function saveProductionDailyReportConfigLatest({
  projectId,
  mpCodes,
  productNames,
  updatedBy,
}: SaveConfigInput): Promise<{ error: string | null }> {
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
      updatedBy: {
        uid: updatedBy.uid,
        ...(updatedBy.fullName ? { fullName: updatedBy.fullName } : {}),
      },
    }

    if (mpCodes) {
      payload.mpCodes = normalizeMpCodes(mpCodes)
    }

    if (productNames) {
      payload.productNames = normalizeProductNames(productNames)
    }

    await setDoc(
      configDocRef(projectId),
      payload,
      { merge: true }
    )

    return { error: null }
  } catch (error) {
    console.error("Error saving production daily report config:", error)
    return { error: "Failed to save production config" }
  }
}
