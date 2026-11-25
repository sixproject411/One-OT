import { auth } from "@/lib/firebase/config"

export interface LaporanStorageStatus {
  totalBytes: number
  budgetBytes: number
  highWaterBytes: number
  lowWaterBytes: number
  archivedCount: number
  skippedCount: number
  updatedAt: string | null
}

/**
 * Status pemakaian storage dibaca lewat route server karena dokumen
 * `meta/storage-usage` sengaja tidak bisa dibaca langsung oleh client.
 * Kegagalan fetch dianggap "tidak tahu" supaya upload tetap bisa dicoba.
 */
export async function fetchLaporanStorageStatus(): Promise<LaporanStorageStatus | null> {
  try {
    const token = await auth.currentUser?.getIdToken()
    if (!token) return null
    const response = await fetch("/api/laporan-teknik/storage-status", {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!response.ok) return null
    return (await response.json()) as LaporanStorageStatus
  } catch (error) {
    console.warn("Gagal membaca status storage laporan teknik:", error)
    return null
  }
}
