import {
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
  type Unsubscribe,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"
import {
  ORDERED_PRESET_IDS,
  type ProductionFlowPresetId,
} from "@/features/production-flow/input/config"

const COLLECTION_NAME = "productionFlowPresetVisibilityConfig"
const DOC_ID = "default"

export interface PresetVisibilityConfigUser {
  uid: string
  fullName?: string
}

export interface PresetVisibilityConfig {
  enabledPresets: ProductionFlowPresetId[]
  updatedAt: Date | null
  updatedBy: PresetVisibilityConfigUser | null
}

export interface SavePresetVisibilityConfigInput {
  enabledPresets: ProductionFlowPresetId[]
  updatedBy?: PresetVisibilityConfigUser | null
}

export const DEFAULT_PRESET_VISIBILITY_CONFIG: PresetVisibilityConfig = {
  enabledPresets: [...ORDERED_PRESET_IDS],
  updatedAt: null,
  updatedBy: null,
}

function docRef(projectId: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, DOC_ID)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function parseUpdatedBy(raw: unknown): PresetVisibilityConfigUser | null {
  if (!isRecord(raw)) {
    return null
  }

  if (typeof raw.uid !== "string" || raw.uid.trim().length === 0) {
    return null
  }

  return {
    uid: raw.uid,
    fullName:
      typeof raw.fullName === "string" && raw.fullName.trim().length > 0
        ? raw.fullName
        : undefined,
  }
}

function sanitizeEnabledPresets(raw: unknown): ProductionFlowPresetId[] {
  if (!Array.isArray(raw)) {
    return [...ORDERED_PRESET_IDS]
  }

  const validSet = new Set<string>(ORDERED_PRESET_IDS)
  const filtered = raw.filter(
    (item): item is ProductionFlowPresetId =>
      typeof item === "string" && validSet.has(item),
  )

  if (filtered.length === 0) {
    return [...ORDERED_PRESET_IDS]
  }

  // Auto-merge new presets added to ORDERED_PRESET_IDS that aren't in saved config yet
  const filteredSet = new Set(filtered)
  const merged = [...filtered]
  for (const id of ORDERED_PRESET_IDS) {
    if (!filteredSet.has(id)) {
      merged.push(id)
    }
  }

  return merged
}

function parseConfig(raw: unknown): PresetVisibilityConfig {
  if (!isRecord(raw)) {
    return DEFAULT_PRESET_VISIBILITY_CONFIG
  }

  return {
    enabledPresets: sanitizeEnabledPresets(raw.enabledPresets),
    updatedAt: raw.updatedAt instanceof Timestamp ? raw.updatedAt.toDate() : null,
    updatedBy: parseUpdatedBy(raw.updatedBy),
  }
}

export async function savePresetVisibilityConfig(
  projectId: string,
  input: SavePresetVisibilityConfigInput,
): Promise<{ error: string | null }> {
  try {
    const sanitizedPresets = sanitizeEnabledPresets(input.enabledPresets)
    await setDoc(
      docRef(projectId),
      {
        enabledPresets: sanitizedPresets,
        updatedAt: serverTimestamp(),
        updatedBy: input.updatedBy ?? null,
      },
      { merge: true },
    )
    return { error: null }
  } catch (error) {
    console.error("savePresetVisibilityConfig error:", error)
    return { error: "Gagal menyimpan konfigurasi preset visibility." }
  }
}

export function subscribePresetVisibilityConfig(
  projectId: string,
  callback: (config: PresetVisibilityConfig) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(docRef(projectId), {
    next: (snapshot) => {
      if (!snapshot.exists()) {
        callback(DEFAULT_PRESET_VISIBILITY_CONFIG)
        return
      }

      callback(parseConfig(snapshot.data()))
    },
    error: (error) => {
      console.error("subscribePresetVisibilityConfig error:", error)
      callback(DEFAULT_PRESET_VISIBILITY_CONFIG)
      onError?.(error)
    },
  })
}
