import assert from "node:assert/strict"

import {
  formatPowerDiagnosticAddress,
  formatPowerDiagnosticBytes,
  formatPowerDiagnosticTimestamp,
  getPowerResetReasonLabel,
  normalizePowerCrashLogEvent,
  normalizePowerResetHistoryEvent,
} from "@/features/power-monitoring/lib/diagnostics"

assert.equal(getPowerResetReasonLabel(5), "INT_WDT")
assert.equal(getPowerResetReasonLabel(6), "TASK_WDT")
assert.equal(getPowerResetReasonLabel(4), "PANIC")
assert.equal(getPowerResetReasonLabel(999), "CODE 999")
assert.equal(formatPowerDiagnosticTimestamp(undefined), "-")
assert.equal(formatPowerDiagnosticTimestamp({ toDate: () => new Date("invalid") }), "-")
assert.equal(formatPowerDiagnosticTimestamp({ toDate: () => { throw new Error("malformed") } }), "-")
assert.equal(formatPowerDiagnosticBytes(null), "-")
assert.equal(formatPowerDiagnosticBytes({}), "-")
assert.equal(formatPowerDiagnosticAddress(null), "-")
assert.equal(formatPowerDiagnosticAddress("0x1234"), "-")

const malformedReset = normalizePowerResetHistoryEvent("reset-1", {
  deviceId: null,
  rr: {},
  b: null,
  freeHeap: { value: 100 },
  checkpoint: 42,
  eventAt: null,
})
assert.equal(malformedReset.deviceId, "")
assert.equal(malformedReset.rr, undefined)
assert.equal(malformedReset.b, undefined)
assert.equal(malformedReset.freeHeap, undefined)
assert.equal(malformedReset.checkpoint, undefined)
assert.equal(malformedReset.eventAt, undefined)

const malformedCrash = normalizePowerCrashLogEvent("crash-1", {
  reason: { message: "bad" },
  backtrace: ["bad"],
  core: null,
  eventAt: {},
})
assert.equal(malformedCrash.reason, undefined)
assert.equal(malformedCrash.backtrace, undefined)
assert.equal(malformedCrash.core, undefined)
assert.equal(malformedCrash.eventAt, undefined)
