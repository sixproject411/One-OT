import { notFound } from "next/navigation"

import { TrayWatcherNodeDetail } from "@/features/tray-watcher"
import { getProjectById } from "@/lib/firebase/projects"

interface NodeDetailPageProps {
  params: Promise<{ id: string; gatewayId: string; nodeId: string }>
}

export default async function NodeDetailPage({
  params,
}: NodeDetailPageProps) {
  const { id, gatewayId, nodeId } = await params
  const { data: project, error } = await getProjectById(id)

  if (error) {
    throw error
  }

  if (!project || project.id !== "tray-watcher") {
    notFound()
  }

  return (
    <TrayWatcherNodeDetail
      projectName={project.name}
      projectDescription={project.description}
      iconName={project.iconName}
      accentColor={project.accentColor}
      projectId={id}
      gatewayId={gatewayId}
      nodeId={nodeId}
    />
  )
}
