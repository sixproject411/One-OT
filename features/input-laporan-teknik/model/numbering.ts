import type { MeterRecordType } from "./types"

export type NumberedRecordType = "lkm" | "pm" | MeterRecordType
export type NumberField = "nomorLkm" | "nomorPm" | "nomorMeter"

const RECORD_NUMBER_PREFIX: Record<NumberedRecordType, string> = {
  lkm: "lkm",
  pm: "pm",
  "gas-meter": "gas",
  "electricity-meter": "listrik",
  "water-meter": "air",
}

/** Prefix nomor: <jenis>-<tanggal>-<jam kerja>- . `Non Shift` memakai token `ns`. Counter 3 digit ditambahkan pemanggil. */
export function buildRecordNumberPrefix(
  dateTime: string,
  timKerja = "",
  type: NumberedRecordType = "lkm"
) {
  const date = new Date(dateTime)
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Tanggal dan jam ${type.toUpperCase()} tidak valid`)
  }

  const yy = String(date.getFullYear()).slice(-2)
  const mm = String(date.getMonth() + 1).padStart(2, "0")
  const dd = String(date.getDate()).padStart(2, "0")
  const shiftMatch = timKerja.match(/shift\s*([123])/i)
  const isNonShift = /^non\s*shift$/i.test(timKerja.trim())
  const hour = date.getHours()
  const shift = shiftMatch
    ? `s${shiftMatch[1]}`
    : isNonShift
      ? "ns"
      : timKerja
        ? timKerja.trim().toLowerCase().replace(/\s+/g, "-")
        : hour >= 6 && hour < 14
          ? "s1"
          : hour >= 14 && hour < 22
            ? "s2"
            : "s3"

  return `${RECORD_NUMBER_PREFIX[type]}-${dd}${mm}${yy}-${shift}-`
}

export function buildLkmNumberPrefix(dateTime: string, timKerja = "") {
  return buildRecordNumberPrefix(dateTime, timKerja, "lkm")
}
