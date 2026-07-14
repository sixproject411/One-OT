import { notFound } from "next/navigation"

import { TrayWatcherGatewayDetail } from "@/features/tray-watcher"
import { getProjectById } from "@/lib/firebase/projects"

interface GatewayDetailPageProps {
  params: Promise<{ id: string; gatewayId: string }>
}

export default async function GatewayDetailPage({
  params,
}: GatewayDetailPageProps) {
  const { id, gatewayId } = await params
  const { data: project, error } = await getProjectById(id)

  if (error) {
    throw error
  }

  if (!project || project.id !== "tray-watcher") {
    notFound()
  }

  return (
    <TrayWatcherGatewayDetail
      projectName={project.name}
      projectDescription={project.description}
      iconName={project.iconName}
      accentColor={project.accentColor}
      projectId={id}
      gatewayId={gatewayId}
    />
  )
}
