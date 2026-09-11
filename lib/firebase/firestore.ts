import { doc, setDoc, getDoc, updateDoc, serverTimestamp, arrayUnion, arrayRemove } from "firebase/firestore"
import { db } from "./config"
import { USER_PROFILE_NOT_FOUND } from "./profile-fetch-retry"
import type { ProfileData, UserProfile } from "@/lib/types/user"

/**
 * Create user profile document in Firestore
 * @param uid - Firebase Auth user ID
 * @param profileData - User profile data (email, fullName, idNumber, phoneNumber, position)
 * @returns { error: null } on success, { error: string } on failure
 */
export async function createUserProfile(
  uid: string,
  profileData: ProfileData
) {
  try {
    // Create document with custom ID (user's uid)
    await setDoc(doc(db, "users", uid), {
      uid,
      ...profileData,
      role: "user", // Default role for all new registrations
      favoriteProjectIds: [], // Initialize empty favorites array
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastSeenAt: serverTimestamp(),
    })

    return { error: null }
  } catch (error) {
    console.error("Firestore error:", error)
    return {
      error: "Failed to save user profile. Please contact support.",
    }
  }
}

/**
 * Fetch user profile from Firestore
 * @param uid - Firebase Auth user ID
 * @returns { data: UserProfile, error: null } on success, { data: null, error: string } on failure
 */
export async function getUserProfile(uid: string) {
  try {
    const docRef = doc(db, "users", uid)
    const docSnap = await getDoc(docRef)

    if (!docSnap.exists()) {
      return { data: null, error: USER_PROFILE_NOT_FOUND }
    }

    const data = docSnap.data()

    // Defensive: Auto-fix missing role for backward compatibility
    const profile: UserProfile = {
      ...data,
      role: data.role || "user", // Fallback for old users without role
      favoriteProjectIds: data.favoriteProjectIds || [], // Fallback for old users without favorites
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
      lastSeenAt: data.lastSeenAt,
    } as UserProfile

    return { data: profile, error: null }
  } catch (error) {
    console.error("Error fetching profile:", error)
    return { data: null, error: "Failed to load user profile" }
  }
}

/**
 * Toggle favorite status for a project
 * @param userId - Firebase Auth user ID
 * @param projectId - Project ID to toggle
 * @param isFavorite - true to add to favorites, false to remove
 * @returns { success: true } on success, { success: false, error: string } on failure
 */
export async function toggleFavoriteProject(
  userId: string,
  projectId: string,
  isFavorite: boolean
): Promise<{ success: boolean; error?: string }> {
  try {
    const userRef = doc(db, "users", userId)

    await updateDoc(userRef, {
      favoriteProjectIds: isFavorite ? arrayUnion(projectId) : arrayRemove(projectId),
      updatedAt: serverTimestamp(),
    })

    return { success: true }
  } catch (error) {
    console.error("Error toggling favorite:", error)
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to update favorites",
    }
  }
}
