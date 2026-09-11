"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"

import { AuthFormSkeleton } from "@/components/auth/auth-form-skeleton"
import { AuthFormAlert } from "@/components/auth/auth-form-alert"
import { AuthShell } from "@/components/auth/auth-shell"
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button"
import { RegisterForm } from "@/components/auth/register-form"
import { useAuth } from "@/lib/firebase/auth-context"

export default function RegisterPage() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const [googleError, setGoogleError] = useState("")

  useEffect(() => {
    if (!loading && user) {
      router.push("/")
    }
  }, [user, loading, router])

  // Show skeleton while checking or if already logged in
  if (loading || user) {
    return <AuthFormSkeleton fields={6} />
  }

  return (
    <AuthShell
      description="Create your work profile once. Your position helps tailor the tools and data you can access."
      title="Create your account"
    >
      <div className="space-y-6">
        {googleError ? <AuthFormAlert message={googleError} variant="error" /> : null}
        <GoogleSignInButton label="Sign up with Google" onError={setGoogleError} />
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <div className="h-px flex-1 bg-border" />
          <span>or create with email</span>
          <div className="h-px flex-1 bg-border" />
        </div>
        <RegisterForm />
        <p className="text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link
            href="/auth/login"
            className="font-medium text-primary underline-offset-4 transition-colors duration-150 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Sign in
          </Link>
        </p>
      </div>
    </AuthShell>
  )
}
