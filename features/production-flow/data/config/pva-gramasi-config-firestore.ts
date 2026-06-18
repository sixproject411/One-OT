import {
  type DocumentData,
  type Unsubscribe,
  Timestamp,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from "firebase/firestore"

import {
  DEFAULT_PVA_ALLOWED_GRAMASIS,
  DEFAULT_PVA_VARIANT_MAPPINGS,
  type PvaVariantMappingConfig,
} from "@/features/production-flow/input/config"
import { db } from "@/lib/firebase/config"

const COLLECTION_NAME = "productionFlowPvaGramasiConfig"
const DOCUMENT_ID = "default"

export interface PvaGramasiConfig {
  allowedGramasis: string[]
  variantMappings: PvaVariantMappingConfig[]
}

interface PvaGramasiConfigUpdatedBy {
  uid: string
  fullName?: string
}

export interface PvaGramasiConfigDocument {
  config: PvaGramasiConfig
  updatedAt: Date | null
  updatedBy: PvaGramasiConfigUpdatedBy | null
  metadata: {
    hasPendingWrites: boolean
    fromCache: boolean
  }
}

interface SavePvaGramasiConfigPayload {
  config: PvaGramasiConfig
  updatedBy: PvaGramasiConfigUpdatedBy
}

const DEFAULT_PVA_GRAMASI_CONFIG: PvaGramasiConfig = {
  allowedGramasis: [...DEFAULT_PVA_ALLOWED_GRAMASIS],
  variantMappings: DEFAULT_PVA_VARIANT_MAPPINGS.map((item) => ({
    name: item.name,
    keywords: [...item.keywords],
  })),
}

function docRef(projectId: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, DOCUMENT_ID)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function normalizeGramasi(value: unknown): string | null {
  if (typeof value !== "string") return null
  const match = value.trim().match(/^(\d+)\s*(?:g|gr)$/i)
  if (!match) return null
  return `${Number.parseInt(match[1], 10)} g`
}

function normalizeKeyword(value: unknown): string | null {
  if (typeof value !== "string") return null
  const normalized = value.trim()
  return normalized.length > 0 ? normalized : null
}

function normalizeVariantMapping(value: unknown): PvaVariantMappingConfig | null {
  if (!isRecord(value)) return null
  const name = typeof value.name === "string" ? value.name.trim() : ""
  if (!name) return null

  const keywordsSource = Array.isArray(value.keywords) ? value.keywords : []
  const keywords = Array.from(new Set(keywordsSource.map(normalizeKeyword).filter((item): item is string => Boolean(item))))
  if (keywords.length === 0) return null

  return {
    name,
    keywords,
  }
}

function parseUpdatedBy(raw: unknown): PvaGramasiConfigUpdatedBy | null {
  if (!isRecord(raw)) return null
  if (typeof raw.uid !== "string" || raw.uid.trim().length === 0) return null

  return {
    uid: raw.uid,
    fullName: typeof raw.fullName === "string" ? raw.fullName : undefined,
  }
}

function parseConfig(raw: unknown): PvaGramasiConfig {
  if (!isRecord(raw)) return DEFAULT_PVA_GRAMASI_CONFIG

  const allowedGramasisRaw = Array.isArray(raw.allowedGramasis) ? raw.allowedGramasis : []
  const allowedGramasis = Array.from(
    new Set(allowedGramasisRaw.map(normalizeGramasi).filter((item): item is string => Boolean(item))),
  )

  const variantMappingsRaw = Array.isArray(raw.variantMappings) ? raw.variantMappings : []
  const variantMappings = variantMappingsRaw
    .map(normalizeVariantMapping)
    .filter((item): item is PvaVariantMappingConfig => Boolean(item))

  return {
    allowedGramasis: allowedGramasis.length > 0 ? allowedGramasis : DEFAULT_PVA_GRAMASI_CONFIG.allowedGramasis,
    variantMappings: variantMappings.length > 0 ? variantMappings : DEFAULT_PVA_GRAMASI_CONFIG.variantMappings,
  }
}

function parseDocument(snapshot: DocumentData): PvaGramasiConfigDocument {
  return {
    config: parseConfig(snapshot.config),
    updatedAt: snapshot.updatedAt instanceof Timestamp ? snapshot.updatedAt.toDate() : null,
    updatedBy: parseUpdatedBy(snapshot.updatedBy),
    metadata: {
      hasPendingWrites: false,
      fromCache: false,
    },
  }
}

export async function savePvaGramasiConfig(
  projectId: string,
  payload: SavePvaGramasiConfigPayload,
): Promise<{ error: string | null }> {
  try {
    await setDoc(
      docRef(projectId),
      {
        config: payload.config,
        updatedAt: serverTimestamp(),
        updatedBy: {
          uid: payload.updatedBy.uid,
          ...(payload.updatedBy.fullName ? { fullName: payload.updatedBy.fullName } : {}),
        },
      },
      { merge: true },
    )

    return { error: null }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unknown error" }
  }
}

export function subscribePvaGramasiConfig(
  projectId: string,
  onData: (doc: PvaGramasiConfigDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    docRef(projectId),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null)
        return
      }

      const parsed = parseDocument(snapshot.data())
      onData({
        ...parsed,
        metadata: {
          hasPendingWrites: snapshot.metadata.hasPendingWrites,
          fromCache: snapshot.metadata.fromCache,
        },
      })
    },
    (error) => {
      onData(null)
      onError?.(error)
    },
  )
}

export { DEFAULT_PVA_GRAMASI_CONFIG }
export type { PvaGramasiConfigUpdatedBy, SavePvaGramasiConfigPayload }
