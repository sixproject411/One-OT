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

export const DEPARTMENTS = [
  "Production",
  "Engineering",
  "Quality Control",
] as const

export type Department = (typeof DEPARTMENTS)[number]

export const LEVELS = [
  "Manager",
  "Senior Manager",
  "Supervisor",
  "Kepala Shift",
  "Staff",
] as const

export type Level = (typeof LEVELS)[number]

export function generatePositionSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "")
}
