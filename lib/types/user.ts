import type { Timestamp } from "firebase/firestore"

export const ROLES = ["user", "admin"] as const
export type Role = (typeof ROLES)[number]

// Re-export from lib/ai/types.ts for convenience
export type { AIProvider, AIPreference } from "@/lib/ai/types"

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

// AI Preference interface for user settings
export interface AIPreferenceData {
  provider: "openai" | "google" | "anthropic" | "openrouter"
  model: string
}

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
  aiPreference?: AIPreferenceData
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
