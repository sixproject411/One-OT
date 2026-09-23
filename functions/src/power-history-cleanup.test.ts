import assert from "node:assert/strict"
import test from "node:test"

import { isExpiredPowerHistory, isPowerHistoryDocumentPath } from "./power-history-cleanup"

test("marks prior factory dates as expired", () => {
  assert.equal(isExpiredPowerHistory("2026-09-22", "2026-09-23"), true)
})

test("preserves current factory date history", () => {
  assert.equal(isExpiredPowerHistory("2026-09-23", "2026-09-23"), false)
})

test("preserves malformed and missing factory dates", () => {
  assert.equal(isExpiredPowerHistory(undefined, "2026-09-23"), false)
  assert.equal(isExpiredPowerHistory(null, "2026-09-23"), false)
  assert.equal(isExpiredPowerHistory("2026/09/22", "2026-09-23"), false)
  assert.equal(isExpiredPowerHistory("not-a-date", "2026-09-23"), false)
})

test("accepts only power monitoring history document paths", () => {
  assert.equal(isPowerHistoryDocumentPath("projects/power-monitoring/devices/UPA-PWR-001/history/20260922-2345"), true)
  assert.equal(isPowerHistoryDocumentPath("projects/power-monitoring/devices/UPA-PWR-001/dailyHistory/20260922"), false)
  assert.equal(isPowerHistoryDocumentPath("projects/power-monitoring/devices/UPA-PWR-001/resetHistory/reset-1"), false)
  assert.equal(isPowerHistoryDocumentPath("projects/power-monitoring/devices/UPA-PWR-001/crashLog/crash-1"), false)
})
