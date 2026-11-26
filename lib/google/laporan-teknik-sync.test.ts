import { strict as assert } from "node:assert"

import {
  buildDriveFileName,
  buildSheetRow,
  compareSheetRowKeys,
  formatSheetDate,
  SHEET_HEADERS,
  SHEET_TITLES,
  sheetForRecordType,
  sheetRowKey,
  toIsoString,
  type SyncAttachment,
  type SyncReport,
} from "./laporan-teknik-sync"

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

function photo(category: string, driveWebViewLink: string): SyncAttachment {
  return {
    category,
    downloadUrl: `https://supabase.example/${category}.jpg`,
    driveWebViewLink,
  }
}

function testSheetForRecordType(): void {
  assert.equal(sheetForRecordType("lkm"), "LKM")
  assert.equal(sheetForRecordType("pm"), "PM")
  assert.equal(sheetForRecordType("lkt"), "LKT")
  assert.equal(sheetForRecordType("gas-meter"), "Gas")
  assert.equal(sheetForRecordType("electricity-meter"), "Listrik")
  assert.equal(sheetForRecordType("water-meter"), "Air")
  assert.equal(sheetForRecordType(undefined), "LKM", "legacy masuk tab LKM")
  assert.equal(sheetForRecordType("tidak-dikenal"), "LKM")
}

function testHeaderOrder(): void {
  assert.deepEqual(SHEET_HEADERS.LKM, [
    "Tanggal Kejadian",
    "Nomor Dokumen",
    "Kode Dokumen",
    "Jam Kerja",
    "Tim Kerja",
    "Line",
    "Teknisi",
    "Mesin",
    "Kategori",
    "Deskripsi",
    "Tindakan",
    "Waktu Diterima",
    "Waktu Dikerjakan",
    "Waktu Selesai",
    "Waktu Diserahkan",
    "Line Stop",
    "Line Start",
    "Downtime Menit",
    "Spare Part",
    "Link Foto LKM",
    "Link Foto Sebelum",
    "Link Foto Sesudah",
  ])

  assert.deepEqual(SHEET_HEADERS.PM, [
    "Tanggal Kejadian",
    "Nomor Dokumen",
    "Kode Dokumen",
    "Jam Kerja",
    "Tim Kerja",
    "Line",
    "Teknisi",
    "Mesin",
    "Kategori",
    "Deskripsi",
    "Tindakan",
    "Spare Part",
    "Link Foto LKM",
    "Link Foto Sebelum",
    "Link Foto Sesudah",
  ])

  assert.deepEqual(SHEET_HEADERS.LKT, [
    "Tanggal Kejadian",
    "Nomor Dokumen",
    "Kode Dokumen",
    "Jam Kerja",
    "Tim Kerja",
    "Line",
    "Teknisi",
    "Mesin",
    "Kategori",
    "Deskripsi",
    "Tindakan",
    "Spare Part",
    "Link Foto LKT",
    "Link Foto Sebelum",
    "Link Foto Sesudah",
  ])

  assert.deepEqual(SHEET_HEADERS.Gas, [
    "Tanggal Kejadian",
    "Jam Kerja",
    "Nomor Meter",
    "Nama Meter",
    "Pembacaan",
    "Unit",
    "Pemakaian",
    "Link Foto Meter",
    "Mesin",
    "Line",
    "Tim Kerja",
  ])

  for (const sheet of SHEET_TITLES) {
    const banned = ["ID Laporan", "Sync Status", "Synced At", "Catatan Drive", "Link Foto Drive"]
    for (const header of banned) {
      assert.ok(!SHEET_HEADERS[sheet].includes(header), `${header} tidak ditampilkan di ${sheet}`)
    }
  }
}

function testRowWidthMatchesHeaders(): void {
  for (const sheet of SHEET_TITLES) {
    const row = buildSheetRow(sheet, baseReport())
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
      kodeDowntime: "lkm-221126-s1-18-giling gula-88-mekanik",
      jamKerja: "Shift 1",
      timKerja: "Tim 18",
      sparePartsUsed: [{ name: "Belt", quantity: 2 }],
      waktuDiterima: "2026-11-21 03:00",
      waktuDikerjakan: "2026-11-21 03:15",
      waktuSelesai: "2026-11-21 05:00",
      waktuDiserahkan: "2026-11-21 05:30",
      lineStop: "2026-11-21 03:05",
      lineStart: "2026-11-21 05:20",
    },
  })
  const row = buildSheetRow("LKM", report)

  assert.equal(row[0], "21/11/2026", "tanggal LKM tampil dd/MM/yyyy tanpa jam")
  assert.equal(row[1], "LKM-20261121-001")
  assert.equal(row[2], "lkm-221126-s1-18-giling gula-88-mekanik")
  assert.equal(row[3], "Shift 1")
  assert.equal(row[4], "Tim 18")
  assert.equal(row[5], "01")
  assert.equal(row[6], "Budi")
  assert.equal(row[7], "Mixer A")
  assert.equal(row[8], "mekanik")
  assert.equal(row[9], "Belt putus")
  assert.equal(row[10], "Mesin dihentikan")
  assert.equal(row[11], "2026-11-21 03:00")
  assert.equal(row[12], "2026-11-21 03:15")
  assert.equal(row[13], "2026-11-21 05:00")
  assert.equal(row[14], "2026-11-21 05:30")
  assert.equal(row[15], "2026-11-21 03:05", "Line Stop tepat setelah Waktu D")
  assert.equal(row[16], "2026-11-21 05:20", "Line Start sebelum Downtime Menit")
  assert.equal(row[17], 45, "downtime setelah Line Start")
  assert.equal(row[18], "Belt (2)")
}

function testPhotoSplitByCategory(): void {
  const report = baseReport({
    recordType: "lkm",
    recordData: { nomorLkm: "LKM-1" },
    attachments: [
      photo("lkm", "https://drive.example/lkm-1"),
      photo("lkm", "https://drive.example/lkm-2"),
      photo("before", "https://drive.example/before-1"),
      photo("after", "https://drive.example/after-1"),
    ],
  })
  const row = buildSheetRow("LKM", report)

  assert.equal(row[19], "https://drive.example/lkm-1\nhttps://drive.example/lkm-2")
  assert.equal(row[20], "https://drive.example/before-1")
  assert.equal(row[21], "https://drive.example/after-1")
  assert.ok(!String(row[19]).includes("supabase"), "URL Supabase tidak ditampilkan di Sheet")
}

function testLegacyRow(): void {
  const report = baseReport({ recordData: { shift: "Shift 2" } })
  const row = buildSheetRow("LKM", report)

  assert.equal(row[3], "Shift 2", "fallback ke field shift lama")
  assert.equal(row.length, 22)
  assert.equal(row[15], "", "Line Stop kosong pada data lama")
  assert.equal(row[16], "", "Line Start kosong pada data lama")
}

function testPmRow(): void {
  const report = baseReport({
    recordType: "pm",
    recordData: {
      nomorPm: "PM-20261121-004",
      kodePm: "pm-221126-s2-20-giling gula-01-",
      jamKerja: "Shift 2",
      waktuDiterima: "2026-11-21 03:00",
      waktuDikerjakan: "2026-11-21 03:15",
      waktuSelesai: "2026-11-21 05:00",
      waktuDiserahkan: "2026-11-21 05:30",
      sparePartsUsed: [{ name: "Belt", quantity: 2 }],
    },
  })
  const row = buildSheetRow("PM", report)

  assert.equal(row.length, 15)
  assert.ok(!SHEET_HEADERS.PM.includes("Downtime Menit"))
  for (const header of ["Waktu Diterima", "Waktu Dikerjakan", "Waktu Selesai", "Waktu Diserahkan", "Line Stop", "Line Start"]) {
    assert.ok(!SHEET_HEADERS.PM.includes(header), `${header} tidak ditampilkan di PM`)
  }
  assert.equal(row[1], "PM-20261121-004")
  assert.equal(row[2], "pm-221126-s2-20-giling gula-01-")
  assert.equal(row[3], "Shift 2", "kolom ke-4 adalah jam kerja, bukan downtime")
  assert.ok(!row.includes(45), "PM tidak menulis downtime")
  assert.ok(!row.some((cell) => String(cell).startsWith("2026-11-21 0")), "PM tidak menulis waktu downtime")
  assert.equal(row[11], "Belt (2)", "Spare Part mengikuti Tindakan pada PM")
}

function testLktRow(): void {
  const report = baseReport({
    recordType: "lkt",
    recordData: {
      nomorLkt: "LKT-20261121-002",
      kodeLkt: "lkt-221126-s2-20-giling gula-01-",
      jamKerja: "Shift 2",
      waktuDiterima: "2026-11-21 03:00",
      sparePartsUsed: [{ name: "Belt", quantity: 1 }],
    },
  })
  const row = buildSheetRow("LKT", report)

  assert.equal(row.length, 15)
  assert.equal(row[1], "LKT-20261121-002")
  assert.equal(row[2], "lkt-221126-s2-20-giling gula-01-")
  assert.equal(row[3], "Shift 2", "kolom ke-4 adalah jam kerja")
  assert.equal(row[11], "Belt (1)")
  assert.ok(!SHEET_HEADERS.LKT.includes("Downtime Menit"))
  for (const header of ["Waktu Diterima", "Waktu Dikerjakan", "Waktu Selesai", "Waktu Diserahkan", "Line Stop", "Line Start"]) {
    assert.ok(!SHEET_HEADERS.LKT.includes(header), `${header} tidak ditampilkan di LKT`)
  }
  assert.ok(!row.some((cell) => String(cell).startsWith("2026-11-21 0")), "LKT tidak menulis waktu downtime")
}

function testLktPhotoSplitByCategory(): void {
  const report = baseReport({
    recordType: "lkt",
    recordData: { nomorLkt: "LKT-1" },
    attachments: [
      photo("lkt", "https://drive.example/lkt-1"),
      photo("before", "https://drive.example/before-1"),
      photo("after", "https://drive.example/after-1"),
    ],
  })
  const row = buildSheetRow("LKT", report)
  const lktColumn = SHEET_HEADERS.LKT.indexOf("Link Foto LKT")

  assert.equal(row[lktColumn], "https://drive.example/lkt-1")
  assert.equal(row[lktColumn + 1], "https://drive.example/before-1")
  assert.equal(row[lktColumn + 2], "https://drive.example/after-1")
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
      jamKerja: "Shift 3",
      timKerja: "Tim B",
    },
    attachments: [photo("meter", "https://drive.example/meter")],
  })
  const row = buildSheetRow("Air", report)

  assert.equal(row.length, 11)
  assert.equal(row[0], "21/11/2026 09:30", "tanggal meter tampil dd/MM/yyyy HH:mm WIB")
  assert.equal(row[1], "Shift 3")
  assert.equal(row[2], "WM-01")
  assert.equal(row[3], "Meter Air Utama")
  assert.equal(row[4], 1234.5)
  assert.equal(row[5], "m3")
  assert.equal(row[6], 12.5)
  assert.equal(row[7], "https://drive.example/meter")
  assert.equal(row[8], "Mixer A")
  assert.equal(row[9], "01")
  assert.equal(row[10], "Tim B")
}

function testSheetRowKey(): void {
  const lkm = baseReport({ recordData: { nomorLkm: "LKM-01" } })
  const pm = baseReport({ recordData: { nomorPm: "PM-01" } })
  const lkt = baseReport({ recordData: { nomorLkt: "LKT-01" } })
  const meter = baseReport({ recordData: { nomorMeter: "WM-01" } })

  assert.equal(sheetRowKey("LKM", lkm), "LKM-01")
  assert.equal(sheetRowKey("PM", pm), "PM-01")
  assert.equal(sheetRowKey("LKT", lkt), "LKT-01")
  assert.equal(buildSheetRow("LKT", lkt)[1], sheetRowKey("LKT", lkt))
  assert.equal(sheetRowKey("Air", meter), "WM-01")
  assert.equal(buildSheetRow("LKM", lkm)[1], sheetRowKey("LKM", lkm))
  assert.equal(buildSheetRow("Air", meter)[2], sheetRowKey("Air", meter))
  assert.equal(sheetRowKey("LKM", baseReport()), "LT-202611-ABC123", "fallback ke nomor laporan")
}

function testDriveFileName(): void {
  const report = baseReport({ recordData: { nomorLkm: "LKM 2026/11/001" } })
  const name = buildDriveFileName(report, {
    name: "Foto Belt #1.JPG",
    category: "before",
  }, 0)

  assert.equal(name, "LKM-2026-11-001__before__1__Foto-Belt-1.JPG")
}

function testFormatSheetDate(): void {
  assert.equal(formatSheetDate(new Date("2026-11-21T00:00:00.000Z"), false), "21/11/2026")
  assert.equal(formatSheetDate(new Date("2026-11-21T02:30:00.000Z"), false), "21/11/2026")
  assert.equal(formatSheetDate(new Date("2026-11-21T02:30:00.000Z"), true), "21/11/2026 09:30")
  assert.equal(formatSheetDate(new Date("2026-11-20T17:00:00.000Z"), true), "21/11/2026 00:00")
  assert.equal(formatSheetDate({ toDate: () => new Date("2026-11-21T00:00:00.000Z") }, false), "21/11/2026")
  assert.equal(formatSheetDate(null, false), "")
  assert.equal(formatSheetDate("bukan tanggal", false), "")
}

function testSheetRowOrder(): void {
  // Nomor urut dibandingkan sebagai angka, bukan teks.
  assert.ok(compareSheetRowKeys("lkm-221126-010", "lkm-221126-002") < 0, "urutan 010 di atas 002")
  assert.ok(compareSheetRowKeys("lkm-221126-099", "lkm-221126-100") > 0, "urutan 099 di bawah 100")
  // Tanggal di dalam nomor dibandingkan lintas bulan dan tahun.
  assert.ok(compareSheetRowKeys("lkm-010127-001", "lkm-311226-001") < 0, "Januari 2027 di atas Desember 2026")
  assert.ok(compareSheetRowKeys("gas-221126-012", "gas-211126-099") < 0, "22 Nov di atas 21 Nov")
  // Nomor sama persis harus stabil.
  assert.equal(compareSheetRowKeys("pm-221126-001", "pm-221126-001"), 0)
  // Nomor tak dikenali diletakkan paling bawah.
  assert.ok(compareSheetRowKeys("lkm-221126-001", "LT-202611-ABC123") < 0, "nomor legacy di bawah")
  assert.ok(compareSheetRowKeys("LT-202611-ABC123", "lkm-221126-001") > 0, "nomor legacy tidak naik ke atas")
}

function testToIsoString(): void {
  assert.equal(toIsoString(new Date("2026-11-21T00:00:00.000Z")), "2026-11-21T00:00:00.000Z")
  assert.equal(toIsoString({ toDate: () => new Date("2026-11-21T00:00:00.000Z") }), "2026-11-21T00:00:00.000Z")
  assert.equal(toIsoString(null), "")
  assert.equal(toIsoString({ toDate: () => "bukan tanggal" }), "")
}

testSheetForRecordType()
testHeaderOrder()
testRowWidthMatchesHeaders()
testLkmRow()
testPhotoSplitByCategory()
testLegacyRow()
testPmRow()
testLktRow()
testLktPhotoSplitByCategory()
testMeterRow()
testSheetRowKey()
testDriveFileName()
testFormatSheetDate()
testSheetRowOrder()
testToIsoString()

console.log("laporan-teknik-sync: semua test lulus")
