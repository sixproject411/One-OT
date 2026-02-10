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
 * Get context window limit for provider/model combination
 * @param provider - AI provider name
 * @param model - Model ID (optional)
 * @returns Context limit in tokens
 */
export function getContextLimit(
  provider: AIProvider,
  _model?: string,
  modelContextWindow?: number
): number {
  if (typeof modelContextWindow === "number" && modelContextWindow > 0) {
    return modelContextWindow
  }
  // Fall back to provider default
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
