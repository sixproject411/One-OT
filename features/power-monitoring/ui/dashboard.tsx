"use client"

import { createElement, useState } from "react"
import { Activity, Gauge } from "lucide-react"

import { ProjectDashboardHeader } from "@/components/dashboard"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { usePowerDevices } from "@/features/power-monitoring/hooks/use-power-devices"
import type { PowerDevice } from "@/features/power-monitoring/model/types"
import { DeviceCard } from "@/features/power-monitoring/ui/device-card"
import { DeviceConfigDialog } from "@/features/power-monitoring/ui/device-config-dialog"
import { getAccentClasses, type AccentColor } from "@/lib/constants/project-config"
import { useRole } from "@/lib/hooks/use-role"
import { getIconComponent } from "@/lib/utils/icon-mapper"

type PowerMonitoringDashboardProps = {
  projectId: string
  projectName: string
  projectDescription: string
  iconName: string
  accentColor: AccentColor
}

function KpiCard({ label, value, description }: { label: string; value: string; description: string }) {
  return <Card className="border-border/60"><CardContent className="p-5"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p><p className="mt-1 text-xs text-muted-foreground">{description}</p></CardContent></Card>
}

export function PowerMonitoringDashboard({ projectId: _projectId, projectName, projectDescription, iconName, accentColor }: PowerMonitoringDashboardProps) {
  const { devices, loading, error } = usePowerDevices()
  const { isAdmin } = useRole()
  const [selectedDevice, setSelectedDevice] = useState<PowerDevice | null>(null)
  const accent = getAccentClasses(accentColor)
  const onlineCount = devices.filter((device) => device.status === "online").length
  const configuredCount = devices.filter((device) => device.config).length
  const totalPower = devices.reduce((total, device) => total + (device.config?.enabled !== false ? device.latest?.power ?? 0 : 0), 0)

  return <main className="px-4 pb-10 pt-6 sm:px-6 lg:px-10"><ProjectDashboardHeader projectName={projectName} projectDescription={projectDescription} eyebrow="Live electricity" iconElement={createElement(getIconComponent(iconName), { className: "h-6 w-6" })} iconContainerClassName={`${accent.bg} ${accent.text}`} rightContent={<div className="flex items-center gap-2 text-sm text-muted-foreground" aria-live="polite"><Activity className="h-4 w-4 text-sky-500" />{loading ? "Menghubungkan perangkat..." : `${onlineCount} perangkat online`}</div>} />
    <Tabs defaultValue="overview" className="mt-8"><TabsList className="w-full sm:w-fit"><TabsTrigger value="overview">Ringkasan</TabsTrigger><TabsTrigger value="devices">Perangkat</TabsTrigger></TabsList>
      <TabsContent value="overview" className="mt-6 space-y-6"><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"><KpiCard label="Daya aktif" value={`${(totalPower / 1000).toFixed(2)} kW`} description="Total perangkat aktif" /><KpiCard label="Perangkat online" value={`${onlineCount}/${devices.length}`} description="Terlihat dalam 60 detik terakhir" /><KpiCard label="Terkonfigurasi" value={`${configuredCount}`} description="Punya nama dan kapabilitas" /><KpiCard label="Energi hari ini" value="-" description="Menunggu riwayat 15 menit" /><KpiCard label="Biaya hari ini" value="-" description="Menunggu riwayat 15 menit" /><KpiCard label="Tarif sementara" value="Rp1.114,74" description="I-3/TM, belum dapat diubah" /></div>
        <div className="grid gap-6 xl:grid-cols-2"><Card className="border-border/60"><CardHeader><CardTitle>Tren daya</CardTitle><CardDescription>Riwayat 15 menit belum diaktifkan.</CardDescription></CardHeader><CardContent><div className="flex h-48 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">Chart tersedia setelah pencatatan riwayat aktif.</div></CardContent></Card><Card className="border-border/60"><CardHeader><CardTitle>Energi dan biaya</CardTitle><CardDescription>Perhitungan memakai delta energi dari riwayat.</CardDescription></CardHeader><CardContent><div className="flex h-48 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">Belum ada data historis.</div></CardContent></Card></div>
      </TabsContent>
      <TabsContent value="devices" className="mt-6"><Card className="border-border/60"><CardHeader><CardTitle>Perangkat daya</CardTitle><CardDescription>Perangkat muncul otomatis saat node menulis data ke RTDB.</CardDescription></CardHeader><CardContent>{error ? <p className="rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">Gagal memuat perangkat. Periksa koneksi Firebase lalu muat ulang.</p> : devices.length === 0 && !loading ? <div className="flex min-h-48 flex-col items-center justify-center text-center"><Gauge className="mb-3 h-8 w-8 text-muted-foreground" /><p className="font-medium">Belum ada perangkat</p><p className="mt-1 text-sm text-muted-foreground">Node akan muncul otomatis setelah mengirim telemetry.</p></div> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{devices.map((device) => <DeviceCard key={device.deviceId} device={device} canConfigure={isAdmin} onConfigure={setSelectedDevice} />)}</div>}</CardContent></Card></TabsContent>
    </Tabs><DeviceConfigDialog device={selectedDevice} open={selectedDevice !== null} onOpenChange={(open) => { if (!open) setSelectedDevice(null) }} /></main>
}
