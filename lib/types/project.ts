import type { LucideIcon } from "lucide-react"

export const PROJECT_STATUSES = ["active", "maintenance", "inactive"] as const
export type ProjectStatus = (typeof PROJECT_STATUSES)[number]

export const PROJECT_CATEGORIES = [
  "monitoring",
  "automation",
  "analytics",
  "quality-control",
] as const
export type ProjectCategory = (typeof PROJECT_CATEGORIES)[number]

export interface Project {
  id: string
  name: string
  description: string
  icon: LucideIcon
  category: ProjectCategory
  status: ProjectStatus
  href: string
  accent: string
}
