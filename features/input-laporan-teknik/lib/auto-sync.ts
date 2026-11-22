/**
 * Aturan auto-sync Google Sheet untuk Input Laporan Teknik.
 *
 * - Laporan baru/ubah (`not_synced`) menunggu 10 menit sejak `updatedAt`
 *   laporan paling akhir. Jika ada laporan baru sebelum 10 menit, hitungan
 *   mundur otomatis reset karena `updatedAt` paling akhir ikut bergeser.
 * - Laporan gagal (`failed`) dicoba lagi setelah 30 menit sejak percobaan
 *   terakhir (`syncedAt`), supaya tidak mengulang tiap menit saat error permanen.
 */

export const AUTO_SYNC_DEBOUNCE_MS = 10 * 60 * 1000
export const AUTO_SYNC_FAILED_RETRY_MS = 30 * 60 * 1000

export interface AutoSyncCandidate {
  syncStatus?: string | null
  updatedAt?: unknown
  syncedAt?: unknown
}

export interface AutoSyncDecision<T extends AutoSyncCandidate> {
  deferred: boolean
  reason: "debounce" | "failed-backoff" | "ready"
  candidates: T[]
  /** Milidetik hingga laporan berikutnya berhak disinkronkan. */
  nextEligibleInMs: number
}

type MillisLike = { toMillis: () => number }

function toMillis(value: unknown): number {
  if (value instanceof Date) return value.getTime()
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (value && typeof value === "object" && "toMillis" in value) {
    const millis = (value as MillisLike).toMillis()
    return Number.isFinite(millis) ? millis : 0
  }
  return 0
}

/**
 * Menentukan apakah sinkronisasi boleh berjalan dan laporan mana yang diambil.
 * Fungsi ini murni agar bisa diuji tanpa Firestore atau Google API.
 */
export function decideAutoSync<T extends AutoSyncCandidate>(
  reports: T[],
  nowMs = Date.now()
): AutoSyncDecision<T> {
  const pending = reports.filter((report) => report.syncStatus !== "synced")
  const fresh = pending.filter((report) => report.syncStatus !== "failed")

  // `updatedAt` memakai serverTimestamp saat create/edit/ubah status, dan tidak
  // disentuh proses sync. Jadi ini adalah acuan "laporan terakhir masuk".
  const newestFreshAt = fresh.reduce(
    (newest, report) => Math.max(newest, toMillis(report.updatedAt)),
    0
  )
  const debounceWait = AUTO_SYNC_DEBOUNCE_MS - (nowMs - newestFreshAt)
  if (newestFreshAt > 0 && debounceWait > 0) {
    return {
      deferred: true,
      reason: "debounce",
      candidates: [],
      nextEligibleInMs: debounceWait,
    }
  }

  let backoffWait = 0
  const candidates = pending.filter((report) => {
    if (report.syncStatus !== "failed") return true

    const lastAttemptAt = toMillis(report.syncedAt) || toMillis(report.updatedAt)
    const wait = AUTO_SYNC_FAILED_RETRY_MS - (nowMs - lastAttemptAt)
    if (lastAttemptAt > 0 && wait > 0) {
      backoffWait = backoffWait > 0 ? Math.min(backoffWait, wait) : wait
      return false
    }
    return true
  })

  return {
    deferred: false,
    reason: candidates.length === 0 && backoffWait > 0 ? "failed-backoff" : "ready",
    candidates,
    nextEligibleInMs: backoffWait,
  }
}
