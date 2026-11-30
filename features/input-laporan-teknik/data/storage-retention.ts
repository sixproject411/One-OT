import {
  FieldValue,
  Timestamp,
  type Firestore,
  type Query,
  type QueryDocumentSnapshot,
} from "firebase-admin/firestore"

import {
  getSupabaseServerKeyMode,
  requireSupabaseAdmin,
  type SupabaseServerKeyMode,
} from "@/lib/supabase/server"

const LAPORAN_PROJECT_ID = "input-laporan-teknik"
const STORAGE_BUCKET = process.env.NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET || "daily-reports"

const SCAN_BATCH_SIZE = 400
const MAX_SCAN_DOCS = 5000
const REMOVE_CHUNK_SIZE = 100
const UPDATE_CHUNK_SIZE = 20
const DEFAULT_MIN_INTERVAL_MS = 12 * 60 * 60 * 1000

export interface RetentionAttachment {
  path?: string
  thumbnailPath?: string
  name?: string
  size?: number
  thumbnailSize?: number
  storageState?: string
  driveFileId?: string
  driveWebViewLink?: string
}

export interface HotEntry {
  reportId: string
  index: number
  createdAtMs: number | null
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
  hotFloorCreatedAtMs?: number | null
  supabaseKeyMode?: SupabaseServerKeyMode | null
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

export function attachmentHotBytes(attachment: RetentionAttachment): number {
  const main = Number.isFinite(attachment.size) && Number(attachment.size) > 0 ? Number(attachment.size) : 0
  const thumb = Number.isFinite(attachment.thumbnailSize) && Number(attachment.thumbnailSize) > 0
    ? Number(attachment.thumbnailSize)
    : 0
  return main + thumb
}

/**
 * Memilih lampiran hot tertua yang sudah punya salinan Drive untuk diarsipkan
 * hingga total byte hot turun ke `lowWaterBytes` (dibatasi `maxDeletesPerRun`).
 */
export function selectRetentionCandidates(
  hotEntries: HotEntry[],
  totalHotBytes: number,
  config: Pick<RetentionConfig, "highWaterBytes" | "lowWaterBytes" | "maxDeletesPerRun">
): {
  candidates: HotEntry[]
  skippedCount: number
  freedBytes: number
} {
  if (totalHotBytes <= config.highWaterBytes) {
    return { candidates: [], skippedCount: 0, freedBytes: 0 }
  }

  const eligible: HotEntry[] = []
  let skippedCount = 0
  for (const entry of hotEntries) {
    if (entry.attachment.driveFileId && entry.attachment.driveWebViewLink) {
      eligible.push(entry)
    } else {
      skippedCount += 1
    }
  }

  const candidates: HotEntry[] = []
  let remainingBytes = totalHotBytes
  let freedBytes = 0

  for (const entry of eligible) {
    if (candidates.length >= config.maxDeletesPerRun) break
    if (remainingBytes <= config.lowWaterBytes) break
    candidates.push(entry)
    freedBytes += entry.size
    remainingBytes = Math.max(0, remainingBytes - entry.size)
  }

  return { candidates, skippedCount, freedBytes }
}

/**
 * Menentukan batas bawah `createdAt` untuk pemindaian retensi berikutnya agar
 * laporan lama yang sudah diarsipkan tidak terus dipindai ulang.
 */
export function computeNextHotFloorMs(
  remainingHotEntries: Pick<HotEntry, "createdAtMs">[],
  lastScannedCreatedAtMs: number | null,
  reachedEnd: boolean
): number | null {
  let oldestRemaining: number | null = null
  for (const entry of remainingHotEntries) {
    if (typeof entry.createdAtMs === "number" && Number.isFinite(entry.createdAtMs)) {
      if (oldestRemaining === null || entry.createdAtMs < oldestRemaining) {
        oldestRemaining = entry.createdAtMs
      }
    }
  }
  if (oldestRemaining !== null) return oldestRemaining
  if (reachedEnd && typeof lastScannedCreatedAtMs === "number" && Number.isFinite(lastScannedCreatedAtMs)) {
    return lastScannedCreatedAtMs
  }
  return null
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

function toCreatedAtMs(value: unknown): number | null {
  if (value && typeof value === "object" && "toMillis" in value) {
    const ms = (value as { toMillis: () => number }).toMillis()
    return Number.isFinite(ms) ? ms : null
  }
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.getTime()
  if (typeof value === "number" && Number.isFinite(value)) return value
  return null
}

async function writeStatus(db: Firestore, summary: RetentionSummary, config: RetentionConfig) {
  const payload: Record<string, unknown> = {
    totalBytes: summary.totalHotBytesAfter,
    budgetBytes: config.budgetBytes,
    highWaterBytes: config.highWaterBytes,
    lowWaterBytes: config.lowWaterBytes,
    archivedCount: summary.archivedCount,
    skippedCount: summary.skippedCount,
    scannedReports: summary.scannedReports,
    lastRunAt: summary.updatedAt,
    ok: summary.ok,
    supabaseKeyMode: summary.supabaseKeyMode ?? null,
  }
  if (typeof summary.hotFloorCreatedAtMs === "number" && Number.isFinite(summary.hotFloorCreatedAtMs)) {
    payload.hotFloorCreatedAtMs = summary.hotFloorCreatedAtMs
  }
  await statusDoc(db).set(payload, { merge: true })
}

async function verifyPathRemovedWhenEmpty(samplePath: string): Promise<boolean> {
  const supabase = requireSupabaseAdmin()
  const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(samplePath)
  if (!data?.publicUrl) return false
  try {
    const response = await fetch(data.publicUrl, { method: "HEAD" })
    // Jika file sudah tidak ada (404/400), aman dianggap sudah terhapus.
    return response.status === 404 || response.status === 400
  } catch {
    return false
  }
}

async function removeSupabasePaths(paths: string[], keyMode: SupabaseServerKeyMode | null): Promise<void> {
  const supabase = requireSupabaseAdmin()
  for (let offset = 0; offset < paths.length; offset += REMOVE_CHUNK_SIZE) {
    const chunk = paths.slice(offset, offset + REMOVE_CHUNK_SIZE)
    const { data, error } = await supabase.storage.from(STORAGE_BUCKET).remove(chunk)
    if (error) {
      throw new Error(`Gagal menghapus file Supabase: ${error.message}`)
    }
    // Supabase RLS yang menolak delete kadang mengembalikan error=null dan data=[].
    // Pastikan file sampel benar-benar tidak ada sebelum menandai arsip di Firestore.
    if ((!data || data.length === 0) && chunk.length > 0) {
      const alreadyGone = await verifyPathRemovedWhenEmpty(chunk[0]!)
      if (!alreadyGone) {
        throw new Error(
          keyMode === "anon"
            ? "Penghapusan file Supabase ditolak oleh RLS dengan anon key. Set SUPABASE_SERVICE_ROLE_KEY di Vercel."
            : "Supabase tidak menghapus file yang diminta saat retensi."
        )
      }
    }
  }
}

/**
 * Retensi berbasis kapasitas: hapus foto lama hanya bila pemakaian hot sudah
 * melewati high water, dan berhenti saat turun ke low water. File Supabase
 * dihapus hanya setelah salinan Drive terkonfirmasi (driveFileId + link).
 */
export async function runLaporanTeknikRetention(db: Firestore): Promise<RetentionSummary> {
  const config = getRetentionConfig()
  const updatedAt = new Date().toISOString()
  const supabaseKeyMode = getSupabaseServerKeyMode()
  const base: RetentionSummary = {
    ok: true,
    scannedReports: 0,
    totalHotBytesBefore: 0,
    totalHotBytesAfter: 0,
    thresholdBytes: config.highWaterBytes,
    archivedCount: 0,
    skippedCount: 0,
    supabaseKeyMode,
    updatedAt,
  }

  try {
    // Cron dipanggil Apps Script tiap 10 menit. Batasi retensi maksimal tiap
    // 12 jam supaya pemindaian Firestore tetap ringan untuk kuota baca harian.
    const minIntervalMs = positiveEnv("LAPORAN_RETENTION_MIN_INTERVAL_MS", DEFAULT_MIN_INTERVAL_MS)
    const previous = await statusDoc(db).get()
    const previousData = previous.data()
    const previousRunAt = previousData?.lastRunAt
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

    const previousFloorMs =
      typeof previousData?.hotFloorCreatedAtMs === "number" && Number.isFinite(previousData.hotFloorCreatedAtMs)
        ? previousData.hotFloorCreatedAtMs
        : null

    const hotEntries: HotEntry[] = []
    let lastDoc: QueryDocumentSnapshot | null = null
    let lastScannedCreatedAtMs: number | null = previousFloorMs
    let totalHotBytes = 0
    let reachedEnd = false

    while (base.scannedReports < MAX_SCAN_DOCS) {
      let pageQuery: Query = reportsCollection(db).orderBy("createdAt", "asc")
      if (previousFloorMs !== null) {
        pageQuery = pageQuery.where("createdAt", ">=", Timestamp.fromMillis(previousFloorMs))
      }
      pageQuery = pageQuery.limit(SCAN_BATCH_SIZE)
      if (lastDoc) pageQuery = pageQuery.startAfter(lastDoc)

      const snapshot = await pageQuery.get()
      if (snapshot.empty) {
        reachedEnd = true
        break
      }

      for (const document of snapshot.docs) {
        const data = document.data()
        const createdAtMs = toCreatedAtMs(data.createdAt)
        if (createdAtMs !== null) lastScannedCreatedAtMs = createdAtMs

        const attachments = data.attachments
        if (Array.isArray(attachments)) {
          attachments.forEach((raw, index) => {
            const attachment = raw as RetentionAttachment
            if (!attachment || attachment.storageState === "archived" || !attachment.path) return
            const size = attachmentHotBytes(attachment)
            totalHotBytes += size
            hotEntries.push({ reportId: document.id, index, createdAtMs, attachment, size })
          })
        }
      }

      base.scannedReports += snapshot.size
      lastDoc = snapshot.docs[snapshot.docs.length - 1] ?? null
      if (snapshot.size < SCAN_BATCH_SIZE) {
        reachedEnd = true
        break
      }
    }

    base.totalHotBytesBefore = totalHotBytes
    base.totalHotBytesAfter = totalHotBytes

    if (totalHotBytes <= config.highWaterBytes) {
      base.hotFloorCreatedAtMs = computeNextHotFloorMs(hotEntries, lastScannedCreatedAtMs, reachedEnd) ?? previousFloorMs
      await writeStatus(db, base, config)
      return base
    }

    const selection = selectRetentionCandidates(hotEntries, totalHotBytes, config)
    base.skippedCount = selection.skippedCount
    if (base.skippedCount > 0) {
      base.skippedReason = "Foto belum punya salinan Drive yang terkonfirmasi; tidak dihapus."
    }

    const { candidates, freedBytes } = selection
    if (candidates.length === 0) {
      base.ok = false
      base.hotFloorCreatedAtMs = computeNextHotFloorMs(hotEntries, lastScannedCreatedAtMs, reachedEnd) ?? previousFloorMs
      await writeStatus(db, base, config)
      return base
    }

    const paths = candidates.flatMap((entry) =>
      [entry.attachment.path, entry.attachment.thumbnailPath].filter((filePath): filePath is string => Boolean(filePath))
    )
    await removeSupabasePaths(paths, supabaseKeyMode)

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

    const archivedKeys = new Set(candidates.map((entry) => `${entry.reportId}::${entry.index}`))
    const remainingHotEntries = hotEntries.filter(
      (entry) => !archivedKeys.has(`${entry.reportId}::${entry.index}`)
    )

    base.archivedCount = candidates.length
    base.totalHotBytesAfter = Math.max(0, totalHotBytes - freedBytes)
    base.hotFloorCreatedAtMs = computeNextHotFloorMs(remainingHotEntries, lastScannedCreatedAtMs, reachedEnd) ?? previousFloorMs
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
