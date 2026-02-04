import { openai } from "@ai-sdk/openai"
import { google } from "@ai-sdk/google"
import { anthropic } from "@ai-sdk/anthropic"
import { createOpenRouter } from "@openrouter/ai-sdk-provider"

import type { AIProvider, AIProviderConfig, AIPreference } from "./types"

export const AI_PROVIDER_CONFIGS: Record<AIProvider, AIProviderConfig> = {
  openai: {
    id: "openai",
    name: "OpenAI",
    icon: "O",
    defaultModel: "gpt-4o",
    models: [
      {
        id: "gpt-4o",
        name: "GPT-4o",
        description: "Fast, intelligent, flexible",
      },
      {
        id: "gpt-4o-mini",
        name: "GPT-4o Mini",
        description: "Fast, affordable",
      },
      {
        id: "gpt-4-turbo",
        name: "GPT-4 Turbo",
        description: "High intelligence",
      },
      {
        id: "gpt-4.1",
        name: "GPT-4.1",
        description: "Smartest non-reasoning",
      },
      {
        id: "gpt-4.1-mini",
        name: "GPT-4.1 Mini",
        description: "Smaller, faster",
      },
    ],
  },
  google: {
    id: "google",
    name: "Google",
    icon: "G",
    defaultModel: "gemini-1.5-flash",
    models: [
      {
        id: "gemini-1.5-flash",
        name: "Gemini 1.5 Flash",
        description: "Best free quota (1500 req/day)",
      },
      {
        id: "gemini-2.5-flash-lite",
        name: "Gemini 2.5 Flash Lite",
        description: "Fast, lite (1000 req/day)",
      },
      {
        id: "gemini-2.5-flash",
        name: "Gemini 2.5 Flash",
        description: "Newest stable (250 req/day)",
      },
    ],
  },
  anthropic: {
    id: "anthropic",
    name: "Anthropic",
    icon: "A",
    defaultModel: "claude-sonnet-4-5-20250929",
    models: [
      {
        id: "claude-sonnet-4-5-20250929",
        name: "Claude Sonnet 4.5",
        description: "Best balance of speed & intelligence",
      },
      {
        id: "claude-haiku-4-5-20251001",
        name: "Claude Haiku 4.5",
        description: "Fastest, near-frontier",
      },
      {
        id: "claude-opus-4-5-20251101",
        name: "Claude Opus 4.5",
        description: "Maximum intelligence",
      },
      {
        id: "claude-sonnet-4-20250514",
        name: "Claude Sonnet 4",
        description: "Previous smart model",
      },
    ],
  },
  openrouter: {
    id: "openrouter",
    name: "OpenRouter",
    icon: "R",
    defaultModel: "meta-llama/llama-3.2-3b-instruct:free",
    allowCustomModel: true,
    models: [
      {
        id: "meta-llama/llama-3.2-3b-instruct:free",
        name: "Llama 3.2 3B (Free)",
        description: "Fast, free tier",
      },
      {
        id: "meta-llama/llama-3.3-70b-instruct",
        name: "Llama 3.3 70B",
        description: "Meta's powerful model",
      },
      {
        id: "mistralai/mistral-large-2411",
        name: "Mistral Large",
        description: "Mistral's flagship",
      },
      {
        id: "qwen/qwen-2.5-72b-instruct",
        name: "Qwen 2.5 72B",
        description: "Alibaba's best model",
      },
      {
        id: "deepseek/deepseek-chat-v3-0324",
        name: "DeepSeek V3",
        description: "Strong reasoning",
      },
      {
        id: "google/gemini-2.5-pro-preview",
        name: "Gemini 2.5 Pro",
        description: "Via OpenRouter",
      },
    ],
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
    default:
      return openai("gpt-4o")
  }
}

export const DEFAULT_AI_PREFERENCE: AIPreference = {
  provider: "openai",
  model: "gpt-4o",
}

export function getDefaultModelForProvider(provider: AIProvider): string {
  return AI_PROVIDER_CONFIGS[provider].defaultModel
}
