import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
} from "firebase/firestore"

import { db } from "./config"
import { AI_PROVIDER_CONFIGS } from "@/lib/ai/providers"
import type { AIProvider, AIProviderConfig } from "@/lib/ai/types"

const SETTINGS_COLLECTION = "settings"
const AI_SETTINGS_DOC_ID = "ai-providers"

export interface AIProviderModelSetting {
  enabled: boolean
}

export interface AIProviderSetting {
  enabled: boolean
  models: Record<string, AIProviderModelSetting>
  allowCustomModel?: boolean
}

export interface AIProviderSettings {
  providers: Record<AIProvider, AIProviderSetting>
  updatedAt?: unknown
  updatedBy?: string
}

function buildProviderModels(config: AIProviderConfig): Record<string, AIProviderModelSetting> {
  return config.models.reduce<Record<string, AIProviderModelSetting>>((acc, model) => {
    acc[model.id] = { enabled: true }
    return acc
  }, {})
}

export function buildDefaultAIProviderSettings(): AIProviderSettings {
  const providers = (Object.keys(AI_PROVIDER_CONFIGS) as AIProvider[]).reduce<
    Record<AIProvider, AIProviderSetting>
  >((acc, provider) => {
    const config = AI_PROVIDER_CONFIGS[provider]
    acc[provider] = {
      enabled: true,
      models: buildProviderModels(config),
      ...(provider === "openrouter" ? { allowCustomModel: false } : {}),
    }
    return acc
  }, {} as Record<AIProvider, AIProviderSetting>)

  return { providers }
}

function normalizeProviderSetting(
  provider: AIProvider,
  current: AIProviderSetting | undefined
): AIProviderSetting {
  const config = AI_PROVIDER_CONFIGS[provider]
  const defaultModels = buildProviderModels(config)
  const mergedModels = { ...defaultModels }
  if (current?.models) {
    Object.keys(current.models).forEach((modelId) => {
      mergedModels[modelId] = {
        enabled: current.models?.[modelId]?.enabled ?? true,
      }
    })
  }
  Object.keys(defaultModels).forEach((modelId) => {
    mergedModels[modelId] = {
      enabled: current?.models?.[modelId]?.enabled ?? defaultModels[modelId].enabled,
    }
  })

  return {
    enabled: current?.enabled ?? true,
    models: mergedModels,
    ...(provider === "openrouter" ? { allowCustomModel: false } : {}),
  }
}

export function normalizeAIProviderSettings(settings?: Partial<AIProviderSettings>): AIProviderSettings {
  const providers = (Object.keys(AI_PROVIDER_CONFIGS) as AIProvider[]).reduce<
    Record<AIProvider, AIProviderSetting>
  >((acc, provider) => {
    acc[provider] = normalizeProviderSetting(provider, settings?.providers?.[provider])
    return acc
  }, {} as Record<AIProvider, AIProviderSetting>)

  return {
    providers,
    updatedAt: settings?.updatedAt,
    updatedBy: settings?.updatedBy,
  }
}

export async function getAIProviderSettings() {
  try {
    const docRef = doc(db, SETTINGS_COLLECTION, AI_SETTINGS_DOC_ID)
    const snapshot = await getDoc(docRef)
    if (!snapshot.exists()) {
      return { data: buildDefaultAIProviderSettings(), error: null, isDefault: true }
    }

    return {
      data: normalizeAIProviderSettings(snapshot.data() as Partial<AIProviderSettings>),
      error: null,
      isDefault: false,
    }
  } catch (error) {
    console.error("Get AI provider settings error:", error)
    return {
      data: buildDefaultAIProviderSettings(),
      error: "Failed to load AI provider settings",
      isDefault: true,
    }
  }
}

export function subscribeToAIProviderSettings(
  callback: (settings: AIProviderSettings) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const docRef = doc(db, SETTINGS_COLLECTION, AI_SETTINGS_DOC_ID)

  return onSnapshot(
    docRef,
    {
      next: (snapshot) => {
        if (!snapshot.exists()) {
          callback(buildDefaultAIProviderSettings())
          return
        }
        callback(normalizeAIProviderSettings(snapshot.data() as Partial<AIProviderSettings>))
      },
      error: (error) => {
        console.error("AI provider settings subscription error:", error)
        onError?.(error)
        callback(buildDefaultAIProviderSettings())
      },
    }
  )
}

export async function updateAIProviderSettings(
  settings: AIProviderSettings,
  updatedBy?: string
) {
  try {
    const docRef = doc(db, SETTINGS_COLLECTION, AI_SETTINGS_DOC_ID)
    await setDoc(
      docRef,
      {
        providers: settings.providers,
        updatedAt: serverTimestamp(),
        updatedBy: updatedBy ?? "unknown",
      },
      { merge: true }
    )
    return { error: null }
  } catch (error) {
    console.error("Update AI provider settings error:", error)
    return { error: "Failed to update AI provider settings" }
  }
}

export function isProviderEnabled(settings: AIProviderSettings, provider: AIProvider) {
  return settings.providers[provider]?.enabled ?? true
}

export function isModelEnabled(
  settings: AIProviderSettings,
  provider: AIProvider,
  modelId: string
) {
  const providerSetting = settings.providers[provider]
  const modelSetting = providerSetting?.models?.[modelId]
  if (!modelSetting) {
    if (providerSetting?.allowCustomModel) {
      return true
    }
    if (provider === "groq") {
      return true
    }
    return false
  }
  return modelSetting.enabled
}
