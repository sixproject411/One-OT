import { NextRequest, NextResponse } from "next/server"
import { getAuth } from "firebase-admin/auth"
import type { QueryDocumentSnapshot } from "firebase-admin/firestore"

import { AUTO_SYNC_FAILED_RETRY_MS } from "@/features/input-laporan-teknik/lib/auto-sync"
import { getAdminApp, getAdminDb } from "@/lib/firebase/admin-app"
import {
  clearSheetData,
  getGoogleSyncConfig,
  sheetForRecordType,
  SyncInProgressError,
  syncReports,
  type SyncReport,
} from "@/lib/google/laporan-teknik-sync"

export const maxDuration = 60

function toSyncReport(document: QueryDocumentSnapshot): SyncReport {
  return { ...(document.data() as Omit<SyncReport, "id">), id: document.id }
}

function toMillis(value: unknown): number {
  if (value instanceof Date) return value.getTime()
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (value && typeof value === "object" && "toMillis" in value) {
    const millis = (value as { toMillis: () => number }).toMillis()
    return Number.isFinite(millis) ? millis : 0
  }
  return 0
}

export async function POST(request: NextRequest) {
  try {
    const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "")
    if (!token) {
      return NextResponse.json({ error: "Sesi login diperlukan." }, { status: 401 })
    }

    for (const [key, message] of [
      ["GOOGLE_SERVICE_ACCOUNT_JSON", "GOOGLE_SERVICE_ACCOUNT_JSON belum dikonfigurasi."],
      ["GOOGLE_SHEET_ID", "GOOGLE_SHEET_ID belum dikonfigurasi."],
      ["GOOGLE_DRIVE_FOLDER_ID", "GOOGLE_DRIVE_FOLDER_ID belum dikonfigurasi."],
    ] as const) {
      if (!process.env[key]) return NextResponse.json({ error: message }, { status: 503 })
    }

    const config = getGoogleSyncConfig()
    if (!config) {
      return NextResponse.json({ error: "Konfigurasi Google tidak valid." }, { status: 503 })
    }

    let decodedToken
    try {
      decodedToken = await getAuth(getAdminApp()).verifyIdToken(token)
    } catch {
      return NextResponse.json({ error: "Token sesi tidak valid." }, { status: 401 })
    }
    const mode = new URL(request.url).searchParams.get("mode") === "rebuild" ? "rebuild" : "incremental"
    // Sync otomatis setelah submit memakai `auto=1` agar laporan gagal tidak
    // dicoba ulang tiap kali ada input baru; tombol manual tetap memaksa retry.
    const autoMode = new URL(request.url).searchParams.get("auto") === "1"
    const db = getAdminDb()

    const userDoc = await db.collection("users").doc(decodedToken.uid).get()
    if (!userDoc.exists) {
      return NextResponse.json(
        { error: "Profil pengguna tidak ditemukan." },
        { status: 403 }
      )
    }
    // Sync inkremental boleh dipicu user mana pun yang login. Rebuild tetap admin.
    if (mode === "rebuild" && userDoc.data()?.role !== "admin") {
      return NextResponse.json(
        { error: "Hanya admin yang dapat rebuild Sheet." },
        { status: 403 }
      )
    }

    const reportsRef = db
      .collection("projects")
      .doc("input-laporan-teknik")
      .collection("reports")

    // Hanya baca laporan yang belum sinkron supaya biaya baca tidak tumbuh
    // mengikuti jumlah seluruh laporan.
    const snapshot = mode === "rebuild"
      ? await reportsRef.limit(1000).get()
      : await reportsRef.where("syncStatus", "in", ["not_synced", "failed"]).limit(1000).get()

    const now = Date.now()
    const selectedDocs = mode === "rebuild"
      ? snapshot.docs
      : snapshot.docs.filter((document) => {
          const data = document.data()
          if (!autoMode || data.syncStatus !== "failed") return true
          return now - toMillis(data.syncedAt) >= AUTO_SYNC_FAILED_RETRY_MS
        })
    const reports = selectedDocs.map(toSyncReport)

    if (reports.length === 0) {
      return NextResponse.json({
        ok: true,
        mode,
        spreadsheetId: config.spreadsheetId,
        tabCounts: {},
        processed: 0,
        synced: 0,
        failed: 0,
        errors: [],
        skipped: "nothing-pending",
      })
    }

    if (mode === "rebuild") await clearSheetData(config)
    const summary = await syncReports(db, reports, config)

    const tabCounts = reports.reduce<Record<string, number>>((counts, report) => {
      const tab = sheetForRecordType(report.recordType)
      counts[tab] = (counts[tab] ?? 0) + 1
      return counts
    }, {})

    return NextResponse.json({
      ok: summary.failed === 0,
      mode,
      spreadsheetId: config.spreadsheetId,
      tabCounts,
      ...summary,
    })
  } catch (error) {
    if (error instanceof SyncInProgressError) {
      return NextResponse.json({ error: error.message }, { status: 409 })
    }
    console.error("Laporan teknik Google sync failed:", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Sinkronisasi Google gagal." },
      { status: 500 }
    )
  }
}
