/**
 * Rebuild seluruh Google Sheet Input Laporan Teknik dari Firestore.
 *
 * Dipakai setelah koreksi nomor dobel: baris lama yang masih memakai nomor
 * lama akan dihapus, lalu semua laporan ditulis ulang dengan identitas baris
 * (ID laporan) yang benar.
 *
 *   pnpm tsx scripts/rebuild-laporan-teknik-sheet.ts
 *
 * Script ini MENULIS ke Google Sheet (bukan Firestore). Jalankan hanya setelah
 * data Firestore sudah benar dan backup Sheet tersedia.
 */

import { getApps, initializeApp, cert } from "firebase-admin/app"
import { getFirestore, type QueryDocumentSnapshot } from "firebase-admin/firestore"

import {
  getGoogleSyncConfig,
  syncReports,
  type SyncReport,
} from "../lib/google/laporan-teknik-sync"
import { loadEnvFile } from "./laporan-teknik-numbering"

loadEnvFile(".env")
loadEnvFile(".env.local")

async function main() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY || process.env.GOOGLE_SERVICE_ACCOUNT_JSON
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT_KEY / GOOGLE_SERVICE_ACCOUNT_JSON belum dikonfigurasi.")

  const config = getGoogleSyncConfig()
  if (!config) throw new Error("Konfigurasi Google (GOOGLE_SERVICE_ACCOUNT_JSON, GOOGLE_SHEET_ID, GOOGLE_DRIVE_FOLDER_ID) belum lengkap.")

  const app = getApps().length > 0 ? getApps()[0]! : initializeApp({ credential: cert(JSON.parse(raw)) })
  const db = getFirestore(app)
  const reportsRef = db.collection("projects").doc("input-laporan-teknik").collection("reports")

  const reports: SyncReport[] = []
  let cursor: QueryDocumentSnapshot | null = null
  while (true) {
    let pageQuery = reportsRef.orderBy("__name__").limit(400)
    if (cursor) pageQuery = pageQuery.startAfter(cursor)
    const snapshot = await pageQuery.get()
    if (snapshot.empty) break
    for (const document of snapshot.docs) {
      reports.push({ ...(document.data() as Omit<SyncReport, "id">), id: document.id })
    }
    cursor = snapshot.docs[snapshot.docs.length - 1]!
    if (reports.length > 5000) throw new Error("Terlalu banyak laporan; periksa kembali sebelum rebuild.")
  }

  console.log(`Rebuild Sheet untuk ${reports.length} laporan...`)
  const summary = await syncReports(db, reports, config, { clearFirst: true })

  console.log("")
  console.log(`Diproses: ${summary.processed}`)
  console.log(`Berhasil: ${summary.synced}`)
  console.log(`Gagal   : ${summary.failed}`)
  for (const error of summary.errors.slice(0, 20)) {
    console.log(`  ${error.id}: ${error.message}`)
  }
  if (summary.failed > 0) process.exitCode = 1
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
