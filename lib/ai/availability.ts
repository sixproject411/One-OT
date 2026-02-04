import { AI_PROVIDER_CONFIGS } from "./providers"
import type { AIProvider } from "./types"
import type { AIProviderSettings } from "@/lib/firebase/ai-settings"
import { isModelEnabled, isProviderEnabled } from "@/lib/firebase/ai-settings"

export function getEnabledProviders(settings?: AIProviderSettings) {
  const providers = Object.keys(AI_PROVIDER_CONFIGS) as AIProvider[]

  if (!settings) {
    return providers
  }

  return providers.filter((provider) => {
    if (!isProviderEnabled(settings, provider)) {
      return false
    }
    return getEnabledModels(provider, settings).length > 0
  })
}

export function getEnabledModels(provider: AIProvider, settings?: AIProviderSettings) {
  const models = AI_PROVIDER_CONFIGS[provider].models

  if (!settings) {
    return models
  }

  return models.filter((model) => isModelEnabled(settings, provider, model.id))
}

export function getFirstEnabledProvider(settings?: AIProviderSettings) {
  const providers = getEnabledProviders(settings)
  return providers[0] ?? null
}

export function getFirstEnabledModel(
  provider: AIProvider,
  settings?: AIProviderSettings
) {
  const models = getEnabledModels(provider, settings)
  return models[0]?.id ?? null
}
