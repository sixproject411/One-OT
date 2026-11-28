"use client"

import { usePathname } from "next/navigation"

import { LaporanTeknikDashboardSkeleton, ProjectDashboardSkeleton } from "@/components/ui/page-loading"

export default function Loading() {
  const pathname = usePathname().replace(/\/$/, "")
  return pathname === "/projects/input-laporan-teknik"
    ? <LaporanTeknikDashboardSkeleton />
    : <ProjectDashboardSkeleton />
}
