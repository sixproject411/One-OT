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

console.log("downtime-processing tests passed")
