"use client"

import type { ReactNode } from "react"

import { ProtectedRoute } from "@/components/auth/protected-route"

interface DashboardLayoutProps {
  children: ReactNode
}

export function DashboardLayout({ children }: DashboardLayoutProps) {
  return (
    <ProtectedRoute>
      {children}
    </ProtectedRoute>
  )
}
