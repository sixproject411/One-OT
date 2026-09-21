import test from "node:test"
import assert from "node:assert/strict"

import {
  buildPowerFirmwarePath,
  isPowerFirmwareVersion,
  validatePowerFirmwareRelease,
} from "@/features/power-monitoring/lib/firmware-ota"

test("accepts only three-part release versions", () => {
  assert.equal(isPowerFirmwareVersion("1.2.3"), true)
  assert.equal(isPowerFirmwareVersion("01.2.3"), false)
  assert.equal(isPowerFirmwareVersion("1.2"), false)
})

test("builds release path from validated version", () => {
  assert.equal(buildPowerFirmwarePath("1.2.3"), "firmware/power-monitoring/UPAPowerMonitorV1/1.2.3.bin")
})

test("rejects invalid release version before upload", () => {
  const file = { name: "firmware.bin", size: 10 } as File
  assert.equal(validatePowerFirmwareRelease(file, "1.2"), "Version must use semantic format X.Y.Z.")
})
