import { openai } from "@ai-sdk/openai"
import { google } from "@ai-sdk/google"
import { anthropic } from "@ai-sdk/anthropic"
import { createOpenRouter } from "@openrouter/ai-sdk-provider"
import { groq } from "@ai-sdk/groq"

import type { AIProvider, AIProviderConfig, AIPreference } from "./types"

export const AI_PROVIDER_CONFIGS: Record<AIProvider, AIProviderConfig> = {
  openai: {
    id: "openai",
    name: "OpenAI",
    icon: "O",
    defaultModel: "",
    models: [],
  },
  google: {
    id: "google",
    name: "Google",
    icon: "G",
    defaultModel: "",
    models: [],
  },
  anthropic: {
    id: "anthropic",
    name: "Anthropic",
    icon: "A",
    defaultModel: "",
    models: [],
  },
  openrouter: {
    id: "openrouter",
    name: "OpenRouter",
    icon: "R",
    defaultModel: "",
    allowCustomModel: false,
    models: [],
  },
  groq: {
    id: "groq",
    name: "Groq",
    icon: "Q",
    defaultModel: "",
    allowCustomModel: false,
    models: [],
  },
} as const

export function getAIModel(provider: AIProvider, modelId: string) {
  switch (provider) {
    case "openai":
      return openai(modelId)
    case "google":
      return google(modelId)
    case "anthropic":
      return anthropic(modelId)
    case "openrouter":
      const openrouter = createOpenRouter({
        apiKey: process.env.OPENROUTER_API_KEY,
      })
      return openrouter(modelId)
    case "groq":
      return groq(modelId)
    default:
      throw new Error("Unsupported AI provider")
  }
}

export const DEFAULT_AI_PREFERENCE: AIPreference = {
  provider: "openai",
  model: "",
}

export function getDefaultModelForProvider(provider: AIProvider): string {
  return AI_PROVIDER_CONFIGS[provider].defaultModel
}
