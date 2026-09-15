import assert from "node:assert/strict"
import test from "node:test"

import { isPowerDevicesLoading } from "@/features/power-monitoring/lib/device-loading"

test("keeps power devices loading until both realtime sources are ready", () => {
  assert.equal(isPowerDevicesLoading(false, false), true)
  assert.equal(isPowerDevicesLoading(true, false), true)
  assert.equal(isPowerDevicesLoading(false, true), true)
  assert.equal(isPowerDevicesLoading(true, true), false)
})
