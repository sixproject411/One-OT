import assert from "node:assert/strict"
import test from "node:test"

import {
  buildDkmCode,
  buildDkmNumberPrefix,
  formatDkmNumber,
  getAllowedNextDkmStages,
  getDkmDateKey,
  isDkmVerifier,
  isValidDkmStageTransition,
  nextDkmSequenceFromCounter,
} from "./numbering"

test("getDkmDateKey uses Asia/Jakarta 06:00 WIB operational cutoff", () => {
  // 2026-12-11 05:30 WIB -> still operational day 10-12-26
  const beforeCutoff = new Date("2026-12-11T05:30:00+07:00")
  assert.equal(getDkmDateKey(beforeCutoff), "101226")
  assert.equal(buildDkmNumberPrefix(beforeCutoff), "dkm-101226-")

  // 2026-12-11 06:00 WIB -> operational day 11-12-26
  const atCutoff = new Date("2026-12-11T06:00:00+07:00")
  assert.equal(getDkmDateKey(atCutoff), "111226")
  assert.equal(formatDkmNumber(buildDkmNumberPrefix(atCutoff), 1), "dkm-111226-001")
})

test("nextDkmSequenceFromCounter increments monotonically", () => {
  assert.deepEqual(nextDkmSequenceFromCounter(undefined), { sequence: 1, nextCounterValue: 2 })
  assert.deepEqual(nextDkmSequenceFromCounter(2), { sequence: 2, nextCounterValue: 3 })
  assert.deepEqual(nextDkmSequenceFromCounter(15), { sequence: 15, nextCounterValue: 16 })
})

test("buildDkmCode produces normalized dkm prefix with shift, divisi, line, machine, number", () => {
  const code = buildDkmCode({
    tanggalKejadian: new Date("2026-12-11T10:15:00+07:00"),
    divisi: "Produksi",
    line: "Line 09",
    namaMesin: "Packing Primer",
    nomorMesin: "02",
  })
  assert.equal(code, "dkm-111226-s1-produk-l09-packingprime-02")
})

test("isDkmVerifier allows admin and SM of all divisions", () => {
  assert.equal(isDkmVerifier({ role: "admin", position: "STAFF" }), true)
  assert.equal(isDkmVerifier({ role: "user", position: "SM TEKNIK" }), true)
  assert.equal(isDkmVerifier({ role: "user", position: "SM PRODUKSI" }), true)
  assert.equal(isDkmVerifier({ role: "user", position: "SM QC" }), true)
  assert.equal(isDkmVerifier({ role: "user", position: "SM WAREHOUSE" }), true)
  assert.equal(isDkmVerifier({ role: "user", position: "POM" }), true)
  assert.equal(isDkmVerifier({ role: "user", position: "SPV TEKNIK" }), false)
  assert.equal(isDkmVerifier({ role: "user", position: "" }), false)
})

test("stage transitions enforce 5-stage workflow and final verifier guard", () => {
  assert.equal(isValidDkmStageTransition("input_laporan", "pengecekan_teknik"), true)
  assert.equal(isValidDkmStageTransition("input_laporan", "verifikasi_sm_admin"), false)
  assert.equal(isValidDkmStageTransition("pengecekan_teknik", "persiapan_alat_bahan"), true)
  assert.equal(isValidDkmStageTransition("pengecekan_teknik", "selesai_pengerjaan"), true)
  assert.equal(isValidDkmStageTransition("selesai_pengerjaan", "verifikasi_sm_admin"), true)
  assert.equal(isValidDkmStageTransition("verifikasi_sm_admin", "input_laporan"), false)

  assert.deepEqual(getAllowedNextDkmStages("selesai_pengerjaan", false), [
    "pengecekan_teknik",
    "persiapan_alat_bahan",
  ])
  assert.deepEqual(getAllowedNextDkmStages("selesai_pengerjaan", true), [
    "verifikasi_sm_admin",
    "pengecekan_teknik",
    "persiapan_alat_bahan",
  ])
})
