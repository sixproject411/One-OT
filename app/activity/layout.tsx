import type { ReactNode } from "react"

import { DashboardLayout } from "@/components/dashboard-layout"

interface ActivityLayoutProps {
  children: ReactNode
}

export default function ActivityLayout({ children }: ActivityLayoutProps) {
  return <DashboardLayout>{children}</DashboardLayout>
}
