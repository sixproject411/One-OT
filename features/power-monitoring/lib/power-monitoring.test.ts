import assert from "node:assert/strict"
import test from "node:test"

import { getPowerDeviceStatus } from "@/features/power-monitoring/lib/device-status"
import { mergePowerDevices } from "@/features/power-monitoring/lib/merge-devices"
import { normalizePowerReading } from "@/features/power-monitoring/lib/reading-normalizer"

test("normalizes valid optional telemetry and drops invalid values", () => {
  const reading = normalizePowerReading({
    voltage: 230.4,
    current: "not-a-number",
    power: 1250,
    powerFactor: Number.NaN,
    timestamp: 1_700_000_000_000,
  })

  assert.deepEqual(reading, {
    voltage: 230.4,
    power: 1250,
    timestamp: 1_700_000_000_000,
  })
})

test("marks device online at sixty-second last-seen boundary", () => {
  assert.equal(getPowerDeviceStatus(40_000, 100_000), "online")
  assert.equal(getPowerDeviceStatus(39_999, 100_000), "offline")
  assert.equal(getPowerDeviceStatus(null, 100_000), "unknown")
})

test("merges live and configured devices by immutable device ID", () => {
  const devices = mergePowerDevices(
    [
      { deviceId: "meter-live", latest: { power: 800, timestamp: 100_000 }, reported: null },
      { deviceId: "meter-unconfigured", latest: null, reported: { meterFamily: "pzem-004t" } },
    ],
    [
      { deviceId: "meter-live", displayName: "Boiler", location: "Boiler", meterFamily: "pzem-004t", capabilities: ["power"], enabled: true },
      { deviceId: "meter-configured", displayName: "Mixer", location: "Mixer", meterFamily: "pzem-004t", capabilities: ["power"], enabled: true },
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
