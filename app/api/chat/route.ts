import { streamText, convertToModelMessages, type UIMessage } from "ai"

import { getAIModel, DEFAULT_AI_PREFERENCE } from "@/lib/ai/providers"
import { SYSTEM_PROMPT } from "@/lib/ai/system-prompt"
import type { AIProvider } from "@/lib/ai/types"

export const maxDuration = 60

export async function POST(req: Request) {
  try {
    const { messages, provider, model }: { messages: UIMessage[]; provider: string; model: string } = await req.json()

    const validProvider = ["openai", "google", "anthropic", "openrouter"].includes(
      provider
    )
      ? (provider as AIProvider)
      : DEFAULT_AI_PREFERENCE.provider

    const validModel = model || DEFAULT_AI_PREFERENCE.model

    const aiModel = getAIModel(validProvider, validModel)

    const result = streamText({
      model: aiModel,
      system: SYSTEM_PROMPT,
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
