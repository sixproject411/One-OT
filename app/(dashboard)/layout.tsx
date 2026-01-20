import type { ReactNode } from "react"

import { SidebarLayout } from "@/components/sidebar-layout"
import { DashboardLayout } from "@/components/dashboard-layout"

interface DashboardRootLayoutProps {
  children: ReactNode
}

export default function DashboardRootLayout({ children }: DashboardRootLayoutProps) {
  return (
    <SidebarLayout>
      <DashboardLayout>{children}</DashboardLayout>
    </SidebarLayout>
  )
}
