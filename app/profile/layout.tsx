import type { ReactNode } from "react"

import { DashboardLayout } from "@/components/dashboard-layout"

interface ProfileLayoutProps {
  children: ReactNode
}

export default function ProfileLayout({ children }: ProfileLayoutProps) {
  return <DashboardLayout>{children}</DashboardLayout>
}
