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
      description="A page-level error interrupted the application. Try loading it again."
      error={error}
      fullScreen
      retryAction={unstableRetry ?? reset}
      title="This page could not be loaded"
    />
  )
}
