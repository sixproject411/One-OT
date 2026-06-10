import * as Sentry from "@sentry/nextjs"

type MonitoringContext = Parameters<typeof Sentry.captureException>[1]

export function captureException(error: unknown, context?: MonitoringContext) {
  Sentry.captureException(error, context)
}
