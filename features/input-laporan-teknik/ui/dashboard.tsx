"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Plus, FileText, CheckCircle2, Clock, ClipboardList } from "lucide-react"

import { subscribeLaporanTeknik, createLaporanTeknik } from "../data/laporan-teknik-firestore"
import type { LaporanTeknikItem } from "../model/types"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ProjectDashboardHeader } from "@/components/dashboard/shared/project-dashboard-header"
import { getAccentClasses, type AccentColor } from "@/lib/constants/project-config"
import { cn } from "@/lib/utils"

interface DashboardProps {
  projectId: string
  projectName: string
  projectDescription: string
  iconName: string
  accentColor: string
}

export function Dashboard({ projectName, projectDescription, accentColor }: DashboardProps) {
  const [items, setItems] = useState<LaporanTeknikItem[]>([])
  const [loading, setLoading] = useState(true)
  const accent = getAccentClasses(accentColor as AccentColor)

  useEffect(() => {
    const unsubscribe = subscribeLaporanTeknik(
      (data) => {
        setItems(data)
        setLoading(false)
      },
      () => {
        toast.error("Gagal memuat data laporan teknik.")
        setLoading(false)
      }
    )
    return () => unsubscribe()
  }, [])

  async function handleAddDummy() {
    try {
      await createLaporanTeknik({
        nomorMesin: "LINE-03-COOLER",
        kendala: "Suhu inverter naik melebihi batas normal.",
        tindakanPerbaikan: "Pembersihan filter panel dan pengecekan kipas pendingin.",
        pelapor: "Teknisi Shift 1",
        status: "draft",
      })
      toast.success("Laporan teknik berhasil dibuat.")
    } catch (_err) {
      toast.error("Gagal membuat laporan.")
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

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold tracking-tight">Daftar Laporan</h2>
        <Button onClick={handleAddDummy}>
          <Plus className="mr-2 h-4 w-4" /> Buat Laporan Uji
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Laporan</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{items.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Draft / Menunggu</CardTitle>
            <Clock className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {items.filter(i => i.status === "draft" || i.status === "submitted").length}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Disetujui</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {items.filter(i => i.status === "approved").length}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Riwayat Laporan Teknik</CardTitle>
          <CardDescription>Daftar laporan perbaikan dan pemeliharaan mesin pabrik.</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground py-8 text-center">Memuat data...</p>
          ) : items.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">Belum ada laporan teknik.</p>
          ) : (
            <div className="space-y-4">
              {items.map((item) => (
                <div key={item.id} className="flex items-center justify-between border-b pb-3 last:border-0">
                  <div>
                    <p className="font-medium">{item.nomorMesin} - <span className="text-xs uppercase px-2 py-0.5 rounded bg-muted">{item.status}</span></p>
                    <p className="text-sm text-muted-foreground">{item.kendala}</p>
                    <p className="text-xs text-muted-foreground mt-1">Pelapor: {item.pelapor}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
