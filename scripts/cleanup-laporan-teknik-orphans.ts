/**
 * Memindai dan (opsional) menghapus file orphan di Supabase Storage milik
 * Input Laporan Teknik yang tidak lagi direferensikan oleh dokumen Firestore.
 *
 * File yang lebih baru dari 24 jam sengaja dilewati agar tidak mengganggu
 * proses unggah yang masih berjalan.
 *
 *   pnpm tsx scripts/cleanup-laporan-teknik-orphans.ts          # dry-run
 *   pnpm tsx scripts/cleanup-laporan-teknik-orphans.ts --apply  # hapus orphan
 */

import { readFileSync } from "node:fs"
import path from "node:path"
import { createClient } from "@supabase/supabase-js"
import { cert, getApps, initializeApp } from "firebase-admin/app"
import { getFirestore, initializeFirestore, type QueryDocumentSnapshot } from "firebase-admin/firestore"

function loadEnvFile(fileName: string): void {
  try {
    const raw = readFileSync(path.join(process.cwd(), fileName), "utf8")
    raw.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith("#")) return
      const separator = trimmed.indexOf("=")
      if (separator <= 0) return
      const key = trimmed.slice(0, separator).trim()
      const value = trimmed.slice(separator + 1).trim().replace(/^['"]|['"]$/g, "")
      if (!process.env[key]) process.env[key] = value
    })
  } catch {
    // env file opsional
  }
}

loadEnvFile(".env")
loadEnvFile(".env.local")

const apply = process.argv.includes("--apply")
const MIN_ORPHAN_AGE_MS = 24 * 60 * 60 * 1000
const STORAGE_BUCKET = process.env.NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET || "daily-reports"
const REPORTS_PREFIX = "projects/input-laporan-teknik/reports"

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(2)} KB`
  return `${(bytes / 1024 ** 2).toFixed(2)} MB`
}

async function main() {
  const firebaseRaw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY || process.env.GOOGLE_SERVICE_ACCOUNT_JSON
  if (!firebaseRaw) {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_KEY / GOOGLE_SERVICE_ACCOUNT_JSON belum dikonfigurasi.")
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
  if (!supabaseUrl || !supabaseKey) {
    throw new Error("Konfigurasi Supabase belum lengkap.")
  }

  const app = getApps().length > 0 ? getApps()[0]! : initializeApp({ credential: cert(JSON.parse(firebaseRaw)) })
  let db
  try {
    db = initializeFirestore(app, { preferRest: true })
  } catch {
    db = getFirestore(app)
  }

  const reports = db.collection("projects").doc("input-laporan-teknik").collection("reports")
  const referencedPaths = new Set<string>()
  let scannedReports = 0
  let cursor: QueryDocumentSnapshot | null = null

  while (true) {
    let pageQuery = reports.orderBy("__name__").limit(400)
    if (cursor) pageQuery = pageQuery.startAfter(cursor)
    const snapshot = await pageQuery.get()
    if (snapshot.empty) break

    for (const document of snapshot.docs) {
      const items = document.data().attachments
      if (!Array.isArray(items)) continue
      for (const item of items) {
        if (typeof item?.path === "string" && item.path.trim()) referencedPaths.add(item.path.trim())
        if (typeof item?.thumbnailPath === "string" && item.thumbnailPath.trim()) {
          referencedPaths.add(item.thumbnailPath.trim())
        }
      }
    }

    scannedReports += snapshot.size
    cursor = snapshot.docs[snapshot.docs.length - 1] ?? null
    if (snapshot.size < 400) break
  }

  const supabase = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false } })
  const queue: string[] = [REPORTS_PREFIX]
  const orphans: Array<{ path: string; size: number; createdAt: string | null }> = []
  let totalStorageFiles = 0
  let skippedRecent = 0
  const cutoffMs = Date.now() - MIN_ORPHAN_AGE_MS

  async function processPrefix(prefix: string) {
    let offset = 0
    const limit = 1000
    while (true) {
      const { data, error } = await supabase.storage.from(STORAGE_BUCKET).list(prefix, {
        limit,
        offset,
        sortBy: { column: "name", order: "asc" },
      })
      if (error) throw new Error(`Gagal membaca ${prefix}: ${error.message}`)
      if (!data || data.length === 0) break

      for (const entry of data) {
        const fullPath = `${prefix}/${entry.name}`
        if (entry.id === null) {
          queue.push(fullPath)
          continue
        }
        totalStorageFiles += 1
        if (referencedPaths.has(fullPath)) continue

        const created = entry.created_at || entry.updated_at || null
        const createdMs = created ? Date.parse(created) : Number.NaN
        if (Number.isFinite(createdMs) && createdMs > cutoffMs) {
          skippedRecent += 1
          continue
        }

        const size = Number((entry.metadata as { size?: number } | null)?.size ?? 0)
        orphans.push({ path: fullPath, size, createdAt: created })
      }
      if (data.length < limit) break
      offset += limit
    }
  }

  while (queue.length > 0) {
    const batch = queue.splice(0, 8)
    await Promise.all(batch.map((prefix) => processPrefix(prefix)))
  }

  const orphanBytes = orphans.reduce((sum, item) => sum + item.size, 0)
  let deletedCount = 0

  if (apply && orphans.length > 0) {
    for (let offset = 0; offset < orphans.length; offset += 100) {
      const chunk = orphans.slice(offset, offset + 100).map((item) => item.path)
      const { data, error } = await supabase.storage.from(STORAGE_BUCKET).remove(chunk)
      if (error) throw new Error(`Gagal menghapus orphan: ${error.message}`)
      deletedCount += data?.length ?? 0
    }
  }

  console.log(
    JSON.stringify(
      {
        mode: apply ? "apply" : "dry-run",
        bucket: STORAGE_BUCKET,
        keyMode: process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ? "service_role" : "anon",
        scannedReports,
        referencedPaths: referencedPaths.size,
        totalStorageFiles,
        skippedRecentOrphans: skippedRecent,
        orphanFiles: orphans.length,
        orphanSize: formatBytes(orphanBytes),
        orphanBytes,
        deletedCount,
      },
      null,
      2
    )
  )
}

main().catch((error) => {
  console.error("cleanup orphan gagal:", error)
  process.exitCode = 1
})
