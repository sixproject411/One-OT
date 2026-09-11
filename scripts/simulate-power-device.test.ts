import assert from "node:assert/strict"
import test from "node:test"

import { buildTelemetry, isSimulatorReported, parseSimulatorOptions } from "./simulate-power-device"

test("parses simulator defaults and supported flags", () => {
  assert.deepEqual(parseSimulatorOptions([]), {
    deviceId: "UPA-PWR-001",
    meterFamily: "PM53XX",
    powerWatts: 1500,
    intervalMs: 10_000,
    once: false,
    remove: false,
    dryRun: false,
  })
  assert.deepEqual(parseSimulatorOptions(["--device=UPA-PWR-009", "--power=900", "--interval=5", "--once", "--dry-run"]), {
    deviceId: "UPA-PWR-009",
    meterFamily: "PM53XX",
    powerWatts: 900,
    intervalMs: 5_000,
    once: true,
    remove: false,
    dryRun: true,
  })
  assert.equal(parseSimulatorOptions(["--family=PM51XX"]).meterFamily, "PM51XX")
  assert.throws(() => parseSimulatorOptions(["--family=PZEM"]), /family/i)
})

test("rejects invalid power and interval flags", () => {
  assert.throws(() => parseSimulatorOptions(["--power=0"]), /power/i)
  assert.throws(() => parseSimulatorOptions(["--interval=-1"]), /interval/i)
})

test("builds monotonic energy telemetry", () => {
  const telemetry = buildTelemetry(10, 1500, 10_000, 1_000_000, () => 0.5)
  assert.equal(telemetry.power, 1500)
  assert.equal(telemetry.energy, 10 + 1500 / 1000 / 360)
  assert.equal(telemetry.timestamp, 1_000_000)
})

test("allows deletion only for simulator metadata", () => {
  assert.equal(isSimulatorReported({ firmware: "sim-1.0" }), true)
  assert.equal(isSimulatorReported({ firmware: "pzem-v3" }), false)
})
