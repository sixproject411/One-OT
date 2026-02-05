import { AI_PROVIDER_CONFIGS } from "./providers"
import type { AIModel, AIProvider } from "./types"

export type ProviderModelsMap = Partial<Record<AIProvider, AIModel[]>>

export function getProviderModels(
  provider: AIProvider,
  overrides?: ProviderModelsMap
): AIModel[] {
  return overrides?.[provider] ?? AI_PROVIDER_CONFIGS[provider].models
}

export function getProviderModel(
  provider: AIProvider,
  modelId: string,
  overrides?: ProviderModelsMap
): AIModel | null {
  return getProviderModels(provider, overrides).find((model) => model.id === modelId) ?? null
}
