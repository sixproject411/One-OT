"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/lib/firebase/auth-context"
import { LoadingSkeleton } from "@/components/ui/loading-skeleton"

interface ProtectedRouteProps {
  children: React.ReactNode
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { user, loading } = useAuth()
  const router = useRouter()
  const [redirecting, setRedirecting] = useState(false)

  useEffect(() => {
    if (!loading && !user) {
      setRedirecting(true)
      router.push("/auth/login")
    }
  }, [user, loading, router])

  // Show skeleton while checking auth or redirecting
  if (loading || redirecting || !user) {
    return <LoadingSkeleton />
  }

  // User authenticated, show protected content
  return <>{children}</>
}
