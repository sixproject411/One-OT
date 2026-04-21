import { Timestamp } from "firebase/firestore"

import type { ProjectFirestore } from "@/lib/types/project"

export const SHIFT_REPORT_BUILDER_PROJECT_ID = "shift-report-builder"

export const SHIFT_REPORT_BUILDER_PROJECT_META = {
  id: SHIFT_REPORT_BUILDER_PROJECT_ID,
  name: "Shift Report Builder",
  description: "Build manpower and shift handover reports with a live WhatsApp-ready preview.",
  iconName: "ClipboardList",
  category: "reporting" as const,
  accentColor: "indigo" as const,
  status: "active" as const,
  statusReason: "",
  order: 990,
}

function createShiftReportBuilderProject(): ProjectFirestore {
  const now = Timestamp.now()

  return {
    ...SHIFT_REPORT_BUILDER_PROJECT_META,
    allowedUserIds: [],
    createdAt: now,
    createdBy: "system",
    updatedAt: now,
    updatedBy: "system",
  }
}

export function withShiftReportBuilderProject(projects: ProjectFirestore[]): ProjectFirestore[] {
  if (projects.some((project) => project.id === SHIFT_REPORT_BUILDER_PROJECT_ID)) {
    return projects
  }

  return [...projects, createShiftReportBuilderProject()].sort((first, second) => first.order - second.order)
}
