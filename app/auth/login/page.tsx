"use client"

import { useEffect } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { useAuth } from "@/lib/firebase/auth-context"
import { LoadingSkeleton } from "@/components/ui/loading-skeleton"
import Link from "next/link"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { LoginForm } from "@/components/auth/login-form"

export default function LoginPage() {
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
    return <LoadingSkeleton />
  }

  // Not logged in, show login form
  return (
    <div className="flex min-h-screen items-center justify-center p-4 sm:p-6 md:p-8">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1">
          <CardTitle className="text-2xl font-bold">Sign in</CardTitle>
          <CardDescription>
            Enter your email and password to sign in
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <LoginForm redirectTo={redirectTo} />

          {/* Links */}
          <div className="space-y-2 text-center text-sm">
            <Link
              href="/auth/forgot-password"
              className="text-muted-foreground hover:text-primary"
            >
              Forgot password?
            </Link>
            <div className="text-muted-foreground">
              Don&apos;t have an account?{" "}
              <Link
                href="/auth/register"
                className="text-primary hover:underline"
              >
                Sign up
              </Link>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
