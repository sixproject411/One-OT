"use client"

import { ErrorStateCard } from "@/components/ui/page-error"

export default function Error({
  error,
  reset,
  unstable_retry: unstableRetry,
}: {
  error: Error & { digest?: string }
  reset: () => void
  unstable_retry?: () => void
}) {
  return (
    <ErrorStateCard
      backHref="/projects/input-laporan-teknik/riwayat-mesin"
      backLabel="Kembali ke Riwayat Mesin"
      className="px-4 pb-10 pt-6 sm:px-6 lg:px-10"
      description="Data mesin gagal dimuat. Periksa koneksi lalu coba lagi."
      error={error}
      retryAction={unstableRetry ?? reset}
      title="Data mesin tidak dapat dimuat"
    />
  )
}
