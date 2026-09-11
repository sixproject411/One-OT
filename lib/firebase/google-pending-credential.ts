import type { AuthCredential } from "firebase/auth"

let pendingGoogleCredential: AuthCredential | null = null

export function setPendingGoogleCredential(credential: AuthCredential): void {
  pendingGoogleCredential = credential
}

export function getPendingGoogleCredential(): AuthCredential | null {
  return pendingGoogleCredential
}

export function clearPendingGoogleCredential(): void {
  pendingGoogleCredential = null
}
