import assert from "node:assert/strict"
import test from "node:test"
import { Timestamp } from "firebase/firestore"

import type { LaporanTeknik, TechnicalRecordType } from "../model/types"
import {
  buildDailySeries,
  buildLineComparison,
  buildMonthlySeries,
  currentMonthKey,
  displayMachineLabel,
  filterMachineReports,
  formatMonthLabel,
  isEffectivenessRecordType,
  isMachineHistoryReport,
  isMeterRecordType,
  machineHistoryStats,
  monthDateRange,
  monthLastDate,
  operationalDateIso,
  reportMachineLabel,
  reportMachineNumber,
  reportNumber,
  widenedMonthRange,
} from "./machine-history"
import { buildMachineHistoryPrintHtml } from "./machine-history-print"

function report(input: {
  id: string
  machineName?: string
  line?: string
  day?: number
  iso?: string
  downtimeMenit?: number
  status?: LaporanTeknik["status"]
  recordType?: TechnicalRecordType
  waktuSelesai?: string
  maintenanceResult?: "completed" | "follow-up" | "incomplete"
  nomor?: string
  deskripsi?: string
}): LaporanTeknik {
  const tanggalKejadian = input.iso
    ? new Date(input.iso)
    : new Date(Date.UTC(2026, 10, input.day ?? 15))
  const recordData: Record<string, unknown> = {
    nomorLkm: input.nomor ?? `lkm-151126-${input.id}`,
  }
  if (input.waktuSelesai) recordData.waktuSelesai = input.waktuSelesai
  if (input.maintenanceResult) recordData.maintenanceResult = input.maintenanceResult

  return {
    id: input.id,
    nomorLaporan: input.nomor ?? `LT-${input.id}`,
    tanggalKejadian: Timestamp.fromDate(tanggalKejadian),
    line: input.line ?? "Line 1",
    area: "Area 1",
    machineId: input.machineName ?? "m1",
    machineName: input.machineName ?? "Giling Gula",
    kategori: "mekanik",
    prioritas: "medium",
    deskripsi: input.deskripsi ?? "Kerusakan belt",
    tindakanSementara: "",
    recordType: input.recordType ?? "lkm",
    recordData,
    pelaporNama: "",
    teknisiNama: "",
    status: input.status ?? "reported",
    downtimeMenit: input.downtimeMenit ?? 30,
    attachments: [],
    syncStatus: "synced",
    syncedAt: null,
    sheetRowNumber: null,
    createdAt: null,
    updatedAt: null,
    createdBy: "",
    updatedBy: "",
  }
}

test("periode bulan memakai rentang query yang dilebarkan", () => {
  assert.deepEqual(
    {
      start: monthDateRange("2026-11").start.toISOString(),
      end: monthDateRange("2026-11").end.toISOString(),
    },
    { start: "2026-11-01T00:00:00.000Z", end: "2026-12-01T00:00:00.000Z" }
  )
  assert.equal(widenedMonthRange("2026-11").start.toISOString(), "2026-10-31T00:00:00.000Z")
  assert.equal(widenedMonthRange("2026-11").end.toISOString(), "2026-12-02T00:00:00.000Z")
  assert.equal(monthLastDate("2026-11"), "2026-11-30")
  assert.equal(monthLastDate("2028-02"), "2028-02-29")
  assert.equal(currentMonthKey(new Date(2026, 0, 5)), "2026-01")
  assert.match(formatMonthLabel("2026-11"), /2026/)
  assert.throws(() => monthDateRange("2026-13"))
})

test("tanggal operasional WIB memakai cutoff 06:00", () => {
  assert.equal(operationalDateIso(new Date("2026-11-22T23:12:00.000Z")), "2026-11-23")
  assert.equal(operationalDateIso(new Date("2026-11-30T22:00:00.000Z")), "2026-11-30")
  assert.equal(operationalDateIso(new Date("2026-11-30T23:00:00.000Z")), "2026-12-01")
  assert.equal(operationalDateIso(new Date("2026-11-15T00:00:00.000Z")), "2026-11-15")
})

test("filter mesin memakai nama legacy, tanggal operasional, dan label mesin angka", () => {
  const reports = [
    report({ id: "1", machineName: "Giling Gula", day: 15 }),
    report({ id: "2", machineName: "Cooler", day: 16 }),
    report({ id: "3", machineName: "1234", iso: "2026-11-22T23:12:00.000Z" }),
  ]
  reports[1]!.machineName = ""
  reports[1]!.recordData = { nomorMesin: "Cooler" }

  assert.equal(reportMachineLabel(reports[1]!), "Cooler")
  assert.equal(reportNumber(reports[0]!), "lkm-151126-1")
  assert.equal(displayMachineLabel(" 1234 "), "Mesin 1234")
  assert.equal(displayMachineLabel("Giling Gula"), "Giling Gula")

  assert.deepEqual(filterMachineReports(reports, " giling gula ").map((item) => item.id), ["1"])
  assert.deepEqual(filterMachineReports(reports, "", "2026-11-23").map((item) => item.id), ["3"])
  assert.deepEqual(filterMachineReports(reports, "1234", "2026-11-23").map((item) => item.id), ["3"])
  assert.deepEqual(filterMachineReports(reports, "Giling Gula", "2026-11-16"), [])
})

test("nomor mesin diambil dari recordData atau nama mesin numerik", () => {
  const withNumber = report({ id: "1", machineName: "Giling Gula" })
  withNumber.recordData = { nomorMesin: "26" }
  const numericName = report({ id: "2", machineName: "1234" })

  assert.equal(reportMachineNumber(withNumber), "26")
  assert.equal(reportMachineNumber(numericName), "1234")
  assert.equal(reportMachineNumber(report({ id: "3", machineName: "Cooler" })), "")
})

test("meteran disembunyikan dan efektivitas hanya untuk LKM/PM", () => {
  const meter = report({ id: "1", recordType: "electricity-meter", status: "reported" })
  const lkt = report({ id: "2", recordType: "lkt", status: "closed" })
  const lkm = report({ id: "3", recordType: "lkm", status: "reported", waktuSelesai: "2026-11-15T10:00" })

  assert.equal(isMeterRecordType("gas-meter"), true)
  assert.equal(isMeterRecordType("lkm"), false)
  assert.equal(isMachineHistoryReport(meter), false)
  assert.equal(isMachineHistoryReport(lkt), false)
  assert.equal(isMachineHistoryReport(lkm), true)
  assert.equal(isEffectivenessRecordType("lkm"), true)
  assert.equal(isEffectivenessRecordType("pm"), true)
  assert.equal(isEffectivenessRecordType("lkt"), false)
  assert.equal(isEffectivenessRecordType("gas-meter"), false)

  assert.deepEqual(machineHistoryStats([lkm, lkt, meter]), {
    total: 3,
    workOrders: 1,
    downtimeMenit: 30,
    rataRataDowntime: 30,
    selesai: 1,
    persentaseSelesai: 100,
  })
})

test("selesai dihitung dari waktu selesai dan meter tidak masuk denominator", () => {
  const workOrder = report({ id: "1", day: 15, downtimeMenit: 60, status: "reported", waktuSelesai: "2026-11-15T10:00" })
  const unfinished = report({ id: "2", day: 15, downtimeMenit: 30, status: "in_progress" })
  const meter = report({ id: "3", day: 16, recordType: "electricity-meter", status: "reported", downtimeMenit: 0 })

  assert.deepEqual(machineHistoryStats([workOrder, unfinished, meter]), {
    total: 3,
    workOrders: 2,
    downtimeMenit: 90,
    rataRataDowntime: 45,
    selesai: 1,
    persentaseSelesai: 50,
  })
})

test("grafik harian memakai tanggal operasional dan grafik bulanan tersedia untuk semua waktu", () => {
  const reports = [
    report({ id: "1", day: 15, downtimeMenit: 60, status: "resolved" }),
    report({ id: "2", day: 15, downtimeMenit: 30, status: "in_progress" }),
    report({ id: "3", day: 17, line: "Line 2", downtimeMenit: 120, status: "closed" }),
    report({ id: "4", iso: "2026-11-30T22:00:00.000Z", downtimeMenit: 15 }),
  ]

  const daily = buildDailySeries(reports, "2026-11")
  assert.equal(daily.length, 30)
  assert.deepEqual(daily[14], { day: 15, label: "15", laporan: 2, downtime: 90 })
  assert.deepEqual(daily[16], { day: 17, label: "17", laporan: 1, downtime: 120 })
  assert.deepEqual(daily[29], { day: 30, label: "30", laporan: 1, downtime: 15 })

  const monthly = buildMonthlySeries([
    ...reports,
    report({ id: "5", iso: "2026-12-01T00:00:00.000Z", downtimeMenit: 20 }),
  ])
  assert.deepEqual(monthly.map((item) => item.month), ["2026-11", "2026-12"])
  assert.equal(monthly[0]!.laporan, 4)
  assert.equal(monthly[1]!.downtime, 20)
})

test("perbandingan line memuat rata-rata downtime per laporan", () => {
  const lines = buildLineComparison([
    report({ id: "1", day: 15, downtimeMenit: 60, status: "resolved" }),
    report({ id: "2", day: 15, downtimeMenit: 30, status: "reported" }),
    report({ id: "3", day: 17, line: "Line 2", downtimeMenit: 120, status: "closed" }),
  ])

  assert.deepEqual(lines.map((line) => line.line), ["Line 2", "Line 1"])
  assert.deepEqual(lines[0], { line: "Line 2", laporan: 1, downtime: 120, rataRata: 120, selesai: 1 })
  assert.deepEqual(lines[1], { line: "Line 1", laporan: 2, downtime: 90, rataRata: 45, selesai: 1 })
})

test("cetak A5 landscape memakai data terpilih dan meng-escape teks", () => {
  const html = buildMachineHistoryPrintHtml({
    machineLabel: "Giling Gula",
    machineNumberLabel: "26",
    lineLabel: "Line 09",
    periodLabel: "November 2026",
    dateLabel: "15 Nov 2026",
    generatedLabel: "27 Nov 2026 20:00",
    stats: machineHistoryStats([report({ id: "1", day: 15, downtimeMenit: 45 })]),
    rows: [{
      nomor: "lkm-151126-001",
      tanggal: "15 Nov 2026",
      jenis: "Laporan LKM",
      line: "Line 1",
      tim: "Shift 1",
      kategori: "Mekanik",
      deskripsi: "<script>alert(1)</script>",
      spareParts: "Bearing 6204 (2), Seal O-ring (1)",
      tindakan: "Ganti bearing",
      downtime: 45,
    }],
  })

  assert.match(html, /@page\{size:A5 landscape/)
  assert.match(html, /Mesin:<\/span> <b>Giling Gula<\/b>/)
  assert.match(html, /Line:<\/span> Line 09/)
  assert.match(html, /Periode:<\/span> November 2026/)
  assert.match(html, /Tanggal:<\/span> 15 Nov 2026/)
  assert.match(html, /Daftar Riwayat Mesin/)
  assert.match(html, /lkm-151126-001/)
  assert.match(html, /Bearing 6204 \(2\)/)
  assert.match(html, /Seal O-ring \(1\)/)
  assert.match(html, /Ganti bearing/)
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/)
  assert.doesNotMatch(html, /<script>alert\(1\)/)
  assert.doesNotMatch(html, /<th>Status<\/th>/)
})
