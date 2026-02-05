import { streamText, convertToModelMessages, type UIMessage } from "ai"

import {
  AI_PROVIDER_CONFIGS,
  DEFAULT_AI_PREFERENCE,
  getAIModel,
} from "@/lib/ai/providers"
import { getProjectContextLibrary } from "@/lib/ai/context-loader"
import { buildSystemPrompt } from "@/lib/ai/system-prompt"
import { getProviderModelsFromApi } from "@/lib/ai/provider-model-fetcher"
import { AI_PROVIDERS, type AIProvider } from "@/lib/ai/types"
import {
  getAIProviderSettings,
  isModelEnabled,
  isProviderEnabled,
} from "@/lib/firebase/ai-settings"

export const maxDuration = 60

export async function POST(req: Request) {
  try {
    const { messages, provider, model }: { messages: UIMessage[]; provider: string; model: string } = await req.json()

    const validProvider = AI_PROVIDERS.includes(provider as AIProvider)
      ? (provider as AIProvider)
      : DEFAULT_AI_PREFERENCE.provider

    const { data: settings } = await getAIProviderSettings()

    if (!isProviderEnabled(settings, validProvider)) {
      return new Response(
        JSON.stringify({
          error: "Provider disabled",
          details: "This AI provider is currently disabled by admin.",
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      )
    }

    const providerModels = await getProviderModelsFromApi(validProvider)
    const validModel = model || providerModels[0]?.id || ""

    if (!validModel) {
      return new Response(
        JSON.stringify({
          error: "No models available",
          details: "No models are available for this provider. Sync models first.",
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      )
    }

    const modelExists = providerModels.some((m) => m.id === validModel)
    if (!modelExists) {
      return new Response(
        JSON.stringify({
          error: "Invalid model",
          details: "Selected AI model is not available.",
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      )
    }

    if (!isModelEnabled(settings, validProvider, validModel)) {
      return new Response(
        JSON.stringify({
          error: "Model disabled",
          details: "This AI model is currently disabled by admin.",
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      )
    }

    const aiModel = getAIModel(validProvider, validModel)

    const projectContextLibrary = await getProjectContextLibrary()
    const systemPrompt = buildSystemPrompt(projectContextLibrary)

    const result = streamText({
      model: aiModel,
      system: systemPrompt,
      messages: await convertToModelMessages(messages),
      onFinish: ({ usage }) => {
        // Token usage available server-side (for debugging)
        console.log("Server token usage:", usage)
      },
    })

    // Send token usage to client via messageMetadata
    return result.toUIMessageStreamResponse({
      originalMessages: messages,
      messageMetadata: ({ part }) => {
        // Send usage data when streaming finishes
        if (part.type === "finish") {
          return {
            totalUsage: part.totalUsage,
          }
        }
      },
    })
  } catch (error) {
    console.error("Chat API error:", error)
    return new Response(
      JSON.stringify({
        error: "Failed to process chat request",
        details: error instanceof Error ? error.message : "Unknown error",
      }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }
    )
  }
}
