import assert from "node:assert/strict"
import test from "node:test"

import {
  electricityMeterCaptureSchema,
  gasMeterCaptureSchema,
  lkmCaptureSchema,
  pmCaptureSchema,
  waterMeterCaptureSchema,
} from "./capture-schema"
import { buildRecordNumberPrefix } from "./numbering"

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
    nomorLkm: "lkm-211126-s1-001",
    kodeDowntime: "lkm-211126-09-mc-01-mekanik",
    waktuDiterima: "2026-11-21T08:00",
    waktuDikerjakan: "2026-11-21T08:15",
    waktuSelesai: "2026-11-21T09:00",
    waktuDiserahkan: "2026-11-21T09:05",
    downtime: 65,
  })

  assert.equal(result.success, true, result.success ? undefined : result.error.message)
})

test("skema PM menerima data tanpa kolom waktu downtime", () => {
  const result = pmCaptureSchema.safeParse({
    ...commonInput,
    type: "pm",
    nomorPm: "pm-211126-s1-001",
    kodePm: "pm-211126-09-mc-01-mekanik",
  })

  assert.equal(result.success, true, result.success ? undefined : result.error.message)
})

test("skema menerima Non Shift dan menolak jam kerja di luar daftar", () => {
  const valid = pmCaptureSchema.safeParse({
    ...commonInput,
    jamKerja: "Non Shift",
    type: "pm",
    nomorPm: "pm-211126-ns-001",
    kodePm: "pm-211126-09-mc-01-mekanik",
  })
  assert.equal(valid.success, true, valid.success ? undefined : valid.error.message)

  const invalid = pmCaptureSchema.safeParse({
    ...commonInput,
    jamKerja: "Shift 4",
    type: "pm",
    nomorPm: "pm-211126-s4-001",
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
    nomorPm: "pm-211126-s1-001",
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
  nomorMeter: "gas-211126-s1-001",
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
      nomorMeter: `${prefix}-211126-s1-001`,
    })
    assert.equal(valid.success, true, valid.success ? undefined : valid.error.message)

    const wrongType = schema.safeParse({ ...meterInput, type: "gas-meter" })
    assert.equal(wrongType.success, false)

    const negativeUsage = schema.safeParse({ ...meterInput, type, usage: -2 })
    assert.equal(negativeUsage.success, false)
  }
})

test("prefix nomor memakai jenis, tanggal, dan jam kerja yang sesuai", () => {
  assert.equal(
    buildRecordNumberPrefix("2026-11-21T08:00", "Shift 2", "lkm"),
    "lkm-211126-s2-"
  )
  assert.equal(
    buildRecordNumberPrefix("2026-11-21T08:00", "Shift 1", "pm"),
    "pm-211126-s1-"
  )
  assert.equal(
    buildRecordNumberPrefix("2026-11-21T08:00", "Shift 3", "gas-meter"),
    "gas-211126-s3-"
  )
  assert.equal(
    buildRecordNumberPrefix("2026-11-21T08:00", "Shift 1", "electricity-meter"),
    "listrik-211126-s1-"
  )
  assert.equal(
    buildRecordNumberPrefix("2026-11-21T08:00", "Shift 1", "water-meter"),
    "air-211126-s1-"
  )
  assert.equal(
    buildRecordNumberPrefix("2026-11-21T08:00", "Non Shift", "lkm"),
    "lkm-211126-ns-"
  )
})
