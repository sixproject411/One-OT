import { getAparRecapTemplate } from "@/features/apar-management/data/recap-template"

export const runtime = "nodejs"

export async function GET() {
  try {
    const template = await getAparRecapTemplate()
    return new Response(new Uint8Array(template), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Cache-Control": "private, max-age=3600",
      },
    })
  } catch (error) {
    console.error("APAR recap template error:", error)
    return Response.json({ error: "Template rekap APAR tidak tersedia" }, { status: 500 })
  }
}
