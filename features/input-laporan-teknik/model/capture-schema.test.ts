import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

import {
  electricityMeterCaptureSchema,
  gasMeterCaptureSchema,
  lkmCaptureSchema,
  lktCaptureSchema,
  pmCaptureSchema,
  waterMeterCaptureSchema,
} from "./capture-schema"
import {
  buildRecordNumberPrefix,
  getOperationalDateKey,
  nextSequenceFromCounter,
  parseRecordSequence,
} from "./numbering"

const firestoreRules = readFileSync(
  new URL("../../../firebase/firestore.rules", import.meta.url),
  "utf8"
)

const commonInput = {
  dateTime: "2026-11-21",
  line: "Line 09",
  area: "Area Filling",
  technician: "Budi",
  jamKerja: "Shift 1",
  timKerja: "Shift 1",
  machineId: "machine-1",
  nomorMesin: "01",
  kategori: "kerusakan-mekanik" as const,
  description: "Bearing conveyor aus dan menimbulkan suara kasar.",
  action: "Conveyor dihentikan sementara.",
  sparePartsUsed: [{ name: "Bearing 6204", quantity: 2 }],
}

test("skema LKM menerima data lengkap dengan waktu downtime", () => {
  const result = lkmCaptureSchema.safeParse({
    ...commonInput,
    type: "lkm",
    nomorLkm: "lkm-211126-001",
    kodeDowntime: "lkm-211126-09-mc-01-mekanik",
    waktuDiterima: "2026-11-21T08:00",
    waktuDikerjakan: "2026-11-21T08:15",
    waktuSelesai: "2026-11-21T09:00",
    waktuDiserahkan: "2026-11-21T09:05",
    lineStop: "2026-11-21T08:10",
    lineStart: "2026-11-21T09:00",
    downtime: 65,
  })

  assert.equal(result.success, true, result.success ? undefined : result.error.message)
})

test("skema LKM menerima data tanpa line stop dan line start", () => {
  const result = lkmCaptureSchema.safeParse({
    ...commonInput,
    type: "lkm",
    nomorLkm: "lkm-211126-001",
    kodeDowntime: "lkm-211126-09-mc-01-mekanik",
    waktuDiterima: "2026-11-21T08:00",
    waktuDikerjakan: "2026-11-21T08:15",
    waktuSelesai: "2026-11-21T09:00",
    waktuDiserahkan: "2026-11-21T09:05",
    downtime: 65,
  })

  assert.equal(result.success, true, result.success ? undefined : result.error.message)
})

test("skema LKM menerima lebih dari satu kejadian line stop beserta total menit", () => {
  const result = lkmCaptureSchema.safeParse({
    ...commonInput,
    type: "lkm",
    nomorLkm: "lkm-211126-002",
    kodeDowntime: "lkm-211126-09-mc-01-mekanik",
    waktuDiterima: "2026-11-21T08:00",
    waktuDikerjakan: "2026-11-21T08:15",
    waktuSelesai: "2026-11-21T09:30",
    waktuDiserahkan: "2026-11-21T09:35",
    lineStop: "2026-11-21T08:10",
    lineStart: "2026-11-21T08:25",
    lineStops: [
      { lineStop: "2026-11-21T08:10", lineStart: "2026-11-21T08:25" },
      { lineStop: "2026-11-21T09:00", lineStart: "2026-11-21T09:20" },
    ],
    totalLineStopMenit: 35,
    downtime: 95,
  })

  assert.equal(result.success, true, result.success ? undefined : result.error.message)
})

test("skema PM menerima data tanpa kolom waktu downtime", () => {
  const result = pmCaptureSchema.safeParse({
    ...commonInput,
    type: "pm",
    nomorPm: "pm-211126-001",
    kodePm: "pm-211126-09-mc-01-mekanik",
  })

  assert.equal(result.success, true, result.success ? undefined : result.error.message)
})

test("skema LKT mengikuti PM tanpa kolom waktu downtime", () => {
  const result = lktCaptureSchema.safeParse({
    ...commonInput,
    type: "lkt",
    nomorLkt: "lkt-211126-001",
    kodeLkt: "lkt-211126-09-mc-01-mekanik",
  })

  assert.equal(result.success, true, result.success ? undefined : result.error.message)
})

test("skema LKT menolak nomor kosong", () => {
  const result = lktCaptureSchema.safeParse({
    ...commonInput,
    type: "lkt",
    nomorLkt: "",
    kodeLkt: "lkt-211126-09-mc-01-mekanik",
  })

  assert.equal(result.success, false)
})

test("skema menerima Non Shift dan menolak jam kerja di luar daftar", () => {
  const valid = pmCaptureSchema.safeParse({
    ...commonInput,
    jamKerja: "Non Shift",
    type: "pm",
    nomorPm: "pm-211126-001",
    kodePm: "pm-211126-09-mc-01-mekanik",
  })
  assert.equal(valid.success, true, valid.success ? undefined : valid.error.message)

  const invalid = pmCaptureSchema.safeParse({
    ...commonInput,
    jamKerja: "Shift 4",
    type: "pm",
    nomorPm: "pm-211126-001",
    kodePm: "pm-211126-09-mc-01-mekanik",
  })
  assert.equal(invalid.success, false)
})

test("skema PM menolak nomor PM kosong", () => {
  const result = pmCaptureSchema.safeParse({
    ...commonInput,
    type: "pm",
    nomorPm: "",
    kodePm: "pm-211126-09-mc-01-mekanik",
  })

  assert.equal(result.success, false)
})

test("skema PM menolak kategori kerusakan di luar daftar", () => {
  const result = pmCaptureSchema.safeParse({
    ...commonInput,
    type: "pm",
    nomorPm: "pm-211126-001",
    kategori: "mekanik",
  })

  assert.equal(result.success, false)
})

const meterInput = {
  dateTime: "2026-11-21T08:00",
  line: "Line 09",
  area: "",
  technician: "Budi",
  jamKerja: "Shift 1",
  timKerja: "Shift 1",
  nomorMeter: "gas-211126-001",
  meterName: "Gas Meter 1",
  reading: 1250,
  usage: 25,
  unit: "m3",
}

test("skema meter menerima nomor laporan dan pemakaian", () => {
  const result = gasMeterCaptureSchema.safeParse({ ...meterInput, type: "gas-meter" })

  assert.equal(result.success, true, result.success ? undefined : result.error.message)
})

test("skema meter menolak nomor laporan kosong", () => {
  const result = gasMeterCaptureSchema.safeParse({
    ...meterInput,
    type: "gas-meter",
    nomorMeter: "",
  })

  assert.equal(result.success, false)
})

test("skema meter menolak pembacaan lebih kecil dari pencatatan terakhir", () => {
  const result = gasMeterCaptureSchema.safeParse({
    ...meterInput,
    type: "gas-meter",
    usage: -1,
  })

  assert.equal(result.success, false)
  assert.equal(
    result.success ? undefined : result.error.issues[0]?.message,
    "Angka pembacaan tidak boleh lebih kecil dari pencatatan terakhir"
  )
})

test("skema listrik dan air mengikuti aturan meter yang sama", () => {
  for (const [schema, type, prefix] of [
    [electricityMeterCaptureSchema, "electricity-meter", "listrik"],
    [waterMeterCaptureSchema, "water-meter", "air"],
  ] as const) {
    const valid = schema.safeParse({
      ...meterInput,
      type,
      nomorMeter: `${prefix}-211126-001`,
    })
    assert.equal(valid.success, true, valid.success ? undefined : valid.error.message)

    const wrongType = schema.safeParse({ ...meterInput, type: "gas-meter" })
    assert.equal(wrongType.success, false)

    const negativeUsage = schema.safeParse({ ...meterInput, type, usage: -2 })
    assert.equal(negativeUsage.success, false)
  }
})

test("prefix nomor memakai jenis dan hari operasional, bukan tim kerja", () => {
  assert.equal(buildRecordNumberPrefix("2026-11-21T08:00", "lkm"), "lkm-211126-")
  assert.equal(buildRecordNumberPrefix("2026-11-21T18:00", "pm"), "pm-211126-")
  assert.equal(buildRecordNumberPrefix("2026-11-21T08:00", "lkt"), "lkt-211126-")
  assert.equal(buildRecordNumberPrefix("2026-11-21T08:00", "gas-meter"), "gas-211126-")
  assert.equal(buildRecordNumberPrefix("2026-11-21T08:00", "electricity-meter"), "listrik-211126-")
  assert.equal(buildRecordNumberPrefix("2026-11-21T08:00", "water-meter"), "air-211126-")
  assert.equal(buildRecordNumberPrefix("2026-11-21", "lkm"), "lkm-211126-")
})

test("cutoff hari operasional pukul 06:00", () => {
  assert.equal(getOperationalDateKey("2026-11-22T05:59"), "211126")
  assert.equal(getOperationalDateKey("2026-11-22T06:00"), "221126")
  assert.equal(buildRecordNumberPrefix("2026-11-22T05:59", "lkm"), "lkm-211126-")
  assert.equal(buildRecordNumberPrefix("2026-11-22T06:00", "lkm"), "lkm-221126-")
})

test("counter menyimpan nomor berikutnya dan naik satu saat dipakai", () => {
  assert.deepEqual(nextSequenceFromCounter(undefined), { sequence: 1, nextCounterValue: 2 })
  assert.deepEqual(nextSequenceFromCounter(0), { sequence: 1, nextCounterValue: 2 })
  assert.deepEqual(nextSequenceFromCounter(5), { sequence: 5, nextCounterValue: 6 })
  assert.deepEqual(nextSequenceFromCounter(15), { sequence: 15, nextCounterValue: 16 })
  assert.deepEqual(nextSequenceFromCounter("7"), { sequence: 7, nextCounterValue: 8 })
})

test("aturan Firestore mengizinkan counter baru menyimpan nomor berikutnya", () => {
  const counterStart = firestoreRules.indexOf("match /projects/input-laporan-teknik/counters")
  const counterEnd = firestoreRules.indexOf("match /projects/input-laporan-teknik/machines")
  assert.notEqual(counterStart, -1)
  assert.notEqual(counterEnd, -1)
  const counterRules = firestoreRules.slice(counterStart, counterEnd)
  const createRule = counterRules.slice(0, counterRules.indexOf("allow update"))

  assert.equal(nextSequenceFromCounter(undefined).nextCounterValue, 2)
  assert.match(createRule, /request\.resource\.data\.value == 2/)
  assert.doesNotMatch(createRule, /request\.resource\.data\.value == 1/)
})

test("empat laporan pertama pada prefix baru tidak boleh ada nomor dobel", () => {
  let counter: number | undefined
  const sequences: number[] = []
  for (let index = 0; index < 4; index += 1) {
    const next = nextSequenceFromCounter(counter)
    sequences.push(next.sequence)
    counter = next.nextCounterValue
  }
  assert.deepEqual(sequences, [1, 2, 3, 4])
})

test("nomor lama dengan token tim tetap menjadi acuan urutan", () => {
  const prefix = "lkm-211126-"
  assert.equal(parseRecordSequence("lkm-211126-004", prefix), 4)
  assert.equal(parseRecordSequence("lkm-211126-s1-004", prefix), 4)
  assert.equal(parseRecordSequence("lkm-211126-ns-004", prefix), 4)
  assert.equal(parseRecordSequence("lkm-211127-004", prefix), null)
  assert.equal(parseRecordSequence("pm-211126-004", prefix), null)
  assert.equal(parseRecordSequence("lkm-211126-", prefix), null)
})
