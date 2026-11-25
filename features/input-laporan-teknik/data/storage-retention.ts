import { FieldValue, type Firestore, type QueryDocumentSnapshot } from "firebase-admin/firestore"

import { requireSupabaseAdmin } from "@/lib/supabase/server"

const LAPORAN_PROJECT_ID = "input-laporan-teknik"
const STORAGE_BUCKET = process.env.NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET || "daily-reports"

const SCAN_BATCH_SIZE = 400
const MAX_SCAN_DOCS = 2000
const UPDATE_CHUNK_SIZE = 20

interface RetentionAttachment {
  path?: string
  thumbnailPath?: string
  name?: string
  size?: number
  storageState?: string
  driveFileId?: string
  driveWebViewLink?: string
}

interface HotEntry {
  reportId: string
  index: number
  attachment: RetentionAttachment
  size: number
}

export interface RetentionConfig {
  budgetBytes: number
  highWaterBytes: number
  lowWaterBytes: number
  maxDeletesPerRun: number
}

export interface RetentionSummary {
  ok: boolean
  skipped?: boolean
  scannedReports: number
  totalHotBytesBefore: number
  totalHotBytesAfter: number
  thresholdBytes: number
  archivedCount: number
  skippedCount: number
  skippedReason?: string
  updatedAt: string
}

function positiveEnv(name: string, fallback: number): number {
  const raw = process.env[name]
  if (!raw) return fallback
  const parsed = Number(raw)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

export function getRetentionConfig(): RetentionConfig {
  const budgetBytes = positiveEnv("LAPORAN_STORAGE_BUDGET_BYTES", 800_000_000)
  return {
    budgetBytes,
    highWaterBytes: Math.round(budgetBytes * 0.85),
    lowWaterBytes: Math.round(budgetBytes * 0.7),
    maxDeletesPerRun: positiveEnv("LAPORAN_RETENTION_MAX_DELETES", 250),
  }
}

function reportsCollection(db: Firestore) {
  return db.collection("projects").doc(LAPORAN_PROJECT_ID).collection("reports")
}

function statusDoc(db: Firestore) {
  return db
    .collection("projects")
    .doc(LAPORAN_PROJECT_ID)
    .collection("meta")
    .doc("storage-usage")
}

async function writeStatus(db: Firestore, summary: RetentionSummary, config: RetentionConfig) {
  await statusDoc(db).set(
    {
      totalBytes: summary.totalHotBytesAfter,
      budgetBytes: config.budgetBytes,
      highWaterBytes: config.highWaterBytes,
      lowWaterBytes: config.lowWaterBytes,
      archivedCount: summary.archivedCount,
      skippedCount: summary.skippedCount,
      scannedReports: summary.scannedReports,
      lastRunAt: summary.updatedAt,
      ok: summary.ok,
    },
    { merge: true }
  )
}

/**
 * Retensi berbasis kapasitas: hapus foto lama hanya bila pemakaian hot sudah
 * melewati high water, dan berhenti saat turun ke low water. File Supabase
 * dihapus hanya setelah salinan Drive terkonfirmasi (driveFileId + link).
 */
export async function runLaporanTeknikRetention(db: Firestore): Promise<RetentionSummary> {
  const config = getRetentionConfig()
  const updatedAt = new Date().toISOString()
  const base: RetentionSummary = {
    ok: true,
    scannedReports: 0,
    totalHotBytesBefore: 0,
    totalHotBytesAfter: 0,
    thresholdBytes: config.highWaterBytes,
    archivedCount: 0,
    skippedCount: 0,
    updatedAt,
  }

  try {
    // Cron dipanggil Apps Script tiap 10 menit. Batasi retensi maksimal tiap
    // 6 jam supaya pemindaian Firestore tidak memberatkan kuota baca harian.
    const minIntervalMs = positiveEnv("LAPORAN_RETENTION_MIN_INTERVAL_MS", 6 * 60 * 60 * 1000)
    const previous = await statusDoc(db).get()
    const previousRunAt = previous.data()?.lastRunAt
    if (typeof previousRunAt === "string") {
      const elapsed = Date.now() - Date.parse(previousRunAt)
      if (Number.isFinite(elapsed) && elapsed >= 0 && elapsed < minIntervalMs) {
        return {
          ...base,
          skipped: true,
          skippedReason: `Retensi terakhir ${Math.round(elapsed / 1000)} detik lalu; interval minimum ${Math.round(minIntervalMs / 1000)} detik.`,
        }
      }
    }

    const hotEntries: HotEntry[] = []
    let lastDoc: QueryDocumentSnapshot | null = null
    let totalHotBytes = 0

    while (base.scannedReports < MAX_SCAN_DOCS) {
      let pageQuery = reportsCollection(db).orderBy("createdAt", "asc").limit(SCAN_BATCH_SIZE)
      if (lastDoc) pageQuery = pageQuery.startAfter(lastDoc)
      const snapshot = await pageQuery.get()
      if (snapshot.empty) break

      for (const document of snapshot.docs) {
        const attachments = document.data().attachments
        if (Array.isArray(attachments)) {
          attachments.forEach((raw, index) => {
            const attachment = raw as RetentionAttachment
            if (!attachment || attachment.storageState === "archived" || !attachment.path) return
            const size = Number.isFinite(attachment.size) ? Number(attachment.size) : 0
            totalHotBytes += size
            hotEntries.push({ reportId: document.id, index, attachment, size })
          })
        }
      }

      base.scannedReports += snapshot.size
      lastDoc = snapshot.docs[snapshot.docs.length - 1] ?? null
      if (totalHotBytes >= config.highWaterBytes) break
      if (snapshot.size < SCAN_BATCH_SIZE) break
    }

    base.totalHotBytesBefore = totalHotBytes
    base.totalHotBytesAfter = totalHotBytes

    if (totalHotBytes <= config.highWaterBytes) {
      await writeStatus(db, base, config)
      return base
    }

    const eligible = hotEntries.filter(
      (entry) => Boolean(entry.attachment.driveFileId && entry.attachment.driveWebViewLink)
    )
    base.skippedCount = hotEntries.length - eligible.length
    if (base.skippedCount > 0) {
      base.skippedReason = "Foto belum punya salinan Drive yang terkonfirmasi; tidak dihapus."
    }

    const candidates = eligible.slice(0, config.maxDeletesPerRun)
    if (candidates.length === 0) {
      base.ok = false
      await writeStatus(db, base, config)
      return base
    }

    const paths = candidates.flatMap((entry) =>
      [entry.attachment.path, entry.attachment.thumbnailPath].filter((path): path is string => Boolean(path))
    )
    const { error } = await requireSupabaseAdmin().storage.from(STORAGE_BUCKET).remove(paths)
    if (error) throw new Error(`Gagal menghapus file Supabase: ${error.message}`)

    const grouped = new Map<string, HotEntry[]>()
    for (const entry of candidates) {
      const bucket = grouped.get(entry.reportId) ?? []
      bucket.push(entry)
      grouped.set(entry.reportId, bucket)
    }

    const groups = [...grouped.entries()]
    for (let offset = 0; offset < groups.length; offset += UPDATE_CHUNK_SIZE) {
      await Promise.all(
        groups.slice(offset, offset + UPDATE_CHUNK_SIZE).map(([reportId, entries]) =>
          db.runTransaction(async (transaction) => {
            const reportRef = reportsCollection(db).doc(reportId)
            const snapshot = await transaction.get(reportRef)
            if (!snapshot.exists) return
            const data = snapshot.data()
            if (!data) return

            const attachments = data.attachments
            if (!Array.isArray(attachments)) return
            const next = [...attachments] as Record<string, unknown>[]
            let changed = false

            for (const entry of entries) {
              const current = next[entry.index]
              if (!current || current.path !== entry.attachment.path) continue
              if (current.storageState === "archived") continue
              next[entry.index] = {
                ...current,
                storageState: "archived",
                archivedAt: FieldValue.serverTimestamp(),
              }
              changed = true
            }
            if (changed) transaction.update(reportRef, { attachments: next })
          })
        )
      )
    }

    base.archivedCount = candidates.length
    base.totalHotBytesAfter = Math.max(0, totalHotBytes - candidates.reduce((sum, item) => sum + item.size, 0))
    await writeStatus(db, base, config)
    return base
  } catch (error) {
    console.error("retensi foto laporan teknik gagal:", error)
    base.ok = false
    base.skippedReason = error instanceof Error ? error.message : String(error)
    try {
      await writeStatus(db, base, config)
    } catch (statusError) {
      console.error("gagal menulis status retensi:", statusError)
    }
    return base
  }
}
