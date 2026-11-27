import type { MeterRecordType } from "./types"

/**
 * Versi skema penomoran. Rules Firestore menolak create laporan dan tulis
 * counter tanpa versi ini, sehingga tab lama yang masih memakai pembacaan
 * counter non-transaksional tidak bisa membuat nomor dobel.
 */
export const NUMBERING_VERSION = 2

export type NumberedRecordType = "lkm" | "pm" | "lkt" | MeterRecordType
export type NumberField = "nomorLkm" | "nomorPm" | "nomorLkt" | "nomorMeter"

const RECORD_NUMBER_PREFIX: Record<NumberedRecordType, string> = {
  lkm: "lkm",
  pm: "pm",
  lkt: "lkt",
  "gas-meter": "gas",
  "electricity-meter": "listrik",
  "water-meter": "air",
}

/** Field di `recordData` yang menyimpan nomor untuk setiap jenis catatan. */
export const RECORD_NUMBER_FIELD: Record<NumberedRecordType, NumberField> = {
  lkm: "nomorLkm",
  pm: "nomorPm",
  lkt: "nomorLkt",
  "gas-meter": "nomorMeter",
  "electricity-meter": "nomorMeter",
  "water-meter": "nomorMeter",
}

/** Path field Firestore yang dipakai untuk mencari nomor tersimpan. */
export const RECORD_NUMBER_FIELD_PATH: Record<NumberedRecordType, string> = {
  lkm: "recordData.nomorLkm",
  pm: "recordData.nomorPm",
  lkt: "recordData.nomorLkt",
  "gas-meter": "recordData.nomorMeter",
  "electricity-meter": "recordData.nomorMeter",
  "water-meter": "recordData.nomorMeter",
}

function parseInputDate(dateTime: string) {
  // Input tanggal saja (LKM/PM) harus tetap mewakili tanggal tersebut, bukan
  // bergeser ke hari sebelumnya ketika cutoff 06:00 diterapkan.
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateTime)
  if (dateOnly) {
    return new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]), 12, 0, 0, 0)
  }
  return new Date(dateTime)
}

/**
 * Hari operasional memakai cutoff 06:00. Sebelum jam 06:00 masih dihitung
 * sebagai hari kalender sebelumnya.
 */
export function getOperationalDate(dateTime: string) {
  const date = parseInputDate(dateTime)
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Tanggal dan jam ${dateTime} tidak valid`)
  }
  if (date.getHours() < 6) date.setDate(date.getDate() - 1)
  return date
}

/** Kunci tanggal urut (ddMMyy) sesuai hari operasional. */
export function getOperationalDateKey(dateTime: string) {
  const date = getOperationalDate(dateTime)
  const yy = String(date.getFullYear()).slice(-2)
  const mm = String(date.getMonth() + 1).padStart(2, "0")
  const dd = String(date.getDate()).padStart(2, "0")
  return `${dd}${mm}${yy}`
}

/**
 * Prefix nomor lintas tim: `<jenis>-<hari operasional>-`.
 * Nomor tidak lagi memuat jam kerja/regu supaya urutannya benar-benar global
 * di semua laporan dengan jenis dan hari operasional yang sama.
 */
export function buildRecordNumberPrefix(dateTime: string, type: NumberedRecordType = "lkm") {
  const dateKey = getOperationalDateKey(dateTime)
  return `${RECORD_NUMBER_PREFIX[type]}-${dateKey}-`
}

/** Kompatibel dengan pemanggil lama yang masih mengirim argumen tim kerja. */
export function buildLkmNumberPrefix(dateTime: string, _timKerja = "") {
  return buildRecordNumberPrefix(dateTime, "lkm")
}

/**
 * Ambil nomor urut dari catatan tersimpan. Format baru `jenis-ddMMyy-NNN` dan
 * format lama `jenis-ddMMyy-<regu>-NNN` keduanya dikenali supaya laporan lama
 * tetap menjadi acuan nomor berikutnya.
 */
export function parseRecordSequence(value: string, prefix: string) {
  const trimmed = value.trim()
  if (!trimmed.startsWith(prefix)) return null

  const match = trimmed.slice(prefix.length).match(/^(?:[^-\s]+-)?(\d+)$/)
  if (!match) return null

  const sequence = Number(match[1])
  return Number.isSafeInteger(sequence) && sequence > 0 ? sequence : null
}

/**
 * Counter menyimpan nomor berikutnya yang akan dipakai. Kembalikan nomor
 * laporan dan nilai counter baru yang sesuai aturan Firestore (create = 1,
 * update = nilai lama + 1).
 */
export function nextSequenceFromCounter(value: unknown): { sequence: number; nextCounterValue: number } {
  const stored = Number(value ?? 0)
  if (!Number.isSafeInteger(stored) || stored <= 0) {
    // Prefix baru: pakai 001, lalu simpan 002 sebagai counter berikutnya.
    // Mengembalikan 1 di sini membuat dua laporan pertama mendapat nomor sama.
    return { sequence: 1, nextCounterValue: 2 }
  }
  return { sequence: stored, nextCounterValue: stored + 1 }
}
