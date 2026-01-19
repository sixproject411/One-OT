import type { Timestamp } from "firebase/firestore"

// Company position options
export const POSITIONS = [
  "POM",
  "SM TEKNIK",
  "SM PRODUKSI",
  "SM QC",
  "SPV TEKNIK",
  "SPV PRODUKSI",
  "KEPALA SHIFT TEKNIK",
  "KEPALA SHIFT PRODUKSI",
  "SPV QC",
] as const

// Type inference from constant
export type Position = (typeof POSITIONS)[number]

// User profile interface (Firestore document structure)
export interface UserProfile {
  uid: string
  email: string
  fullName: string
  idNumber: string
  phoneNumber: string
  position: Position
  createdAt: Timestamp
  updatedAt: Timestamp
}

// Profile data for registration (before Firestore timestamps)
export interface ProfileData {
  email: string
  fullName: string
  idNumber: string
  phoneNumber: string
  position: Position
}
