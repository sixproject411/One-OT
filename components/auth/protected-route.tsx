"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/lib/firebase/auth-context"
import { LoadingSkeleton } from "@/components/ui/loading-skeleton"

interface ProtectedRouteProps {
  children: React.ReactNode
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { user, loading } = useAuth()
  const router = useRouter()
  const shouldRedirect = !loading && !user

  useEffect(() => {
    if (shouldRedirect) {
      router.push("/auth/login")
    }
  }, [shouldRedirect, router])

  // Show skeleton while checking auth or redirecting
  if (loading || shouldRedirect) {
    return <LoadingSkeleton />
  }

  // User authenticated, show protected content
  return <>{children}</>
}
