import { cert, getApps, initializeApp, type App } from "firebase-admin/app"
import { getFirestore, type Firestore } from "firebase-admin/firestore"

/**
 * Inisialisasi Firebase Admin untuk route server.
 * `FIREBASE_SERVICE_ACCOUNT_KEY` adalah sumber utama; `GOOGLE_SERVICE_ACCOUNT_JSON`
 * tetap didukung sebagai fallback karena keduanya kini berasal dari project `one-ot`.
 */
export function getAdminApp(): App {
  const existing = getApps()
  if (existing.length > 0) return existing[0]!

  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY || process.env.GOOGLE_SERVICE_ACCOUNT_JSON
  if (raw) {
    return initializeApp({ credential: cert(JSON.parse(raw)) })
  }
  return initializeApp()
}

export function getAdminDb(): Firestore {
  return getFirestore(getAdminApp())
}
