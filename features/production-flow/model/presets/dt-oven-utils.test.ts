import assert from "node:assert/strict"

import * as XLSX from "xlsx-js-style"

import { buildDtOvenAoA, parseDtOvenSheet } from "./dt-oven-utils"

function createDtOvenWorkbook(): XLSX.WorkBook {
  const worksheet = XLSX.utils.aoa_to_sheet([
    ["LAPORAN DOWN TIME TEKNIK WAFER - PANDAAN"],
    ["Periode", new Date(2026, 6, 1)],
    [],
    [],
    ["Line", "Keterangan", "", new Date(2026, 6, 1), new Date(2026, 6, 2)],
    [],
    ["Line 20", "Rencana Produksi (menit)", "", 480, 0],
    ["", "Waktu Down Time (menit)", "", 20, 0],
    ["", "Jam Produksi Efektif (menit)", "", 460, 0],
    ["", "% Down Time (%)", "", 20 / 480, 0],
    ["Line 21", "Rencana Produksi (menit)", "", 0, 960],
    ["", "Waktu Down Time (menit)", "", 0, 360],
    ["", "Jam Produksi Efektif (menit)", "", 0, 600],
    ["", "% Down Time (%)", "", 0, 360 / 960],
  ])
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, "DT Oven")
  return workbook
}

const rows = parseDtOvenSheet(createDtOvenWorkbook())

assert.equal(rows.length, 4)
assert.deepEqual(rows[0], {
  dateKey: "2026-07-01",
  line: 20,
  rencanaProduksiMinutes: 480,
  downtimeMinutes: 20,
  effectiveProductionMinutes: 460,
})
assert.deepEqual(rows[3], {
  dateKey: "2026-07-02",
  line: 21,
  rencanaProduksiMinutes: 960,
  downtimeMinutes: 360,
  effectiveProductionMinutes: 600,
})

assert.deepEqual(buildDtOvenAoA(rows).at(0), [
  "Tanggal",
  "Line",
  "Rencana Produksi (menit)",
  "Waktu Down Time (menit)",
  "Jam Produksi Efektif (menit)",
])

const shiftedDateWorkbook = createDtOvenWorkbook()
const shiftedDateSheet = shiftedDateWorkbook.Sheets["DT Oven"]
shiftedDateSheet.D5 = { t: "d", v: new Date("2026-06-30T16:59:56.000Z") }
shiftedDateSheet.E5 = { t: "d", v: new Date("2026-07-01T16:59:56.000Z") }
const shiftedDateRows = parseDtOvenSheet(shiftedDateWorkbook)

assert.equal(shiftedDateRows[0]?.dateKey, "2026-07-01")
assert.equal(shiftedDateRows.at(-1)?.dateKey, "2026-07-02")

console.log("dt-oven-utils tests passed")
