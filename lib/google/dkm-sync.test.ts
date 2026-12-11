import assert from "node:assert/strict"
import test from "node:test"

import {
  buildDkmDriveFileName,
  buildDkmSheetRow,
  colIndexToLetter,
  DKM_SHEET_HEADERS,
  type DkmSyncReport,
} from "./dkm-sync"

test("colIndexToLetter maps column indexes accurately", () => {
  assert.equal(colIndexToLetter(0), "A")
  assert.equal(colIndexToLetter(23), "X")
  assert.equal(colIndexToLetter(25), "Z")
  assert.equal(colIndexToLetter(26), "AA")
})

test("buildDkmDriveFileName prefixes with dkm nomor and extension", () => {
  assert.equal(
    buildDkmDriveFileName(
      { id: "abc12345", nomorDkm: "dkm-111226-001" },
      { name: "foto-mesin.PNG", contentType: "image/png" },
      0
    ),
    "dkm-111226-001-foto-1.png"
  )
})

test("buildDkmSheetRow updates stage columns while preserving hidden ID column", () => {
  const base: DkmSyncReport = {
    id: "doc-dkm-99",
    nomorLaporan: "DKM-202612-DKM99",
    nomorDkm: "dkm-111226-001",
    kodeDkm: "dkm-111226-s1-produk-l09-oven-01",
    tanggalKejadian: new Date("2026-12-11T09:00:00+07:00"),
    divisi: "Produksi",
    line: "Line 09",
    namaMesin: "Oven",
    nomorMesin: "01",
    uraianKendala: "Bearing bunyi kasar",
    stage: "pengecekan_teknik",
    stageNumber: 2,
    createdByName: "Budi",
    catatanTeknik: "Bearing aus perlu ganti",
    stageHistory: {
      input_laporan: { at: new Date("2026-12-11T09:05:00+07:00"), byName: "Budi" },
      pengecekan_teknik: { at: new Date("2026-12-11T10:00:00+07:00"), byName: "Andi" },
    },
  }

  const rowStage2 = buildDkmSheetRow(base)
  assert.equal(rowStage2.length, DKM_SHEET_HEADERS.length)
  assert.equal(rowStage2[9], "2. Pengecekan Tim Teknik")
  assert.equal(rowStage2[10], 2)
  assert.equal(rowStage2[14], "Bearing aus perlu ganti")
  assert.equal(rowStage2[DKM_SHEET_HEADERS.length - 1], "doc-dkm-99")

  const rowStage5 = buildDkmSheetRow({
    ...base,
    stage: "verifikasi_sm_admin",
    stageNumber: 5,
    alatDanBahan: "Bearing 6205",
    catatanSelesai: "Sudah diganti dan running normal",
    catatanVerifikasi: "OK layak operasi",
    stageHistory: {
      ...base.stageHistory,
      verifikasi_sm_admin: { at: new Date("2026-12-14T08:00:00+07:00"), byName: "Pak SM" },
    },
  })
  assert.equal(rowStage5[9], "5. Verifikasi SM / Admin")
  assert.equal(rowStage5[10], 5)
  assert.equal(rowStage5[20], "Pak SM — OK layak operasi")
  assert.equal(rowStage5[DKM_SHEET_HEADERS.length - 1], "doc-dkm-99")
})
