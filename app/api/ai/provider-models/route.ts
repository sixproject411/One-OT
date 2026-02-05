import type { NextRequest } from "next/server"

import { getProviderModelsFromApi } from "@/lib/ai/provider-model-fetcher"
import { AI_PROVIDERS, type AIProvider } from "@/lib/ai/types"

export async function GET(request: NextRequest) {
  const providerParam = request.nextUrl.searchParams.get("provider")
  if (!providerParam || !AI_PROVIDERS.includes(providerParam as AIProvider)) {
    return new Response(
      JSON.stringify({ error: "Invalid provider" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    )
  }

  try {
    const provider = providerParam as AIProvider
    const models = await getProviderModelsFromApi(provider)

    return new Response(JSON.stringify({ provider, models }), {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=600, s-maxage=600",
      },
    })
  } catch (error) {
    console.error("Provider model fetch error:", error)
    return new Response(
      JSON.stringify({ error: "Failed to fetch provider models" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    )
  }
}
