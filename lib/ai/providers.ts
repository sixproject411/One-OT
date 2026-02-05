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
    defaultModel: "gemini-2.5-flash",
    models: [
      // Gemini 3 Series (Preview - Newest)
      {
        id: "gemini-3-pro-preview",
        name: "Gemini 3 Pro Preview",
        description: "Most intelligent, powerful agentic model (Preview)",
      },
      {
        id: "gemini-3-pro-image-preview",
        name: "Gemini 3 Pro Image Preview",
        description: "Image generation support (Preview)",
      },
      {
        id: "gemini-3-flash-preview",
        name: "Gemini 3 Flash Preview",
        description: "Balanced speed and scale (Preview)",
      },
      // Gemini 2.5 Series (Stable + Preview)
      {
        id: "gemini-2.5-pro",
        name: "Gemini 2.5 Pro",
        description: "Most powerful stable model",
      },
      {
        id: "gemini-2.5-flash",
        name: "Gemini 2.5 Flash",
        description: "Best price-performance, low latency (Stable)",
      },
      {
        id: "gemini-2.5-flash-preview-09-2025",
        name: "Gemini 2.5 Flash Preview",
        description: "Preview version (Sept 2025)",
      },
      {
        id: "gemini-2.5-flash-lite",
        name: "Gemini 2.5 Flash Lite",
        description: "Fastest, cost-efficient (Stable)",
      },
      {
        id: "gemini-2.5-flash-lite-preview-09-2025",
        name: "Gemini 2.5 Flash Lite Preview",
        description: "Lite preview version (Sept 2025)",
      },
      {
        id: "gemini-2.5-flash-image",
        name: "Gemini 2.5 Flash Image",
        description: "Image generation support",
      },
      {
        id: "gemini-2.5-flash-native-audio-preview-12-2025",
        name: "Gemini 2.5 Flash Live Audio",
        description: "Audio/video input, audio generation (Preview)",
      },
      {
        id: "gemini-2.5-flash-preview-tts",
        name: "Gemini 2.5 Flash TTS",
        description: "Text-to-speech output (Preview)",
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
    defaultModel: "arcee-ai/trinity-large-preview:free",
    allowCustomModel: false,
    models: [
      {
        id: "arcee-ai/trinity-large-preview:free",
        name: "Trinity Large Preview (Free)",
        description: "Balanced general model",
      },
      {
        id: "tngtech/deepseek-r1t2-chimera:free",
        name: "DeepSeek R1T2 Chimera (Free)",
        description: "Strong reasoning, high context",
      },
      {
        id: "z-ai/glm-4.5-air:free",
        name: "GLM 4.5 Air (Free)",
        description: "Fast, efficient",
      },
      {
        id: "tngtech/deepseek-r1t-chimera:free",
        name: "DeepSeek R1T Chimera (Free)",
        description: "Reasoning focused",
      },
      {
        id: "stepfun/step-3.5-flash:free",
        name: "Step 3.5 Flash (Free)",
        description: "Fast, large context",
      },
      {
        id: "nvidia/nemotron-3-nano-30b-a3b:free",
        name: "Nemotron 3 Nano 30B (Free)",
        description: "Compact, large context",
      },
      {
        id: "deepseek/deepseek-r1-0528:free",
        name: "DeepSeek R1 0528 (Free)",
        description: "Reasoning model",
      },
      {
        id: "tngtech/tng-r1t-chimera:free",
        name: "TNG R1T Chimera (Free)",
        description: "Reasoning focused",
      },
      {
        id: "openai/gpt-oss-120b:free",
        name: "GPT OSS 120B (Free)",
        description: "Large open model",
      },
    ],
  },
  groq: {
    id: "groq",
    name: "Groq",
    icon: "Q",
    defaultModel: "llama-3.3-70b-versatile",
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
      return groq(modelId, {
        apiKey: process.env.GROQ_API_KEY,
      })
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
