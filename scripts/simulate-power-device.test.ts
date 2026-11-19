import assert from "node:assert/strict"
import test from "node:test"

import { buildTelemetry, isSimulatorReported, parseSimulatorOptions } from "./simulate-power-device"

test("parses simulator defaults and supported flags", () => {
  assert.deepEqual(parseSimulatorOptions([]), {
    deviceId: "UPA-PWR-001",
    meterFamily: "PM53XX",
<<<<<<< HEAD
    powerKw: 1.5,
=======
    powerWatts: 1500,
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
    intervalMs: 10_000,
    once: false,
    remove: false,
    dryRun: false,
  })
<<<<<<< HEAD
  assert.deepEqual(parseSimulatorOptions(["--device=UPA-PWR-009", "--power=0.9", "--interval=5", "--once", "--dry-run"]), {
    deviceId: "UPA-PWR-009",
    meterFamily: "PM53XX",
    powerKw: 0.9,
=======
  assert.deepEqual(parseSimulatorOptions(["--device=UPA-PWR-009", "--power=900", "--interval=5", "--once", "--dry-run"]), {
    deviceId: "UPA-PWR-009",
    meterFamily: "PM53XX",
    powerWatts: 900,
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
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
<<<<<<< HEAD
  const telemetry = buildTelemetry(10, 1.5, 10_000, 1_000_000, () => 0.5)
  assert.equal(telemetry.power, 1.5)
  assert.equal(telemetry.energy, 10 + 1.5 / 360)
  assert.equal(telemetry.timestamp, 1_000_000)
  assert.equal(telemetry.quality, "good")
  assert.equal(telemetry.error, "")
=======
  const telemetry = buildTelemetry(10, 1500, 10_000, 1_000_000, () => 0.5)
  assert.equal(telemetry.power, 1500)
  assert.equal(telemetry.energy, 10 + 1500 / 1000 / 360)
  assert.equal(telemetry.timestamp, 1_000_000)
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
})

test("allows deletion only for simulator metadata", () => {
  assert.equal(isSimulatorReported({ firmware: "sim-1.0" }), true)
  assert.equal(isSimulatorReported({ firmware: "pzem-v3" }), false)
})
