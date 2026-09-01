"use client"

import { ErrorStateCard } from "@/components/ui/page-error"

export default function Error({ error, reset, unstable_retry: unstableRetry }: { error: Error & { digest?: string }; reset: () => void; unstable_retry?: () => void }) {
  return <ErrorStateCard error={error} retryAction={unstableRetry ?? reset} backHref="/projects/apar-management" backLabel="Kembali ke proyek APAR" title="APAR tidak dapat dimuat" description="Data APAR gagal dimuat. Coba lagi atau kembali ke proyek APAR." className="px-4 py-6" />
}
