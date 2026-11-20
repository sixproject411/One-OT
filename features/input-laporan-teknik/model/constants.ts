import type {
  KerusakanCategory,
  LaporanPriority,
  LaporanStatus,
} from "./types"

export const STATUS_LABELS: Record<LaporanStatus, string> = {
  reported: "Dilaporkan",
  in_progress: "Dikerjakan",
  waiting_part: "Menunggu Spare Part",
  resolved: "Selesai Diperbaiki",
  closed: "Ditutup",
  cancelled: "Dibatalkan",
}

export const PRIORITY_LABELS: Record<LaporanPriority, string> = {
  low: "Rendah",
  medium: "Sedang",
  high: "Tinggi",
  critical: "Kritis",
}

export const CATEGORY_LABELS: Record<KerusakanCategory, string> = {
  mekanik: "Mekanik",
  elektrik: "Elektrik",
  pneumatik: "Pneumatik",
  hidrolik: "Hidrolik",
  software: "Software",
  lainnya: "Lainnya",
}

export const STATUS_TRANSITIONS: Record<LaporanStatus, LaporanStatus[]> = {
  reported: ["in_progress", "cancelled"],
  in_progress: ["waiting_part", "resolved", "cancelled"],
  waiting_part: ["in_progress", "resolved", "cancelled"],
  resolved: ["closed", "in_progress"],
  closed: [],
  cancelled: [],
}

export const ACTIVE_STATUSES: LaporanStatus[] = [
  "reported",
  "in_progress",
  "waiting_part",
]
