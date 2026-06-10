"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { Lock } from "lucide-react"

import { AuthErrorCard } from "@/components/auth/auth-error-card"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { LoadingSkeleton } from "@/components/ui/loading-skeleton"
import { useAuth } from "@/lib/firebase/auth-context"
import { useRole } from "@/lib/hooks/use-role"

interface ProjectAccessRouteProps {
  allowedUserIds?: string[]
  projectName?: string
  adminOnly?: boolean
  children: React.ReactNode
}

export function ProjectAccessRoute({
  allowedUserIds,
  projectName,
  adminOnly = false,
  children,
}: ProjectAccessRouteProps) {
  const { loading, userProfile, error, retry } = useAuth()
  const { isAdmin } = useRole()
  const searchParams = useSearchParams()
  const from = searchParams.get("from")
  const backHref = from && /^\/projects(?:\?|$)/.test(from) ? from : "/projects"

  if (!loading && error && !userProfile) {
    return <AuthErrorCard error={error} onRetry={retry} backHref={backHref} backLabel="Back to Projects" />
  }

  if (loading) {
    return <LoadingSkeleton />
  }

  const hasRestrictedAccess = Boolean(allowedUserIds?.length)
  const hasAccess =
    isAdmin ||
    !hasRestrictedAccess ||
    (userProfile?.uid ? allowedUserIds?.includes(userProfile.uid) : false)

  if (adminOnly && !isAdmin) {
    return (
      <div className="px-4 pb-10 pt-6 sm:px-6 lg:px-10">
        <Card className="mx-auto max-w-2xl border-dashed bg-muted/30">
          <CardContent className="flex flex-col items-center gap-4 p-10 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
              <Lock className="h-5 w-5 text-muted-foreground" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-semibold text-foreground">
                Admin Access Required
              </h2>
              <p className="text-sm text-muted-foreground">
                {projectName
                  ? `${projectName} has been archived and is only available to administrators.`
                  : "This archived project is only available to administrators."}
              </p>
            </div>
            <Button asChild className="w-full sm:w-auto">
              <Link href={backHref} scroll={false}>Back to Projects</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (!hasAccess) {
    return (
      <div className="px-4 pb-10 pt-6 sm:px-6 lg:px-10">
        <Card className="mx-auto max-w-2xl border-dashed bg-muted/30">
          <CardContent className="flex flex-col items-center gap-4 p-10 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
              <Lock className="h-5 w-5 text-muted-foreground" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-semibold text-foreground">
                Access Restricted
              </h2>
              <p className="text-sm text-muted-foreground">
                {projectName
                  ? `You do not have access to ${projectName}.`
                  : "You do not have access to this project."}
              </p>
              <p className="text-xs text-muted-foreground">
                Please contact an administrator to request access.
              </p>
            </div>
            <Button asChild className="w-full sm:w-auto">
              <Link href={backHref} scroll={false}>Back to Projects</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  return <>{children}</>
}
