import assert from "node:assert/strict"
import test from "node:test"

import {
  buildAparSerialNumber,
  getSerialCategory,
  parseAparSerialNumber,
} from "@/features/apar-management/lib/ids"
import { serialNumberSchema } from "@/features/apar-management/model/schema"

test("accepts valid CO, PW, and FB serial numbers", () => {
  for (const serialNumber of ["WFPDN-CO-001", "WFPDN-PW-042", "WFPDN-FB-999"]) {
    assert.equal(serialNumberSchema.safeParse(serialNumber).success, true)
  }
})

test("rejects invalid serial numbers", () => {
  for (const serialNumber of ["WFPDN-CO-01", "WFPDN-XX-001", "WFPDN-CO-000", "wfpdn-co-001", " WFPDN-CO-001 "]) {
    assert.equal(serialNumberSchema.safeParse(serialNumber).success, false)
  }
})

test("rejects serial number with terminal newline", () => {
  assert.equal(serialNumberSchema.safeParse("WFPDN-CO-001\n").success, false)
})

test("maps APAR types to serial categories", () => {
  assert.equal(getSerialCategory("CO2"), "CO")
  assert.equal(getSerialCategory("Powder"), "PW")
  assert.equal(getSerialCategory("Fireball"), "FB")
  assert.equal(getSerialCategory("Foam"), null)
})

test("builds and parses serial numbers", () => {
  assert.equal(buildAparSerialNumber("Powder", 7), "WFPDN-PW-007")
  assert.deepEqual(parseAparSerialNumber("WFPDN-FB-123"), { category: "FB", number: 123 })
  assert.equal(parseAparSerialNumber("WFPDN-FB-000"), null)
})
