import { openai } from "@ai-sdk/openai"
import { google } from "@ai-sdk/google"
import { anthropic } from "@ai-sdk/anthropic"

import type { AIProvider, AIProviderConfig } from "./types"

export const AI_PROVIDER_CONFIGS: Record<AIProvider, AIProviderConfig> = {
  openai: {
    id: "openai",
    name: "OpenAI GPT-4o",
    model: "gpt-4o",
    description: "Latest OpenAI model with multimodal capabilities",
  },
  gemini: {
    id: "gemini",
    name: "Google Gemini",
    model: "gemini-2.0-flash",
    description: "Google's AI model with fast responses",
  },
  claude: {
    id: "claude",
    name: "Claude Sonnet",
    model: "claude-sonnet-4-20250514",
    description: "Anthropic's AI model with deep analysis",
  },
} as const

export function getAIModel(provider: AIProvider) {
  switch (provider) {
    case "openai":
      return openai(AI_PROVIDER_CONFIGS.openai.model)
    case "gemini":
      return google(AI_PROVIDER_CONFIGS.gemini.model)
    case "claude":
      return anthropic(AI_PROVIDER_CONFIGS.claude.model)
    default:
      return openai(AI_PROVIDER_CONFIGS.openai.model)
  }
}

export const DEFAULT_AI_PROVIDER: AIProvider = "openai"
