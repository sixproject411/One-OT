import { strict as assert } from "node:assert"

import {
  buildDriveFileName,
  buildSheetRow,
  SHEET_HEADERS,
  SHEET_TITLES,
  sheetForRecordType,
  toIsoString,
  type SyncReport,
} from "./laporan-teknik-sync"

const SYNCED_AT = "2026-11-22T10:00:00.000Z"

function baseReport(overrides: Partial<SyncReport> = {}): SyncReport {
  return {
    id: "report-001",
    nomorLaporan: "LT-202611-ABC123",
    tanggalKejadian: new Date("2026-11-21T02:30:00.000Z"),
    line: "01",
    area: "Produksi",
    machineName: "Mixer A",
    kategori: "mekanik",
    prioritas: "high",
    deskripsi: "Belt putus",
    tindakanSementara: "Mesin dihentikan",
    pelaporNama: "Arif",
    teknisiNama: "Budi",
    status: "in_progress",
    downtimeMenit: 45,
    createdAt: new Date("2026-11-21T03:00:00.000Z"),
    updatedAt: new Date("2026-11-21T04:00:00.000Z"),
    ...overrides,
  }
}

function testSheetForRecordType(): void {
  assert.equal(sheetForRecordType("lkm"), "LKM")
  assert.equal(sheetForRecordType("pm"), "PM")
  assert.equal(sheetForRecordType("gas-meter"), "Gas")
  assert.equal(sheetForRecordType("electricity-meter"), "Listrik")
  assert.equal(sheetForRecordType("water-meter"), "Air")
  assert.equal(sheetForRecordType(undefined), "LKM", "legacy masuk tab LKM")
  assert.equal(sheetForRecordType("tidak-dikenal"), "LKM")
}

function testRowWidthMatchesHeaders(): void {
  for (const sheet of SHEET_TITLES) {
    const row = buildSheetRow(sheet, baseReport(), [], SYNCED_AT)
    assert.equal(
      row.length,
      SHEET_HEADERS[sheet].length,
      `lebar baris ${sheet} harus sama dengan header`
    )
  }
}

function testLkmRow(): void {
  const report = baseReport({
    recordType: "lkm",
    recordData: {
      nomorLkm: "LKM-20261121-001",
      kodeDowntime: "DT-01",
      jamKerja: "Shift 1",
      timKerja: "Tim A",
      maintenanceResult: "follow-up",
      sparePartsUsed: [{ name: "Belt", quantity: 2 }],
      waktuSelesai: "2026-11-21 05:00",
    },
  })
  const row = buildSheetRow(
    "LKM",
    report,
    ["https://drive.google.com/file/d/abc/view"],
    SYNCED_AT
  )

  assert.equal(row[0], "report-001", "ID Laporan dipakai sebagai kunci")
  assert.equal(row[1], "LKM-20261121-001")
  assert.equal(row[3], "Shift 1")
  assert.equal(row[4], "Tim A")
  assert.equal(row[14], "Dikerjakan", "status diterjemahkan")
  assert.equal(row[15], "https://drive.google.com/file/d/abc/view")
  assert.equal(row[17], "synced")
  assert.equal(row[18], SYNCED_AT)
  assert.equal(row[21], "", "laporan bukan legacy")
  assert.equal(row[22], "")
  assert.equal(row[23], "LKM-20261121-001")
  assert.equal(row[24], "DT-01")
  assert.equal(row[25], 45)
  assert.equal(row[26], "Perlu tindak lanjut")
  assert.equal(row[27], "Belt (2)")
  assert.equal(row[30], "2026-11-21 05:00")
}

function testDriveNoteAndLegacy(): void {
  const row = buildSheetRow(
    "LKM",
    baseReport({ recordData: { shift: "Shift 2" } }),
    [],
    SYNCED_AT,
    "Gagal menyalin foto ke Drive"
  )

  assert.equal(row[21], "Legacy tanpa recordType")
  assert.equal(row[22], "Gagal menyalin foto ke Drive")
}

function testLegacyRow(): void {
  const report = baseReport({ recordData: { shift: "Shift 2" } })
  const row = buildSheetRow("LKM", report, [], SYNCED_AT)

  assert.equal(row[3], "Shift 2", "fallback ke field shift lama")
  assert.equal(row[21], "Legacy tanpa recordType")
}

function testPmRow(): void {
  const report = baseReport({
    recordType: "pm",
    recordData: { nomorPm: "PM-20261121-004", kodePm: "PM-04" },
  })
  const row = buildSheetRow("PM", report, [], SYNCED_AT)

  assert.equal(row[1], "PM-20261121-004")
  assert.equal(row[23], "PM-20261121-004")
  assert.equal(row[24], "PM-04")
}

function testMeterRow(): void {
  const report = baseReport({
    recordType: "water-meter",
    recordData: {
      nomorMeter: "WM-01",
      meterName: "Meter Air Utama",
      reading: 1234.5,
      unit: "m3",
      usage: 12.5,
    },
  })
  const row = buildSheetRow("Air", report, [], SYNCED_AT)

  assert.equal(row[1], "WM-01")
  assert.equal(row[23], "WM-01")
  assert.equal(row[24], "Meter Air Utama")
  assert.equal(row[25], 1234.5)
  assert.equal(row[26], "m3")
  assert.equal(row[27], 12.5)
}

function testDriveFileName(): void {
  const report = baseReport({ recordData: { nomorLkm: "LKM 2026/11/001" } })
  const name = buildDriveFileName(report, {
    name: "Foto Belt #1.JPG",
    category: "before",
  }, 0)

  assert.equal(name, "LKM-2026-11-001__before__1__Foto-Belt-1.JPG")
}

function testToIsoString(): void {
  assert.equal(toIsoString(new Date("2026-11-21T00:00:00.000Z")), "2026-11-21T00:00:00.000Z")
  assert.equal(toIsoString({ toDate: () => new Date("2026-11-21T00:00:00.000Z") }), "2026-11-21T00:00:00.000Z")
  assert.equal(toIsoString(null), "")
  assert.equal(toIsoString({ toDate: () => "bukan tanggal" }), "")
}

testSheetForRecordType()
testRowWidthMatchesHeaders()
testLkmRow()
testLegacyRow()
testDriveNoteAndLegacy()
testPmRow()
testMeterRow()
testDriveFileName()
testToIsoString()

console.log("laporan-teknik-sync: semua test lulus")
