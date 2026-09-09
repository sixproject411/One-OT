import assert from "node:assert/strict"
import test from "node:test"

import {
  formatMonthKeyId,
  formatTanggalId,
  parseDateInputValue,
  toDateInputValue,
} from "@/features/apar-management/lib/date-input"

test("formats date as Indonesian short date", () => {
  assert.equal(formatTanggalId(new Date(2026, 7, 26)), "26 Agt 2026")
})

test("round-trips yyyy-MM-dd without timezone shift", () => {
  const parsed = parseDateInputValue("2026-08-26")
  assert.ok(parsed instanceof Date)
  assert.equal(toDateInputValue(parsed), "2026-08-26")
})

test("rejects malformed date input", () => {
  assert.equal(parseDateInputValue(""), undefined)
  assert.equal(parseDateInputValue("26-08-2026"), undefined)
  assert.equal(parseDateInputValue("2026-13-40"), undefined)
})

test("formats month key as Indonesian long month", () => {
  assert.equal(formatMonthKeyId("2026-08"), "Agustus 2026")
  assert.equal(formatMonthKeyId("bulan"), "")
})
