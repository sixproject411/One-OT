import type { ReactNode } from "react"

import { DashboardLayout } from "@/components/dashboard-layout"

interface ProjectsLayoutProps {
  children: ReactNode
}

export default function ProjectsLayout({ children }: ProjectsLayoutProps) {
  return <DashboardLayout>{children}</DashboardLayout>
}
