import type { Timestamp } from "firebase/firestore"

export const ROLES = ["user", "admin"] as const
export type Role = (typeof ROLES)[number]

export const AI_PROVIDERS = ["openai", "gemini", "claude"] as const
export type AIProvider = (typeof AI_PROVIDERS)[number]

/**
 * @deprecated POSITIONS constant has been removed.
 * Positions are now managed dynamically via Firestore collection 'positions'.
 * See lib/types/position.ts for the new type definitions.
 * Position is now stored as a string in UserProfile for backward compatibility.
 *
 * Migration: When migrating existing code that uses POSITIONS:
 * - Dropdowns: Use getActivePositions() from lib/firebase/positions.ts
 * - Validation: Use z.string() instead of z.enum(POSITIONS)
 * - Type: Position type is now just 'string'
 */
export type Position = string

// User profile interface (Firestore document structure)
export interface UserProfile {
  uid: string
  email: string
  fullName: string
  idNumber: string
  phoneNumber: string
  position: string
  role: Role
  favoriteProjectIds: string[]
  aiProvider?: AIProvider
  createdAt: Timestamp
  updatedAt: Timestamp
  lastSeenAt?: Timestamp
}

// Profile data for registration (before Firestore timestamps)
export interface ProfileData {
  email: string
  fullName: string
  idNumber: string
  phoneNumber: string
  position: string
}
