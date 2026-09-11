import assert from "node:assert/strict"
import test from "node:test"

import { describeFreshness } from "@/features/power-monitoring/lib/freshness"

test("describes current, delayed, and unknown telemetry", () => {
  assert.equal(describeFreshness(100_000, 100_000), "Diperbarui sekarang")
  assert.equal(describeFreshness(81_000, 100_000), "Diperbarui 19 dtk lalu")
  assert.equal(describeFreshness(80_000, 100_000), "Mungkin tertunda · 20 dtk lalu")
  assert.equal(describeFreshness(undefined, 100_000), "Belum ada data")
})
