export const AI_PROVIDERS = ["openai", "gemini", "claude"] as const
export type AIProvider = (typeof AI_PROVIDERS)[number]

export interface AIProviderConfig {
  id: AIProvider
  name: string
  model: string
  description: string
}

export interface ChatMessage {
  id: string
  role: "user" | "assistant"
  content: string
  createdAt?: Date
}
