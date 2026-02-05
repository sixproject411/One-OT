import type { AIModel } from "./types"

const GROQ_MODELS_URL = "https://api.groq.com/openai/v1/models"
const CACHE_TTL_MS = 10 * 60 * 1000

interface GroqModelResponse {
  data: GroqModel[]
}

interface GroqModel {
  id: string
  owned_by?: string
  active?: boolean
  context_window?: number
  max_completion_tokens?: number
}

let cachedModels: AIModel[] | null = null
let cacheExpiresAt = 0

function formatModelName(modelId: string): string {
  const base = modelId.split("/").pop() ?? modelId
  const words = base.replace(/[-_]+/g, " ").split(" ")
  return words
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ")
}

function toAIModel(model: GroqModel): AIModel {
  return {
    id: model.id,
    name: formatModelName(model.id),
    description: model.owned_by ? `Owner: ${model.owned_by}` : "Groq model",
    contextWindow: model.context_window,
    maxCompletionTokens: model.max_completion_tokens,
    owner: model.owned_by,
  }
}

export async function getGroqModels(): Promise<AIModel[]> {
  const now = Date.now()
  if (cachedModels && now < cacheExpiresAt) {
    return cachedModels
  }

  const apiKey = process.env.GROQ_API_KEY
  if (!apiKey) {
    return []
  }

  const response = await fetch(GROQ_MODELS_URL, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
  })

  if (!response.ok) {
    return []
  }

  const payload = (await response.json()) as GroqModelResponse
  const models = Array.isArray(payload.data) ? payload.data : []

  cachedModels = models
    .filter((model) => model.active ?? true)
    .map(toAIModel)
  cacheExpiresAt = now + CACHE_TTL_MS

  return cachedModels
}
