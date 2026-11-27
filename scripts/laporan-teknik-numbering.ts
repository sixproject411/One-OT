/**
 * Helper bersama script audit & repair nomor Input Laporan Teknik.
 *
 * Script hanya membaca/menulis lewat Admin SDK; helper ini murni parsing dan
 * pemuatan env supaya aturan nomor tidak ditulis dua kali.
 */

import { readFileSync } from "node:fs"
import path from "node:path"

export type NumberedToken = "lkm" | "pm" | "lkt" | "gas" | "listrik" | "air"

export interface PrefixInfo {
  token: NumberedToken
  recordType: string
  field: string
}

export const NUMBER_FIELDS = ["nomorLkm", "nomorPm", "nomorLkt", "nomorMeter"] as const

export const PREFIX_TYPES: readonly PrefixInfo[] = [
  { token: "lkm", recordType: "lkm", field: "nomorLkm" },
  { token: "pm", recordType: "pm", field: "nomorPm" },
  { token: "lkt", recordType: "lkt", field: "nomorLkt" },
  { token: "gas", recordType: "gas-meter", field: "nomorMeter" },
  { token: "listrik", recordType: "electricity-meter", field: "nomorMeter" },
  { token: "air", recordType: "water-meter", field: "nomorMeter" },
]

export const PREFIX_INFO = new Map<string, PrefixInfo>(
  PREFIX_TYPES.map((item) => [item.token, item])
)

/** Skema baru memakai prefix `jenis-ddMMyy-` tanpa token regu. */
export const CANONICAL_PREFIX = /^(lkm|pm|lkt|gas|listrik|air)-\d{6}-$/

export interface StoredNumber {
  prefix: string
  sequence: number
}

/**
 * Terima format baru `lkm-ddMMyy-NNN`, format lama yang menyisipkan regu,
 * huruf kapital, dan tanggal `yyyyMMdd` yang pernah dipakai sebagian data.
 */
export function parseStoredNumber(value: unknown): StoredNumber | null {
  if (typeof value !== "string") return null
  const match = /^(lkm|pm|lkt|gas|listrik|air)-(\d{6}|\d{8})-(?:.*?)(\d+)$/.exec(value.trim().toLowerCase())
  if (!match) return null

  const token = match[1] as NumberedToken
  if (!PREFIX_INFO.has(token)) return null

  const rawDate = match[2]!
  const dateKey = rawDate.length === 8
    ? `${rawDate.slice(6, 8)}${rawDate.slice(4, 6)}${rawDate.slice(2, 4)}`
    : rawDate
  const sequence = Number(match[3])
  if (!Number.isSafeInteger(sequence) || sequence <= 0) return null

  return { prefix: `${token}-${dateKey}-`, sequence }
}

/** Nomor urut tiga digit; nomor di atas 999 tetap ditulis apa adanya. */
export function formatRecordNumber(prefix: string, sequence: number): string {
  return `${prefix}${String(sequence).padStart(3, "0")}`
}

/**
 * Identitas nomor untuk deteksi dobel.
 *
 * Format baru dibandingkan sebagai `prefix + urutan` sehingga `-1` dan `-001`
 * dianggap sama. Format lama yang menyisipkan regu (`...-s1-002`) dibandingkan
 * sebagai teks utuh karena regu memang bagian dari nomor lama.
 */
export function numberIdentity(stored: StoredNumber, value: string): string {
  const raw = value.trim().toLowerCase()
  const canonical = formatRecordNumber(stored.prefix, stored.sequence)
  return raw === canonical ? canonical : raw
}

/** Muat `.env`/`.env.local` tanpa menimpa variabel yang sudah ada. */
export function loadEnvFile(fileName: string): void {
  try {
    const raw = readFileSync(path.join(process.cwd(), fileName), "utf8")
    raw.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith("#")) return
      const separator = trimmed.indexOf("=")
      if (separator <= 0) return
      const key = trimmed.slice(0, separator).trim()
      const value = trimmed.slice(separator + 1).trim().replace(/^['"]|['"]$/g, "")
      if (!process.env[key]) process.env[key] = value
    })
  } catch {
    // env file opsional
  }
}
