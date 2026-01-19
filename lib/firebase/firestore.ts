import { doc, setDoc, serverTimestamp } from "firebase/firestore"
import { db } from "./config"
import type { ProfileData } from "@/lib/types/user"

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
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })

    return { error: null }
  } catch (error) {
    console.error("Firestore error:", error)
    return {
      error: "Failed to save user profile. Please contact support.",
    }
  }
}
