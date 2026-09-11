"use client"

import { Suspense, useEffect } from "react"
import { useRouter, useSearchParams } from "next/navigation"

import { AuthFormSkeleton } from "@/components/auth/auth-form-skeleton"
import { AuthShell } from "@/components/auth/auth-shell"
import { useAuth } from "@/lib/firebase/auth-context"
import Link from "next/link"
import { LoginForm } from "@/components/auth/login-form"

export default function LoginPage() {
  return (
    <Suspense fallback={<AuthFormSkeleton />}>
      <LoginContent />
    </Suspense>
  )
}

function LoginContent() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const searchParams = useSearchParams()
  const rawFrom = searchParams.get("from")
  const redirectTo = rawFrom && /^\/(?!\/)/.test(rawFrom) ? rawFrom : "/"

  useEffect(() => {
    if (!loading && user) {
      router.push(redirectTo)
    }
  }, [redirectTo, user, loading, router])

  // Show skeleton while checking or if already logged in
  if (loading || user) {
    return <AuthFormSkeleton />
  }

  return (
    <AuthShell
      description="Use your work account to open factory operations, production, and monitoring tools."
      title="Sign in to your workspace"
    >
      <div className="space-y-6">
        <LoginForm redirectTo={redirectTo} />
        <div className="flex items-center justify-between gap-4 text-sm">
          <Link
            href="/auth/forgot-password"
            className="text-muted-foreground transition-colors duration-150 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Forgot password?
          </Link>
          <p className="text-right text-muted-foreground">
            New here?{" "}
            <Link
              href="/auth/register"
              className="font-medium text-primary underline-offset-4 transition-colors duration-150 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Create account
            </Link>
          </p>
        </div>
      </div>
    </AuthShell>
  )
}
