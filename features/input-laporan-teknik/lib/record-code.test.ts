import assert from "node:assert/strict"
import test from "node:test"

import { buildRecordCode, jamKerjaCode } from "./record-code"

function input(overrides: Partial<Parameters<typeof buildRecordCode>[1]> = {}): Parameters<typeof buildRecordCode>[1] {
  return {
    dateTime: "2026-11-22T07:30",
    jamKerja: "Shift 1",
    timKerja: "Tim 18",
    line: "Line 18",
    machineCode: "Giling Gula",
    nomorMesin: "88",
    kategori: "kerusakan-mekanik",
    ...overrides,
  }
}

test("kode downtime menyisipkan kode jam kerja setelah tanggal", () => {
  const code = buildRecordCode("lkm", input())

  assert.equal(code, "lkm-221126-s1-18-giling gula-88-mekanik")
})

test("kode PM mengikuti pola yang sama", () => {
  const code = buildRecordCode("pm", input({ jamKerja: "Shift 2", kategori: "" }))

  assert.equal(code, "pm-221126-s2-18-giling gula-88-")
})

test("kode LKT mengikuti pola PM", () => {
  const code = buildRecordCode("lkt", input({ jamKerja: "Shift 3", kategori: "" }))

  assert.equal(code, "lkt-221126-s3-18-giling gula-88-")
})

test("kode shift mengikuti jam kerja", () => {
  assert.equal(jamKerjaCode("Shift 1", "2026-11-22T07:30"), "s1")
  assert.equal(jamKerjaCode("Shift 2", "2026-11-22T15:30"), "s2")
  assert.equal(jamKerjaCode("Shift 3", "2026-11-22T23:30"), "s3")
  assert.equal(jamKerjaCode("Non Shift", "2026-11-22T07:30"), "ns")
})

test("jam kerja kosong diambil dari waktu kejadian", () => {
  assert.equal(jamKerjaCode("", "2026-11-22T15:30"), "s2")
})

test("tanggal invalid tidak menghasilkan kode", () => {
  assert.equal(buildRecordCode("lkm", input({ dateTime: "bukan tanggal" })), "")
})
