import assert from "node:assert/strict"
import test from "node:test"

import {
  AUTO_SYNC_DEBOUNCE_MS,
  AUTO_SYNC_FAILED_RETRY_MS,
  decideAutoSync,
  type AutoSyncCandidate,
} from "./auto-sync"

const NOW = new Date("2026-11-22T12:00:00.000Z").getTime()

function report(
  syncStatus: AutoSyncCandidate["syncStatus"],
  updatedAt: string | null,
  syncedAt: string | null = null
): AutoSyncCandidate & { id: string } {
  return {
    id: `${syncStatus}-${updatedAt ?? "none"}`,
    syncStatus,
    updatedAt: updatedAt ? new Date(updatedAt) : null,
    syncedAt: syncedAt ? new Date(syncedAt) : null,
  }
}

function minutesAgo(minutes: number): string {
  return new Date(NOW - minutes * 60_000).toISOString()
}

test("tidak ada laporan Pending: langsung siap tanpa kandidat", () => {
  const decision = decideAutoSync([], NOW)
  assert.equal(decision.deferred, false)
  assert.equal(decision.reason, "ready")
  assert.deepEqual(decision.candidates, [])
})

test("laporan baru 3 menit lalu ditunda sampai genap 10 menit", () => {
  const item = report("not_synced", minutesAgo(3))
  const decision = decideAutoSync([item], NOW)

  assert.equal(decision.deferred, true)
  assert.equal(decision.reason, "debounce")
  assert.deepEqual(decision.candidates, [])
  assert.equal(decision.nextEligibleInMs, AUTO_SYNC_DEBOUNCE_MS - 3 * 60_000)
})

test("laporan baru tepat 10 menit lalu boleh disinkronkan", () => {
  const item = report("not_synced", minutesAgo(10))
  const decision = decideAutoSync([item], NOW)

  assert.equal(decision.deferred, false)
  assert.deepEqual(decision.candidates, [item])
})

test("laporan baru masuk saat hitungan berjalan mereset dari laporan paling akhir", () => {
  const older = report("not_synced", minutesAgo(20))
  const newest = report("not_synced", minutesAgo(2))
  const decision = decideAutoSync([older, newest], NOW)

  assert.equal(decision.deferred, true)
  assert.equal(decision.nextEligibleInMs, AUTO_SYNC_DEBOUNCE_MS - 2 * 60_000)
  assert.deepEqual(decision.candidates, [])
})

test("setelah reset dan 10 menit berlalu, semua laporan baru ikut tersinkron", () => {
  const older = report("not_synced", minutesAgo(21))
  const newest = report("not_synced", minutesAgo(10))
  const decision = decideAutoSync([older, newest], NOW)

  assert.equal(decision.deferred, false)
  assert.equal(decision.candidates.length, 2)
})

test("laporan gagal 5 menit lalu tidak langsung dicoba lagi", () => {
  const item = report("failed", minutesAgo(35), minutesAgo(5))
  const decision = decideAutoSync([item], NOW)

  assert.equal(decision.deferred, false)
  assert.equal(decision.reason, "failed-backoff")
  assert.deepEqual(decision.candidates, [])
  assert.equal(decision.nextEligibleInMs, AUTO_SYNC_FAILED_RETRY_MS - 5 * 60_000)
})

test("laporan gagal 30 menit lalu dicoba lagi", () => {
  const item = report("failed", minutesAgo(60), minutesAgo(30))
  const decision = decideAutoSync([item], NOW)

  assert.equal(decision.deferred, false)
  assert.deepEqual(decision.candidates, [item])
})

test("laporan gagal lama tanpa syncedAt memakai updatedAt sebagai acuan", () => {
  const item = report("failed", minutesAgo(45))
  const decision = decideAutoSync([item], NOW)

  assert.deepEqual(decision.candidates, [item])
})

test("laporan sudah synced diabaikan", () => {
  const synced = report("synced", minutesAgo(1))
  const decision = decideAutoSync([synced], NOW)

  assert.equal(decision.deferred, false)
  assert.deepEqual(decision.candidates, [])
})

test("laporan tanpa updatedAt tidak memblokir sinkronisasi", () => {
  const legacy = report("not_synced", null)
  const decision = decideAutoSync([legacy], NOW)

  assert.equal(decision.deferred, false)
  assert.deepEqual(decision.candidates, [legacy])
})

test("laporan baru menunggu, laporan gagal lama tetap ikut saat jendela terbuka", () => {
  const fresh = report("not_synced", minutesAgo(12))
  const failed = report("failed", minutesAgo(90), minutesAgo(45))
  const decision = decideAutoSync([fresh, failed], NOW)

  assert.equal(decision.deferred, false)
  assert.equal(decision.candidates.length, 2)
})

test("mendukung Timestamp Firebase lewat toMillis", () => {
  const item: AutoSyncCandidate = {
    syncStatus: "not_synced",
    updatedAt: { toMillis: () => NOW - 4 * 60_000 },
  }
  const decision = decideAutoSync([item], NOW)

  assert.equal(decision.deferred, true)
  assert.equal(decision.nextEligibleInMs, AUTO_SYNC_DEBOUNCE_MS - 4 * 60_000)
})
