"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"

import { AuthFormSkeleton } from "@/components/auth/auth-form-skeleton"
import { AuthShell } from "@/components/auth/auth-shell"
import { RegisterForm } from "@/components/auth/register-form"
import { useAuth } from "@/lib/firebase/auth-context"

export default function RegisterPage() {
  const { user, loading } = useAuth()
  const router = useRouter()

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
