import type { ProfileData } from "@/lib/types/user"

interface GoogleIdentity {
  displayName: string | null
  email: string | null
}

export function getGoogleProfileData(identity: GoogleIdentity): ProfileData {
  return {
    email: identity.email ?? "",
    fullName: identity.displayName?.trim() || "Google user",
    idNumber: "",
    phoneNumber: "",
    position: "",
  }
}

export function shouldSilentlyHandleGoogleAuthError(code: string | undefined): boolean {
  return code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request"
}

export function getGoogleAuthErrorMessage(code: string | undefined): string {
  const messages: Record<string, string> = {
    "auth/account-exists-with-different-credential":
      "This email already uses a password. Sign in with your password to connect Google.",
    "auth/network-request-failed": "Network error. Check your connection and try again.",
    "auth/operation-not-allowed": "Google sign-in is not enabled yet. Please contact support.",
    "auth/popup-blocked": "Your browser blocked the Google window. Allow popups and try again.",
    "auth/unauthorized-domain": "This domain is not authorized for Google sign-in.",
  }

  return messages[code ?? ""] ?? "Google sign-in failed. Please try again."
}
