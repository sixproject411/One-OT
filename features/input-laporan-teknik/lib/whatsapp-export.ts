import { format } from "date-fns"

import type { LaporanTeknik, ReportAttachmentCategory } from "../model/types"
import { resolveReportJamKerja } from "./jam-kerja"
import { isWorkflowRecordType } from "./report-type"

export interface WhatsAppFilterInfo {
  date?: string
  jamKerja?: string
  team?: string
  line?: string
  machine?: string
  machineNumber?: string
  search?: string
}

const NUMBER_FORMAT = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 })

const PHOTO_LABELS: Record<ReportAttachmentCategory, string> = {
  lkm: "Foto LKM",
  lkt: "Foto LKT",
  before: "Foto Sebelum",
  after: "Foto Sesudah",
  support: "Foto Pendukung",
  meter: "Foto Meter",
}

function toDate(value: LaporanTeknik["tanggalKejadian"]): Date | null {
  if (!value || typeof value.toDate !== "function") return null
  try {
    const date = value.toDate()
    return date instanceof Date && !Number.isNaN(date.getTime()) ? date : null
  } catch {
    return null
  }
}

function recordTypePriority(recordType?: string): number {
  if (!recordType || recordType === "lkm") return 0
  if (recordType === "pm") return 1
  if (recordType === "lkt") return 2
  return 3
}

function sortedReports(reports: LaporanTeknik[]): LaporanTeknik[] {
  return [...reports].sort((left, right) => {
    const typeDiff = recordTypePriority(left.recordType) - recordTypePriority(right.recordType)
    if (typeDiff !== 0) return typeDiff
    const leftDate = toDate(left.tanggalKejadian) ?? toDate(left.createdAt)
    const rightDate = toDate(right.tanggalKejadian) ?? toDate(right.createdAt)
    const leftTime = leftDate?.getTime() ?? 0
    const rightTime = rightDate?.getTime() ?? 0
    return leftTime - rightTime
  })
}

const NO_LINE_LABEL = "Tanpa Line"

function groupReportsByLine(reports: LaporanTeknik[]): Array<{ line: string; items: LaporanTeknik[] }> {
  const byKey = new Map<string, { line: string; items: LaporanTeknik[] }>()
  for (const report of reports) {
    const rawLine = report.line?.trim() || NO_LINE_LABEL
    const key = rawLine.toLowerCase()
    const group = byKey.get(key)
    if (group) {
      group.items.push(report)
    } else {
      byKey.set(key, { line: rawLine, items: [report] })
    }
  }

  return [...byKey.values()]
    .sort((a, b) => {
      if (a.line === NO_LINE_LABEL && b.line !== NO_LINE_LABEL) return 1
      if (b.line === NO_LINE_LABEL && a.line !== NO_LINE_LABEL) return -1
      return a.line.localeCompare(b.line, "id", { numeric: true })
    })
    .map((group) => ({
      line: group.line,
      items: sortedReports(group.items),
    }))
}

function reportNumber(report: LaporanTeknik): string {
  return report.recordData?.nomorLkm
    || report.recordData?.nomorPm
    || report.recordData?.nomorLkt
    || report.recordData?.nomorMeter
    || report.nomorLaporan
    || report.id
}

function formatNumber(value: unknown): string {
  return typeof value === "number" && Number.isFinite(value) ? NUMBER_FORMAT.format(value) : ""
}

/**
 * Baris pertama field jadi bullet, lanjutan barisnya memakai ↳ agar tetap
 * berada di dalam blok laporan saat ditempel di WhatsApp (spasi depan sering
 * diabaikan WA). Tanda `-`/`•` bawaan input dibersihkan supaya tidak dobel.
 */
function formatField(label: string, value: string): string[] {
  const lines = value
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^[-•]\s*/, ""))
    .filter(Boolean)

  if (lines.length === 0) return []
  return [`• ${label}: ${lines[0]}`, ...lines.slice(1).map((line) => `↳ ${line}`)]
}

function filterDescription(filter: WhatsAppFilterInfo): string {
  const parts: string[] = []

  if (filter.date?.trim()) {
    const parsed = new Date(`${filter.date.trim()}T00:00:00`)
    if (!Number.isNaN(parsed.getTime())) parts.push(format(parsed, "dd/MM/yyyy"))
    else parts.push(filter.date.trim())
  }
  if (filter.jamKerja?.trim() && filter.jamKerja !== "all") parts.push(filter.jamKerja.trim())
  if (filter.team?.trim() && filter.team !== "all") parts.push(filter.team.trim())
  if (filter.line?.trim() && filter.line !== "all") parts.push(filter.line.trim())
  if (filter.machine?.trim() && filter.machine !== "all") parts.push(filter.machine.trim())
  if (filter.machineNumber?.trim() && filter.machineNumber !== "all") {
    parts.push(`No. Mesin ${filter.machineNumber.trim()}`)
  }
  if (filter.search?.trim()) parts.push(`Cari: "${filter.search.trim()}"`)

  return parts.length > 0 ? parts.join(" • ") : "Semua laporan terbaru"
}

function reportBlock(report: LaporanTeknik, index: number): string {
  // LKM memakai Waktu A (diterima), bukan tanggal kejadian, agar jam di teks WA
  // sama dengan waktu yang tercatat di form.
  const receivedAt = report.recordData?.waktuDiterima?.trim()
  const parsedReceived = receivedAt ? new Date(receivedAt) : null
  const receivedDate = parsedReceived && !Number.isNaN(parsedReceived.getTime()) ? parsedReceived : null
  const date = receivedDate ?? toDate(report.tanggalKejadian)
  const timeLabel = date ? `${receivedDate ? "A " : ""}${format(date, "HH:mm")}` : "-"
  const jamKerja = resolveReportJamKerja(report)
  const machineName = report.machineName.trim()
  const machineNumber = report.recordData?.nomorMesin?.trim() ?? ""
  const machineLabel = machineName
    ? (machineNumber ? `${machineName} ${machineNumber}` : machineName)
    : (machineNumber || "-")
  const identity = [
    `${timeLabel}${jamKerja ? ` | ${jamKerja}` : ""}`,
    report.line.trim() || "-",
    machineLabel,
  ].join(" | ")

  const lines = [
    `*${index + 1}. ${reportNumber(report)}*`,
    identity,
  ]

  if (report.deskripsi.trim()) lines.push(...formatField("Kendala", report.deskripsi))
  if (report.tindakanSementara.trim()) lines.push(...formatField("Tindakan", report.tindakanSementara))

  if (isWorkflowRecordType(report.recordType)) {
    lines.push(`• Teknisi: ${report.teknisiNama.trim() || "-"}`)
    if (report.downtimeMenit > 0) lines.push(`• Downtime: ${formatNumber(report.downtimeMenit)} menit`)
  } else {
    const reading = formatNumber(report.recordData?.reading)
    const usage = formatNumber(report.recordData?.usage)
    const unit = report.recordData?.unit?.trim() || ""
    if (reading || usage) {
      const suffix = unit ? ` ${unit}` : ""
      lines.push(`• Pembacaan: ${reading || "-"}${suffix} | Pemakaian: ${usage || "-"}${suffix}`)
    }
    if (report.recordData?.meterName?.trim()) lines.push(`• Meter: ${report.recordData.meterName.trim()}`)
  }

  // Teks WA memakai link Drive. URL Supabase hanya dipakai internal untuk
  // memuat gambar, tidak ditampilkan ke penerima WA.
  const photoLinks = (report.attachments ?? [])
    .map((attachment) => ({
      url: attachment.driveWebViewLink?.trim(),
      label: attachment.category ? PHOTO_LABELS[attachment.category] : "Foto",
    }))
    .filter((item): item is { url: string; label: string } => Boolean(item.url))
  photoLinks.forEach(({ url, label }) => {
    lines.push(`📎 ${label}: ${url}`)
  })

  return lines.map((line) => line.trimEnd()).join("\n")
}

/** Menyusun teks WA dikelompokkan per Line dengan urutan LKM -> PM -> LKT (lalu jam kejadian ascending). */
export function buildWhatsAppReportText(reports: LaporanTeknik[], filter: WhatsAppFilterInfo): string {
  const sections = [
    "*LAPORAN TEKNIK*",
    filterDescription(filter),
    `Jumlah: ${reports.length} laporan`,
  ]

  if (reports.length === 0) {
    sections.push("", "Belum ada laporan sesuai filter.")
  } else {
    const groups = groupReportsByLine(reports)
    for (const group of groups) {
      sections.push(
        "",
        `> *${group.line}*`,
        ...group.items.flatMap((report, index) => [reportBlock(report, index), ""])
      )
    }
  }

  return sections.join("\n").replace(/\n{3,}/g, "\n\n").trim()
}
