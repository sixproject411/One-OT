import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  type AuthError,
} from "firebase/auth"
import { auth } from "./config"

// Type-safe error handling
export function getAuthErrorMessage(error: unknown): string {
  if (error instanceof Error && "code" in error) {
    const authError = error as AuthError

    // User-friendly messages based on error codes
    const errorMessages: Record<string, string> = {
      "auth/invalid-email": "Invalid email address",
      "auth/user-disabled": "This account has been disabled",
      "auth/user-not-found": "Invalid email or password",
      "auth/wrong-password": "Invalid email or password",
      "auth/email-already-in-use": "Email is already registered",
      "auth/weak-password": "Password is too weak",
      "auth/too-many-requests": "Too many attempts. Try again later",
      "auth/network-request-failed": "Network error. Check your connection",
      "auth/invalid-credential": "Invalid email or password",
      "auth/operation-not-allowed": "Operation not allowed. Please contact support",
    }

    return (
      errorMessages[authError.code] || "An error occurred. Please try again"
    )
  }

  return "An unexpected error occurred"
}

// Login function
export async function loginWithEmail(email: string, password: string) {
  try {
    const userCredential = await signInWithEmailAndPassword(
      auth,
      email,
      password
    )
    return { user: userCredential.user, error: null }
  } catch (error) {
    return { user: null, error: getAuthErrorMessage(error) }
  }
}

// Register function
export async function registerWithEmail(email: string, password: string) {
  try {
    const userCredential = await createUserWithEmailAndPassword(
      auth,
      email,
      password
    )
    return { user: userCredential.user, error: null }
  } catch (error) {
    return { user: null, error: getAuthErrorMessage(error) }
  }
}

// Logout function
export async function logout() {
  try {
    await signOut(auth)
    return { error: null }
  } catch (error) {
    return { error: getAuthErrorMessage(error) }
  }
}

// Password reset function
export async function resetPassword(email: string) {
  try {
    await sendPasswordResetEmail(auth, email)
    return { error: null }
  } catch (error) {
    return { error: getAuthErrorMessage(error) }
  }
}
