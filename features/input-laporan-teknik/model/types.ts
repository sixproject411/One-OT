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
  "kerusakan-elektrik",
  "kerusakan-mekanik",
  "kerusakan-spare-part",
  "kerusakan-belt-transfer",
  "kerusakan-sistem-angin",
] as const
export type KerusakanCategory = (typeof KERUSAKAN_CATEGORIES)[number]

export const TECHNICAL_RECORD_TYPES = [
  "lkm",
  "pm",
  "lkt",
  "gas-meter",
  "electricity-meter",
  "water-meter",
] as const

export type TechnicalRecordType = (typeof TECHNICAL_RECORD_TYPES)[number]
export type MeterRecordType = Extract<TechnicalRecordType, "gas-meter" | "electricity-meter" | "water-meter">

export const MAINTENANCE_RESULTS = ["completed", "follow-up", "incomplete"] as const
export type MaintenanceResult = (typeof MAINTENANCE_RESULTS)[number]

export const JAM_KERJA_OPTIONS = ["Shift 1", "Shift 2", "Shift 3", "Non Shift"] as const
export type JamKerja = (typeof JAM_KERJA_OPTIONS)[number]

export interface TechnicalRecordData {
  maintenanceResult?: MaintenanceResult
  meterName?: string
  reading?: number
  unit?: string
  nomorLkm?: string
  kodeDowntime?: string
  nomorPm?: string
  kodePm?: string
  nomorLkt?: string
  kodeLkt?: string
  nomorMeter?: string
  usage?: number
  /** Meteran air saja: nilai pH dan debit (opsional). */
  ph?: number
  debit?: number
  timKerja?: string
  jamKerja?: JamKerja
  /** Legacy: laporan lama masih menyimpan nilai di field `shift`. */
  shift?: string
  nomorMesin?: string
  kategoriKerusakan?: KerusakanCategory
  waktuDiterima?: string
  waktuDikerjakan?: string
  waktuSelesai?: string
  waktuDiserahkan?: string
  /** LKM saja: waktu line stop dan line start pertama (opsional, kompatibel data lama). */
  lineStop?: string
  lineStart?: string
  /** LKM saja: daftar kejadian line stop dan line start (bisa lebih dari 1 kali). */
  lineStops?: LineStopInterval[]
  /** LKM saja: total durasi seluruh kejadian line stop (menit). */
  totalLineStopMenit?: number
  /** Meteran gas mode batch: daftar pembacaan seluruh titik dalam 1 rekap. */
  gasReadings?: GasMeterReadingEntry[]
  sparePartsUsed?: SparePartUsage[]
}

export interface GasMeterReadingEntry {
  location: string
  reading: number
  usage: number
  unit: string
}

export interface LineStopInterval {
  lineStop: string
  lineStart: string
}

export interface SparePartUsage {
  name: string
  quantity: number
}

export type ReportAttachmentCategory = "lkm" | "lkt" | "before" | "after" | "support" | "meter"

/** `hot` = file ada di Supabase; `archived` = file dihapus, gambar dibaca dari Drive. */
export type AttachmentStorageState = "hot" | "archived"

export interface ReportAttachment {
  name: string
  path: string
  downloadUrl: string
  contentType: string
  size: number
  createdAt: Timestamp | null
  category?: ReportAttachmentCategory
  /** Salinan foto di Google Drive; arsip permanen. */
  driveFileId?: string
  driveWebViewLink?: string
  /** Salinan Drive gagal; Supabase tetap sumber foto dan akan dicoba lagi. */
  driveError?: string
  /** Tidak ada field = foto lama yang masih `hot` (backward compatible). */
  storageState?: AttachmentStorageState
  archivedAt?: Timestamp | null
  /** Thumbnail kecil untuk tabel; file asli tidak diubah. */
  thumbnailPath?: string
  thumbnailUrl?: string
  thumbnailSize?: number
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
  recordType?: TechnicalRecordType
  recordData?: TechnicalRecordData
  pelaporNama: string
  teknisiNama: string
  status: LaporanStatus
  downtimeMenit: number
  attachments: ReportAttachment[]
  syncStatus: "not_synced" | "synced" | "failed"
  syncedAt: Timestamp | null
  /** Tab Google Sheet tempat baris laporan ini ditulis. */
  sheetTab?: string | null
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

export interface MachineComponentPart {
  partArea: string
  sparePart: string
  maintenanceNotes?: string
}

export interface Machine {
  id: string
  code: string
  name: string
  line: string
  area: string
  active: boolean
  specifications?: string
  notes?: string
  components?: MachineComponentPart[]
  createdAt?: Timestamp | null
  updatedAt?: Timestamp | null
}
