import assert from "node:assert/strict"
import test from "node:test"

import { getPowerDeviceHistorySubcollections } from "@/features/power-monitoring/lib/device-history-paths"

test("returns temporary and retained history subcollection paths for a device", () => {
  assert.deepEqual(getPowerDeviceHistorySubcollections("UPA-PWR-001"), [
    ["projects", "power-monitoring", "devices", "UPA-PWR-001", "history"],
    ["projects", "power-monitoring", "devices", "UPA-PWR-001", "dailyHistory"],
  ])
})
