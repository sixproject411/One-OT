import { notFound } from "next/navigation"

import { ProtectedRoute } from "@/components/auth/protected-route"
import { getAparAsset } from "@/features/apar-management/data/assets-firestore"
import { normalizeAparId, isValidAparId } from "@/features/apar-management/lib/ids"
import { AparPublicClient } from "@/features/apar-management/ui/apar-public-client"

const projectId = "apar-management"

export default async function AparPublicPage({ params }: { params: Promise<{ aparId: string }> }) {
  const { aparId: rawAparId } = await params
  const aparId = normalizeAparId(rawAparId)
  if (!isValidAparId(aparId)) notFound()

  const { data: asset, error } = await getAparAsset(projectId, aparId)
  if (error) throw error
  if (!asset || asset.aparId !== aparId) notFound()

  return <ProtectedRoute><AparPublicClient projectId={projectId} asset={asset} /></ProtectedRoute>
}
