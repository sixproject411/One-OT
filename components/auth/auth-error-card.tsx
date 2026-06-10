"use client"

import Link from "next/link"
import { AlertTriangle, RefreshCw } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

interface AuthErrorCardProps {
  error: string
  onRetry: () => void
  backHref?: string
  backLabel?: string
}

export function AuthErrorCard({
  error,
  onRetry,
  backHref = "/auth/login",
  backLabel = "Back to Login",
}: AuthErrorCardProps) {
  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-12">
      <Card className="w-full max-w-lg border-border/60">
        <CardHeader className="items-center text-center">
          <div className="mb-2 flex h-14 w-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.4em] text-muted-foreground">
            Authentication Error
          </p>
          <CardTitle className="text-2xl sm:text-3xl">Unable to verify session</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-center">
          <p className="text-sm text-muted-foreground sm:text-base">{error}</p>
          <div className="flex flex-col justify-center gap-3 sm:flex-row">
            <Button onClick={onRetry}>
              <RefreshCw className="mr-2 h-4 w-4" />
              Try Again
            </Button>
            <Button asChild variant="outline">
              <Link href={backHref}>{backLabel}</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
