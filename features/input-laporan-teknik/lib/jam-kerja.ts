import { JAM_KERJA_OPTIONS, type JamKerja, type LaporanTeknik } from "../model/types"

export { JAM_KERJA_OPTIONS }
export type { JamKerja }

/** Terima nilai dari form/draft/Firestore dan kembalikan opsi kanonik. */
export function normalizeJamKerja(value?: string): JamKerja | "" {
  const trimmed = value?.trim()
  if (!trimmed) return ""
  return JAM_KERJA_OPTIONS.find(
    (option) => option.toLowerCase() === trimmed.toLowerCase()
  ) ?? ""
}

/** 06:00–14:00 Shift 1, 14:00–22:00 Shift 2, di luar itu Shift 3. */
export function getJamKerjaFromTime(value: string | Date): JamKerja {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return "Shift 1"

  const hour = date.getHours()
  if (hour >= 6 && hour < 14) return "Shift 1"
  if (hour >= 14 && hour < 22) return "Shift 2"
  return "Shift 3"
}

/**
 * Urutan prioritas: jamKerja (baru) → shift (legacy) → tim kerja → waktu.
 * Laporan lama tetap terbaca tanpa perlu migrasi data.
 */
export function resolveReportJamKerja(report: LaporanTeknik): string {
  const explicit = normalizeJamKerja(report.recordData?.jamKerja)
  if (explicit) return explicit

  const legacy = normalizeJamKerja(report.recordData?.shift)
  if (legacy) return legacy

  const teamShift = report.recordData?.timKerja?.match(/shift\s*([123])/i)
  if (teamShift) return `Shift ${teamShift[1]}`

  if (report.tanggalKejadian) return getJamKerjaFromTime(report.tanggalKejadian.toDate())
  return ""
}

/** Dipakai agar nilai jam kerja tidak ikut tampil sebagai opsi "tim kerja". */
export function isJamKerjaValue(value?: string) {
  return Boolean(value && normalizeJamKerja(value))
}
