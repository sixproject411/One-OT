"use client"

import { useMemo, useState } from "react"
import { ClipboardList, Download, Plus, RefreshCw } from "lucide-react"
import { toast } from "sonner"

import { ProjectDashboardHeader } from "@/components/dashboard/shared/project-dashboard-header"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useAuth } from "@/lib/firebase/auth-context"
import { getAccentClasses, type AccentColor } from "@/lib/constants/project-config"
import { cn } from "@/lib/utils"
import { useLaporanTeknik } from "../hooks/use-laporan-teknik"
import { ACTIVE_STATUSES, CATEGORY_LABELS, PRIORITY_LABELS, STATUS_LABELS } from "../model/constants"
import type { LaporanTeknik } from "../model/types"
import { KpiCards } from "./kpi-cards"
import { MachineMasterTab } from "./machine-master-tab"
import { ReportDetailSheet } from "./report-detail-sheet"
import { ReportFormDialog } from "./report-form-dialog"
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
  const [formOpen, setFormOpen] = useState(false)
  const [selectedReport, setSelectedReport] = useState<LaporanTeknik | null>(null)
  const [syncing, setSyncing] = useState(false)

  const actor = {
    uid: user?.uid ?? "",
    name: userProfile?.fullName ?? user?.email ?? "User",
  }

  const stats = useMemo(() => {
    const open = reports.filter((report) => ACTIVE_STATUSES.includes(report.status)).length
    const critical = reports.filter((report) =>
      report.prioritas === "critical" &&
      report.status !== "closed" &&
      report.status !== "cancelled"
    ).length
    const now = new Date()
    const resolvedThisMonth = reports.filter((report) => {
      if (report.status !== "resolved" && report.status !== "closed") return false
      const updated = report.updatedAt?.toDate()
      return updated !== undefined && updated.getMonth() === now.getMonth() && updated.getFullYear() === now.getFullYear()
    }).length
    const downtime = reports.reduce((total, report) =>
      report.status === "cancelled" ? total : total + (report.downtimeMenit || 0), 0)
    return { open, critical, resolvedThisMonth, downtime }
  }, [reports])

  function exportCsv() {
    const headers = ["Nomor", "Tanggal", "Line", "Area", "Mesin", "Kategori", "Prioritas", "Deskripsi", "Tindakan", "Pelapor", "Teknisi", "Status", "Downtime"]
    const rows = reports.map((report) => [
      report.nomorLaporan,
      report.tanggalKejadian?.toDate().toISOString() ?? "",
      report.line,
      report.area,
      report.machineName,
      CATEGORY_LABELS[report.kategori],
      PRIORITY_LABELS[report.prioritas],
      report.deskripsi,
      report.tindakanSementara,
      report.pelaporNama,
      report.teknisiNama,
      STATUS_LABELS[report.status],
      report.downtimeMenit,
    ])
    const csv = [headers, ...rows]
      .map((row) => row.map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\n")
    const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }))
    const link = document.createElement("a")
    link.href = url
    link.download = `laporan-teknik-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  async function syncGoogle() {
    setSyncing(true)
    try {
      const token = await user?.getIdToken()
      const response = await fetch("/api/laporan-teknik/sync", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error ?? "Sinkronisasi Google gagal.")
      toast.success(`Sinkronisasi berhasil: ${result.synced ?? 0} laporan diperbarui.`)
    } catch (syncError) {
      console.error(syncError)
      toast.error(syncError instanceof Error ? syncError.message : "Sinkronisasi Google gagal.")
    } finally {
      setSyncing(false)
    }
  }

  return (
    <div className="space-y-6">
      <ProjectDashboardHeader
        projectName={projectName}
        projectDescription={projectDescription}
        eyebrow="Input Laporan Teknik"
        iconElement={<ClipboardList className={cn("h-6 w-6", accent.text)} />}
        iconContainerClassName={accent.bg}
      />
      {error && <p className="text-sm text-destructive">Gagal memuat data: {error}</p>}
      <KpiCards stats={stats} />

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="laporan">Daftar Laporan</TabsTrigger>
            <TabsTrigger value="mesin">Master Mesin</TabsTrigger>
            <TabsTrigger value="ringkasan">Rekap</TabsTrigger>
          </TabsList>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={exportCsv}><Download className="mr-2 h-4 w-4" />Ekspor CSV</Button>
            <Button variant="outline" onClick={syncGoogle} disabled={syncing || !user}><RefreshCw className={cn("mr-2 h-4 w-4", syncing && "animate-spin")} />Sinkron Google</Button>
            {activeTab === "laporan" && <Button onClick={() => setFormOpen(true)}><Plus className="mr-2 h-4 w-4" />Laporan Baru</Button>}
          </div>
        </div>

        <TabsContent value="laporan"><ReportTable reports={reports} loading={loading} onSelectReport={setSelectedReport} /></TabsContent>
        <TabsContent value="mesin"><MachineMasterTab machines={machines} loading={loading} /></TabsContent>
        <TabsContent value="ringkasan">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border p-5">
              <p className="text-sm text-muted-foreground">Status</p>
              <div className="mt-3 space-y-2">{Object.entries(STATUS_LABELS).map(([status, label]) => (
                <div key={status} className="flex justify-between text-sm"><span>{label}</span><span className="font-semibold">{reports.filter((item) => item.status === status).length}</span></div>
              ))}</div>
            </div>
            <div className="rounded-xl border p-5">
              <p className="text-sm text-muted-foreground">Prioritas</p>
              <div className="mt-3 space-y-2">{Object.entries(PRIORITY_LABELS).map(([priority, label]) => (
                <div key={priority} className="flex justify-between text-sm"><span>{label}</span><span className="font-semibold">{reports.filter((item) => item.prioritas === priority).length}</span></div>
              ))}</div>
            </div>
          </div>
        </TabsContent>
      </Tabs>

      <ReportFormDialog open={formOpen} onOpenChange={setFormOpen} machines={machines} actor={actor} />
      <ReportDetailSheet report={selectedReport} onOpenChange={(open) => !open && setSelectedReport(null)} actor={actor} />
    </div>
  )
}
