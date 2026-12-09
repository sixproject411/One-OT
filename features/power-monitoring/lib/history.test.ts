import assert from "node:assert/strict"
import test from "node:test"
import { Timestamp } from "firebase/firestore"

import {
  getHistoryIntervalKey,
  getFactoryDayRange,
  getFactoryMonthRange,
  getUtcDayRange,
  filterHistoryToRange,
  getHistoryKpiValue,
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
    energyLwbpKwh: 96000.5,
    energyWbpKwh: 32453.2,
    voltageThd: 2.1,
  }), {
    timestamp: Timestamp.fromMillis(1789467300000),
    energyKwhDelivered: 128453.7,
    activePowerKw: 78.4,
    voltageAvg: 229.77,
    currentAvg: 122.67,
    powerFactor: 0.96,
    frequencyHz: 50.02,
    energyLwbpKwh: 96000.5,
    energyWbpKwh: 32453.2,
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

test("returns Asia/Jakarta day range while keeping UTC timestamps", () => {
  const range = getFactoryDayRange(new Date("2026-09-15T18:30:00.000Z"))
  assert.equal(range.from.toISOString(), "2026-09-15T17:00:00.000Z")
  assert.equal(range.to.toISOString(), "2026-09-16T17:00:00.000Z")
})

test("returns Asia/Jakarta month range while keeping UTC timestamps", () => {
  const range = getFactoryMonthRange(new Date("2026-09-15T18:30:00.000Z"))
  assert.equal(range.from.toISOString(), "2026-08-31T17:00:00.000Z")
  assert.equal(range.to.toISOString(), "2026-09-30T17:00:00.000Z")
})

test("excludes baseline readings from displayed range", () => {
  const baseline = { id: "baseline", timestamp: Timestamp.fromMillis(1_000) }
  const displayed = { id: "displayed", timestamp: Timestamp.fromMillis(2_000) }
  const range = { from: new Date(2_000), to: new Date(3_000) }
  assert.deepEqual(filterHistoryToRange([baseline, displayed] as never, range), [displayed])
})

test("shows unavailable history KPI value after request failure", () => {
  assert.equal(getHistoryKpiValue(true, null, "1.00 kWh"), "-")
  assert.equal(getHistoryKpiValue(false, new Error("offline"), "1.00 kWh"), "Tidak tersedia")
  assert.equal(getHistoryKpiValue(false, null, "1.00 kWh"), "1.00 kWh")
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
