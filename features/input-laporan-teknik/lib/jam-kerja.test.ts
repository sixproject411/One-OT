import assert from "node:assert/strict"
import test from "node:test"

import type { LaporanTeknik, TechnicalRecordData } from "../model/types"
import {
  getJamKerjaFromTime,
  isJamKerjaValue,
  normalizeJamKerja,
  resolveReportJamKerja,
} from "./jam-kerja"

function reportWith(recordData: TechnicalRecordData, tanggal?: Date) {
  return {
    recordData,
    tanggalKejadian: tanggal ? { toDate: () => tanggal } : null,
  } as unknown as LaporanTeknik
}

test("jam kerja otomatis mengikuti batas shift", () => {
  assert.equal(getJamKerjaFromTime("2026-11-21T05:59"), "Shift 3")
  assert.equal(getJamKerjaFromTime("2026-11-21T06:00"), "Shift 1")
  assert.equal(getJamKerjaFromTime("2026-11-21T13:59"), "Shift 1")
  assert.equal(getJamKerjaFromTime("2026-11-21T14:00"), "Shift 2")
  assert.equal(getJamKerjaFromTime("2026-11-21T21:59"), "Shift 2")
  assert.equal(getJamKerjaFromTime("2026-11-21T22:00"), "Shift 3")
  assert.equal(getJamKerjaFromTime("tanggal salah"), "Shift 1")
})

test("normalisasi menerima huruf dan spasi bebas", () => {
  assert.equal(normalizeJamKerja("  shift 1 "), "Shift 1")
  assert.equal(normalizeJamKerja("NON SHIFT"), "Non Shift")
  assert.equal(normalizeJamKerja("Shift 4"), "")
  assert.equal(normalizeJamKerja(undefined), "")
})

test("laporan baru memakai jamKerja, laporan lama tetap terbaca dari shift", () => {
  assert.equal(
    resolveReportJamKerja(reportWith({ jamKerja: "Non Shift", shift: "Shift 2" })),
    "Non Shift"
  )
  assert.equal(resolveReportJamKerja(reportWith({ shift: "Shift 3" })), "Shift 3")
  assert.equal(resolveReportJamKerja(reportWith({ shift: "non shift" })), "Non Shift")
  assert.equal(resolveReportJamKerja(reportWith({ timKerja: "Shift 2" })), "Shift 2")
  assert.equal(
    resolveReportJamKerja(reportWith({}, new Date("2026-11-21T08:00"))),
    "Shift 1"
  )
  assert.equal(resolveReportJamKerja(reportWith({})), "")
})

test("nilai jam kerja tidak dianggap sebagai tim kerja", () => {
  assert.equal(isJamKerjaValue("Shift 1"), true)
  assert.equal(isJamKerjaValue("non shift"), true)
  assert.equal(isJamKerjaValue("Repair"), false)
  assert.equal(isJamKerjaValue(undefined), false)
})
