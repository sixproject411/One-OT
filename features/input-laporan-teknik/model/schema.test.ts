import assert from "node:assert/strict"
import test from "node:test"

import { laporanTeknikFormSchema } from "./schema"

const validInput = {
  tanggalKejadian: "2026-11-20T08:30",
  line: "Line 3",
  area: "Area Filling",
  machineId: "machine-1",
  kategori: "mekanik" as const,
  prioritas: "high" as const,
  deskripsi: "Bearing conveyor aus dan menimbulkan suara kasar.",
  tindakanSementara: "Conveyor dihentikan sementara.",
  teknisiNama: "Budi",
  downtimeMenit: 45,
}

test("schema menerima laporan yang valid", () => {
  assert.equal(laporanTeknikFormSchema.safeParse(validInput).success, true)
})

test("schema menolak deskripsi yang terlalu pendek", () => {
  assert.equal(
    laporanTeknikFormSchema.safeParse({ ...validInput, deskripsi: "rusak" }).success,
    false
  )
})

test("schema menolak downtime negatif", () => {
  assert.equal(
    laporanTeknikFormSchema.safeParse({ ...validInput, downtimeMenit: -1 }).success,
    false
  )
})
