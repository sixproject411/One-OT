"use client"

import { useState } from "react"
import { ClipboardList, RefreshCw, RotateCcw } from "lucide-react"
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
  const { reports, loading, error } = useLaporanTeknik()
  const [selectedReport, setSelectedReport] = useState<LaporanTeknik | null>(null)
  const [syncMode, setSyncMode] = useState<"incremental" | "rebuild" | null>(null)

  const isAdmin = userProfile?.role === "admin"

  async function handleSync(mode: "incremental" | "rebuild") {
    if (!user) {
      toast.error("Sesi login diperlukan untuk sinkronisasi.")
      return
    }
    if (mode === "rebuild" && !window.confirm(
      "Rebuild akan menghapus seluruh isi tab Sheet lalu menulis ulang semua laporan. Lanjutkan?"
    )) return

    setSyncMode(mode)
    try {
      const token = await user.getIdToken()
      const response = await fetch(
        `/api/laporan-teknik/sync${mode === "rebuild" ? "?mode=rebuild" : ""}`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        }
      )
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? "Sinkronisasi gagal.")

      const detail = data.failed
        ? `, ${data.failed} gagal`
        : ""
      toast.success(`Sinkron selesai: ${data.synced} laporan${detail}.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Sinkronisasi gagal.")
    } finally {
      setSyncMode(null)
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
              onClick={() => handleSync("incremental")}
              disabled={syncMode !== null}
            >
              <RefreshCw className={cn("h-4 w-4", syncMode === "incremental" && "animate-spin")} />
              Sync sekarang
            </Button>
            {isAdmin && (
              <Button
                type="button"
                variant="ghost"
                className="gap-2 transition-colors hover:bg-amber-50 hover:text-amber-700"
                onClick={() => handleSync("rebuild")}
                disabled={syncMode !== null}
              >
                <RotateCcw className={cn("h-4 w-4", syncMode === "rebuild" && "animate-spin")} />
                Rebuild Sheet
              </Button>
            )}
          </div>
        }
      />
      {error && <p className="text-sm text-destructive">Gagal memuat data: {error}</p>}

      <ReportTable reports={reports} loading={loading} onSelectReport={setSelectedReport} />

      <ReportDetailSheet report={selectedReport} onOpenChange={(open) => !open && setSelectedReport(null)} actor={actor} />
    </div>
  )
}
