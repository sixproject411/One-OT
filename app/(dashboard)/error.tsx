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
      backHref="/projects"
      backLabel="Back to Projects"
      className="px-4 pb-10 pt-6 sm:px-6 lg:px-10"
      description="The selected dashboard could not finish rendering. Retry the segment or return to the project list."
      error={error}
      retryAction={unstableRetry ?? reset}
      title="Dashboard unavailable"
    />
  )
}
