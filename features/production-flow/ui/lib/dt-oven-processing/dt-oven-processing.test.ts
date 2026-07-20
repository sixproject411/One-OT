import assert from "node:assert/strict"

import {
  buildDtOvenProcessingPivotAoA,
  buildDtOvenProcessingRows,
  getDtOvenPercentTint,
} from "./dt-oven-processing"

const rows = buildDtOvenProcessingRows([
  ["Tanggal", "Line", "Rencana Produksi (menit)", "Waktu Down Time (menit)", "Jam Produksi Efektif (menit)"],
  ["2026-07-01", 20, 915, 20, 895],
  ["2026-07-02", 21, 0, 30, 0],
], { 20: 2, 21: 5 })

assert.deepEqual(rows, [
  {
    dateKey: "2026-07-01",
    line: 20,
    rencanaProduksiMinutes: 915,
    downtimeMinutes: 20,
    effectiveProductionMinutes: 895,
    downtimePercent: 20 / 915 * 100,
    estimationPercent: 2,
  },
  {
    dateKey: "2026-07-02",
    line: 21,
    rencanaProduksiMinutes: 0,
    downtimeMinutes: 30,
    effectiveProductionMinutes: 0,
    downtimePercent: 0,
    estimationPercent: 5,
  },
])

const pivotAoa = buildDtOvenProcessingPivotAoA(rows)

assert.deepEqual(pivotAoa, [
  ["Line", "Metric", "Satuan", "Estimasi", "01/07", "02/07"],
  ["", "", "", "", "2026-07", "2026-07"],
  ["", "", "", "DOWN TIME OVEN", "", ""],
  ["", "", "", "SITE: PANDAAN", "", ""],
  ["", "", "", "", 1, 2],
  [20, "Rencana Produksi", "mnt", 2, 915, 0],
  ["", "Waktu Down Time", "mnt", 2, 20, 0],
  ["", "Jam Produksi Efektif", "mnt", 2, 895, 0],
  ["", "% Down Time", "%", 2, 20 / 915 * 100, 0],
  [21, "Rencana Produksi", "mnt", 5, 0, 0],
  ["", "Waktu Down Time", "mnt", 5, 0, 30],
  ["", "Jam Produksi Efektif", "mnt", 5, 0, 0],
  ["", "% Down Time", "%", 5, 0, 0],
])

assert.deepEqual(buildDtOvenProcessingPivotAoA(rows, { cutoffDay: 1 }), [
  ["Line", "Metric", "Satuan", "Estimasi", "01/07"],
  ["", "", "", "", "2026-07"],
  ["", "", "", "DOWN TIME OVEN", ""],
  ["", "", "", "SITE: PANDAAN", ""],
  ["", "", "", "", 1],
  [20, "Rencana Produksi", "mnt", 2, 915],
  ["", "Waktu Down Time", "mnt", 2, 20],
  ["", "Jam Produksi Efektif", "mnt", 2, 895],
  ["", "% Down Time", "%", 2, 20 / 915 * 100],
  [21, "Rencana Produksi", "mnt", 5, 0],
  ["", "Waktu Down Time", "mnt", 5, 0],
  ["", "Jam Produksi Efektif", "mnt", 5, 0],
  ["", "% Down Time", "%", 5, 0],
])

assert.equal(getDtOvenPercentTint(20 / 915 * 100, 2), "pct-bad")
assert.equal(getDtOvenPercentTint(0, 5), "pct-good")
assert.equal(getDtOvenPercentTint(0, null), null)

// Row tint class tests
import { getDtOvenRowTintClass } from "./dt-oven-processing"

assert.equal(getDtOvenRowTintClass("header-light"), "[background-color:var(--dt-row-header-light-bg)] [color:var(--dt-row-header-light-text)]")
assert.equal(getDtOvenRowTintClass("header-medium"), "[background-color:var(--dt-row-header-medium-bg)] [color:var(--dt-row-header-medium-text)] font-medium")
assert.equal(getDtOvenRowTintClass("total"), "[background-color:var(--dt-row-total-bg)] [color:var(--dt-row-total-text)] font-semibold")
assert.equal(getDtOvenRowTintClass("subtotal"), "[background-color:var(--dt-row-subtotal-bg)] [color:var(--dt-row-subtotal-text)] font-medium")
assert.equal(getDtOvenRowTintClass("none"), "")

// Row tint mapping from pivot AoA (5 header rows)
const pivot = buildDtOvenProcessingPivotAoA(rows)
// Row 0 = header-light (Line|Metric|Satuan|Estimasi|dates)
// Row 1 = header-medium (month labels)
// Row 2 = header-light (title "DOWN TIME OVEN")
// Row 3 = header-light (title "SITE: PANDAAN")
// Row 4 = header-medium (day numbers)
// Row 5+ = data rows (no tint)
const expectedRowTints = pivot.map((_, rowIndex) => {
  if (rowIndex === 0) return getDtOvenRowTintClass("header-light")
  if (rowIndex === 1) return getDtOvenRowTintClass("header-medium")
  if (rowIndex <= 3) return getDtOvenRowTintClass("header-light")
  if (rowIndex === 4) return getDtOvenRowTintClass("header-medium")
  return ""
})
assert.equal(expectedRowTints[0], "[background-color:var(--dt-row-header-light-bg)] [color:var(--dt-row-header-light-text)]")
assert.equal(expectedRowTints[1], "[background-color:var(--dt-row-header-medium-bg)] [color:var(--dt-row-header-medium-text)] font-medium")
assert.equal(expectedRowTints[2], "[background-color:var(--dt-row-header-light-bg)] [color:var(--dt-row-header-light-text)]")
assert.equal(expectedRowTints[3], "[background-color:var(--dt-row-header-light-bg)] [color:var(--dt-row-header-light-text)]")
assert.equal(expectedRowTints[4], "[background-color:var(--dt-row-header-medium-bg)] [color:var(--dt-row-header-medium-text)] font-medium")
assert.equal(expectedRowTints[5], "") // first data row = no tint

console.log("dt-oven-processing tests passed")
