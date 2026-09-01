import { notFound } from "next/navigation"

import { ProtectedRoute } from "@/components/auth/protected-route"
import { normalizeAparId, isValidAparId } from "@/features/apar-management/lib/ids"
import { AparPublicClient } from "@/features/apar-management/ui/apar-public-client"

const projectId = "apar-management"

export default async function AparPublicPage({ params }: { params: Promise<{ aparId: string }> }) {
  const { aparId: rawAparId } = await params
  const aparId = normalizeAparId(rawAparId)
  if (!isValidAparId(aparId)) notFound()

  return <ProtectedRoute><AparPublicClient projectId={projectId} aparId={aparId} /></ProtectedRoute>
}
