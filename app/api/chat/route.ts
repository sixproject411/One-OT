import { streamText } from "ai"

import { getAIModel, DEFAULT_AI_PROVIDER } from "@/lib/ai/providers"
import { SYSTEM_PROMPT } from "@/lib/ai/system-prompt"
import type { AIProvider } from "@/lib/ai/types"

export async function POST(req: Request) {
  try {
    const { messages, provider = DEFAULT_AI_PROVIDER } = await req.json()

    const validProvider = ["openai", "gemini", "claude"].includes(provider)
      ? (provider as AIProvider)
      : DEFAULT_AI_PROVIDER

    const model = getAIModel(validProvider)

    const result = streamText({
      model,
      system: SYSTEM_PROMPT,
      messages,
    })

    return result.toTextStreamResponse()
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
