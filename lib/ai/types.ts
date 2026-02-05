export const AI_PROVIDERS = [
  "openai",
  "google",
  "anthropic",
  "openrouter",
  "groq",
] as const
export type AIProvider = (typeof AI_PROVIDERS)[number]

export interface AIModel {
  id: string
  name: string
  description: string
  contextWindow?: number
  maxCompletionTokens?: number
  owner?: string
}

export interface AIProviderConfig {
  id: AIProvider
  name: string
  icon: string
  models: AIModel[]
  defaultModel: string
  allowCustomModel?: boolean
}

export interface AIPreference {
  provider: AIProvider
  model: string
}

export interface ChatMessage {
  id: string
  role: "user" | "assistant"
  content: string
  createdAt?: Date
}
