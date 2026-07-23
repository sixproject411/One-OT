import assert from "node:assert/strict"

import {
  buildDtOvenDateGroups,
  buildDtOvenExportAoA,
  buildDtOvenProcessingPivotAoA,
  buildDtOvenProcessingRows,
  filterDtOvenProcessingDisplayMode,
  filterDtOvenProcessingPivotByLine,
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
  ["Line", "Metric", "Satuan", "Estimasi", "01/07", "02/07", "P1", "YTD P1", "GRAND"],
  ["", "", "", "", "2026-07", "2026-07", "2026-07", "2026-07", "2026-07"],
  ["", "", "", "DOWN TIME OVEN", "", "", "", "", ""],
  ["", "", "", "SITE: PANDAAN", "", "", "", "", ""],
  ["", "", "", "", 1, 2, "P1", "YTD P1", "GRAND"],
  [20, "Rencana Produksi", "mnt", 2, 915, 0, 915, 915, 915],
  ["", "Waktu Down Time", "mnt", 2, 20, 0, 20, 20, 20],
  ["", "Jam Produksi Efektif", "mnt", 2, 895, 0, 895, 895, 895],
  ["", "% Down Time", "%", 2, 20 / 915 * 100, 0, 20 / 915 * 100, 20 / 915 * 100, 20 / 915 * 100],
  [21, "Rencana Produksi", "mnt", 5, 0, 0, 0, 0, 0],
  ["", "Waktu Down Time", "mnt", 5, 0, 30, 30, 30, 30],
  ["", "Jam Produksi Efektif", "mnt", 5, 0, 0, 0, 0, 0],
  ["", "% Down Time", "%", 5, 0, 0, 0, 0, 0],
])

assert.deepEqual(buildDtOvenProcessingPivotAoA(rows, { cutoffDay: 1 }), [
  ["Line", "Metric", "Satuan", "Estimasi", "01/07", "P1", "YTD P1", "GRAND"],
  ["", "", "", "", "2026-07", "2026-07", "2026-07", "2026-07"],
  ["", "", "", "DOWN TIME OVEN", "", "", "", ""],
  ["", "", "", "SITE: PANDAAN", "", "", "", ""],
  ["", "", "", "", 1, "P1", "YTD P1", "GRAND"],
  [20, "Rencana Produksi", "mnt", 2, 915, 915, 915, 915],
  ["", "Waktu Down Time", "mnt", 2, 20, 20, 20, 20],
  ["", "Jam Produksi Efektif", "mnt", 2, 895, 895, 895, 895],
  ["", "% Down Time", "%", 2, 20 / 915 * 100, 20 / 915 * 100, 20 / 915 * 100, 20 / 915 * 100],
  [21, "Rencana Produksi", "mnt", 5, 0, 0, 0, 0],
  ["", "Waktu Down Time", "mnt", 5, 0, 0, 0, 0],
  ["", "Jam Produksi Efektif", "mnt", 5, 0, 0, 0, 0],
  ["", "% Down Time", "%", 5, 0, 0, 0, 0],
])

assert.equal(getDtOvenPercentTint(20 / 915 * 100, 2), "pct-bad")
assert.equal(getDtOvenPercentTint(0, 5), "pct-good")
assert.equal(getDtOvenPercentTint(5, 5), "pct-equal")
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

const weightedRows = buildDtOvenProcessingRows([
  ["Tanggal", "Line", "Rencana Produksi (menit)", "Waktu Down Time (menit)", "Jam Produksi Efektif (menit)"],
  ["2026-07-01", 20, 900, 90, 810],
  ["2026-07-02", 20, 600, 0, 600],
  ["2026-07-05", 20, 500, 100, 400],
], { 20: 5 })

assert.deepEqual(buildDtOvenDateGroups(weightedRows.map((row) => row.dateKey)), [
  { periodIndex: 1, dateIndexes: [0, 1, 2] },
])

const weightedPivotAoa = buildDtOvenProcessingPivotAoA(weightedRows)
assert.deepEqual(weightedPivotAoa[0], ["Line", "Metric", "Satuan", "Estimasi", "01/07", "02/07", "05/07", "P1", "YTD P1", "GRAND"])
assert.deepEqual(weightedPivotAoa[5], [20, "Rencana Produksi", "mnt", 5, 900, 600, 500, 2000, 2000, 2000])
assert.deepEqual(weightedPivotAoa[6], ["", "Waktu Down Time", "mnt", 5, 90, 0, 100, 190, 190, 190])
assert.deepEqual(weightedPivotAoa[8], ["", "% Down Time", "%", 5, 10, 0, 20, 9.5, 9.5, 9.5])

assert.equal(filterDtOvenProcessingDisplayMode(weightedPivotAoa, "values").length, 8)
assert.equal(filterDtOvenProcessingDisplayMode(weightedPivotAoa, "percent").length, 6)
assert.equal(filterDtOvenProcessingDisplayMode(weightedPivotAoa, "percent")[5]?.[1], "% Down Time")
assert.equal(filterDtOvenProcessingPivotByLine(filterDtOvenProcessingDisplayMode(weightedPivotAoa, "percent"), 20).length, 6)
assert.equal(buildDtOvenExportAoA(weightedPivotAoa, "day")[0]?.[4], "1")
assert.equal(buildDtOvenExportAoA(weightedPivotAoa, "month")[0]?.[4], "07")

console.log("dt-oven-processing tests passed")
