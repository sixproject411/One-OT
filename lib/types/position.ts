import type { Timestamp } from "firebase/firestore"

export interface PositionFirestore {
  id: string
  name: string
  slug: string
  department: string
  level: string
  description: string
  order: number
  active: boolean
  permissions: string[]
  createdAt: Timestamp
  updatedAt: Timestamp
  createdBy: string
  updatedBy: string
}

export interface PositionFormData {
  name: string
  department: string
  level: string
  description: string
  order: number
  active: boolean
}

export interface PositionOptions {
  departments: string[]
  levels: string[]
  updatedAt?: Timestamp
  updatedBy?: string
}

export function generatePositionSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "")
}
