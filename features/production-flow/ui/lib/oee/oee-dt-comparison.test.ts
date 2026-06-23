import { strict as assert } from "node:assert"

import type { DowntimeSavedDocument } from "@/features/production-flow/data/downtime/downtime-firestore"
import type { OeeEntrySavedDocument } from "@/features/production-flow/data/oee/oee-entry-firestore"
import { buildOeeDtComparison } from "@/features/production-flow/ui/lib/oee/oee-dt-comparison"

const OEE_HEADER = [
  "Tanggal",
  "Line",
  "Shift",
  "Regu",
  "Item No",
  "Calendar Time",
  "No Order",
  "Break Time",
  "Maintenance",
  "Trial",
  "SET UP",
  "CHANGE OVER",
  "SHUT DOWN",
  "Machine Downtime",
  "Production Downtime",
  "Material Downtime",
  "Other Downtime",
  "Standard Output",
  "Actual Output",
  "Good Output Kg",
  "Rejects",
  "OEE",
]

function oeeRow(day: number, line: number, shift: number, machine: number, production = 0, other = 0) {
  return [
    `2026-06-${String(day).padStart(2, "0")}`,
    `LINE${String(line).padStart(2, "0")}`,
    shift,
    "A",
    `ITEM-${day}-${line}-${shift}`,
    480,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    machine,
    production,
    0,
    other,
    100,
    100,
    100,
    0,
    100,
  ]
}

function createOeeDocument(rows: Array<Array<string | number | null>>): OeeEntrySavedDocument {
  return {
    aoa: [OEE_HEADER, ...rows],
    metadata: {
      fileName: "oee.xlsx",
      presetId: "oee-entry",
      monthKey: "2026-06",
      weekMode: "auto",
      customEndDays: [],
      sheetName: "Entry",
      rowCount: rows.length + 1,
      colCount: OEE_HEADER.length,
    },
    savedAt: null,
    savedBy: null,
  }
}

function createDowntimeDocument(rows: Array<Array<string | number | null>>): DowntimeSavedDocument {
  return {
    aoa: [
      [
        "Tanggal",
        "Shift",
        "Line",
        "Kode Downtime",
        "No Mesin",
        "Keterangan Jenis Kerusakan",
        "Tindakan Perbaikan",
        "Teknisi",
        "Operator",
        "Jam terima (A)",
        "Jam Mulai Dikerjakan (B)",
        "Jam Selesai (C)",
        "Jam Diterima (D)",
        "Response Time (B-A)",
        "Repair Time (D-B)",
        "Spare Part Terpakai",
        "Line Stop",
        "Start Awal",
        "Stop karena",
      ],
      ...rows,
    ],
    metadata: {
      fileName: "downtime.xlsx",
      presetId: "downtime",
      monthKey: "2026-06",
      weekMode: "auto",
      sheetName: "Oven",
      rowCount: rows.length + 1,
      colCount: 19,
    },
    savedAt: null,
    savedBy: null,
  }
}

function downtimeRow(day: number, line: number, shift: number, lineStop: string) {
  return [day, shift, line, 1, "OV-01", "Bearing aus", "Ganti bearing", "Teknisi", "Operator", "", "", "", "", 0, 0, "", lineStop, "", "Mesin stop"]
}

function rowByKey(result: ReturnType<typeof buildOeeDtComparison>, key: string) {
  const row = result.rows.find((candidate) => candidate.key === key)
  assert.ok(row, `Expected row ${key}`)
  return row
}

function testClassifiesOeeMachineAgainstTechnicalDowntime(): void {
  const oee = createOeeDocument([
    oeeRow(1, 19, 1, 30),
    oeeRow(2, 19, 1, 0, 30),
    oeeRow(3, 19, 1, 40),
    oeeRow(4, 19, 1, 20),
  ])
  const downtime = createDowntimeDocument([
    downtimeRow(1, 19, 1, "08:00-08:30"),
    downtimeRow(2, 19, 1, "09:00-09:30"),
    downtimeRow(3, 19, 1, "10:00-10:50"),
    downtimeRow(5, 19, 1, "11:00-11:25"),
  ])

  const result = buildOeeDtComparison(oee, [downtime], new Set([19]), "shift")

  assert.equal(rowByKey(result, "2026-06-01__19__1").status, "exact_match")
  assert.equal(rowByKey(result, "2026-06-02__19__1").status, "match_total_unplan")
  assert.equal(rowByKey(result, "2026-06-03__19__1").status, "gap")
  assert.equal(rowByKey(result, "2026-06-04__19__1").status, "oee_only")
  assert.equal(rowByKey(result, "2026-06-05__19__1").status, "dt_only")
  assert.equal(result.summary.exactMatchRows, 1)
  assert.equal(result.summary.matchTotalUnplanRows, 1)
  assert.equal(result.summary.gapRows, 1)
  assert.equal(result.summary.oeeOnlyRows, 1)
  assert.equal(result.summary.dtOnlyRows, 1)
}

function testFiltersInactiveLines(): void {
  const oee = createOeeDocument([oeeRow(1, 19, 1, 30), oeeRow(1, 20, 1, 30)])
  const downtime = createDowntimeDocument([downtimeRow(1, 19, 1, "08:00-08:30"), downtimeRow(1, 20, 1, "08:00-08:30")])

  const result = buildOeeDtComparison(oee, [downtime], new Set([19]), "shift")

  assert.deepEqual(result.rows.map((row) => row.lineNumber), [19])
}

function testDailyModeMatchesAcrossShiftCutoffMismatch(): void {
  const oee = createOeeDocument([oeeRow(2, 23, 2, 160)])
  const downtime = createDowntimeDocument([downtimeRow(2, 23, 1, "13:00-15:40")])

  const dailyResult = buildOeeDtComparison(oee, [downtime], new Set([23]), "daily")
  const shiftResult = buildOeeDtComparison(oee, [downtime], new Set([23]), "shift")

  assert.equal(dailyResult.rows.length, 1)
  assert.equal(dailyResult.rows[0]?.key, "2026-06-02__23")
  assert.equal(dailyResult.rows[0]?.mode, "daily")
  assert.equal(dailyResult.rows[0]?.shiftLabel, "S1-S2")
  assert.equal(dailyResult.rows[0]?.oeeMachineDowntime, 160)
  assert.equal(dailyResult.rows[0]?.technicalLineStopMinutes, 160)
  assert.equal(dailyResult.rows[0]?.status, "exact_match")
  assert.equal(dailyResult.summary.exactMatchRows, 1)

  assert.equal(rowByKey(shiftResult, "2026-06-02__23__1").status, "dt_only")
  assert.equal(rowByKey(shiftResult, "2026-06-02__23__2").status, "oee_only")
}

function run(): void {
  testClassifiesOeeMachineAgainstTechnicalDowntime()
  testFiltersInactiveLines()
  testDailyModeMatchesAcrossShiftCutoffMismatch()
  console.log("oee-dt-comparison.test.ts: PASS")
}

run()
