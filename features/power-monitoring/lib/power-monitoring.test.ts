import assert from "node:assert/strict"
import test from "node:test"

import { getPowerDeviceStatus } from "@/features/power-monitoring/lib/device-status"
import { mergePowerDevices } from "@/features/power-monitoring/lib/merge-devices"
import { averagePowerFactor, sumLivePower } from "@/features/power-monitoring/lib/metrics"
import { normalizePowerReading } from "@/features/power-monitoring/lib/reading-normalizer"
import { normalizePowerDeviceControl, normalizePowerDeviceControlStatus, normalizeReported } from "@/features/power-monitoring/lib/realtime-normalizers"
import { getControlStatusForRequest } from "@/features/power-monitoring/lib/control-status"
import { buildPowerFirmwarePath, buildPowerFirmwareReleaseUpdates, validatePowerFirmwareRelease } from "@/features/power-monitoring/lib/firmware-ota"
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

test("normalizes per-phase 3-phase telemetry fields", () => {
  const reading = normalizePowerReading({
    voltage: 226.4,
    voltageRN: 226.1,
    voltageSN: 226.5,
    voltageTN: 226.6,
    voltageRS: 392.1,
    voltageST: 392.4,
    voltageTR: 392.0,
    voltageLLAvg: 392.2,
    current: 270.0,
    currentR: 268.5,
    currentS: 271.2,
    currentT: 270.3,
    power: 175.8,
    powerR: 58.4,
    powerS: 58.9,
    powerT: 58.5,
    powerAvg: 58.6,
  })

  assert.deepEqual(reading, {
    voltage: 226.4,
    voltageRN: 226.1,
    voltageSN: 226.5,
    voltageTN: 226.6,
    voltageRS: 392.1,
    voltageST: 392.4,
    voltageTR: 392.0,
    voltageLLAvg: 392.2,
    current: 270.0,
    currentR: 268.5,
    currentS: 271.2,
    currentT: 270.3,
    power: 175.8,
    powerR: 58.4,
    powerS: 58.9,
    powerT: 58.5,
    powerAvg: 58.6,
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

test("normalizes reported metadata and drops unsupported capabilities", () => {
  assert.deepEqual(normalizeReported({ meterFamily: "PM53XX", firmware: "v1", capabilities: ["power", "invalid"] }), {
    meterFamily: "PM53XX",
    firmware: "v1",
    capabilities: ["power"],
  })
  assert.equal(normalizeReported({ meterFamily: "invalid" }), null)
})

test("normalizes explicit OTA readiness without inferring it from capability", () => {
  assert.deepEqual(normalizeReported({ deviceId: "UPA-PWR-001", capabilities: ["ota"], otaReady: false }), {
    meterFamily: undefined,
    firmware: undefined,
    capabilities: ["ota"],
    deviceId: "UPA-PWR-001",
    otaReady: false,
  })
})

test("normalizes runtime meter model metadata", () => {
  assert.deepEqual(normalizeReported({ meterModel: "PM5330" }), { meterFamily: undefined, meterModel: "PM5330", firmware: undefined, capabilities: [] })
})

test("accepts only constrained runtime control fields", () => {
  const valid = { requestId: "request-1", requestedAt: 1_700_000_000_000, meterProfile: "PM5500", modbusSlaveId: 247, baudRate: 19200, serialConfig: "8E1", pollIntervalMs: 5000 }
  assert.deepEqual(normalizePowerDeviceControl(valid), valid)
  assert.equal(normalizePowerDeviceControl({ ...valid, modbusSlaveId: 248 }), null)
  assert.equal(normalizePowerDeviceControl({ ...valid, baudRate: 115200 }), null)
  assert.equal(normalizePowerDeviceControl({ ...valid, pollIntervalMs: 4999 }), null)
})

test("accepts OTA command only at exact family version path", () => {
  const valid = { requestId: "ota-1", requestedAt: 1_700_000_000_000, meterProfile: "PM5500", modbusSlaveId: 1, baudRate: 19200, serialConfig: "8E1", pollIntervalMs: 10000, otaRequestId: "ota-1", otaVersion: "1.2.3", otaPath: "firmware/power-monitoring/UPAPowerMonitorV1/1.2.3.bin" }
  assert.deepEqual(normalizePowerDeviceControl(valid), valid)
  assert.equal(normalizePowerDeviceControl({ ...valid, otaPath: "firmware/power-monitoring/other/1.2.3.bin" }), null)
  assert.equal(normalizePowerDeviceControl({ ...valid, otaVersion: "v1.2.3" }), null)
  assert.equal(normalizePowerDeviceControl({ ...valid, otaVersion: "01.2.3", otaPath: "firmware/power-monitoring/UPAPowerMonitorV1/01.2.3.bin" }), null)
})

test("validates firmware release version, binary type, size, and fixed path", () => {
  assert.equal(buildPowerFirmwarePath("1.2.3"), "firmware/power-monitoring/UPAPowerMonitorV1/1.2.3.bin")
  assert.equal(validatePowerFirmwareRelease({ name: "release.bin", size: 5 * 1024 * 1024 }, "1.2.3"), null)
  assert.match(validatePowerFirmwareRelease({ name: "release.hex", size: 1 }, "1.2.3") ?? "", /\.bin/)
  assert.match(validatePowerFirmwareRelease({ name: "release.bin", size: 5 * 1024 * 1024 + 1 }, "1.2.3") ?? "", /5 MB/)
  assert.match(validatePowerFirmwareRelease({ name: "release.bin", size: 1 }, "1.2") ?? "", /semantic/)
  assert.match(validatePowerFirmwareRelease({ name: "release.bin", size: 1 }, "01.2.3") ?? "", /semantic/)
})

test("builds retry-safe atomic latest and history release updates", () => {
  const release = { version: "1.2.3", path: buildPowerFirmwarePath("1.2.3"), size: 10, uploadedAt: 1 }
  assert.deepEqual(buildPowerFirmwareReleaseUpdates(release), {
    "/projects/power-monitoring/firmware/latest": release,
    "/projects/power-monitoring/firmware/history/1_2_3": release,
  })
})

test("accepts reboot command only when rebootRequestId matches requestId and not combined with OTA", () => {
  const valid = { requestId: "reboot-1", requestedAt: 1_700_000_000_000, meterProfile: "PM5500", modbusSlaveId: 1, baudRate: 19200, serialConfig: "8E1", pollIntervalMs: 10000, rebootRequestId: "reboot-1" }
  assert.deepEqual(normalizePowerDeviceControl(valid), valid)
  assert.equal(normalizePowerDeviceControl({ ...valid, rebootRequestId: "other-id" }), null)
  assert.equal(normalizePowerDeviceControl({ ...valid, otaRequestId: "reboot-1", otaVersion: "1.0.3", otaPath: "firmware/power-monitoring/UPAPowerMonitorV1/1.0.3.bin" }), null)
})

test("normalizes applied, rebooting, and error runtime control acknowledgements", () => {
  assert.deepEqual(normalizePowerDeviceControlStatus({ requestId: "request-1", state: "applied", appliedAt: 1, error: null }), { requestId: "request-1", state: "applied", appliedAt: 1, error: null })
  assert.deepEqual(normalizePowerDeviceControlStatus({ requestId: "reboot-1", state: "rebooting", appliedAt: 2, error: null }), { requestId: "reboot-1", state: "rebooting", appliedAt: 2, error: null })
  assert.deepEqual(normalizePowerDeviceControlStatus({ requestId: "request-2", state: "error", appliedAt: 2, error: "Invalid baud" }), { requestId: "request-2", state: "error", appliedAt: 2, error: "Invalid baud" })
  assert.equal(normalizePowerDeviceControlStatus({ requestId: "request-3", state: "pending", appliedAt: 3, error: null }), null)
})

test("shows a runtime control acknowledgement only for submitted request", () => {
  const status = { requestId: "request-2", state: "applied" as const, appliedAt: 2, error: null }
  assert.equal(getControlStatusForRequest(status, "request-1"), null)
  assert.deepEqual(getControlStatusForRequest(status, "request-2"), status)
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

test("sums only finite enabled online live power values", () => {
  assert.equal(sumLivePower([
    { deviceId: "finite", latest: { power: 1.25 }, reported: null, config: { enabled: true } as never, status: "online" },
    { deviceId: "nan", latest: { power: Number.NaN }, reported: null, config: { enabled: true } as never, status: "online" },
    { deviceId: "infinite", latest: { power: Number.POSITIVE_INFINITY }, reported: null, config: { enabled: true } as never, status: "online" },
  ]), 1.25)
})


test("accepts positive tariff and rejects zero", () => {
  assert.equal(powerTariffSchema.parse({ tariffRpPerKwh: 1114.74 }).tariffRpPerKwh, 1114.74)
  assert.throws(() => powerTariffSchema.parse({ tariffRpPerKwh: 0 }))
})
