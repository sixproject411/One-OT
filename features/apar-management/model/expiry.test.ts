import assert from "node:assert/strict"
import test from "node:test"

import { getExpiryRemaining, intervalToYMD } from "@/features/apar-management/model/expiry"

test("labels sub-24h expiry in hours", () => {
  const now = new Date("2026-09-01T12:00:00.000Z")
  const result = getExpiryRemaining(new Date("2026-09-01T07:00:00.000Z"), now)
  assert.equal(result.status, "expired")
  assert.equal(result.label, "Kadaluarsa 5 jam lalu")
})

test("computes month-edge intervals exactly", () => {
  assert.deepEqual(intervalToYMD(new Date("2026-01-31T00:00:00.000Z"), new Date("2026-02-28T00:00:00.000Z")), { years: 0, months: 0, days: 28 })
  assert.deepEqual(intervalToYMD(new Date("2024-02-28T00:00:00.000Z"), new Date("2024-02-29T00:00:00.000Z")), { years: 0, months: 0, days: 1 })
  assert.deepEqual(intervalToYMD(new Date("2024-02-29T00:00:00.000Z"), new Date("2025-02-28T00:00:00.000Z")), { years: 0, months: 11, days: 30 })
  assert.deepEqual(intervalToYMD(new Date("2026-03-31T00:00:00.000Z"), new Date("2026-04-30T00:00:00.000Z")), { years: 0, months: 0, days: 30 })
})
