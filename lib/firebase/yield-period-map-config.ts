import {
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"

export type PeriodMode = "calendar" | "custom"

export interface PeriodRange {
  p: number
  startDay: number
  endDay: number
}

export interface PeriodMonthConfig {
  periods: PeriodRange[]
}

export interface YieldPeriodMapConfig {
  version: number
  mode: PeriodMode
  months: Record<string, PeriodMonthConfig>
  revision: number
  updatedAt: Date | null
  updatedBy: {
    uid: string
    fullName?: string
  } | null
}

interface SaveYieldPeriodMapInput {
  projectId: string
  config: {
    version: number
    mode: PeriodMode
    months: Record<string, PeriodMonthConfig>
    revision: number
  }
  updatedBy?: {
    uid: string
    fullName?: string
  }
}

const CONFIG_COLLECTION = "yieldPeriodMapConfig"
const CONFIG_DOC_ID = "latest"

const DEFAULT_CONFIG: YieldPeriodMapConfig = {
  version: 1,
  mode: "custom",
  months: {},
  revision: 0,
  updatedAt: null,
  updatedBy: null,
}

function configDocRef(projectId: string) {
  return doc(db, "projects", projectId, CONFIG_COLLECTION, CONFIG_DOC_ID)
}

function normalizePeriodRange(input: unknown): PeriodRange | null {
  if (!input || typeof input !== "object") {
    return null
  }

  const raw = input as Partial<PeriodRange>
  const p = Number(raw.p)
  const startDay = Number(raw.startDay)
  const endDay = Number(raw.endDay)

  if (!Number.isFinite(p) || !Number.isFinite(startDay) || !Number.isFinite(endDay)) {
    return null
  }

  return {
    p: Math.trunc(p),
    startDay: Math.trunc(startDay),
    endDay: Math.trunc(endDay),
  }
}

function normalizeMonths(rawMonths: unknown): Record<string, PeriodMonthConfig> {
  if (!rawMonths || typeof rawMonths !== "object") {
    return {}
  }

  const entries = Object.entries(rawMonths as Record<string, unknown>)
  const months: Record<string, PeriodMonthConfig> = {}

  entries.forEach(([key, value]) => {
    if (!value || typeof value !== "object") {
      return
    }

    const rawPeriods = (value as { periods?: unknown }).periods
    if (!Array.isArray(rawPeriods)) {
      return
    }

    const periods = rawPeriods
      .map((period) => normalizePeriodRange(period))
      .filter((period): period is PeriodRange => period !== null)

    months[key] = { periods }
  })

  return months
}

function normalizeConfig(raw: unknown): YieldPeriodMapConfig {
  if (!raw || typeof raw !== "object") {
    return DEFAULT_CONFIG
  }

  const source = raw as {
    version?: unknown
    mode?: unknown
    months?: unknown
    revision?: unknown
    updatedAt?: { toDate?: () => Date }
    updatedBy?: { uid?: string; fullName?: string }
  }

  const mode = source.mode === "calendar" ? "calendar" : "custom"
  const version = Number.isFinite(Number(source.version)) ? Math.trunc(Number(source.version)) : 1
  const revision = Number.isFinite(Number(source.revision)) ? Math.trunc(Number(source.revision)) : 0

  const updatedAt =
    source.updatedAt && typeof source.updatedAt.toDate === "function" ? source.updatedAt.toDate() : null

  const updatedBy =
    source.updatedBy && typeof source.updatedBy.uid === "string"
      ? {
          uid: source.updatedBy.uid,
          fullName:
            typeof source.updatedBy.fullName === "string" && source.updatedBy.fullName.length > 0
              ? source.updatedBy.fullName
              : undefined,
        }
      : null

  return {
    version,
    mode,
    months: normalizeMonths(source.months),
    revision,
    updatedAt,
    updatedBy,
  }
}

export async function getYieldPeriodMapConfigLatest(
  projectId: string
): Promise<YieldPeriodMapConfig> {
  const snapshot = await getDoc(configDocRef(projectId))
  if (!snapshot.exists()) {
    return DEFAULT_CONFIG
  }
  return normalizeConfig(snapshot.data())
}

export function subscribeYieldPeriodMapConfigLatest(
  projectId: string,
  onData: (config: YieldPeriodMapConfig) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    configDocRef(projectId),
    {
      next: (snapshot) => {
        if (!snapshot.exists()) {
          onData(DEFAULT_CONFIG)
          return
        }

        onData(normalizeConfig(snapshot.data()))
      },
      error: (error) => {
        if (onError) {
          onError(error)
        }
      },
    }
  )
}

export async function saveYieldPeriodMapConfigLatest({
  projectId,
  config,
  updatedBy,
}: SaveYieldPeriodMapInput): Promise<{ error: string | null }> {
  try {
    const ref = configDocRef(projectId)

    await runTransaction(db, async (transaction) => {
      const current = await transaction.get(ref)
      const currentData = current.exists() ? normalizeConfig(current.data()) : DEFAULT_CONFIG
      const nextRevision = currentData.revision + 1

      transaction.set(
        ref,
        {
          version: config.version,
          mode: config.mode,
          months: config.months,
          revision: nextRevision,
          updatedAt: serverTimestamp(),
          updatedBy: updatedBy ?? null,
        },
        { merge: true }
      )
    })

    return { error: null }
  } catch (error) {
    console.error("Failed to save yield period map config:", error)
    return {
      error: "Failed to save period mapping configuration.",
    }
  }
}

export async function ensureYieldPeriodMapConfigExists(projectId: string): Promise<void> {
  const ref = configDocRef(projectId)
  const snapshot = await getDoc(ref)
  if (snapshot.exists()) {
    return
  }

  await setDoc(ref, {
    ...DEFAULT_CONFIG,
    updatedAt: serverTimestamp(),
    updatedBy: null,
  })
}
