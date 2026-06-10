"use client"

import { useEffect } from "react"
import { usePathname, useRouter } from "next/navigation"

import { AuthErrorCard } from "@/components/auth/auth-error-card"
import { useAuth } from "@/lib/firebase/auth-context"
import { LoadingSkeleton } from "@/components/ui/loading-skeleton"

interface ProtectedRouteProps {
  children: React.ReactNode
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { user, loading, error, retry } = useAuth()
  const router = useRouter()
  const pathname = usePathname()
  const shouldRedirect = !loading && !user

  useEffect(() => {
    if (shouldRedirect) {
      const search = typeof window === "undefined" ? "" : window.location.search
      const from = `${pathname}${search}`
      router.push(`/auth/login?from=${encodeURIComponent(from)}`)
    }
  }, [pathname, shouldRedirect, router])

  if (!loading && error && !user) {
    return <AuthErrorCard error={error} onRetry={retry} />
  }

  // Show skeleton while checking auth or redirecting
  if (loading || shouldRedirect) {
    return <LoadingSkeleton />
  }

  // User authenticated, show protected content
  return <>{children}</>
}
