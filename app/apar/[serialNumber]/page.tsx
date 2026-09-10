import { notFound } from "next/navigation"

import { ProtectedRoute } from "@/components/auth/protected-route"
import { serialNumberSchema } from "@/features/apar-management/model/schema"
import { AparPublicClient } from "@/features/apar-management/ui/apar-public-client"

const projectId = "apar-management"

export default async function AparPublicPage({ params }: { params: Promise<{ serialNumber: string }> }) {
  const { serialNumber: rawSerialNumber } = await params
  const serialNumber = rawSerialNumber.trim().toUpperCase()
  if (!serialNumberSchema.safeParse(serialNumber).success) notFound()

  return <ProtectedRoute><AparPublicClient projectId={projectId} serialNumber={serialNumber} /></ProtectedRoute>
}
