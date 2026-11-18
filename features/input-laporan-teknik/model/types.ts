export type StatusLaporanTeknik = "draft" | "submitted" | "approved" | "rejected"

export interface LaporanTeknikItem {
  id: string
  nomorMesin: string
  kendala: string
  tindakanPerbaikan: string
  pelapor: string
  status: StatusLaporanTeknik
  createdAt: number
  updatedAt: number
}
