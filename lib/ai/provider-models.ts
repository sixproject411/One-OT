import { AI_PROVIDER_CONFIGS } from "./providers"
import type { AIModel, AIProvider } from "./types"

export type ProviderModelsMap = Partial<Record<AIProvider, AIModel[]>>

export function getProviderModels(
  provider: AIProvider,
  overrides?: ProviderModelsMap
): AIModel[] {
  if (overrides && Object.prototype.hasOwnProperty.call(overrides, provider)) {
    return overrides[provider] ?? []
  }
  return AI_PROVIDER_CONFIGS[provider].models
}

export function getProviderModel(
  provider: AIProvider,
  modelId: string,
  overrides?: ProviderModelsMap
): AIModel | null {
  return (
    getProviderModels(provider, overrides).find((model) => model.id === modelId) ?? null
  )
}

export function getFirstModelId(
  provider: AIProvider,
  overrides?: ProviderModelsMap
): string | null {
  return getProviderModels(provider, overrides)[0]?.id ?? null
}
