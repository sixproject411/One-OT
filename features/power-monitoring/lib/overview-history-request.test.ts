import assert from "node:assert/strict"
import test from "node:test"

import { isOverviewHistoryRequestComplete } from "@/features/power-monitoring/lib/overview-history-request"

const baseRequest = {
  deviceKey: "UPA-PWR-001",
  fromMillis: 1_000,
  toMillis: 2_000,
  reloadKey: 0,
}

test("requires matching history range before reusing completed request", () => {
  assert.equal(isOverviewHistoryRequestComplete(baseRequest, baseRequest), true)
  assert.equal(isOverviewHistoryRequestComplete(baseRequest, { ...baseRequest, fromMillis: 2_000 }), false)
  assert.equal(isOverviewHistoryRequestComplete(baseRequest, { ...baseRequest, toMillis: 3_000 }), false)
})
