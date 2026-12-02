import assert from "node:assert/strict"
import test from "node:test"

import { buildWhatsAppReportText } from "./whatsapp-export"
import type { LaporanTeknik } from "../model/types"

function timestamp(iso: string): LaporanTeknik["tanggalKejadian"] {
  return { toDate: () => new Date(iso) } as unknown as LaporanTeknik["tanggalKejadian"]
}

function report(overrides: Partial<LaporanTeknik> = {}): LaporanTeknik {
  return {
    id: "report-1",
    nomorLaporan: "LT-001",
    tanggalKejadian: timestamp("2026-11-22T07:30:00.000Z"),
    line: "01",
    area: "Produksi",
    machineId: "machine-1",
    machineName: "Mixer A",
    kategori: "lainnya",
    prioritas: "medium",
    deskripsi: "Belt putus",
    tindakanSementara: "Mesin dihentikan",
    recordType: "lkm",
    recordData: { jamKerja: "Shift 1", timKerja: "Tim A" },
    pelaporNama: "Arif",
    teknisiNama: "Budi",
    status: "in_progress",
    downtimeMenit: 45,
    attachments: [],
    syncStatus: "synced",
    syncedAt: null,
    sheetTab: "LKM",
    sheetRowNumber: 2,
    createdAt: null,
    updatedAt: null,
    createdBy: "",
    updatedBy: "",
    ...overrides,
  }
}

test("teks WA memakai keterangan filter aktif", () => {
  const text = buildWhatsAppReportText([report()], {
    date: "2026-11-22",
    jamKerja: "Shift 1",
    team: "Tim A",
    search: "belt",
  })

  assert.match(text, /^\*LAPORAN TEKNIK\*/)
  assert.match(text, /22\/11\/2026 • Shift 1 • Tim A • Cari: "belt"/)
  assert.match(text, /Jumlah: 1 laporan/)
})

test("laporan diurutkan berdasarkan tanggal dan jam kejadian", () => {
  const early = report({ id: "early", nomorLaporan: "LT-EARLY", tanggalKejadian: timestamp("2026-11-22T07:30:00.000Z") })
  const late = report({ id: "late", nomorLaporan: "LT-LATE", tanggalKejadian: timestamp("2026-11-22T10:15:00.000Z") })
  const text = buildWhatsAppReportText([late, early], {})

  assert.ok(text.indexOf("LT-EARLY") < text.indexOf("LT-LATE"))
  assert.match(text, /Jumlah: 2 laporan/)
})

test("laporan meter memuat pembacaan, pemakaian, dan link foto", () => {
  const meter = report({
    id: "meter",
    recordType: "water-meter",
    recordData: {
      nomorMeter: "WM-01",
      meterName: "Meter Air Utama",
      reading: 12.5,
      usage: 2,
      unit: "m3",
    },
    attachments: [
      {
        name: "foto.jpg",
        path: "path/foto.jpg",
        downloadUrl: "https://supabase.example/foto.jpg",
        driveWebViewLink: "https://drive.example/foto",
        contentType: "image/jpeg",
        size: 100,
        createdAt: null,
        category: "meter",
      },
    ],
  })
  const text = buildWhatsAppReportText([meter], {})

  assert.match(text, /\*1\. WM-01\*/)
  assert.match(text, /Pembacaan: 12,5 m3 \| Pemakaian: 2 m3/)
  assert.match(text, /Meter: Meter Air Utama/)
  assert.match(text, /📎 Foto Meter: https:\/\/drive\.example\/foto/)
  assert.doesNotMatch(text, /supabase\.example/)
})

test("laporan LKM memuat teknisi dan downtime tanpa status", () => {
  const text = buildWhatsAppReportText([report()], {})

  assert.match(text, /Kendala: Belt putus/)
  assert.match(text, /Tindakan: Mesin dihentikan/)
  assert.match(text, /• Teknisi: Budi\n/)
  assert.doesNotMatch(text, /Status:/)
  assert.match(text, /Downtime: 45 menit/)
})

test("laporan LKM memakai Waktu A dan label foto sesuai kategori", () => {
  const photo = (category: "lkm" | "lkt" | "before" | "after", name: string) => ({
    name,
    path: `path/${name}`,
    downloadUrl: `https://supabase.example/${name}`,
    driveWebViewLink: `https://drive.example/${name}`,
    contentType: "image/jpeg",
    size: 100,
    createdAt: null,
    category,
  })

  const text = buildWhatsAppReportText([report({
    recordData: {
      jamKerja: "Shift 2",
      timKerja: "Repair",
      waktuDiterima: "2026-11-23T07:00",
    },
    attachments: [photo("lkm", "lkm"), photo("before", "before"), photo("after", "after")],
  })], {})

  assert.match(text, /A 07:00 \| Shift 2/)
  assert.match(text, /📎 Foto LKM: https:\/\/drive\.example\/lkm/)
  assert.match(text, /📎 Foto Sebelum: https:\/\/drive\.example\/before/)
  assert.match(text, /📎 Foto Sesudah: https:\/\/drive\.example\/after/)
  assert.doesNotMatch(text, /supabase\.example/)
})

test("laporan LKT memakai nomor LKT dan label foto LKT", () => {
  const lkt = report({
    recordType: "lkt",
    downtimeMenit: 0,
    recordData: { nomorLkt: "LKT-221126-001", jamKerja: "Shift 1", timKerja: "Utility" },
    attachments: [{
      name: "foto.jpg",
      path: "path/foto.jpg",
      downloadUrl: "https://supabase.example/foto.jpg",
      driveWebViewLink: "https://drive.example/lkt",
      contentType: "image/jpeg",
      size: 100,
      createdAt: null,
      category: "lkt",
    }],
  })
  const text = buildWhatsAppReportText([lkt], {})

  assert.match(text, /\*1\. LKT-221126-001\*/)
  assert.match(text, /📎 Foto LKT: https:\/\/drive\.example\/lkt/)
  assert.doesNotMatch(text, /Downtime:/)
})

test("field multi-baris tetap berada di blok laporan dan tiap laporan dipisah", () => {
  const text = buildWhatsAppReportText([
    report({
      deskripsi: 'Spreading mati alarm "failure"\nOven trip alarm "low fire"',
      tindakanSementara: "- cek selenoid lepas\n- repair pin koil\n- ok",
    }),
    report({ id: "dua", nomorLaporan: "LT-002" }),
  ], {})

  assert.match(text, /\*1\. LT-001\*/)
  assert.match(text, /• Kendala: Spreading mati alarm "failure"\n↳ Oven trip alarm "low fire"/)
  assert.match(text, /• Tindakan: cek selenoid lepas\n↳ repair pin koil\n↳ ok/)
  assert.match(text, /• Downtime: 45 menit\n\n\*2\. LT-002\*/)
})

test("filter kosong dan tanpa hasil tetap menghasilkan teks yang jelas", () => {
  const empty = buildWhatsAppReportText([], {})
  assert.match(empty, /Semua laporan terbaru/)
  assert.match(empty, /Jumlah: 0 laporan/)
  assert.match(empty, /Belum ada laporan sesuai filter\./)

  const noFilter = buildWhatsAppReportText([report()], {})
  assert.match(noFilter, /Semua laporan terbaru/)
})

test("teks WA menyertakan filter line, mesin, dan nomor mesin saat aktif", () => {
  const text = buildWhatsAppReportText([report()], {
    date: "2026-11-29",
    line: "Line 18",
    machine: "Coding",
    machineNumber: "01",
  })

  assert.match(text, /29\/11\/2026 • Line 18 • Coding • No\. Mesin 01/)
})

test("teks WA dikelompokkan per line dan diurutkan LKM -> PM -> LKT di dalam tiap line", () => {
  const text = buildWhatsAppReportText([
    report({ id: "lkt-09", line: "Line 09", recordType: "lkt", recordData: { nomorLkt: "LKT-09-1" }, tanggalKejadian: timestamp("2026-12-02T01:00:00.000Z") }),
    report({ id: "lkm-18", line: "Line 18", recordType: "lkm", recordData: { nomorLkm: "LKM-18-1" }, tanggalKejadian: timestamp("2026-12-02T02:00:00.000Z") }),
    report({ id: "pm-09", line: "Line 09", recordType: "pm", recordData: { nomorPm: "PM-09-1" }, tanggalKejadian: timestamp("2026-12-02T03:00:00.000Z") }),
    report({ id: "lkm-09", line: "Line 09", recordType: "lkm", recordData: { nomorLkm: "LKM-09-1" }, tanggalKejadian: timestamp("2026-12-02T04:00:00.000Z") }),
  ], {})

  const idxLine09 = text.indexOf("> *Line 09*")
  const idxLkm09 = text.indexOf("*1. LKM-09-1*")
  const idxPm09 = text.indexOf("*2. PM-09-1*")
  const idxLkt09 = text.indexOf("*3. LKT-09-1*")
  const idxLine18 = text.indexOf("> *Line 18*")
  const idxLkm18 = text.indexOf("*1. LKM-18-1*")

  assert.ok(idxLine09 >= 0 && idxLine09 < idxLkm09)
  assert.ok(idxLkm09 < idxPm09 && idxPm09 < idxLkt09)
  assert.ok(idxLkt09 < idxLine18 && idxLine18 < idxLkm18)
})
