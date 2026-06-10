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
      backHref="/auth/login"
      backLabel="Back to Login"
      description="The authentication page failed while rendering. Retry the flow or return to login."
      error={error}
      fullScreen
      retryAction={unstableRetry ?? reset}
      title="Authentication unavailable"
    />
  )
}
