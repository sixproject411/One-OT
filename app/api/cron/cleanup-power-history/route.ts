import { NextResponse } from "next/server"
import { getApps, initializeApp, cert, type App } from "firebase-admin/app"
import { getFirestore } from "firebase-admin/firestore"

import { cleanupPowerHistoryForDate, getCurrentFactoryDate } from "@/lib/power-history-cleanup"

function getAdminApp(): App {
  if (getApps().length > 0) return getApps()[0]!
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY
  if (raw) {
    return initializeApp({ credential: cert(JSON.parse(raw)) })
  }
  return initializeApp()
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (secret) {
    const provided =
      request.headers.get("x-cron-secret") ||
      request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
      new URL(request.url).searchParams.get("secret")
    if (provided !== secret) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
  }

  try {
    const app = getAdminApp()
    const db = getFirestore(app)
    const currentFactoryDate = getCurrentFactoryDate()
    const deletedCount = await cleanupPowerHistoryForDate(db, currentFactoryDate)
    return NextResponse.json({ ok: true, currentFactoryDate, deletedCount })
  } catch (error) {
    console.error("cleanup-power-history error:", error)
    return NextResponse.json({ ok: false, error: String(error) }, { status: 500 })
  }
}
