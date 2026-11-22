import { NextResponse } from "next/server"

import { getAdminDb } from "@/lib/firebase/admin-app"
import {
  getGoogleSyncConfig,
  syncReports,
  type SyncReport,
} from "@/lib/google/laporan-teknik-sync"

const BATCH_SIZE = 25

export const maxDuration = 60

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret) {
    return NextResponse.json({ ok: false, error: "CRON_SECRET belum dikonfigurasi." }, { status: 503 })
  }

  const provided =
    request.headers.get("x-cron-secret") ||
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    new URL(request.url).searchParams.get("secret")
  if (provided !== secret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const config = getGoogleSyncConfig()
    if (!config) {
      return NextResponse.json({ ok: false, error: "Konfigurasi Google belum lengkap." }, { status: 503 })
    }

    const db = getAdminDb()
    const snapshot = await db
      .collection("projects")
      .doc("input-laporan-teknik")
      .collection("reports")
      .limit(200)
      .get()

    const reports: SyncReport[] = snapshot.docs
      .filter((document) => document.data().syncStatus !== "synced")
      .slice(0, BATCH_SIZE)
      .map((document) => ({ ...(document.data() as Omit<SyncReport, "id">), id: document.id }))

    if (reports.length === 0) {
      return NextResponse.json({ ok: true, processed: 0, synced: 0, failed: 0, errors: [] })
    }

    const summary = await syncReports(db, reports, config)
    return NextResponse.json({
      ok: summary.failed === 0,
      batchSize: BATCH_SIZE,
      ...summary,
    })
  } catch (error) {
    console.error("cron sync-laporan-teknik error:", error)
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    )
  }
}
