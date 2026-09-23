import assert from "node:assert/strict"
import test from "node:test"
import { Timestamp } from "firebase/firestore"

import {
  filterDailyHistoryToRange,
  mergeDailyHistoryWithBaseline,
  mapPowerDailyHistoryDocument,
  normalizePowerDailyHistory,
  selectNewestValidDailyBaseline,
} from "@/features/power-monitoring/lib/history"
import { getFactoryMonthRange } from "@/features/power-monitoring/lib/history"
import { sumCumulativeEnergyConsumption } from "@/features/power-monitoring/lib/chart-data"

const validDailyReading = {
  timestamp: Timestamp.fromMillis(Date.parse("2026-09-15T06:00:00.000Z")),
  factoryDate: "2026-09-15",
  energyKwhDelivered: 128453.7,
  activePowerKw: 78.4,
  voltageAvg: 229.77,
  currentAvg: 122.67,
  powerFactor: 0.96,
  frequencyHz: 50.02,
  voltageThd: 2.1,
}

test("normalizes a valid raw daily history document", () => {
  assert.deepEqual(normalizePowerDailyHistory(validDailyReading), validDailyReading)
  assert.equal(mapPowerDailyHistoryDocument("20260915", validDailyReading)?.id, "20260915")
})

test("filters malformed daily history fields", () => {
  assert.equal(normalizePowerDailyHistory({ ...validDailyReading, factoryDate: "not-a-date" }), null)
  assert.equal(normalizePowerDailyHistory({ ...validDailyReading, activePowerKw: "78.4" }), null)
  assert.equal(mapPowerDailyHistoryDocument("bad", { factoryDate: "2026-09-15" }), null)
})

test("filters daily history by factory month rather than timestamp", () => {
  const range = getFactoryMonthRange(new Date("2026-09-15T00:00:00.000Z"))
  const readings = [
    { id: "august", ...validDailyReading, factoryDate: "2026-08-31", timestamp: Timestamp.fromMillis(range.from.getTime() + 1) },
    { id: "september", ...validDailyReading, factoryDate: "2026-09-15", timestamp: Timestamp.fromMillis(range.to.getTime() + 1) },
    { id: "october", ...validDailyReading, factoryDate: "2026-10-01", timestamp: Timestamp.fromMillis(range.to.getTime() - 1) },
  ]

  assert.deepEqual(filterDailyHistoryToRange(readings, range).map((reading) => reading.id), ["september"])
})

test("returns no readings for empty daily history", () => {
  assert.deepEqual(filterDailyHistoryToRange([], getFactoryMonthRange(new Date("2026-09-15T00:00:00.000Z"))), [])
})

test("selects newest valid baseline when newest candidate is malformed", () => {
  const candidates = [
    mapPowerDailyHistoryDocument("20260831", { ...validDailyReading, factoryDate: "2026-08-31" }),
    mapPowerDailyHistoryDocument("malformed", { ...validDailyReading, factoryDate: "2026-08-32" }),
    mapPowerDailyHistoryDocument("20260830", { ...validDailyReading, factoryDate: "2026-08-30" }),
  ].filter((reading): reading is NonNullable<typeof reading> => reading !== null)

  assert.equal(selectNewestValidDailyBaseline(candidates)?.factoryDate, "2026-08-31")
})

test("keeps daily baseline so month consumption includes the first delta", () => {
  const range = getFactoryMonthRange(new Date("2026-09-15T00:00:00.000Z"))
  const baseline = { ...validDailyReading, id: "baseline", factoryDate: "2026-08-31", timestamp: Timestamp.fromMillis(range.from.getTime() - 1), energyKwhDelivered: 100 }
  const firstInMonth = { ...validDailyReading, id: "first", factoryDate: "2026-09-01", timestamp: Timestamp.fromMillis(range.from.getTime() + 1), energyKwhDelivered: 110 }
  const secondInMonth = { ...validDailyReading, id: "second", factoryDate: "2026-09-02", timestamp: Timestamp.fromMillis(range.from.getTime() + 2), energyKwhDelivered: 120 }

  assert.equal(sumCumulativeEnergyConsumption(mergeDailyHistoryWithBaseline([baseline], [firstInMonth, secondInMonth])), 20)
})
