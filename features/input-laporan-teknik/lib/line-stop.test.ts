import assert from "node:assert/strict"
import test from "node:test"

import {
  calculateLineStopIntervalMinutes,
  calculateLineStopMinutesFromSheetCells,
  calculateTotalLineStopMinutes,
  formatLineStopColumn,
  normalizeLineStops,
  resolveTotalLineStopMinutes,
  validateLineStopEntry,
} from "./line-stop"

test("calculateLineStopIntervalMinutes menghitung durasi menit untuk format ISO dan spasi", () => {
  assert.equal(calculateLineStopIntervalMinutes("2026-11-21T08:10", "2026-11-21T09:00"), 50)
  assert.equal(calculateLineStopIntervalMinutes("2026-11-21 03:05", "2026-11-21 05:20"), 135)
  assert.equal(calculateLineStopIntervalMinutes("2026-11-21T09:00", "2026-11-21T08:00"), 0)
  assert.equal(calculateLineStopIntervalMinutes("", "2026-11-21T09:00"), 0)
})

test("validateLineStopEntry menolak input tidak berpasangan atau mundur", () => {
  assert.equal(validateLineStopEntry({ lineStop: "", lineStart: "" }).valid, true)
  assert.equal(validateLineStopEntry({ lineStop: "2026-11-21T08:00", lineStart: "2026-11-21T08:30" }).valid, true)
  assert.equal(validateLineStopEntry({ lineStop: "2026-11-21T08:00", lineStart: "" }).valid, false)
  assert.equal(validateLineStopEntry({ lineStop: "", lineStart: "2026-11-21T08:30" }).valid, false)
  assert.equal(validateLineStopEntry({ lineStop: "2026-11-21T09:00", lineStart: "2026-11-21T08:30" }).valid, false)
})

test("normalizeLineStops mendukung multi lineStops dan fallback ke field legacy", () => {
  assert.deepEqual(
    normalizeLineStops({
      lineStops: [
        { lineStop: "2026-11-21T08:00", lineStart: "2026-11-21T08:15" },
        { lineStop: "2026-11-21T09:00", lineStart: "2026-11-21T09:20" },
      ],
    }),
    [
      { lineStop: "2026-11-21T08:00", lineStart: "2026-11-21T08:15" },
      { lineStop: "2026-11-21T09:00", lineStart: "2026-11-21T09:20" },
    ]
  )

  assert.deepEqual(
    normalizeLineStops({
      lineStop: "2026-11-21 03:05",
      lineStart: "2026-11-21 05:20",
    }),
    [{ lineStop: "2026-11-21 03:05", lineStart: "2026-11-21 05:20" }]
  )

  assert.deepEqual(normalizeLineStops({}), [])
})

test("calculateTotalLineStopMinutes dan resolveTotalLineStopMinutes menjumlahkan seluruh kejadian", () => {
  const entries = [
    { lineStop: "2026-11-21T08:00", lineStart: "2026-11-21T08:15" },
    { lineStop: "2026-11-21T09:00", lineStart: "2026-11-21T09:20" },
  ]
  assert.equal(calculateTotalLineStopMinutes(entries), 35)
  assert.equal(resolveTotalLineStopMinutes({ lineStops: entries }), 35)
  assert.equal(resolveTotalLineStopMinutes({ lineStop: "2026-11-21 03:05", lineStart: "2026-11-21 05:20" }), 135)
  assert.equal(resolveTotalLineStopMinutes({}), 0)
})

test("formatLineStopColumn dan calculateLineStopMinutesFromSheetCells mendukung multi-baris", () => {
  const entries = [
    { lineStop: "2026-11-21T08:00", lineStart: "2026-11-21T08:15" },
    { lineStop: "2026-11-21T09:00", lineStart: "2026-11-21T09:20" },
  ]
  const stopCell = formatLineStopColumn(entries, "lineStop")
  const startCell = formatLineStopColumn(entries, "lineStart")

  assert.equal(stopCell, "2026-11-21T08:00\n2026-11-21T09:00")
  assert.equal(startCell, "2026-11-21T08:15\n2026-11-21T09:20")
  assert.equal(calculateLineStopMinutesFromSheetCells(stopCell, startCell), 35)
})
