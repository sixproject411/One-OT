import assert from "node:assert/strict"
import test from "node:test"

import { buildHistoryFixtures, parseHistorySeedOptions } from "./seed-power-history"

test("parses safe history seed defaults", () => {
  assert.deepEqual(parseHistorySeedOptions([]), {
    deviceId: "UPA-PWR-001",
    date: "2026-09-15",
    hours: 24,
    write: false,
  })
})

test("requires explicit write flag and validates options", () => {
  assert.equal(parseHistorySeedOptions(["--device=UPA-PWR-009", "--date=2026-09-14", "--hours=6", "--write"]).write, true)
  assert.throws(() => parseHistorySeedOptions(["--hours=0"]), /hours/i)
  assert.throws(() => parseHistorySeedOptions(["--date=bad"]), /date/i)
})

test("builds deterministic 15-minute history fixtures", () => {
  const fixtures = buildHistoryFixtures({ deviceId: "UPA-PWR-001", date: "2026-09-15", hours: 1, write: false })
  assert.equal(fixtures.length, 4)
  assert.equal(fixtures[0].id, "20260915-0000")
  assert.equal(fixtures[3].id, "20260915-0045")
  assert.equal(fixtures[0].data.activePowerKw, 78.4)
  assert.equal(fixtures[3].data.energyKwhDelivered > fixtures[0].data.energyKwhDelivered, true)
})
