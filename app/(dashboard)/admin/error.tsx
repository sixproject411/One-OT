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
      backHref="/admin/projects"
      backLabel="Back to Admin"
      description="An admin page failed while loading data or rendering controls. Retry the section to continue."
      error={error}
      retryAction={unstableRetry ?? reset}
      title="Admin section unavailable"
    />
  )
}
