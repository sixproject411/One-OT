import assert from "node:assert/strict"

import * as XLSX from "xlsx-js-style"

import { extractLhpCodingGrRows } from "./presets/lhp-input-fg-extractor"
import { findSheet } from "./xlsx-sheet-utils"

const workbook = XLSX.utils.book_new()
const codingGrSheet = XLSX.utils.aoa_to_sheet([["Coding gr"]])
XLSX.utils.book_append_sheet(workbook, codingGrSheet, "Coding gr")

assert.equal(findSheet(workbook, "Coding gr"), codingGrSheet)
assert.equal(findSheet(workbook, "coding gr"), codingGrSheet)
assert.equal(findSheet(workbook, "missing"), undefined)

void (async () => {
  const codingGrWorkbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(
    codingGrWorkbook,
    XLSX.utils.aoa_to_sheet([
      ["Nama Barang To Be", "Deskripsi", "Gramasi", "Pack/Ctn", "Kg/Ctn"],
      ["1216-1014001001", "WF Popcorn", 38, 60, 2.28],
    ]),
    "CODING GR",
  )

  assert.deepEqual(await extractLhpCodingGrRows(codingGrWorkbook), [
    { namaBarangToBe: "1216-1014001001", description: "WF Popcorn", gramasi: 38, packCtn: 60, kgCtn: 2.28 },
  ])

  console.log("xlsx-sheet-utils tests passed")
})()
