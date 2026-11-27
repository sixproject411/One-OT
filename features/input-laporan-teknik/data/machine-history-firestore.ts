import { getDocs, query, Timestamp, where } from "firebase/firestore"

import type { LaporanTeknik } from "../model/types"
import { isMachineHistoryReport, operationalDateIso, widenedMonthRange } from "../lib/machine-history"
import { reportsRef } from "./reports-firestore"

function toReports(snapshot: Awaited<ReturnType<typeof getDocs>>): LaporanTeknik[] {
  return snapshot.docs
    .filter((document) => isMachineHistoryReport(document.data() as LaporanTeknik))
    .map((document) => ({
      ...(document.data() as Omit<LaporanTeknik, "id">),
      id: document.id,
    }))
    .sort((a, b) => {
      const aTime = a.createdAt?.toMillis?.() ?? a.tanggalKejadian?.toMillis?.() ?? 0
      const bTime = b.createdAt?.toMillis?.() ?? b.tanggalKejadian?.toMillis?.() ?? 0
      return bTime - aTime
    })
}

/**
 * Ambil seluruh laporan dalam satu bulan operasional. Rentang query sengaja
 * dilebarkan satu hari karena tanggal operasional memakai WIB/cutoff 06:00,
 * lalu difilter ulang di klien. Tidak ada batas 50 seperti dashboard utama.
 */
export async function fetchReportsInMonth(month: string): Promise<LaporanTeknik[]> {
  const { start, end } = widenedMonthRange(month)
  const snapshot = await getDocs(query(
    reportsRef(),
    where("tanggalKejadian", ">=", Timestamp.fromDate(start)),
    where("tanggalKejadian", "<", Timestamp.fromDate(end))
  ))

  return toReports(snapshot).filter((report) => {
    const reportDate = report.tanggalKejadian?.toDate()
    return Boolean(reportDate && operationalDateIso(reportDate).startsWith(month))
  })
}

/** Mode "semua waktu": ambil seluruh riwayat tanpa batas dokumen. */
export async function fetchAllReports(): Promise<LaporanTeknik[]> {
  return toReports(await getDocs(reportsRef()))
}
