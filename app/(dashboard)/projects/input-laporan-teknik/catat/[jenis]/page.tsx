import { notFound } from "next/navigation"

import { ProjectAccessRoute } from "@/components/auth/project-access-route"
import { CaptureEntryPage } from "@/features/input-laporan-teknik/ui/capture-entry-page"
import { TECHNICAL_RECORD_TYPES, type TechnicalRecordType } from "@/features/input-laporan-teknik/model/types"
import { getProjectById } from "@/lib/firebase/projects"

interface CapturePageProps {
  params: Promise<{ jenis: string }>
  searchParams: Promise<{ edit?: string }>
}

export default async function TechnicalCapturePage({ params, searchParams }: CapturePageProps) {
  const { jenis } = await params
  const { edit } = await searchParams
  const editReportId = typeof edit === "string" && edit.trim() ? edit : undefined
  if (!TECHNICAL_RECORD_TYPES.includes(jenis as TechnicalRecordType)) {
    notFound()
  }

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
      <CaptureEntryPage type={jenis as TechnicalRecordType} editReportId={editReportId} />
    </ProjectAccessRoute>
  )
}
