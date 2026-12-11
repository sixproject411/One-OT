import { DKM_STAGE_META, DKM_VERIFIER_POSITIONS } from "./constants"
import type { DkmStage } from "./types"

const WIB_PARTS_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
})

type WibDateParts = {
  year: number
  month: number
  day: number
  hour: number
  minute: number
}

export function getWibParts(date: Date): WibDateParts {
  const parts = WIB_PARTS_FORMATTER.formatToParts(date)
  const read = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0)
  return {
    year: read("year"),
    month: read("month"),
    day: read("day"),
    hour: read("hour"),
    minute: read("minute"),
  }
}

function pad2(n: number): string {
  return String(n).padStart(2, "0")
}

/**
 * Menghitung tanggal operasional WIB dengan batas ganti hari pukul 06:00 WIB
 * (konsisten dengan input-laporan-teknik, bebas bug timezone lokal browser).
 */
export function getOperationalDateWib(date: Date): { year: number; month: number; day: number } {
  const wib = getWibParts(date)
  if (wib.hour >= 6) {
    return { year: wib.year, month: wib.month, day: wib.day }
  }
  const shifted = new Date(Date.UTC(wib.year, wib.month - 1, wib.day - 1))
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  }
}

export function getDkmDateKey(date: Date): string {
  const op = getOperationalDateWib(date)
  return `${pad2(op.day)}${pad2(op.month)}${String(op.year).slice(-2)}`
}

export function buildDkmNumberPrefix(date: Date): string {
  return `dkm-${getDkmDateKey(date)}-`
}

export function formatDkmNumber(prefix: string, sequence: number): string {
  return `${prefix}${String(sequence).padStart(3, "0")}`
}

export function nextDkmSequenceFromCounter(currentValue: unknown): {
  sequence: number
  nextCounterValue: number
} {
  if (typeof currentValue === "number" && Number.isInteger(currentValue) && currentValue >= 1) {
    return { sequence: currentValue, nextCounterValue: currentValue + 1 }
  }
  return { sequence: 1, nextCounterValue: 2 }
}

export function buildDkmFallbackReportNumber(date: Date, docId: string): string {
  const op = getOperationalDateWib(date)
  return `DKM-${op.year}${pad2(op.month)}-${docId.slice(-6).toUpperCase()}`
}

function normalizeCodePart(value: string, fallback: string, maxLen = 14): string {
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, maxLen)
  return cleaned || fallback
}

export function getWibShiftCode(date: Date): "s1" | "s2" | "s3" {
  const { hour } = getWibParts(date)
  if (hour >= 6 && hour < 14) return "s1"
  if (hour >= 14 && hour < 22) return "s2"
  return "s3"
}

export function buildDkmCode(input: {
  tanggalKejadian: Date
  divisi: string
  line: string
  namaMesin: string
  nomorMesin: string
}): string {
  const dateKey = getDkmDateKey(input.tanggalKejadian)
  const shiftCode = getWibShiftCode(input.tanggalKejadian)
  const divCode = normalizeCodePart(input.divisi, "div", 6)
  const lineDigits = input.line.match(/\d+/)?.[0]?.slice(0, 2)
  const lineCode = lineDigits ? `l${lineDigits.padStart(2, "0")}` : normalizeCodePart(input.line, "l00", 6)
  const machineCode = normalizeCodePart(input.namaMesin, "mesin", 12)
  const machineNo = normalizeCodePart(input.nomorMesin, "00", 6)
  return `dkm-${dateKey}-${shiftCode}-${divCode}-${lineCode}-${machineCode}-${machineNo}`
}

export function getDkmStageNumber(stage: DkmStage): number {
  return DKM_STAGE_META[stage].number
}

export function isDkmVerifier(actor: { role?: string | null; position?: string | null } | null | undefined): boolean {
  if (!actor) return false
  if (actor.role === "admin") return true
  const pos = (actor.position ?? "").trim().toUpperCase()
  if (!pos) return false
  if (pos.startsWith("SM ")) return true
  return (DKM_VERIFIER_POSITIONS as readonly string[]).includes(pos)
}

export function getAllowedNextDkmStages(
  current: DkmStage,
  canVerifyFinal: boolean
): DkmStage[] {
  switch (current) {
    case "input_laporan":
      return ["pengecekan_teknik"]
    case "pengecekan_teknik":
      return ["persiapan_alat_bahan", "selesai_pengerjaan"]
    case "persiapan_alat_bahan":
      return ["selesai_pengerjaan"]
    case "selesai_pengerjaan":
      return canVerifyFinal
        ? ["verifikasi_sm_admin", "pengecekan_teknik", "persiapan_alat_bahan"]
        : ["pengecekan_teknik", "persiapan_alat_bahan"]
    case "verifikasi_sm_admin":
      return []
  }
}

export function isValidDkmStageTransition(from: DkmStage, to: DkmStage): boolean {
  if (from === to) return true
  if (from === "input_laporan") return to === "pengecekan_teknik"
  if (from === "pengecekan_teknik") return to === "persiapan_alat_bahan" || to === "selesai_pengerjaan"
  if (from === "persiapan_alat_bahan") return to === "selesai_pengerjaan"
  if (from === "selesai_pengerjaan") {
    return to === "verifikasi_sm_admin" || to === "pengecekan_teknik" || to === "persiapan_alat_bahan"
  }
  return false
}
