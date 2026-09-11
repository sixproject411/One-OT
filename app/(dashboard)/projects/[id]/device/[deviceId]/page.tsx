import { notFound } from "next/navigation"

import { ProjectAccessRoute } from "@/components/auth/project-access-route"
import { PowerDeviceDetail } from "@/features/power-monitoring"
import { getProjectById } from "@/lib/firebase/projects"

type PowerDeviceDetailPageProps = {
  params: Promise<{ id: string; deviceId: string }>
}

export default async function PowerDeviceDetailPage({ params }: PowerDeviceDetailPageProps) {
  const { id, deviceId } = await params
  const { data: project, error } = await getProjectById(id)

  if (error) throw error
  if (!project || project.id !== "power-monitoring") notFound()

  return <ProjectAccessRoute adminOnly={project.status === "archived"} allowedUserIds={project.allowedUserIds} projectName={project.name}><PowerDeviceDetail projectId={id} deviceId={deviceId} projectName={project.name} projectDescription={project.description} accentColor={project.accentColor} /></ProjectAccessRoute>
}
