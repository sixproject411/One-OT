import { NextRequest, NextResponse } from "next/server"
import { getAuth } from "firebase-admin/auth"
import type { QueryDocumentSnapshot } from "firebase-admin/firestore"

import { getAdminApp, getAdminDb } from "@/lib/firebase/admin-app"
import {
  clearSheetData,
  getGoogleSyncConfig,
  sheetForRecordType,
  syncReports,
  type SyncReport,
} from "@/lib/google/laporan-teknik-sync"

export const maxDuration = 60

function toSyncReport(document: QueryDocumentSnapshot): SyncReport {
  return { ...(document.data() as Omit<SyncReport, "id">), id: document.id }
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
    const snapshot = await db
      .collection("projects")
      .doc("input-laporan-teknik")
      .collection("reports")
      .limit(1000)
      .get()

    const selectedDocs = mode === "rebuild"
      ? snapshot.docs
      : snapshot.docs.filter((document) => document.data().syncStatus !== "synced")
    const reports = selectedDocs.map(toSyncReport)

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
    console.error("Laporan teknik Google sync failed:", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Sinkronisasi Google gagal." },
      { status: 500 }
    )
  }
}
