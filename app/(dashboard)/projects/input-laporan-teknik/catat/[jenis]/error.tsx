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
      backHref="/projects/input-laporan-teknik"
      backLabel="Kembali ke Laporan Teknik"
      className="px-4 pb-10 pt-6 sm:px-6 lg:px-10"
      description="Formulir pencatatan teknik gagal dimuat. Periksa koneksi lalu coba lagi."
      error={error}
      retryAction={unstableRetry ?? reset}
      title="Formulir tidak dapat dimuat"
    />
  )
}
