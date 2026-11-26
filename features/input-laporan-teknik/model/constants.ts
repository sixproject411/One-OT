import type {
  KerusakanCategory,
  MaintenanceResult,
  LaporanPriority,
  LaporanStatus,
  TechnicalRecordType,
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

export const TECHNICAL_RECORD_TYPE_LABELS: Record<TechnicalRecordType, string> = {
  lkm: "Laporan LKM",
  pm: "Laporan PM",
  lkt: "Laporan LKT",
  "gas-meter": "Meteran gas",
  "electricity-meter": "Meteran listrik",
  "water-meter": "Meteran air",
}

export const MAINTENANCE_RESULT_LABELS: Record<MaintenanceResult, string> = {
  completed: "Selesai",
  "follow-up": "Perlu tindak lanjut",
  incomplete: "Belum selesai",
}

export const CATEGORY_LABELS: Record<KerusakanCategory, string> = {
  mekanik: "Mekanik",
  elektrik: "Elektrik",
  pneumatik: "Pneumatik",
  hidrolik: "Hidrolik",
  software: "Software",
  lainnya: "Lainnya",
  "kerusakan-elektrik": "Kerusakan Elektrik",
  "kerusakan-mekanik": "Kerusakan Mekanik",
  "kerusakan-spare-part": "Kerusakan Spare Part",
  "kerusakan-belt-transfer": "Kerusakan Belt Transfer",
  "kerusakan-sistem-angin": "Kerusakan Sistem Angin",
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
