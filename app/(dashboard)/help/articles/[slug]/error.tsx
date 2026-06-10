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
      backHref="/help"
      backLabel="Back to Help"
      description="The knowledge-base article could not be loaded. Retry the request or return to the help center."
      error={error}
      fullScreen
      retryAction={unstableRetry ?? reset}
      title="Article unavailable"
    />
  )
}
