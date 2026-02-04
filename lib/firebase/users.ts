import {
  collection,
  doc,
  getDocs,
  getDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  serverTimestamp,
  type Timestamp,
  type Unsubscribe,
} from "firebase/firestore"
import { db } from "./config"
import type { UserProfile } from "@/lib/types/user"
import type { AIPreference } from "@/lib/ai/types"

export async function getAllUsers(): Promise<UserProfile[]> {
  try {
    const q = query(collection(db, "users"), orderBy("createdAt", "desc"))
    const snapshot = await getDocs(q)
    return snapshot.docs.map((doc) => doc.data() as UserProfile)
  } catch (error) {
    console.error("Get all users error:", error)
    return []
  }
}

export function subscribeToUsers(
  callback: (users: UserProfile[]) => void
): Unsubscribe {
  const q = query(collection(db, "users"), orderBy("createdAt", "desc"))

  return onSnapshot(
    q,
    {
      next: (snapshot) => {
        const users = snapshot.docs.map((doc) => doc.data() as UserProfile)
        callback(users)
      },
      error: (error) => {
        console.error("Users subscription error:", error)
        callback([])
      },
    }
  )
}

export async function getUsersByPosition(
  positionName: string
): Promise<UserProfile[]> {
  try {
    const q = query(
      collection(db, "users"),
      where("position", "==", positionName)
    )
    const snapshot = await getDocs(q)
    return snapshot.docs.map((doc) => doc.data() as UserProfile)
  } catch (error) {
    console.error("Get users by position error:", error)
    return []
  }
}

/**
 * Update user profile
 * @param _adminEmail - Reserved for future RBAC audit trail implementation
 */
export async function updateUserProfile(
  uid: string,
  data: Partial<UserProfile>,
  _adminEmail: string
) {
  try {
    const docRef = doc(db, "users", uid)
    const docSnap = await getDoc(docRef)

    if (!docSnap.exists()) {
      return { error: "User not found" }
    }

    const allowedFields = [
      "fullName",
      "idNumber",
      "phoneNumber",
      "position",
      "role",
    ] as const
    const updateData: Partial<Record<typeof allowedFields[number], unknown>> = {}

    for (const field of allowedFields) {
      if (field in data) {
        updateData[field] = data[field as keyof UserProfile]
      }
    }

    if (Object.keys(updateData).length === 0) {
      return { error: "No valid fields to update" }
    }

    await updateDoc(docRef, {
      ...updateData,
      updatedAt: serverTimestamp(),
    })

    return { error: null }
  } catch (error) {
    console.error("Update user profile error:", error)
    return {
      error: "Failed to update user profile. Please try again.",
    }
  }
}

export function shouldUpdateLastSeen(
  lastSeenAt: Timestamp | null | undefined,
  throttleMs: number
) {
  if (!lastSeenAt) {
    return true
  }

  const lastSeenTime = lastSeenAt.toDate().getTime()
  return Date.now() - lastSeenTime >= throttleMs
}

export async function updateUserLastSeen(uid: string) {
  try {
    await updateDoc(doc(db, "users", uid), {
      lastSeenAt: serverTimestamp(),
    })
    return { error: null }
  } catch (error) {
    console.error("Update user last seen error:", error)
    return {
      error: "Failed to update last seen. Please try again.",
    }
  }
}

export async function deleteUser(uid: string) {
  try {
    await deleteDoc(doc(db, "users", uid))
    return { error: null }
  } catch (error) {
    console.error("Delete user error:", error)
    return {
      error: "Failed to delete user. Please try again.",
    }
  }
}

export async function getUserStats() {
  try {
    const users = await getAllUsers()

    const positionCounts: Record<string, number> = {}
    users.forEach((user) => {
      positionCounts[user.position] = (positionCounts[user.position] || 0) + 1
    })

    const roleCounts: Record<string, number> = {}
    users.forEach((user) => {
      roleCounts[user.role] = (roleCounts[user.role] || 0) + 1
    })

    return {
      total: users.length,
      byPosition: positionCounts,
      byRole: roleCounts,
    }
  } catch (error) {
    console.error("Get user stats error:", error)
    return {
      total: 0,
      byPosition: {},
      byRole: {},
    }
  }
}

export async function updateUserAIPreference(uid: string, preference: AIPreference) {
  try {
    const docRef = doc(db, "users", uid)
    const docSnap = await getDoc(docRef)

    if (!docSnap.exists()) {
      return { error: "User not found" }
    }

    await updateDoc(docRef, {
      aiPreference: preference,
      updatedAt: serverTimestamp(),
    })

    return { error: null }
  } catch (error) {
    console.error("Update user AI preference error:", error)
    return {
      error: "Failed to update AI settings. Please try again.",
    }
  }
}
