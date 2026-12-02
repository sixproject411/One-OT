import { strict as assert } from "node:assert"

import {
  buildDriveFileName,
  buildSheetRow,
  compareSheetRowKeys,
  formatSheetDate,
  placeSheetRow,
  remapSheetRowsForHeaders,
  REPORT_ID_HEADER,
  SHEET_HEADERS,
  SHEET_TITLES,
  sheetDocumentNumber,
  sheetIdColumn,
  sheetNumberColumn,
  sheetRowKey,
  sheetRowNumbersById,
  sheetForRecordType,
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
    "Bulan Kejadian",
    "Tahun Kejadian",
    "Nomor Dokumen",
    "Kode Dokumen",
    "Jam Kerja",
    "Tim Kerja",
    "Line",
    "Teknisi",
    "Mesin",
    "Nomor Mesin",
    "Kategori",
    "Deskripsi",
    "Tindakan",
    "Waktu Diterima",
    "Waktu Dikerjakan",
    "Waktu Selesai",
    "Waktu Diserahkan",
    "Line Stop",
    "Line Start",
    "Repair Time Menit",
    "Downtime Line Stop Menit",
    "Spare Part",
    "Link Foto LKM",
    "Link Foto Sebelum",
    "Link Foto Sesudah",
    "ID Laporan",
  ])

  assert.deepEqual(SHEET_HEADERS.PM, [
    "Tanggal Kejadian",
    "Bulan Kejadian",
    "Tahun Kejadian",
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
    "ID Laporan",
  ])

  assert.deepEqual(SHEET_HEADERS.LKT, [
    "Tanggal Kejadian",
    "Bulan Kejadian",
    "Tahun Kejadian",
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
    "ID Laporan",
  ])

  assert.deepEqual(SHEET_HEADERS.Gas, [
    "Tanggal Kejadian",
    "Jam Kerja",
    "Nomor Meter",
    "Pembacaan",
    "Unit",
    "Pemakaian",
    "Link Foto Meter",
    "Mesin",
    "Line",
    "Tim Kerja",
    "ID Laporan",
  ])

  for (const sheet of SHEET_TITLES) {
    const banned = ["Sync Status", "Synced At", "Catatan Drive", "Link Foto Drive"]
    for (const header of banned) {
      assert.ok(!SHEET_HEADERS[sheet].includes(header), `${header} tidak ditampilkan di ${sheet}`)
    }
    assert.equal(
      SHEET_HEADERS[sheet][SHEET_HEADERS[sheet].length - 1],
      REPORT_ID_HEADER,
      "ID laporan adalah kolom terakhir agar kolom operasional tidak bergeser"
    )
    assert.equal(sheetIdColumn(sheet), SHEET_HEADERS[sheet].length - 1)
    assert.ok(sheetNumberColumn(sheet) >= 0, `kolom nomor dokumen harus ada di ${sheet}`)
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
      nomorMesin: "88",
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
  assert.equal(row[1], "November", "bulan kejadian terpisah")
  assert.equal(row[2], 2026, "tahun kejadian terpisah")
  assert.equal(row[3], "LKM-20261121-001")
  assert.equal(row[4], "lkm-221126-s1-18-giling gula-88-mekanik")
  assert.equal(row[5], "Shift 1")
  assert.equal(row[6], "Tim 18")
  assert.equal(row[7], "01")
  assert.equal(row[8], "Budi")
  assert.equal(row[9], "Mixer A")
  assert.equal(row[10], "88", "Nomor Mesin tepat di samping kanan kolom Mesin")
  assert.equal(row[11], "mekanik")
  assert.equal(row[12], "Belt putus")
  assert.equal(row[13], "Mesin dihentikan")
  assert.equal(row[14], "2026-11-21 03:00")
  assert.equal(row[15], "2026-11-21 03:15")
  assert.equal(row[16], "2026-11-21 05:00")
  assert.equal(row[17], "2026-11-21 05:30")
  assert.equal(row[18], "2026-11-21 03:05", "Line Stop tepat setelah Waktu D")
  assert.equal(row[19], "2026-11-21 05:20", "Line Start sebelum Repair Time Menit")
  assert.equal(row[20], 45, "repair time setelah Line Start")
  assert.equal(row[21], 135, "downtime line stop tepat di samping repair time")
  assert.equal(row[22], "Belt (2)")
}

function testLkmMultipleLineStopsRow(): void {
  const report = baseReport({
    recordType: "lkm",
    recordData: {
      nomorLkm: "LKM-20261121-002",
      lineStops: [
        { lineStop: "2026-11-21T08:00", lineStart: "2026-11-21T08:15" },
        { lineStop: "2026-11-21T09:00", lineStart: "2026-11-21T09:20" },
      ],
      totalLineStopMenit: 35,
    },
  })
  const row = buildSheetRow("LKM", report)

  assert.equal(row[18], "2026-11-21 08:00\n2026-11-21 09:00")
  assert.equal(row[19], "2026-11-21 08:15\n2026-11-21 09:20")
  assert.equal(row[20], 45)
  assert.equal(row[21], 35, "total line stop menjumlahkan seluruh kejadian")
}

function testRemapSheetRowsInsertsTotalLineStopColumn(): void {
  const oldHeaders = SHEET_HEADERS.LKM
    .filter((header) =>
      header !== "Bulan Kejadian"
      && header !== "Tahun Kejadian"
      && header !== "Nomor Mesin"
      && header !== "Downtime Line Stop Menit"
    )
    .map((header) => (header === "Repair Time Menit" ? "Downtime Menit" : header))
  const oldRow = [
    "21/11/2026", "LKM-1", "kode", "Shift 1", "Tim 1", "Line 18", "Budi", "Mixer", "mekanik",
    "Kendala", "Tindakan", "08:00", "08:05", "08:30", "08:35",
    "2026-11-21 08:10", "2026-11-21 08:25", 35, "Belt (1)", "foto1", "foto2", "foto3", "rep-1",
  ]
  const [remapped] = remapSheetRowsForHeaders(oldHeaders, SHEET_HEADERS.LKM, [oldRow])
  assert.ok(remapped)
  assert.equal(remapped.length, SHEET_HEADERS.LKM.length)
  assert.equal(remapped[0], "21/11/2026")
  assert.equal(remapped[1], "November", "Bulan Kejadian otomatis diekstrak dari Tanggal Kejadian")
  assert.equal(remapped[2], 2026, "Tahun Kejadian otomatis diekstrak dari Tanggal Kejadian")
  assert.equal(remapped[10], "", "Nomor Mesin kosong pada baris lama")
  assert.equal(remapped[20], 35, "Downtime Menit lama dipetakan ke Repair Time Menit")
  assert.equal(remapped[21], 15, "Downtime Line Stop Menit otomatis dihitung dari baris lama")
  assert.equal(remapped[22], "Belt (1)", "Spare Part bergeser rapi ke kolom 22")
  assert.equal(remapped[26], "rep-1", "ID Laporan bergeser rapi ke kolom terakhir")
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

  assert.equal(row[23], "https://drive.example/lkm-1\nhttps://drive.example/lkm-2")
  assert.equal(row[24], "https://drive.example/before-1")
  assert.equal(row[25], "https://drive.example/after-1")
  assert.ok(!String(row[23]).includes("supabase"), "URL Supabase tidak ditampilkan di Sheet")
}

function testLegacyRow(): void {
  const report = baseReport({ recordData: { shift: "Shift 2" } })
  const row = buildSheetRow("LKM", report)

  assert.equal(row[5], "Shift 2", "fallback ke field shift lama")
  assert.equal(row.length, 27)
  assert.equal(row[18], "", "Line Stop kosong pada data lama")
  assert.equal(row[19], "", "Line Start kosong pada data lama")
  assert.equal(row[21], 0, "Total Line Stop 0 pada data lama tanpa line stop")
  assert.equal(row[row.length - 1], "report-001", "ID laporan ada di kolom terakhir")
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

  assert.equal(row.length, 18)
  assert.ok(!SHEET_HEADERS.PM.includes("Repair Time Menit"))
  assert.ok(!SHEET_HEADERS.PM.includes("Downtime Line Stop Menit"))
  for (const header of ["Waktu Diterima", "Waktu Dikerjakan", "Waktu Selesai", "Waktu Diserahkan", "Line Stop", "Line Start"]) {
    assert.ok(!SHEET_HEADERS.PM.includes(header), `${header} tidak ditampilkan di PM`)
  }
  assert.equal(row[1], "November")
  assert.equal(row[2], 2026)
  assert.equal(row[3], "PM-20261121-004")
  assert.equal(row[4], "pm-221126-s2-20-giling gula-01-")
  assert.equal(row[5], "Shift 2", "kolom ke-6 adalah jam kerja, bukan downtime")
  assert.ok(!row.includes(45), "PM tidak menulis downtime")
  assert.ok(!row.some((cell) => String(cell).startsWith("2026-11-21 0")), "PM tidak menulis waktu downtime")
  assert.equal(row[13], "Belt (2)", "Spare Part mengikuti Tindakan pada PM")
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

  assert.equal(row.length, 18)
  assert.equal(row[1], "November")
  assert.equal(row[2], 2026)
  assert.equal(row[3], "LKT-20261121-002")
  assert.equal(row[4], "lkt-221126-s2-20-giling gula-01-")
  assert.equal(row[5], "Shift 2", "kolom ke-6 adalah jam kerja")
  assert.equal(row[13], "Belt (1)")
  assert.ok(!SHEET_HEADERS.LKT.includes("Repair Time Menit"))
  assert.ok(!SHEET_HEADERS.LKT.includes("Downtime Line Stop Menit"))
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
      unit: "M3",
      usage: 12.5,
      ph: 7.2,
      debit: 15.4,
      jamKerja: "Shift 3",
      timKerja: "Tim B",
    },
    attachments: [photo("meter", "https://drive.example/meter")],
  })
  const row = buildSheetRow("Air", report)

  assert.equal(row.length, 14)
  assert.equal(row[0], "21/11/2026 09:30", "tanggal meter tampil dd/MM/yyyy HH:mm WIB")
  assert.equal(row[1], "Shift 3")
  assert.equal(row[2], "WM-01")
  assert.equal(row[3], "Meter Air Utama")
  assert.equal(row[4], 1234.5)
  assert.equal(row[5], "M3")
  assert.equal(row[6], 12.5)
  assert.equal(row[7], 7.2, "pH tercatat di tab Air")
  assert.equal(row[8], 15.4, "Debit tercatat di tab Air")
  assert.equal(row[9], "https://drive.example/meter")
  assert.equal(row[10], "Mixer A")
  assert.equal(row[11], "01")
  assert.equal(row[12], "Tim B")
}

function testSheetRowKey(): void {
  const lkm = baseReport({ recordData: { nomorLkm: "LKM-01" } })
  const pm = baseReport({ recordData: { nomorPm: "PM-01" } })
  const lkt = baseReport({ recordData: { nomorLkt: "LKT-01" } })
  const meter = baseReport({ recordData: { nomorMeter: "WM-01" } })

  // Identitas baris = ID laporan Firestore, bukan nomor dokumen.
  assert.equal(sheetRowKey("LKM", lkm), "report-001")
  assert.equal(sheetDocumentNumber("LKM", lkm), "LKM-01")
  assert.equal(sheetDocumentNumber("PM", pm), "PM-01")
  assert.equal(sheetDocumentNumber("LKT", lkt), "LKT-01")
  assert.equal(sheetDocumentNumber("Air", meter), "WM-01")
  assert.equal(buildSheetRow("LKT", lkt)[sheetNumberColumn("LKT")], "LKT-01", "nomor tampil di kolom Nomor Dokumen")
  assert.equal(buildSheetRow("Air", meter)[2], "WM-01", "nomor meter tampil di kolom Nomor Meter")
  assert.equal(
    buildSheetRow("LKM", lkm)[SHEET_HEADERS.LKM.length - 1],
    "report-001",
    "ID laporan ditulis di kolom terakhir"
  )
  assert.equal(sheetDocumentNumber("LKM", baseReport()), "LT-202611-ABC123", "fallback ke nomor laporan")
}

function testTwoReportsSameNumberKeepTwoRows(): void {
  // Dua laporan dengan nomor sama: aplikasi menampilkan dua, Sheet harus ikut dua.
  const first = baseReport({ id: "report-A", recordData: { nomorLkm: "lkm-271126-001" } })
  const second = baseReport({ id: "report-B", recordData: { nomorLkm: "lkm-271126-001" } })
  const snapshot = {
    rows: [] as unknown[][],
    byId: new Map<string, number>(),
    byNumber: new Map<string, number>(),
  }

  placeSheetRow(snapshot, "LKM", first, buildSheetRow("LKM", first))
  placeSheetRow(snapshot, "LKM", second, buildSheetRow("LKM", second))

  assert.equal(snapshot.rows.length, 2, "nomor sama tidak boleh saling menimpa")
  assert.deepEqual(
    snapshot.rows.map((row) => row[SHEET_HEADERS.LKM.length - 1]),
    ["report-A", "report-B"]
  )
}

function testSyncUpdatesOwnRowNotTwin(): void {
  // Baris sudah punya ID: update satu laporan tidak boleh mengubah kembarannya.
  const first = baseReport({ id: "report-A", recordData: { nomorLkm: "lkm-271126-001" } })
  const second = baseReport({ id: "report-B", recordData: { nomorLkm: "lkm-271126-001" } })
  const idColumn = sheetIdColumn("LKM")
  const snapshot = {
    rows: [
      buildSheetRow("LKM", first),
      buildSheetRow("LKM", second),
    ],
    byId: new Map([["report-A", 0], ["report-B", 1]]),
    byNumber: new Map<string, number>(),
  }

  const updated = baseReport({
    id: "report-B",
    recordData: { nomorLkm: "lkm-271126-001" },
    deskripsi: "Deskripsi baru",
  })
  placeSheetRow(snapshot, "LKM", updated, buildSheetRow("LKM", updated))

  const deskripsiCol = SHEET_HEADERS.LKM.indexOf("Deskripsi")
  assert.equal(snapshot.rows.length, 2)
  assert.equal(snapshot.rows[0]?.[deskripsiCol], "Belt putus", "baris pertama tidak tersentuh")
  assert.equal(snapshot.rows[1]?.[deskripsiCol], "Deskripsi baru")
  assert.equal(snapshot.rows[1]?.[idColumn], "report-B")
  assert.deepEqual(
    [...sheetRowNumbersById(snapshot.rows, idColumn).entries()],
    [["report-A", 2], ["report-B", 3]]
  )
}

function testLegacyRowMatchedOnceByNumber(): void {
  // Baris lama belum punya ID. Dua laporan bernomor sama harus mendapat baris
  // masing-masing, bukan berbagi satu baris lama.
  const legacy = baseReport({ id: "report-legacy", recordData: { nomorLkm: "lkm-271126-001" } })
  const legacyRow = buildSheetRow("LKM", legacy)
  const idColumn = sheetIdColumn("LKM")
  legacyRow[idColumn] = ""

  const first = baseReport({ id: "report-A", recordData: { nomorLkm: "lkm-271126-001" } })
  const second = baseReport({ id: "report-B", recordData: { nomorLkm: "lkm-271126-001" } })
  const snapshot = {
    rows: [legacyRow],
    byId: new Map<string, number>(),
    byNumber: new Map([["lkm-271126-001", 0]]),
  }

  placeSheetRow(snapshot, "LKM", first, buildSheetRow("LKM", first))
  placeSheetRow(snapshot, "LKM", second, buildSheetRow("LKM", second))

  assert.equal(snapshot.rows.length, 2)
  assert.equal(snapshot.rows[0]?.[idColumn], "report-A", "baris lama diadopsi laporan pertama")
  assert.equal(snapshot.rows[1]?.[idColumn], "report-B", "laporan kedua mendapat baris baru")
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
testLkmMultipleLineStopsRow()
testRemapSheetRowsInsertsTotalLineStopColumn()
testPhotoSplitByCategory()
testLegacyRow()
testPmRow()
testLktRow()
testLktPhotoSplitByCategory()
testMeterRow()
testSheetRowKey()
testTwoReportsSameNumberKeepTwoRows()
testSyncUpdatesOwnRowNotTwin()
testLegacyRowMatchedOnceByNumber()
testDriveFileName()
testFormatSheetDate()
testSheetRowOrder()
testToIsoString()

console.log("laporan-teknik-sync: semua test lulus")
