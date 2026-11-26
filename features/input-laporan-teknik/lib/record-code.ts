import type { KerusakanCategory } from "../model/types"
import { getJamKerjaFromTime, normalizeJamKerja } from "./jam-kerja"

function normalizeDowntimeCodePart(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/^(line|shift)\s*/i, "")
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .replace(/[^a-z0-9 ]/g, "")
}

/** Kode jam kerja disisipkan setelah bagian tanggal pada kode downtime/PM. */
export function jamKerjaCode(jamKerja: string, dateTime: string): string {
  const resolved = normalizeJamKerja(jamKerja) || getJamKerjaFromTime(dateTime)

  switch (resolved) {
    case "Shift 1":
      return "s1"
    case "Shift 2":
      return "s2"
    case "Shift 3":
      return "s3"
    case "Non Shift":
      return "ns"
    default:
      return "s1"
  }
}

export function buildRecordCode(type: "lkm" | "pm" | "lkt", input: {
  dateTime: string
  jamKerja: string
  timKerja: string
  line: string
  machineCode: string
  nomorMesin: string
  kategori: KerusakanCategory | ""
}): string {
  const date = new Date(input.dateTime)
  if (Number.isNaN(date.getTime())) return ""

  const yy = String(date.getFullYear()).slice(-2)
  const mm = String(date.getMonth() + 1).padStart(2, "0")
  const dd = String(date.getDate()).padStart(2, "0")
  const teamMatch = input.timKerja.match(/\d{2}/)
  const lineMatch = input.line.match(/\d{2}/)
  const teamCode = teamMatch?.[0] ?? lineMatch?.[0] ?? "00"
  const machineCode = normalizeDowntimeCodePart(input.machineCode) || "00"
  const nomorMesin = normalizeDowntimeCodePart(input.nomorMesin) || "00"
  const kategori = input.kategori ? normalizeDowntimeCodePart(input.kategori.replace(/^kerusakan-/i, "")) : ""
  const shiftCode = jamKerjaCode(input.jamKerja, input.dateTime)

  return `${type}-${dd}${mm}${yy}-${shiftCode}-${teamCode}-${machineCode}-${nomorMesin}-${kategori}`
}
