import type { Timestamp } from "firebase/firestore"

export const DKM_STAGES = [
  "input_laporan",
  "pengecekan_teknik",
  "persiapan_alat_bahan",
  "selesai_pengerjaan",
  "verifikasi_sm_admin",
] as const

export type DkmStage = (typeof DKM_STAGES)[number]

export type DkmSyncStatus = "not_synced" | "synced" | "failed"

export type DkmAttachment = {
  name: string
  path: string
  downloadUrl: string
  thumbnailPath?: string
  thumbnailUrl?: string
  thumbnailSize?: number
  contentType: string
  size: number
  uploadedAt: Timestamp
  storageState?: "hot" | "archived"
  archivedAt?: Timestamp | null
  driveFileId?: string
  driveWebViewLink?: string
}

export type DkmStageEntry = {
  at: Timestamp
  byUid: string
  byName: string
  note?: string
}

export type DkmStageHistory = Partial<Record<DkmStage, DkmStageEntry>>

export type DkmReport = {
  id: string
  nomorLaporan: string
  nomorDkm: string
  kodeDkm: string
  numberingVersion: number
  tanggalKejadian: Timestamp
  divisi: string
  line: string
  namaMesin: string
  nomorMesin: string
  uraianKendala: string
  attachments: DkmAttachment[]
  stage: DkmStage
  stageNumber: number
  stageHistory: DkmStageHistory
  catatanTeknik: string
  alatDanBahan: string
  catatanSelesai: string
  catatanVerifikasi: string
  syncStatus: DkmSyncStatus
  syncedAt: Timestamp | null
  syncError?: string | null
  sheetTab?: string | null
  sheetRowNumber?: number | null
  createdBy: string
  createdByName: string
  updatedBy: string
  updatedByName?: string
  createdAt: Timestamp
  updatedAt: Timestamp
}

export type DkmLog = {
  id: string
  fromStage: DkmStage | null
  toStage: DkmStage
  note: string
  byUid: string
  byName: string
  createdAt: Timestamp
}

export type DkmActor = {
  uid: string
  name: string
  role?: string | null
  position?: string | null
}
