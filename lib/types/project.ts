import type { Timestamp } from "firebase/firestore"
import type { LucideIcon } from "lucide-react"
import type { PROJECT_CATEGORIES, ACCENT_COLORS } from "@/lib/constants/project-config"

export const PROJECT_STATUSES = ["active", "maintenance", "inactive", "archived"] as const
export type ProjectStatus = (typeof PROJECT_STATUSES)[number]

export type ProjectCategory = (typeof PROJECT_CATEGORIES)[number]
export type AccentColor = (typeof ACCENT_COLORS)[number]

export interface ProjectFirestore {
  id: string
  name: string
  description: string
  iconName: string
  category: ProjectCategory
  accentColor: AccentColor
  status: ProjectStatus
  statusReason: string
  allowedUserIds?: string[]
  order: number
  createdAt: Timestamp
  createdBy: string
  updatedAt: Timestamp
  updatedBy: string
}

export interface ProjectFormData {
  id: string
  name: string
  description: string
  iconName: string
  category: ProjectCategory
  accentColor: AccentColor
  status: ProjectStatus
  statusReason: string
  order: number
}

export interface Project {
  id: string
  name: string
  description: string
  icon: LucideIcon
  iconName: string
  category: ProjectCategory
  accentColor: AccentColor
  status: ProjectStatus
  statusReason: string
  allowedUserIds?: string[]
  order: number
  href: string
  accent: string
  updatedAt?: Timestamp
  updatedBy?: string
}

export function generateProjectSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
}
