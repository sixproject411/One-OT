"use client"

import { useState } from "react"
import { ClipboardList, RefreshCw } from "lucide-react"
import { toast } from "sonner"

import { ProjectDashboardHeader } from "@/components/dashboard/shared/project-dashboard-header"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/lib/firebase/auth-context"
import { getAccentClasses, type AccentColor } from "@/lib/constants/project-config"
import { cn } from "@/lib/utils"
import { useLaporanTeknik } from "../hooks/use-laporan-teknik"
import type { LaporanTeknik } from "../model/types"
import { ReportDetailSheet } from "./report-detail-sheet"
import { ReportTable } from "./report-table"

interface DashboardProps {
  projectId: string
  projectName: string
  projectDescription: string
  iconName: string
  accentColor: string
}

export function Dashboard({ projectName, projectDescription, accentColor }: DashboardProps) {
  const accent = getAccentClasses(accentColor as AccentColor)
  const { user, userProfile } = useAuth()
  const { reports, machines, loading, error } = useLaporanTeknik()
  const [selectedReport, setSelectedReport] = useState<LaporanTeknik | null>(null)
  const [syncing, setSyncing] = useState(false)

  async function handleSync() {
    if (!user) {
      toast.error("Sesi login diperlukan untuk sinkronisasi.")
      return
    }

    setSyncing(true)
    try {
      const token = await user.getIdToken()
      const response = await fetch("/api/laporan-teknik/sync", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? "Sinkronisasi gagal.")

      const detail = data.failed
        ? `, ${data.failed} gagal`
        : ""
      toast.success(`Sinkron selesai: ${data.synced} laporan${detail}.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Sinkronisasi gagal.")
    } finally {
      setSyncing(false)
    }
  }

  const actor = {
    uid: user?.uid ?? "",
    name: userProfile?.fullName ?? user?.email ?? "User",
  }

  return (
    <div className="space-y-6">
      <ProjectDashboardHeader
        projectName={projectName}
        projectDescription={projectDescription}
        eyebrow="Input Laporan Teknik"
        iconElement={<ClipboardList className={cn("h-6 w-6", accent.text)} />}
        iconContainerClassName={accent.bg}
        rightContent={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              className="gap-2 transition-all hover:bg-muted"
              onClick={handleSync}
              disabled={syncing}
            >
              <RefreshCw className={cn("h-4 w-4", syncing && "animate-spin")} />
              Sync sekarang
            </Button>
          </div>
        }
      />
      {error && <p className="text-sm text-destructive">Gagal memuat data: {error}</p>}

      <ReportTable reports={reports} machines={machines} loading={loading} onSelectReport={setSelectedReport} />

      <ReportDetailSheet report={selectedReport} onOpenChange={(open) => !open && setSelectedReport(null)} actor={actor} />
    </div>
  )
}
