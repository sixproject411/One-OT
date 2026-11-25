import { NextResponse } from "next/server"

import { decideAutoSync } from "@/features/input-laporan-teknik/lib/auto-sync"
import { runLaporanTeknikRetention } from "@/features/input-laporan-teknik/data/storage-retention"
import { getAdminDb } from "@/lib/firebase/admin-app"
import {
  getGoogleSyncConfig,
  SyncInProgressError,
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
    // Baca hanya laporan yang belum tersinkron agar kuota baca tidak tumbuh
    // mengikuti jumlah seluruh laporan.
    const snapshot = await db
      .collection("projects")
      .doc("input-laporan-teknik")
      .collection("reports")
      .where("syncStatus", "in", ["not_synced", "failed"])
      .limit(200)
      .get()

    const reports: SyncReport[] = snapshot.docs.map((document) => ({
      ...(document.data() as Omit<SyncReport, "id">),
      id: document.id,
    }))

    const decision = decideAutoSync(reports)
    let syncResult: Record<string, unknown> = {
      processed: 0,
      synced: 0,
      failed: 0,
      errors: [],
      deferred: decision.deferred,
      reason: decision.reason,
      nextEligibleInMs: decision.nextEligibleInMs,
    }

    if (!decision.deferred && decision.candidates.length > 0) {
      const batch = decision.candidates.slice(0, BATCH_SIZE)
      const summary = await syncReports(db, batch, config)
      syncResult = { ...syncResult, ...summary, batchSize: BATCH_SIZE }
    }

    // Retensi dijalankan setelah sinkron agar salinan Drive tersedia lebih dulu.
    const retention = await runLaporanTeknikRetention(db)

    return NextResponse.json({
      ok: syncResult.failed === 0 && retention.ok,
      ...syncResult,
      retention,
    })
  } catch (error) {
    if (error instanceof SyncInProgressError) {
      return NextResponse.json({ ok: true, processed: 0, skipped: "busy" })
    }
    console.error("cron sync-laporan-teknik error:", error)
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    )
  }
}
