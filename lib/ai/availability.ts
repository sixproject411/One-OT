import { AI_PROVIDER_CONFIGS } from "./providers"
import type { AIProvider } from "./types"
import { getProviderModels, type ProviderModelsMap } from "./provider-models"
import type { AIProviderSettings } from "@/lib/firebase/ai-settings"
import { isModelEnabled, isProviderEnabled } from "@/lib/firebase/ai-settings"

export function getEnabledProviders(
  settings?: AIProviderSettings,
  modelsByProvider?: ProviderModelsMap
) {
  const providers = Object.keys(AI_PROVIDER_CONFIGS) as AIProvider[]

  if (!settings) {
    return providers
  }

  return providers.filter((provider) => {
    if (!isProviderEnabled(settings, provider)) {
      return false
    }
    return getEnabledModels(provider, settings, modelsByProvider).length > 0
  })
}

export function getEnabledModels(
  provider: AIProvider,
  settings?: AIProviderSettings,
  modelsByProvider?: ProviderModelsMap
) {
  const models = getProviderModels(provider, modelsByProvider)

  if (!settings) {
    return models
  }

  return models.filter((model) => isModelEnabled(settings, provider, model.id))
}

export function getFirstEnabledProvider(
  settings?: AIProviderSettings,
  modelsByProvider?: ProviderModelsMap
) {
  const providers = getEnabledProviders(settings, modelsByProvider)
  return providers[0] ?? null
}

export function getFirstEnabledModel(
  provider: AIProvider,
  settings?: AIProviderSettings,
  modelsByProvider?: ProviderModelsMap
) {
  const models = getEnabledModels(provider, settings, modelsByProvider)
  return models[0]?.id ?? null
}
