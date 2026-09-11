"use client"

import { ErrorStateCard } from "@/components/ui/page-error"

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorStateCard error={error} title="Power device failed" description="Device data failed while loading." retryAction={reset} backHref="/projects/power-monitoring" backLabel="Back to Power Monitoring" className="px-4 pb-10 pt-6 sm:px-6 lg:px-10" />
}
