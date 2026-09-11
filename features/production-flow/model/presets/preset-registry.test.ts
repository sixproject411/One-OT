import assert from "node:assert/strict"

import * as XLSX from "xlsx-js-style"

import { detectPreset, isSlotPresetWorkbook } from "./preset-registry"

const workbook = XLSX.utils.book_new()
const entryHeader = Array.from({ length: 41 }, () => "")
entryHeader[3] = "Tanggal"
entryHeader[4] = "Line"
entryHeader[5] = "Item No."
entryHeader[6] = "Description"
entryHeader[8] = "Shift"
entryHeader[9] = "Regu"
entryHeader[40] = "OEE"

XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([entryHeader]), "Entry")
XLSX.utils.book_append_sheet(
  workbook,
  XLSX.utils.aoa_to_sheet([["Tgl", "Line", "Resources", "Item No", "Description", "Actual Qty"]]),
  "INPUT FG",
)

assert.equal(detectPreset(workbook), "lhp-input-fg")
assert.equal(isSlotPresetWorkbook(workbook, "oee-entry"), true)
assert.equal(isSlotPresetWorkbook(workbook, "lhp-input-fg"), true)

const rpWorkbook = XLSX.utils.book_new()
XLSX.utils.book_append_sheet(
  rpWorkbook,
  XLSX.utils.aoa_to_sheet([["RENCANA PRODUKSI HARIAN"]]),
  "RP September 26",
)
XLSX.utils.book_append_sheet(rpWorkbook, XLSX.utils.aoa_to_sheet([["catatan"]]), "Sheet1")

assert.equal(detectPreset(rpWorkbook), "oee-report")
assert.equal(isSlotPresetWorkbook(rpWorkbook, "rp-wafer"), true)

console.log("preset-registry slot validation tests passed")
