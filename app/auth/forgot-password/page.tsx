"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"

import { AuthFormSkeleton } from "@/components/auth/auth-form-skeleton"
import { AuthShell } from "@/components/auth/auth-shell"
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form"
import { useAuth } from "@/lib/firebase/auth-context"

export default function ForgotPasswordPage() {
  const { user, loading } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (!loading && user) {
      router.push("/")
    }
  }, [user, loading, router])

  // Show skeleton while checking or if already logged in
  if (loading || user) {
    return <AuthFormSkeleton fields={1} />
  }

  return (
    <AuthShell
      description="Enter your work email and we will send a link to reset your password."
      title="Recover your access"
    >
      <div className="space-y-6">
        <ForgotPasswordForm />
        <p className="text-center text-sm text-muted-foreground">
          Remember your password?{" "}
          <Link
            href="/auth/login"
            className="font-medium text-primary underline-offset-4 transition-colors duration-150 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Back to sign in
          </Link>
        </p>
      </div>
    </AuthShell>
  )
}
