import assert from "node:assert/strict"

import type { SanitizedSheetPreview } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { DEFAULT_DT_OVEN_EXCEL_FONT, isDtOvenExcelFont } from "@/features/production-flow/data/config/dt-oven-excel-font"
import {
  getDtOvenExcelCellNumberFormat,
  getDtOvenExcelCellValue,
  getDtOvenExcelColumnWidth,
  getDtOvenExcelCellAlignment,
  getDtOvenExportDataStartColumn,
  isDtOvenExcelCategoryCell,
} from "@/features/production-flow/ui/components/dt-oven-processing/dt-oven-excel-export"
import { getDisplayValue, type PreviewTableModel } from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import { applyBsColumnVisibility } from "@/features/production-flow/ui/lib/shared/monthly-cutoff"

import {
  buildDtOvenDateGroups,
  buildDtOvenExportAoA,
  applyDtOvenFixedColumnVisibility,
  buildDtOvenProcessingPivotAoA,
  buildDtOvenProcessingRows,
  filterDtOvenProcessingDisplayMode,
  filterDtOvenProcessingPivotByLine,
  getDtOvenCellTint,
  getDtOvenPercentTint,
} from "./dt-oven-processing"

const percentPreview = {
  worksheet: {},
  visibleRows: [0],
  visibleCols: [4],
} as SanitizedSheetPreview
const percentTableModel: PreviewTableModel = {
  aoa: [["Line 24", "% Down Time", "%", 2, 1.2346]],
  rowPosByActual: new Map([[0, 0]]),
  colPosByActual: new Map([[4, 4]]),
}

assert.equal(
  getDisplayValue(percentPreview, percentTableModel, 0, 4, "full", 2, 2, true),
  "1.23%",
)

const excelPercentAoa = [[], [], [], [], [], ["Line 20", "% Down Time", "%", 2, 1.23]]
assert.equal(getDtOvenExcelCellValue(excelPercentAoa, 5, 3), 0.02)
assert.equal(getDtOvenExcelCellNumberFormat(excelPercentAoa, 5, 3), "[$-en-US]0.00%")
assert.equal(getDtOvenExportDataStartColumn([0, 3, 4]), 2)

const periodColumnsAoa = [
  ["KPI", "", "", "", "P1", "P2", "P3", "P4"],
  ["KPI", "METRIC", "SATUAN", "ESTIMASI", "", "", "", ""],
  ["Line 20", "Rencana Produksi", "mnt", 5, 100, 200, 300, 400],
]
assert.deepEqual(
  applyBsColumnVisibility(periodColumnsAoa, {
    headerRowCount: 2,
    dataStartCol: 4,
    visibility: { daily: false, period: true, ytd: false, grand: false },
    selectedPeriods: [1, 3],
  }),
  [
    ["KPI", "", "", "", "P1", "P3"],
    ["KPI", "METRIC", "SATUAN", "ESTIMASI", "", ""],
    ["Line 20", "Rencana Produksi", "mnt", 5, 100, 300],
  ],
)
assert.equal(getDtOvenExcelColumnWidth([["Line 20", 2, new Date("2026-07-01T00:00:00Z")]], 2, 2), 12)
assert.equal(isDtOvenExcelCategoryCell([["Downtime Tidak Terencana"]], 0, 0), true)
assert.equal(isDtOvenExcelCategoryCell([["Downtime Tidak Terencana"]], 0, 1), false)
assert.equal(getDtOvenExcelCellAlignment([["Line 20"]], 0, 0).horizontal, "left")
assert.equal(getDtOvenExcelCellAlignment([["Total"]], 0, 0).horizontal, "left")
assert.equal(getDtOvenExcelCellAlignment([["Downtime Tidak Terencana"]], 0, 0).horizontal, "center")
assert.equal(DEFAULT_DT_OVEN_EXCEL_FONT, "Calibri")
assert.equal(isDtOvenExcelFont("Arial"), true)
assert.equal(isDtOvenExcelFont("Inter"), false)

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

assert.deepEqual(pivotAoa.slice(0, 5), [
  ["KPI", "", "", "JUL'26", new Date("2026-07-01T00:00:00Z"), new Date("2026-07-02T00:00:00Z"), "P1", "", "GRAND"],
  ["KPI", "METRIC", "SATUAN", "ESTIMASI", "RB", "KM", "", "YTD P1", "TOTAL"],
  ["UPA WAFER", "", "", "", "", "", "", "", ""],
  ["SITE : PANDAAN", "", "", "", "", "", "", "", ""],
  ["Downtime Tidak Terencana", "", "", "", "", "", "", "", ""],
])
assert.deepEqual(pivotAoa[5], ["Line 20", "Rencana Produksi", "mnt", 2, 915, 0, 915, 915, 915])
assert.deepEqual(pivotAoa[6], ["Line 20", "Waktu Down Time", "mnt", 2, 20, 0, 20, 20, 20])
assert.deepEqual(pivotAoa.slice(-4), [
  ["Total", "Rencana Produksi", "mnt", "", 915, 0, 915, 915, 915],
  ["Total", "Waktu Down Time", "mnt", "", 20, 30, 50, 50, 50],
  ["Total", "Jam Produksi Efektif", "mnt", "", 895, 0, 895, 895, 895],
  ["Total", "% Down Time", "%", "", 20 / 915 * 100, 0, 50 / 915 * 100, 50 / 915 * 100, 50 / 915 * 100],
])
assert.equal(buildDtOvenProcessingPivotAoA(rows, { totalEstimation: 3 }).at(-1)?.[3], 3)
assert.equal(getDtOvenCellTint(pivotAoa, pivotAoa.length - 1, 0), "total")
assert.equal(getDtOvenCellTint(pivotAoa, pivotAoa.length - 1, 3), "total")
const totalEstimatedPivotAoa = buildDtOvenProcessingPivotAoA(rows, { totalEstimation: 3 })
assert.equal(getDtOvenCellTint(totalEstimatedPivotAoa, totalEstimatedPivotAoa.length - 1, 4), "pct-good")

// YTD labels must be on row 1 (dayHeaders), not row 0 (dateHeaders)
assert.deepEqual(pivotAoa[0]?.slice(6, 8), ["P1", ""])
assert.deepEqual(pivotAoa[1]?.slice(6, 8), ["", "YTD P1"])

/* Legacy header assertions replaced by Copy-style assertions above.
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
*/

assert.deepEqual(buildDtOvenProcessingPivotAoA(rows, { cutoffDay: 1 }).slice(0, 5), [
  ["KPI", "", "", "JUL'26", new Date("2026-07-01T00:00:00Z"), "P1", "", "GRAND"],
  ["KPI", "METRIC", "SATUAN", "ESTIMASI", "RB", "", "YTD P1", "TOTAL"],
  ["UPA WAFER", "", "", "", "", "", "", ""],
  ["SITE : PANDAAN", "", "", "", "", "", "", ""],
  ["Downtime Tidak Terencana", "", "", "", "", "", "", ""],
])

assert.equal(getDtOvenPercentTint(20 / 915 * 100, 2), "pct-bad")
assert.equal(getDtOvenPercentTint(0, 5), "pct-zero")
assert.equal(getDtOvenPercentTint(1, 5), "pct-good")
assert.equal(getDtOvenPercentTint(5, 5), "pct-equal")
assert.equal(getDtOvenPercentTint(0, null), "pct-zero")

// Row tint class tests
import { getDtOvenRowTintClass } from "./dt-oven-processing"

assert.equal(getDtOvenRowTintClass("header-light"), "[background-color:var(--dt-row-header-light-bg)] [color:var(--dt-row-header-light-text)]")
assert.equal(getDtOvenRowTintClass("header-medium"), "[background-color:var(--dt-row-header-medium-bg)] [color:var(--dt-row-header-medium-text)] font-medium")
assert.equal(getDtOvenRowTintClass("total"), "[background-color:var(--dt-row-total-bg)] [color:var(--dt-row-total-text)] font-semibold")
assert.equal(getDtOvenRowTintClass("subtotal"), "[background-color:var(--dt-row-subtotal-bg)] [color:var(--dt-row-subtotal-text)] font-medium")
assert.equal(getDtOvenRowTintClass("none"), "")

// Row tint mapping from Copy-style header (5 rows)
const pivot = buildDtOvenProcessingPivotAoA(rows)
// Row 0 = date and aggregate headers
// Row 1 = KPI/METRIC/SATUAN/ESTIMASI and weekday codes
// Row 2-3 = UPA WAFER and SITE : PANDAAN
// Row 4 = Downtime Tidak Terencana category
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
assert.deepEqual(weightedPivotAoa[0], ["KPI", "", "", "JUL'26", new Date("2026-07-01T00:00:00Z"), new Date("2026-07-02T00:00:00Z"), new Date("2026-07-05T00:00:00Z"), "P1", "", "GRAND"])
assert.deepEqual(weightedPivotAoa[5], ["Line 20", "Rencana Produksi", "mnt", 5, 900, 600, 500, 2000, 2000, 2000])
assert.deepEqual(weightedPivotAoa[6], ["Line 20", "Waktu Down Time", "mnt", 5, 90, 0, 100, 190, 190, 190])
assert.deepEqual(weightedPivotAoa[8], ["Line 20", "% Down Time", "%", 5, 10, 0, 20, 9.5, 9.5, 9.5])

const twoPeriodRows = buildDtOvenProcessingRows([
  ["Tanggal", "Line", "Rencana Produksi (menit)", "Waktu Down Time (menit)", "Jam Produksi Efektif (menit)"],
  ["2026-07-01", 20, 900, 90, 810],
  ["2026-07-05", 20, 900, 45, 855],
  ["2026-07-06", 20, 900, 135, 765],
], { 20: 5 })
assert.deepEqual(
  buildDtOvenProcessingPivotAoA(twoPeriodRows, { columnLayout: "flat" })[0],
  ["KPI", "", "", "JUL'26", new Date("2026-07-01T00:00:00Z"), new Date("2026-07-05T00:00:00Z"), new Date("2026-07-06T00:00:00Z"), "P1", "P2", "", "", "GRAND"],
)
const flatPivotAoa = buildDtOvenProcessingPivotAoA(twoPeriodRows, { columnLayout: "flat" })
assert.deepEqual(flatPivotAoa[0]?.slice(8, 11), ["P2", "", ""])
assert.deepEqual(flatPivotAoa[1]?.slice(8, 11), ["", "YTD P1", "YTD P2"])

assert.equal(filterDtOvenProcessingDisplayMode(weightedPivotAoa, "values").length, 11)
assert.equal(filterDtOvenProcessingDisplayMode(weightedPivotAoa, "percent").length, 7)
assert.equal(filterDtOvenProcessingDisplayMode(weightedPivotAoa, "percent")[5]?.[1], "% Down Time")
assert.equal(filterDtOvenProcessingDisplayMode(weightedPivotAoa, "values").filter((row) => row[0] === "Total").length, 3)
assert.equal(filterDtOvenProcessingDisplayMode(weightedPivotAoa, "percent").filter((row) => row[0] === "Total").length, 1)
assert.equal(filterDtOvenProcessingPivotByLine(filterDtOvenProcessingDisplayMode(weightedPivotAoa, "percent"), 20).length, 7)
assert.equal(filterDtOvenProcessingPivotByLine(pivotAoa, 20).at(-1)?.[0], "Total")
assert.equal(buildDtOvenExportAoA(weightedPivotAoa, "day")[0]?.[4], "1")
assert.equal(buildDtOvenExportAoA(weightedPivotAoa, "month")[0]?.[4], "07")

assert.deepEqual(
  applyDtOvenFixedColumnVisibility([
    ["KPI", "METRIC", "SATUAN", "ESTIMASI", "P1"],
    ["Line 20", "Rencana Produksi", "mnt", 5, 2000],
  ], { metric: false, satuan: true }),
  [
    ["KPI", "SATUAN", "ESTIMASI", "P1"],
    ["Line 20", "mnt", 5, 2000],
  ],
)

console.log("dt-oven-processing tests passed")
