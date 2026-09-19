import assert from "node:assert/strict"
import test from "node:test"

import { getPowerDeviceStatus } from "@/features/power-monitoring/lib/device-status"
import { mergePowerDevices } from "@/features/power-monitoring/lib/merge-devices"
import { averagePowerFactor } from "@/features/power-monitoring/lib/metrics"
import { normalizePowerReading } from "@/features/power-monitoring/lib/reading-normalizer"
import { powerDeviceConfigSchema, powerTariffSchema } from "@/features/power-monitoring/model/schema"

test("normalizes valid optional telemetry and drops invalid values", () => {
  const reading = normalizePowerReading({
    voltage: 230.4,
    current: "not-a-number",
    power: 1250,
    powerFactor: Number.NaN,
    quality: "good",
    error: "",
    timestamp: 1_700_000_000_000,
  })

  assert.deepEqual(reading, {
    voltage: 230.4,
    power: 1250,
    quality: "good",
    error: "",
    timestamp: 1_700_000_000_000,
  })
})

test("normalizes live quality and error strings without requiring them", () => {
  assert.deepEqual(normalizePowerReading({ power: 1.25, quality: "degraded", error: "meter timeout" }), {
    power: 1.25,
    quality: "degraded",
    error: "meter timeout",
  })
  assert.deepEqual(normalizePowerReading({ power: 1.25, quality: 42, error: null }), { power: 1.25 })
})

test("marks device online at sixty-second last-seen boundary", () => {
  assert.equal(getPowerDeviceStatus(40_000, 100_000), "online")
  assert.equal(getPowerDeviceStatus(39_999, 100_000), "offline")
  assert.equal(getPowerDeviceStatus(null, 100_000), "unknown")
  assert.equal(getPowerDeviceStatus(400_001, 100_000), "unknown")
})

test("merges live and configured devices by immutable device ID", () => {
  const devices = mergePowerDevices(
    [
      { deviceId: "meter-live", latest: { power: 800, timestamp: 100_000 }, reported: null },
      { deviceId: "meter-unconfigured", latest: null, reported: { meterFamily: "PM53XX" } },
    ],
    [
      { deviceId: "meter-live", displayName: "Boiler", location: "Boiler", meterFamily: "PM53XX", meterModel: "PM5330", description: "", capabilities: ["power"], enabled: true },
      { deviceId: "meter-configured", displayName: "Mixer", location: "Mixer", meterFamily: "PM53XX", meterModel: "", description: "", capabilities: ["power"], enabled: true },
    ],
    100_000
  )

  assert.deepEqual(
    devices.map((device) => ({
      deviceId: device.deviceId,
      displayName: device.config?.displayName ?? null,
      status: device.status,
    })),
    [
      { deviceId: "meter-configured", displayName: "Mixer", status: "unknown" },
      { deviceId: "meter-live", displayName: "Boiler", status: "online" },
      { deviceId: "meter-unconfigured", displayName: null, status: "unknown" },
    ]
  )
})

test("accepts plan device config with model and description", () => {
  const parsed = powerDeviceConfigSchema.parse({
    displayName: "Power Meter Incoming",
    location: "Utility Room",
    meterFamily: "PM53XX",
    meterModel: "PM5330",
    description: "Main incoming electrical meter",
    capabilities: ["voltage", "power"],
    enabled: true,
  })

  assert.equal(parsed.meterFamily, "PM53XX")
  assert.equal(parsed.meterModel, "PM5330")
})

test("rejects device config without display name", () => {
  assert.throws(() =>
    powerDeviceConfigSchema.parse({
      displayName: "  ",
      location: "",
      meterFamily: "UNKNOWN",
      meterModel: "",
      description: "",
      capabilities: ["power"],
      enabled: true,
    })
  )
})

test("averages live power factor and ignores missing values", () => {
  assert.equal(
    averagePowerFactor([
      { deviceId: "a", latest: { powerFactor: 0.9 }, reported: null, config: null, status: "online" },
      { deviceId: "b", latest: { powerFactor: 1.0 }, reported: null, config: null, status: "online" },
      { deviceId: "c", latest: null, reported: null, config: null, status: "offline" },
    ]),
    0.95
  )
  assert.equal(averagePowerFactor([]), null)
})


test("accepts positive tariff and rejects zero", () => {
  assert.equal(powerTariffSchema.parse({ tariffRpPerKwh: 1114.74 }).tariffRpPerKwh, 1114.74)
  assert.throws(() => powerTariffSchema.parse({ tariffRpPerKwh: 0 }))
})
