import { NextRequest, NextResponse } from "next/server"
import type { QueryDocumentSnapshot } from "firebase-admin/firestore"

import { DKM_PROJECT_ID } from "@/features/daftar-kerusakan-mesin/model/constants"
import { getAdminDb } from "@/lib/firebase/admin-app"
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

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim()
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET belum dikonfigurasi." }, { status: 503 })
  }
  const authHeader = request.headers.get("authorization")
  if (authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const config = getGoogleSyncConfig()
  if (!config) {
    return NextResponse.json(
      { error: "Konfigurasi Google Sheets / Drive belum lengkap." },
      { status: 503 }
    )
  }

  try {
    const db = getAdminDb()
    const reportsRef = db.collection("projects").doc(DKM_PROJECT_ID).collection("reports")

    const pendingSnap = await reportsRef
      .where("syncStatus", "==", "not_synced")
      .limit(BATCH_SIZE)
      .get()
    const reports: DkmSyncReport[] = pendingSnap.docs.map(toSyncReport)

    if (reports.length < BATCH_SIZE) {
      const failedSnap = await reportsRef
        .where("syncStatus", "==", "failed")
        .limit(BATCH_SIZE - reports.length)
        .get()
      reports.push(...failedSnap.docs.map(toSyncReport))
    }

    if (reports.length === 0) {
      return NextResponse.json({ ok: true, processed: 0, synced: 0, failed: 0 })
    }

    const summary = await syncDkmReports(db, reports, config)
    return NextResponse.json({ ok: true, ...summary })
  } catch (error) {
    if (error instanceof DkmSyncInProgressError) {
      return NextResponse.json({ ok: true, skipped: true, message: error.message })
    }
    const message = error instanceof Error ? error.message : "Cron sinkronisasi DKM gagal."
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
