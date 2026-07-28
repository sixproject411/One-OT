import assert from "node:assert/strict"

import type { DowntimeSavedDocument } from "@/features/production-flow/data/downtime/downtime-firestore"

import { buildDowntimeProcessingRows, buildDowntimeProductLookup } from "./downtime-processing"

const productLookup = buildDowntimeProductLookup([
  ["TGL", "", "", "2026-07-01", "2026-07-02"],
  ["HARI", "", "", "RB", "KM"],
  ["LINE", "ITEM NO", "ITEM", "", ""],
  ["20", "100", "WAFER COKLAT", 100, 0],
  ["20", "101", "WAFER STROBERI", 25, 50],
])

assert.deepEqual(productLookup.get("2026-07-01:20"), ["WAFER COKLAT", "WAFER STROBERI"])
assert.deepEqual(productLookup.get("2026-07-02:20"), ["WAFER STROBERI"])

const downtimeDocuments = [{
  aoa: [
    ["Tanggal", "Shift", "Line"],
    [1, 1, 20],
  ],
  metadata: {
    fileName: "downtime.xlsx",
    presetId: "downtime",
    monthKey: "2026-07",
    weekMode: "auto",
    sheetName: "Oven",
    rowCount: 2,
    colCount: 3,
  },
  savedAt: null,
  savedBy: null,
}] as unknown as DowntimeSavedDocument[]

assert.equal(
  buildDowntimeProcessingRows(downtimeDocuments, productLookup)[0]?.produk,
  "WAFER COKLAT, WAFER STROBERI",
)

const effectiveProductionDocuments = [{
  aoa: [
    ["Tanggal", "Shift", "Line"],
    [1, 1, 20, "", "", "", "", "", "", "", "", "", "", "", "", "", "06:00-07:00"],
    [1, 1, 20, "", "", "", "", "", "", "", "", "", "", "", "", "", "10:00-10:30"],
    [1, 1, 20],
    [4, 1, 20, "", "", "", "", "", "", "", "", "", "", "", "", "", "08:00-08:50"],
  ],
  metadata: {
    fileName: "downtime.xlsx",
    presetId: "downtime",
    monthKey: "2026-07",
    weekMode: "auto",
    sheetName: "Oven",
    rowCount: 5,
    colCount: 17,
  },
  savedAt: null,
  savedBy: null,
}] as unknown as DowntimeSavedDocument[]

const effectiveProductionRows = buildDowntimeProcessingRows(effectiveProductionDocuments)
assert.equal(effectiveProductionRows[0]?.effectiveProductionMinutes, 390)
assert.equal(effectiveProductionRows[1]?.effectiveProductionMinutes, 390)
assert.equal(effectiveProductionRows[2]?.effectiveProductionMinutes, 390)
assert.equal(effectiveProductionRows[3]?.effectiveProductionMinutes, 250)

console.log("downtime-processing tests passed")
