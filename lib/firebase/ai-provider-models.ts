import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  setDoc,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore"

import { db } from "./config"
import type { AIModel, AIProvider } from "@/lib/ai/types"

const COLLECTION_ID = "ai-provider-models"
const MODELS_SUBCOLLECTION = "models"
const MAX_BATCH_SIZE = 400

export type ModelValueSource = "api" | "manual" | "unknown"

export interface ProviderModelRecord extends AIModel {
  active?: boolean
  contextWindowSource?: ModelValueSource
  maxCompletionTokensSource?: ModelValueSource
  updatedAt?: unknown
}

export interface ProviderModelsMeta {
  lastSyncedAt?: unknown
}

function encodeModelId(modelId: string): string {
  return encodeURIComponent(modelId)
}

function decodeModelId(docId: string): string {
  return decodeURIComponent(docId)
}

function providerDoc(provider: AIProvider) {
  return doc(db, COLLECTION_ID, provider)
}

function providerModelsCollection(provider: AIProvider) {
  return collection(db, COLLECTION_ID, provider, MODELS_SUBCOLLECTION)
}

export async function getProviderModelsMeta(
  provider: AIProvider
): Promise<ProviderModelsMeta | null> {
  const snapshot = await getDoc(providerDoc(provider))
  if (!snapshot.exists()) {
    return null
  }
  return snapshot.data() as ProviderModelsMeta
}

export async function getProviderModels(
  provider: AIProvider
): Promise<ProviderModelRecord[]> {
  const snapshot = await getDocs(providerModelsCollection(provider))
  return snapshot.docs.map((docSnap) => {
    const data = docSnap.data() as ProviderModelRecord
    return {
      id: data.id ?? decodeModelId(docSnap.id),
      name: data.name ?? decodeModelId(docSnap.id),
      description: data.description ?? "Model",
      owner: data.owner,
      contextWindow: data.contextWindow,
      maxCompletionTokens: data.maxCompletionTokens,
      active: data.active,
      contextWindowSource: data.contextWindowSource,
      maxCompletionTokensSource: data.maxCompletionTokensSource,
      updatedAt: data.updatedAt,
    }
  })
}

export function subscribeToProviderModels(
  provider: AIProvider,
  callback: (models: ProviderModelRecord[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    providerModelsCollection(provider),
    {
      next: (snapshot) => {
        const models = snapshot.docs.map((docSnap) => {
          const data = docSnap.data() as ProviderModelRecord
          return {
            id: data.id ?? decodeModelId(docSnap.id),
            name: data.name ?? decodeModelId(docSnap.id),
            description: data.description ?? "Model",
            owner: data.owner,
            contextWindow: data.contextWindow,
            maxCompletionTokens: data.maxCompletionTokens,
            active: data.active,
            contextWindowSource: data.contextWindowSource,
            maxCompletionTokensSource: data.maxCompletionTokensSource,
            updatedAt: data.updatedAt,
          }
        })

        callback(models)
      },
      error: (error) => {
        console.error("Provider models subscription error:", error)
        onError?.(error)
      },
    }
  )
}

function resolveSource(
  existingValue: number | undefined,
  existingSource: ModelValueSource | undefined,
  incomingValue: number | undefined
): { value: number | undefined; source: ModelValueSource | undefined } {
  const hasIncoming = typeof incomingValue === "number" && incomingValue > 0
  const hasExisting = typeof existingValue === "number" && existingValue > 0
  const isManual = existingSource === "manual" || (hasExisting && !existingSource)

  if (isManual) {
    return {
      value: existingValue,
      source: existingSource ?? "manual",
    }
  }

  if (hasIncoming) {
    return { value: incomingValue, source: "api" }
  }

  if (hasExisting) {
    return {
      value: existingValue,
      source: existingSource ?? "unknown",
    }
  }

  return { value: undefined, source: existingSource ?? "unknown" }
}

function mergeModel(
  existing: ProviderModelRecord | undefined,
  incoming: ProviderModelRecord
): ProviderModelRecord {
  const context = resolveSource(
    existing?.contextWindow,
    existing?.contextWindowSource,
    incoming.contextWindow
  )
  const completion = resolveSource(
    existing?.maxCompletionTokens,
    existing?.maxCompletionTokensSource,
    incoming.maxCompletionTokens
  )

  return {
    id: incoming.id,
    name: incoming.name || existing?.name || incoming.id,
    description: incoming.description || existing?.description || "Model",
    owner: incoming.owner ?? existing?.owner,
    active: incoming.active ?? existing?.active ?? true,
    contextWindow: context.value,
    contextWindowSource: context.source,
    maxCompletionTokens: completion.value,
    maxCompletionTokensSource: completion.source,
  }
}

function stripUndefined<T extends Record<string, unknown>>(value: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(value).filter(([, fieldValue]) => fieldValue !== undefined)
  ) as Partial<T>
}

export async function syncProviderModels(
  provider: AIProvider,
  apiModels: ProviderModelRecord[]
) {
  if (apiModels.length === 0) {
    return
  }

  const existingModels = await getProviderModels(provider)
  const existingMap = new Map(existingModels.map((model) => [model.id, model]))

  let batch = writeBatch(db)
  let batchCount = 0

  for (const apiModel of apiModels) {
    const merged = mergeModel(existingMap.get(apiModel.id), apiModel)
    const modelRef = doc(
      db,
      COLLECTION_ID,
      provider,
      MODELS_SUBCOLLECTION,
      encodeModelId(apiModel.id)
    )

    const payload = stripUndefined({
      ...merged,
      updatedAt: serverTimestamp(),
    })

    batch.set(modelRef, payload, { merge: true })

    batchCount += 1
    if (batchCount >= MAX_BATCH_SIZE) {
      await batch.commit()
      batch = writeBatch(db)
      batchCount = 0
    }
  }

  if (batchCount > 0) {
    await batch.commit()
  }

  await setDoc(
    providerDoc(provider),
    {
      lastSyncedAt: serverTimestamp(),
    },
    { merge: true }
  )
}
