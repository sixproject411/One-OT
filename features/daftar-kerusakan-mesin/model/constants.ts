import type { DkmStage } from "./types"

export const DKM_PROJECT_ID = "daftar-kerusakan-mesin"
export const DKM_NUMBERING_VERSION = 2
export const DKM_SHEET_TAB = "DKM"
export const DKM_LIVE_LIMIT = 50
export const DKM_PAGE_SIZE = 50

export const DKM_DIVISI_OPTIONS = [
  "Produksi",
  "QC",
  "Teknik",
  "Packing",
  "Warehouse / Gudang",
  "Utility",
  "WWTP",
  "Lainnya",
] as const

export const DKM_LINE_OPTIONS = [
  "Line 09",
  "Line 18",
  "Line 19",
  "Line 20",
  "Line 21",
  "Line 22",
  "Line 23",
  "Line 24",
  "Utility / Umum",
] as const

export const DKM_MACHINE_FALLBACK_OPTIONS = [
  "giling gula",
  "atm",
  "caotech",
  "ballmill",
  "storage",
  "oven",
  "tbk",
  "spreading",
  "cooler",
  "cutting",
  "packing primer",
  "packing sekunder",
  "mesin coding",
  "AHU",
  "hot water sistem",
  "chiller",
  "karton sealer",
] as const

export const DKM_STAGE_META: Record<
  DkmStage,
  {
    number: number
    label: string
    shortLabel: string
    description: string
    badgeClass: string
  }
> = {
  input_laporan: {
    number: 1,
    label: "1. Input Laporan",
    shortLabel: "Tahap 1 · Input",
    description: "Laporan kerusakan atau order perbaikan masuk dari divisi pelapor.",
    badgeClass: "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400",
  },
  pengecekan_teknik: {
    number: 2,
    label: "2. Pengecekan Tim Teknik",
    shortLabel: "Tahap 2 · Cek Teknik",
    description: "Tim teknik sedang atau telah melakukan pengecekan kondisi mesin.",
    badgeClass: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  },
  persiapan_alat_bahan: {
    number: 3,
    label: "3. Persiapan Alat & Bahan",
    shortLabel: "Tahap 3 · Persiapan",
    description: "Menyiapkan spare part, alat kerja, atau material perbaikan.",
    badgeClass: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-400",
  },
  selesai_pengerjaan: {
    number: 4,
    label: "4. Selesai Pengerjaan",
    shortLabel: "Tahap 4 · Selesai",
    description: "Perbaikan oleh tim teknik selesai, menunggu verifikasi SM / Admin.",
    badgeClass: "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-400",
  },
  verifikasi_sm_admin: {
    number: 5,
    label: "5. Verifikasi SM / Admin",
    shortLabel: "Tahap 5 · Terverifikasi",
    description: "Pekerjaan telah diverifikasi dan dinyatakan tuntas oleh Section Manager / Admin.",
    badgeClass: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  },
}

export const DKM_VERIFIER_POSITIONS = [
  "POM",
  "SM TEKNIK",
  "SM PRODUKSI",
  "SM QC",
] as const
