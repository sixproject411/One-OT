import { notFound } from "next/navigation"

import { ProjectAccessRoute } from "@/components/auth/project-access-route"
import { MachineHistoryPage } from "@/features/input-laporan-teknik/ui/machine-history-page"
import { getProjectById } from "@/lib/firebase/projects"

export const dynamic = "force-dynamic"

export default async function RiwayatMesinPage() {
  const { data: project, error } = await getProjectById("input-laporan-teknik")
  if (error) {
    throw error
  }
  if (!project || project.id !== "input-laporan-teknik") {
    notFound()
  }

  return (
    <ProjectAccessRoute
      adminOnly={project.status === "archived"}
      allowedUserIds={project.allowedUserIds}
      projectName={project.name}
    >
      <MachineHistoryPage />
    </ProjectAccessRoute>
  )
}
