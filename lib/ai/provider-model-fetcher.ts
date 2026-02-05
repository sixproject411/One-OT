import type { AIModel, AIProvider } from "./types"

const CACHE_TTL_MS = 10 * 60 * 1000

type ProviderApiModel = AIModel & {
  active?: boolean
}

const cache = new Map<AIProvider, { models: ProviderApiModel[]; expiresAt: number }>()

function formatModelName(modelId: string): string {
  const base = modelId.split("/").pop() ?? modelId
  return base
    .replace(/[-_]+/g, " ")
    .split(" ")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ")
}

function toApiModel(params: {
  id: string
  name?: string
  description?: string
  owner?: string
  contextWindow?: number
  maxCompletionTokens?: number
  active?: boolean
}): ProviderApiModel {
  return {
    id: params.id,
    name: params.name ?? formatModelName(params.id),
    description:
      params.description ?? (params.owner ? `Owner: ${params.owner}` : "Model"),
    owner: params.owner,
    contextWindow: params.contextWindow,
    maxCompletionTokens: params.maxCompletionTokens,
    active: params.active,
  }
}

async function fetchOpenAIModels(): Promise<ProviderApiModel[]> {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) return []

  const response = await fetch("https://api.openai.com/v1/models", {
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
  })

  if (!response.ok) return []

  const payload = (await response.json()) as { data?: Array<{ id: string; owned_by?: string }> }
  const items = Array.isArray(payload.data) ? payload.data : []
  return items.map((item) =>
    toApiModel({
      id: item.id,
      owner: item.owned_by,
      description: item.owned_by ? `Owner: ${item.owned_by}` : "OpenAI model",
    })
  )
}

async function fetchAnthropicModels(): Promise<ProviderApiModel[]> {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) return []

  const response = await fetch("https://api.anthropic.com/v1/models", {
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
  })

  if (!response.ok) return []

  const payload = (await response.json()) as {
    data?: Array<{ id: string; display_name?: string; type?: string }>
  }
  const items = Array.isArray(payload.data) ? payload.data : []
  return items.map((item) =>
    toApiModel({
      id: item.id,
      name: item.display_name,
      description: item.type ? `Type: ${item.type}` : "Anthropic model",
    })
  )
}

async function fetchGeminiModels(): Promise<ProviderApiModel[]> {
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY ?? process.env.GOOGLE_API_KEY
  if (!apiKey) return []

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`
  )

  if (!response.ok) return []

  const payload = (await response.json()) as {
    models?: Array<{ name: string; displayName?: string; description?: string }>
  }
  const items = Array.isArray(payload.models) ? payload.models : []
  return items.map((item) => {
    const id = item.name.replace(/^models\//, "")
    return toApiModel({
      id,
      name: item.displayName ?? formatModelName(id),
      description: item.description ?? "Gemini model",
    })
  })
}

async function fetchOpenRouterModels(): Promise<ProviderApiModel[]> {
  const apiKey = process.env.OPENROUTER_API_KEY
  if (!apiKey) return []

  const response = await fetch("https://openrouter.ai/api/v1/models", {
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
  })

  if (!response.ok) return []

  const payload = (await response.json()) as {
    data?: Array<{
      id: string
      name?: string
      description?: string
      context_length?: number
      max_output_tokens?: number
    }>
  }
  const items = Array.isArray(payload.data) ? payload.data : []
  return items.map((item) =>
    toApiModel({
      id: item.id,
      name: item.name,
      description: item.description ?? "OpenRouter model",
      contextWindow: item.context_length,
      maxCompletionTokens: item.max_output_tokens,
    })
  )
}

async function fetchGroqModels(): Promise<ProviderApiModel[]> {
  const apiKey = process.env.GROQ_API_KEY
  if (!apiKey) return []

  const response = await fetch("https://api.groq.com/openai/v1/models", {
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
  })

  if (!response.ok) return []

  const payload = (await response.json()) as {
    data?: Array<{
      id: string
      owned_by?: string
      active?: boolean
      context_window?: number
      max_completion_tokens?: number
    }>
  }
  const items = Array.isArray(payload.data) ? payload.data : []
  return items.map((item) =>
    toApiModel({
      id: item.id,
      owner: item.owned_by,
      description: item.owned_by ? `Owner: ${item.owned_by}` : "Groq model",
      contextWindow: item.context_window,
      maxCompletionTokens: item.max_completion_tokens,
      active: item.active,
    })
  )
}

export async function getProviderModelsFromApi(
  provider: AIProvider
): Promise<ProviderApiModel[]> {
  const cached = cache.get(provider)
  const now = Date.now()
  if (cached && now < cached.expiresAt) {
    return cached.models
  }

  let models: ProviderApiModel[] = []
  switch (provider) {
    case "openai":
      models = await fetchOpenAIModels()
      break
    case "google":
      models = await fetchGeminiModels()
      break
    case "anthropic":
      models = await fetchAnthropicModels()
      break
    case "openrouter":
      models = await fetchOpenRouterModels()
      break
    case "groq":
      models = await fetchGroqModels()
      break
    default:
      models = []
  }

  cache.set(provider, { models, expiresAt: now + CACHE_TTL_MS })
  return models
}
