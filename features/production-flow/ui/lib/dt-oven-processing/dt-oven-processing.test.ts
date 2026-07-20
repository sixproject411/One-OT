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
  ["Line", "Metric", "Satuan", "01/07", "02/07", "Estimasi"],
  ["", "", "", "2026-07", "2026-07", ""],
  ["", "", "", 1, 2, ""],
  [20, "Rencana Produksi", "mnt", 915, 0, 2],
  ["", "Waktu Down Time", "mnt", 20, 0, 2],
  ["", "Jam Produksi Efektif", "mnt", 895, 0, 2],
  ["", "% Down Time", "%", 20 / 915 * 100, 0, 2],
  [21, "Rencana Produksi", "mnt", 0, 0, 5],
  ["", "Waktu Down Time", "mnt", 0, 30, 5],
  ["", "Jam Produksi Efektif", "mnt", 0, 0, 5],
  ["", "% Down Time", "%", 0, 0, 5],
])

assert.deepEqual(buildDtOvenProcessingPivotAoA(rows, { cutoffDay: 1 }), [
  ["Line", "Metric", "Satuan", "01/07", "Estimasi"],
  ["", "", "", "2026-07", ""],
  ["", "", "", 1, ""],
  [20, "Rencana Produksi", "mnt", 915, 2],
  ["", "Waktu Down Time", "mnt", 20, 2],
  ["", "Jam Produksi Efektif", "mnt", 895, 2],
  ["", "% Down Time", "%", 20 / 915 * 100, 2],
  [21, "Rencana Produksi", "mnt", 0, 5],
  ["", "Waktu Down Time", "mnt", 0, 5],
  ["", "Jam Produksi Efektif", "mnt", 0, 5],
  ["", "% Down Time", "%", 0, 5],
])

assert.equal(getDtOvenPercentTint(20 / 915 * 100, 2), "pct-bad")
assert.equal(getDtOvenPercentTint(0, 5), "pct-good")
assert.equal(getDtOvenPercentTint(0, null), null)

console.log("dt-oven-processing tests passed")
