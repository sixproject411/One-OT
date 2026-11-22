"use client"

import { useState } from "react"
import Link from "next/link"
import { ClipboardList, Droplets, FileText, Gauge, Plus, RefreshCw, RotateCcw, Wrench, Zap } from "lucide-react"
import { toast } from "sonner"

import { ProjectDashboardHeader } from "@/components/dashboard/shared/project-dashboard-header"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useAuth } from "@/lib/firebase/auth-context"
import { getAccentClasses, type AccentColor } from "@/lib/constants/project-config"
import { cn } from "@/lib/utils"
import { useLaporanTeknik } from "../hooks/use-laporan-teknik"
import type { LaporanTeknik } from "../model/types"
import { MachineMasterTab } from "./machine-master-tab"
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
  const [activeTab, setActiveTab] = useState("laporan")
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
            {isAdmin && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  className="gap-2"
                  onClick={() => handleSync("incremental")}
                  disabled={syncMode !== null}
                >
                  <RefreshCw className={cn("h-4 w-4", syncMode === "incremental" && "animate-spin")} />
                  Sync sekarang
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="gap-2"
                  onClick={() => handleSync("rebuild")}
                  disabled={syncMode !== null}
                >
                  <RotateCcw className={cn("h-4 w-4", syncMode === "rebuild" && "animate-spin")} />
                  Rebuild Sheet
                </Button>
              </>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button className="w-full gap-2 shadow-sm md:w-auto">
                  <Plus className="h-4 w-4" />
                  Laporan Baru
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem asChild>
                  <Link href="/projects/input-laporan-teknik/catat/lkm" className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-muted-foreground" />
                    Input LKM
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/projects/input-laporan-teknik/catat/pm" className="flex items-center gap-2">
                    <Wrench className="h-4 w-4 text-muted-foreground" />
                    Input PM
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/projects/input-laporan-teknik/catat/gas-meter" className="flex items-center gap-2">
                    <Gauge className="h-4 w-4 text-muted-foreground" />
                    Input Meteran Gas
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/projects/input-laporan-teknik/catat/electricity-meter" className="flex items-center gap-2">
                    <Zap className="h-4 w-4 text-muted-foreground" />
                    Input Meteran Listrik
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/projects/input-laporan-teknik/catat/water-meter" className="flex items-center gap-2">
                    <Droplets className="h-4 w-4 text-muted-foreground" />
                    Input Meteran Air
                  </Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        }
      />
      {error && <p className="text-sm text-destructive">Gagal memuat data: {error}</p>}

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid h-11 w-full grid-cols-2 gap-1 rounded-xl bg-muted p-1 shadow-sm sm:w-fit">
          <TabsTrigger value="laporan" className="gap-2 px-4">
            <ClipboardList className={cn("h-4 w-4", accent.text)} />
            Daftar Laporan
          </TabsTrigger>
          <TabsTrigger value="mesin" className="gap-2 px-4">
            <Wrench className={cn("h-4 w-4", accent.text)} />
            Master Mesin
          </TabsTrigger>
        </TabsList>

        <TabsContent value="laporan"><ReportTable reports={reports} loading={loading} onSelectReport={setSelectedReport} /></TabsContent>
        <TabsContent value="mesin"><MachineMasterTab machines={machines} loading={loading} /></TabsContent>
      </Tabs>

      <ReportDetailSheet report={selectedReport} onOpenChange={(open) => !open && setSelectedReport(null)} actor={actor} />
    </div>
  )
}
