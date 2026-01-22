import { notFound } from "next/navigation"

import { DashboardPlaceholder } from "@/components/dashboard/dashboard-placeholder"
import { TrayWatcherDashboard } from "@/components/dashboard/tray-watcher-dashboard"
import { getProjectById } from "@/lib/firebase/projects"

interface ProjectDetailPageProps {
  params: Promise<{ id: string }>
}

export default async function ProjectDetailPage({
  params,
}: ProjectDetailPageProps) {
  const { id } = await params
  const project = await getProjectById(id)

  if (!project) {
    notFound()
  }

  if (project.id === "tray-watcher") {
    return (
      <TrayWatcherDashboard
        deviceId="device-1"
        projectName={project.name}
        projectDescription={project.description}
        iconName={project.iconName}
        accentColor={project.accentColor}
      />
    )
  }

  return (
    <DashboardPlaceholder
      title={project.name}
      subtitle={project.description}
      iconName={project.iconName}
      accentColor={project.accentColor}
      features={[
        "Real-time monitoring dashboard",
        "Historical data analysis",
        "Alert and notification system",
        "Performance metrics tracking",
      ]}
    />
  )
}
