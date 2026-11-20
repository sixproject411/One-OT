import type { Timestamp } from "firebase/firestore"

export const LAPORAN_STATUSES = [
  "reported",
  "in_progress",
  "waiting_part",
  "resolved",
  "closed",
  "cancelled",
] as const

export type LaporanStatus = (typeof LAPORAN_STATUSES)[number]

export const LAPORAN_PRIORITIES = ["low", "medium", "high", "critical"] as const
export type LaporanPriority = (typeof LAPORAN_PRIORITIES)[number]

export const KERUSAKAN_CATEGORIES = [
  "mekanik",
  "elektrik",
  "pneumatik",
  "hidrolik",
  "software",
  "lainnya",
] as const
export type KerusakanCategory = (typeof KERUSAKAN_CATEGORIES)[number]

export interface ReportAttachment {
  name: string
  path: string
  downloadUrl: string
  contentType: string
  size: number
  createdAt: Timestamp | null
}

export interface LaporanTeknik {
  id: string
  nomorLaporan: string
  tanggalKejadian: Timestamp | null
  line: string
  area: string
  machineId: string
  machineName: string
  kategori: KerusakanCategory
  prioritas: LaporanPriority
  deskripsi: string
  tindakanSementara: string
  pelaporNama: string
  teknisiNama: string
  status: LaporanStatus
  downtimeMenit: number
  attachments: ReportAttachment[]
  syncStatus: "not_synced" | "synced" | "failed"
  syncedAt: Timestamp | null
  sheetRowNumber: number | null
  createdAt: Timestamp | null
  updatedAt: Timestamp | null
  createdBy: string
  updatedBy: string
}

export interface LaporanTeknikLog {
  id: string
  fromStatus: LaporanStatus | null
  toStatus: LaporanStatus
  note: string
  byUid: string
  byName: string
  createdAt: Timestamp | null
}

export interface Machine {
  id: string
  code: string
  name: string
  line: string
  area: string
  active: boolean
  createdAt?: Timestamp | null
  updatedAt?: Timestamp | null
}
