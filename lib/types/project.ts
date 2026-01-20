import type { Timestamp } from "firebase/firestore"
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

export interface ProjectFirestore {
  id: string
  status: ProjectStatus
  statusReason: string
  updatedAt: Timestamp
  updatedBy: string
  createdAt: Timestamp
}

export interface MergedProject extends Project {
  statusReason?: string
  updatedAt?: Timestamp
  updatedBy?: string
}
