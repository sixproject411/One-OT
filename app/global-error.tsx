"use client"

import { ErrorStateCard } from "@/components/ui/page-error"

export default function GlobalError({
  error,
  reset,
  unstable_retry: unstableRetry,
}: {
  error: Error & { digest?: string }
  reset: () => void
  unstable_retry?: () => void
}) {
  return (
    <html lang="en">
      <body>
        <ErrorStateCard
          backHref="/projects"
          backLabel="Back to Projects"
          description="A critical application error occurred while rendering the app shell. Please retry the request."
          error={error}
          fullScreen
          retryAction={unstableRetry ?? reset}
          title="The application shell failed"
        />
      </body>
    </html>
  )
}
