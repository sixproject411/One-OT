import type { AIProvider } from "./types"

/**
 * Context window limits by provider (updated Jan 2025)
 * Sources: Official provider documentation + Exa research
 */
export const AI_PROVIDER_LIMITS: Record<AIProvider, number> = {
  openai: 128_000, // GPT-4o, GPT-4o Mini default
  google: 1_000_000, // Gemini 2.0 Flash default
  anthropic: 200_000, // Claude standard tier
  openrouter: 256_000, // Conservative default (varies by model)
  groq: 131_072, // Groq default (varies by model)
} as const

/**
 * Model-specific context limit overrides
 * For models with exceptional context windows
 */
export const MODEL_LIMIT_OVERRIDES: Record<string, number> = {
  // OpenAI - GPT-4.1 series has 1M context
  "gpt-4.1": 1_000_000,
  "gpt-4.1-mini": 1_000_000,
  "gpt-4o": 128_000,
  "gpt-4o-mini": 128_000,
  "gpt-4-turbo": 128_000,

  // Google Gemini 3 Series (Preview)
  "gemini-3-pro-preview": 1_000_000,
  "gemini-3-pro-image-preview": 1_000_000,
  "gemini-3-flash-preview": 1_000_000,

  // Google Gemini 2.5 Series
  "gemini-2.5-pro": 2_000_000, // Pro has 2M context
  "gemini-2.5-flash": 1_000_000,
  "gemini-2.5-flash-preview-09-2025": 1_000_000,
  "gemini-2.5-flash-lite": 1_000_000,
  "gemini-2.5-flash-lite-preview-09-2025": 1_000_000,
  "gemini-2.5-flash-image": 1_000_000,
  "gemini-2.5-flash-native-audio-preview-12-2025": 1_000_000,
  "gemini-2.5-flash-preview-tts": 1_000_000,

  // Anthropic Claude - all models 200K standard (1M in beta)
  "claude-sonnet-4-5-20250929": 200_000,
  "claude-haiku-4-5-20251001": 200_000,
  "claude-opus-4-5-20251101": 200_000,
  "claude-sonnet-4-20250514": 200_000,

  // OpenRouter models
  "arcee-ai/trinity-large-preview:free": 131_000,
  "tngtech/deepseek-r1t2-chimera:free": 163_840,
  "z-ai/glm-4.5-air:free": 131_072,
  "tngtech/deepseek-r1t-chimera:free": 163_840,
  "stepfun/step-3.5-flash:free": 256_000,
  "nvidia/nemotron-3-nano-30b-a3b:free": 256_000,
  "deepseek/deepseek-r1-0528:free": 163_840,
  "tngtech/tng-r1t-chimera:free": 163_840,
  "openai/gpt-oss-120b:free": 131_072,
} as const

/**
 * Get context window limit for provider/model combination
 * @param provider - AI provider name
 * @param model - Model ID (optional)
 * @returns Context limit in tokens
 */
export function getContextLimit(
  provider: AIProvider,
  model?: string,
  modelContextWindow?: number
): number {
  if (typeof modelContextWindow === "number" && modelContextWindow > 0) {
    return modelContextWindow
  }
  // 1. Check model-specific override first (most accurate)
  if (model && MODEL_LIMIT_OVERRIDES[model]) {
    return MODEL_LIMIT_OVERRIDES[model]
  }

  // 2. Fall back to provider default
  return AI_PROVIDER_LIMITS[provider]
}

/**
 * Format token count for display
 * @param count - Token count
 * @returns Formatted string (e.g., "128K" or "1.2M")
 */
export function formatTokenCount(count: number): string {
  if (count >= 1_000_000) {
    const millions = count / 1_000_000
    return millions % 1 === 0 ? `${millions}M` : `${millions.toFixed(1)}M`
  }
  if (count >= 1_000) {
    return `${Math.floor(count / 1_000)}K`
  }
  return count.toString()
}

/**
 * Get usage percentage
 * @param used - Tokens used
 * @param limit - Context limit
 * @returns Percentage (0-100)
 */
export function getUsagePercent(used: number, limit: number): number {
  if (limit === 0) return 0
  return Math.min((used / limit) * 100, 100)
}

/**
 * Get color class based on usage percentage
 * @param percent - Usage percentage
 * @returns Tailwind color class
 */
export function getUsageColor(percent: number): string {
  if (percent < 50) return "text-green-600 dark:text-green-500"
  if (percent < 70) return "text-yellow-600 dark:text-yellow-500"
  if (percent < 90) return "text-orange-600 dark:text-orange-500"
  return "text-red-600 dark:text-red-500"
}

/**
 * Get progress bar color class
 * @param percent - Usage percentage
 * @returns Tailwind background color class
 */
export function getProgressColor(percent: number): string {
  if (percent < 50) return "bg-green-500"
  if (percent < 70) return "bg-yellow-500"
  if (percent < 90) return "bg-orange-500"
  return "bg-red-500"
}
