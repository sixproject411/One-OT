import assert from "node:assert/strict"
import test from "node:test"

import {
  attachmentHotBytes,
  computeNextHotFloorMs,
  selectRetentionCandidates,
  type HotEntry,
} from "./storage-retention"

function entry(id: string, size: number, createdAtMs: number, synced = true): HotEntry {
  return {
    reportId: id,
    index: 0,
    createdAtMs,
    size,
    attachment: {
      path: `projects/input-laporan-teknik/reports/${id}/attachments/photo.jpg`,
      size,
      ...(synced
        ? {
            driveFileId: `drive-${id}`,
            driveWebViewLink: `https://drive.google.com/file/d/drive-${id}/view`,
          }
        : {}),
    },
  }
}

test("attachmentHotBytes menjumlahkan ukuran foto asli dan thumbnail secara aman", () => {
  assert.equal(attachmentHotBytes({ size: 200_000, thumbnailSize: 3_000 }), 203_000)
  assert.equal(attachmentHotBytes({ size: 150_000 }), 150_000)
  assert.equal(attachmentHotBytes({ size: Number.NaN, thumbnailSize: -5 }), 0)
})

test("selectRetentionCandidates berhenti begitu pemakaian turun ke lowWaterBytes", () => {
  const entries = [
    entry("r1", 100, 1000),
    entry("r2", 100, 2000),
    entry("r3", 100, 3000),
    entry("r4", 100, 4000),
    entry("r5", 100, 5000),
  ]

  // Total 500 > highWater 400; lowWater 300 → cukup hapus 2 file (500 - 200 = 300)
  const result = selectRetentionCandidates(entries, 500, {
    highWaterBytes: 400,
    lowWaterBytes: 300,
    maxDeletesPerRun: 50,
  })

  assert.deepEqual(
    result.candidates.map((item) => item.reportId),
    ["r1", "r2"]
  )
  assert.equal(result.freedBytes, 200)
  assert.equal(result.skippedCount, 0)
})

test("selectRetentionCandidates melewati foto tanpa Drive dan menghormati maxDeletesPerRun", () => {
  const entries = [
    entry("r1", 100, 1000, false),
    entry("r2", 100, 2000, true),
    entry("r3", 100, 3000, true),
    entry("r4", 100, 4000, true),
  ]

  const result = selectRetentionCandidates(entries, 400, {
    highWaterBytes: 350,
    lowWaterBytes: 100,
    maxDeletesPerRun: 2,
  })

  assert.deepEqual(
    result.candidates.map((item) => item.reportId),
    ["r2", "r3"]
  )
  assert.equal(result.skippedCount, 1)
  assert.equal(result.freedBytes, 200)
})

test("selectRetentionCandidates tidak memilih apa pun jika masih di bawah highWaterBytes", () => {
  const entries = [entry("r1", 100, 1000), entry("r2", 100, 2000)]
  const result = selectRetentionCandidates(entries, 200, {
    highWaterBytes: 200,
    lowWaterBytes: 150,
    maxDeletesPerRun: 10,
  })

  assert.equal(result.candidates.length, 0)
  assert.equal(result.freedBytes, 0)
})

test("computeNextHotFloorMs menyimpan createdAt tertua yang masih hot atau maju ke akhir bila semua arsip", () => {
  // Masih ada r1 (belum sync Drive) dan r3 (masih hot) → floor harus tetap di r1 (1000)
  assert.equal(
    computeNextHotFloorMs([{ createdAtMs: 3000 }, { createdAtMs: 1000 }], 5000, true),
    1000
  )

  // Semua hot sudah diarsipkan sampai akhir koleksi → floor maju ke dokumen terakhir (5000)
  assert.equal(computeNextHotFloorMs([], 5000, true), 5000)

  // Belum sampai akhir koleksi dan tidak ada hot → jangan majukan floor sembarangan
  assert.equal(computeNextHotFloorMs([], 5000, false), null)
})
