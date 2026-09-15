import assert from "node:assert/strict"
import test from "node:test"
import { Timestamp } from "firebase/firestore"

import {
  getHistoryIntervalKey,
  getUtcDayRange,
  mapPowerHistoryDocument,
  normalizePowerHistory,
} from "@/features/power-monitoring/lib/history"

test("builds deterministic UTC interval document ID", () => {
  assert.equal(getHistoryIntervalKey(new Date("2026-09-15T10:15:00.000Z")), "20260915-1015")
})

test("normalizes required history fields and optional quality fields", () => {
  assert.deepEqual(normalizePowerHistory({
    timestamp: 1789467300000,
    energyKwhDelivered: 128453.7,
    activePowerKw: 78.4,
    voltageAvg: 229.77,
    currentAvg: 122.67,
    powerFactor: 0.96,
    frequencyHz: 50.02,
    voltageThd: 2.1,
  }), {
    timestamp: Timestamp.fromMillis(1789467300000),
    energyKwhDelivered: 128453.7,
    activePowerKw: 78.4,
    voltageAvg: 229.77,
    currentAvg: 122.67,
    powerFactor: 0.96,
    frequencyHz: 50.02,
    voltageThd: 2.1,
  })
})

test("rejects malformed required history fields", () => {
  assert.equal(normalizePowerHistory({
    timestamp: "invalid",
    energyKwhDelivered: 128453.7,
    activePowerKw: 78.4,
    voltageAvg: 229.77,
    currentAvg: 122.67,
    powerFactor: 0.96,
    frequencyHz: 50.02,
  }), null)
  assert.equal(normalizePowerHistory(null), null)
})

test("returns UTC day range with exclusive next-day boundary", () => {
  const range = getUtcDayRange(new Date("2026-09-15T18:30:00.000Z"))
  assert.equal(range.from.toISOString(), "2026-09-15T00:00:00.000Z")
  assert.equal(range.to.toISOString(), "2026-09-16T00:00:00.000Z")
})

test("maps Firestore history document and skips invalid data", () => {
  const mapped = mapPowerHistoryDocument("20260915-1015", {
    timestamp: Timestamp.fromMillis(1789467300000),
    energyKwhDelivered: 128453.7,
    activePowerKw: 78.4,
    voltageAvg: 229.77,
    currentAvg: 122.67,
    powerFactor: 0.96,
    frequencyHz: 50.02,
  })
  assert.equal(mapped?.id, "20260915-1015")
  assert.equal(mapped?.activePowerKw, 78.4)
  assert.equal(mapPowerHistoryDocument("bad", { timestamp: Timestamp.now() }), null)
})
