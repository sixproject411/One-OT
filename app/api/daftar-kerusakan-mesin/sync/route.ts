import { NextRequest, NextResponse } from "next/server"
import { getAuth } from "firebase-admin/auth"
import type { QueryDocumentSnapshot } from "firebase-admin/firestore"

import { DKM_PROJECT_ID } from "@/features/daftar-kerusakan-mesin/model/constants"
import { getAdminApp, getAdminDb } from "@/lib/firebase/admin-app"
import {
  DkmSyncInProgressError,
  syncDkmReports,
  type DkmSyncReport,
} from "@/lib/google/dkm-sync"
import { getGoogleSyncConfig } from "@/lib/google/laporan-teknik-sync"

export const maxDuration = 60
const BATCH_SIZE = 25

function toSyncReport(docSnap: QueryDocumentSnapshot): DkmSyncReport {
  return { ...(docSnap.data() as Omit<DkmSyncReport, "id">), id: docSnap.id }
}

export async function POST(request: NextRequest) {
  try {
    const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "")
    if (!token) {
      return NextResponse.json({ error: "Sesi login diperlukan." }, { status: 401 })
    }

    const config = getGoogleSyncConfig()
    if (!config) {
      return NextResponse.json(
        { error: "Konfigurasi Google Sheets / Drive belum lengkap." },
        { status: 503 }
      )
    }

    let decoded
    try {
      decoded = await getAuth(getAdminApp()).verifyIdToken(token)
    } catch {
      return NextResponse.json({ error: "Token sesi tidak valid." }, { status: 401 })
    }

    const db = getAdminDb()
    const userDoc = await db.collection("users").doc(decoded.uid).get()
    if (!userDoc.exists) {
      return NextResponse.json({ error: "Profil pengguna tidak ditemukan." }, { status: 403 })
    }

    const autoMode = new URL(request.url).searchParams.get("auto") === "1"
    const reportsRef = db.collection("projects").doc(DKM_PROJECT_ID).collection("reports")

    // Prioritize not_synced first so failed reports can never starve fresh reports
    const pendingSnap = await reportsRef
      .where("syncStatus", "==", "not_synced")
      .limit(BATCH_SIZE)
      .get()

    const reports: DkmSyncReport[] = pendingSnap.docs.map(toSyncReport)

    if (!autoMode && reports.length < BATCH_SIZE) {
      const failedSnap = await reportsRef
        .where("syncStatus", "==", "failed")
        .limit(BATCH_SIZE - reports.length)
        .get()
      reports.push(...failedSnap.docs.map(toSyncReport))
    }

    if (reports.length === 0) {
      return NextResponse.json({
        ok: true,
        skipped: true,
        syncedCount: 0,
        failedCount: 0,
      })
    }

    const summary = await syncDkmReports(db, reports, config)
    return NextResponse.json({
      ok: true,
      syncedCount: summary.synced,
      failedCount: summary.failed,
      errors: summary.errors,
    })
  } catch (error) {
    if (error instanceof DkmSyncInProgressError) {
      return NextResponse.json({ ok: true, skipped: true, error: error.message }, { status: 200 })
    }
    const message = error instanceof Error ? error.message : "Sinkronisasi DKM gagal."
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
