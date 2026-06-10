"use client"

import Link from "next/link"
import { useEffect } from "react"
import { AlertTriangle, RefreshCw } from "lucide-react"

import { captureException } from "@/lib/monitoring"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

type RetryAction = (() => void) | undefined

interface ErrorStateCardProps {
  error: Error & { digest?: string }
  title: string
  description: string
  retryAction?: RetryAction
  backHref?: string
  backLabel?: string
  fullScreen?: boolean
  className?: string
}

export function ErrorStateCard({
  error,
  title,
  description,
  retryAction,
  backHref,
  backLabel,
  fullScreen = false,
  className,
}: ErrorStateCardProps) {
  useEffect(() => {
    console.error(error)
    captureException(error)
  }, [error])

  const content = (
    <Card className="w-full max-w-2xl border-border/60">
      <CardHeader className="items-center text-center">
        <div className="mb-2 flex h-14 w-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <p className="text-xs font-semibold uppercase tracking-[0.4em] text-muted-foreground">
          System Error
        </p>
        <CardTitle className="text-2xl sm:text-3xl">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-center">
        <p className="text-sm text-muted-foreground sm:text-base">{description}</p>
        {error.digest ? (
          <p className="text-xs text-muted-foreground">Reference: {error.digest}</p>
        ) : null}
        <div className="flex flex-col justify-center gap-3 sm:flex-row">
          {retryAction ? (
            <Button onClick={retryAction}>
              <RefreshCw className="mr-2 h-4 w-4" />
              Try Again
            </Button>
          ) : null}
          {backHref && backLabel ? (
            <Button asChild variant="outline">
              <Link href={backHref}>{backLabel}</Link>
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  )

  if (fullScreen) {
    return (
      <main
        className={cn(
          "flex min-h-screen items-center justify-center bg-background px-4 py-12",
          className,
        )}
      >
        {content}
      </main>
    )
  }

  return <div className={className}>{content}</div>
}
