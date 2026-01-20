"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import { LoadingSkeleton } from "@/components/ui/loading-skeleton"
import { useAuth } from "@/lib/firebase/auth-context"
import { useRole } from "@/lib/hooks/use-role"

interface AdminRouteProps {
  children: React.ReactNode
}

export function AdminRoute({ children }: AdminRouteProps) {
  const { loading } = useAuth()
  const { isAdmin } = useRole()
  const router = useRouter()
  const shouldRedirect = !loading && !isAdmin

  useEffect(() => {
    if (shouldRedirect) {
      toast.error("Access denied - Admin privileges required")
      router.push("/projects")
    }
  }, [shouldRedirect, router])

  if (loading || shouldRedirect) {
    return <LoadingSkeleton />
  }

  return <>{children}</>
}
