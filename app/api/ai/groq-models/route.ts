import { getGroqModels } from "@/lib/ai/groq-models"

export async function GET() {
  const models = await getGroqModels()

  return new Response(JSON.stringify({ models }), {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "public, max-age=600, s-maxage=600",
    },
  })
}
