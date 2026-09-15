import assert from "node:assert/strict"
import test from "node:test"

import { formatLastSeen } from "@/features/power-monitoring/lib/last-seen"

const now = Date.UTC(2026, 8, 15, 10, 0, 0)

test("formats recent last-seen timestamps with compound Indonesian durations", () => {
  assert.equal(formatLastSeen(now - 42_000, now), "42 detik lalu")
  assert.equal(formatLastSeen(now - (12 * 60 + 8) * 1_000, now), "12 menit 8 detik lalu")
  assert.equal(formatLastSeen(now - (3 * 3_600 + 12 * 60) * 1_000, now), "3 jam 12 menit lalu")
  assert.equal(formatLastSeen(now - (3 * 86_400 + 21 * 3_600) * 1_000, now), "3 hari 21 jam lalu")
})

test("uses an absolute date for timestamps at least seven days old", () => {
  const label = formatLastSeen(now - 7 * 86_400 * 1_000, now)

  assert.match(label, /2026/)
  assert.match(label, /8 Sep 2026/)
})

test("handles missing and future timestamps safely", () => {
  assert.equal(formatLastSeen(undefined, now), "Belum ada data")
  assert.equal(formatLastSeen(now + 10_000, now), "Baru saja")
})
