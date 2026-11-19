"use client"

import { createElement, useEffect, useState, type ReactNode } from "react"
import { Activity, Gauge, Pencil } from "lucide-react"

import { ProjectDashboardHeader } from "@/components/dashboard"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
<<<<<<< HEAD
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { subscribePowerMonitoringSettings, type PowerMonitoringSettings } from "@/features/power-monitoring/data/settings-firestore"
import { usePowerDevices } from "@/features/power-monitoring/hooks/use-power-devices"
import { useOverviewHistory } from "@/features/power-monitoring/hooks/use-overview-history"
import { getFactoryDayRange, getFactoryMonthRange, getHistoryKpiValue } from "@/features/power-monitoring/lib/history"
import { sumCumulativeEnergyConsumption } from "@/features/power-monitoring/lib/chart-data"
import { averagePowerFactor, sumLivePower } from "@/features/power-monitoring/lib/metrics"
import type { PowerDevice } from "@/features/power-monitoring/model/types"
import { DeviceCard } from "@/features/power-monitoring/ui/device-card"
import { DeviceConfigDialog } from "@/features/power-monitoring/ui/device-config-dialog"
import { PowerCharts } from "@/features/power-monitoring/ui/power-charts"
=======
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { subscribePowerMonitoringSettings, type PowerMonitoringSettings } from "@/features/power-monitoring/data/settings-firestore"
import { usePowerDevices } from "@/features/power-monitoring/hooks/use-power-devices"
import { averagePowerFactor } from "@/features/power-monitoring/lib/metrics"
import { describeFreshness } from "@/features/power-monitoring/lib/freshness"
import { DEFAULT_TARIFF_RP_PER_KWH } from "@/features/power-monitoring/model/constants"
import type { PowerDevice } from "@/features/power-monitoring/model/types"
import { DeviceCard } from "@/features/power-monitoring/ui/device-card"
import { DeviceConfigDialog } from "@/features/power-monitoring/ui/device-config-dialog"
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
import { TariffDialog } from "@/features/power-monitoring/ui/tariff-dialog"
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

const numberFormat = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function KpiCard({ label, value, description, action }: { label: string; value: string; description: string; action?: ReactNode }) {
  return <Card className="border-border/60"><CardContent className="p-5"><p className="text-balance text-sm text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p><p className="mt-1 text-xs text-muted-foreground">{description}</p>{action}</CardContent></Card>
}

export function PowerMonitoringDashboard({ projectId: _projectId, projectName, projectDescription, iconName, accentColor }: PowerMonitoringDashboardProps) {
<<<<<<< HEAD
  const { devices, loading, error, reload } = usePowerDevices()
=======
  const { devices, loading, error } = usePowerDevices()
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
  const { isAdmin } = useRole()
  const [selectedDevice, setSelectedDevice] = useState<PowerDevice | null>(null)
  const [settings, setSettings] = useState<PowerMonitoringSettings>({ tariffRpPerKwh: null, updatedBy: null })
  const [tariffOpen, setTariffOpen] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const accent = getAccentClasses(accentColor)
  const onlineCount = devices.filter((device) => device.status === "online").length
<<<<<<< HEAD
  const totalPower = sumLivePower(devices)
  const averagePf = averagePowerFactor(devices.filter((device) => device.status === "online"))
  const deviceIdsKey = devices.map((device) => device.deviceId).sort().join("|")
  const overviewHistory = useOverviewHistory(deviceIdsKey, getFactoryDayRange(new Date(now)))
  const monthHistory = useOverviewHistory(deviceIdsKey, getFactoryMonthRange(new Date(now)), "daily")
  const todayEnergy = overviewHistory.deviceHistories.reduce((total, history) => total + sumCumulativeEnergyConsumption(history.readings), 0)
  const monthEnergy = monthHistory.deviceHistories.reduce((total, history) => total + sumCumulativeEnergyConsumption(history.readings), 0)
  const cost = settings.tariffRpPerKwh === null ? null : monthEnergy * settings.tariffRpPerKwh
=======
  const totalPower = devices.reduce((total, device) => total + (device.config?.enabled !== false ? device.latest?.power ?? 0 : 0), 0)
  const averagePf = averagePowerFactor(devices.filter((device) => device.status === "online"))
  const tariff = settings.tariffRpPerKwh ?? DEFAULT_TARIFF_RP_PER_KWH
  const tariffTemporary = settings.tariffRpPerKwh === null
  const newestTimestamp = devices.reduce<number | undefined>((newest, device) => {
    const timestamp = device.latest?.timestamp
    return timestamp && (!newest || timestamp > newest) ? timestamp : newest
  }, undefined)

>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
  useEffect(() => {
    const unsubscribe = subscribePowerMonitoringSettings(setSettings, (settingsError) => console.error("Gagal memuat tarif listrik:", settingsError))
    const ticker = window.setInterval(() => setNow(Date.now()), 5_000)
    return () => {
      unsubscribe()
      window.clearInterval(ticker)
    }
  }, [])

<<<<<<< HEAD
  return <main className="px-4 pb-10 pt-6 sm:px-6 lg:px-10"><ProjectDashboardHeader projectName={projectName} projectDescription={projectDescription} eyebrow="Live electricity" iconElement={createElement(getIconComponent(iconName), { className: "h-6 w-6" })} iconContainerClassName={`${accent.bg} ${accent.text}`} rightContent={<div className="flex items-center gap-2 text-sm text-muted-foreground" aria-live="polite"><Activity className="h-4 w-4 text-sky-500" />{loading ? "Menghubungkan perangkat…" : `${onlineCount} perangkat online`}</div>} />
    <Tabs defaultValue="overview" className="mt-8"><TabsList className="w-full sm:w-fit"><TabsTrigger value="overview">Ringkasan</TabsTrigger><TabsTrigger value="devices">Perangkat</TabsTrigger></TabsList>
      <TabsContent value="overview" className="mt-6 space-y-6"><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"><KpiCard label="Total daya aktif" value={`${numberFormat.format(totalPower)} kW`} description="Total perangkat aktif" /><KpiCard label="Energi hari ini" value={getHistoryKpiValue(overviewHistory.loading, overviewHistory.error, `${numberFormat.format(todayEnergy)} kWh`)} description={overviewHistory.error ? "Riwayat gagal dimuat" : "Akumulasi delta snapshot 15 menit"} /><KpiCard label="Energi bulan ini" value={getHistoryKpiValue(monthHistory.loading, monthHistory.error, `${numberFormat.format(monthEnergy)} kWh`)} description={monthHistory.error ? "Riwayat gagal dimuat" : "Akumulasi delta snapshot harian"} /><KpiCard label="Estimasi biaya bulan ini" value={getHistoryKpiValue(monthHistory.loading, monthHistory.error, cost === null ? "Tidak tersedia" : `Rp${numberFormat.format(cost)}`)} description={settings.tariffRpPerKwh === null ? "Tarif belum diatur" : `Tarif Rp${numberFormat.format(settings.tariffRpPerKwh)}/kWh`} action={isAdmin ? <Button type="button" variant="ghost" size="sm" className="mt-2 min-h-11" onClick={() => setTariffOpen(true)}><Pencil className="h-4 w-4" />Ubah tarif</Button> : undefined} /><KpiCard label="Rata-rata power factor" value={averagePf === null ? "-" : averagePf.toFixed(2)} description="Perangkat online" /><KpiCard label="Perangkat online" value={`${onlineCount}/${devices.length}`} description="Terlihat dalam 60 detik terakhir" /></div>
          <PowerCharts devices={devices} historyReadings={overviewHistory.readings} deviceHistories={overviewHistory.deviceHistories} historyLoading={overviewHistory.loading} historyError={overviewHistory.error} onHistoryRetry={overviewHistory.reload} />
      </TabsContent>
      <TabsContent value="devices" className="mt-6"><Card className="border-border/60"><CardHeader><CardTitle className="text-balance">Perangkat daya</CardTitle><CardDescription>Perangkat muncul otomatis saat node menulis data ke RTDB.</CardDescription></CardHeader><CardContent aria-busy={loading}>{error ? <div className="space-y-3 rounded-md border border-destructive/30 bg-destructive/10 p-4"><p className="text-sm text-destructive">Gagal memuat perangkat. Coba lagi atau periksa koneksi Firebase.</p><Button type="button" variant="outline" className="min-h-11" onClick={reload}>Coba lagi</Button></div> : loading ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Memuat perangkat…">{Array.from({ length: 3 }, (_, index) => <Card key={index} className="border-border/60 p-5" aria-hidden="true"><div className="space-y-4"><Skeleton className="h-5 w-2/3 motion-reduce:animate-none" /><Skeleton className="h-3 w-1/3 motion-reduce:animate-none" /><Skeleton className="h-8 w-1/2 motion-reduce:animate-none" /><Skeleton className="h-4 w-3/4 motion-reduce:animate-none" /><Skeleton className="h-11 w-full motion-reduce:animate-none" /></div></Card>)}</div> : devices.length === 0 ? <div className="flex min-h-48 flex-col items-center justify-center text-center"><Gauge className="mb-3 h-8 w-8 text-muted-foreground" /><p className="font-medium">Belum ada perangkat</p><p className="mt-1 text-sm text-muted-foreground">Node akan muncul otomatis setelah mengirim telemetry.</p></div> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{devices.map((device) => <DeviceCard key={device.deviceId} device={device} now={now} canConfigure={isAdmin} onConfigure={setSelectedDevice} />)}</div>}</CardContent></Card></TabsContent>
=======
  return <main className="px-4 pb-10 pt-6 sm:px-6 lg:px-10"><ProjectDashboardHeader projectName={projectName} projectDescription={projectDescription} eyebrow="Live electricity" iconElement={createElement(getIconComponent(iconName), { className: "h-6 w-6" })} iconContainerClassName={`${accent.bg} ${accent.text}`} rightContent={<div className="flex items-center gap-2 text-sm text-muted-foreground" aria-live="polite"><Activity className="h-4 w-4 text-sky-500" />{loading ? "Menghubungkan perangkat…" : `${onlineCount} perangkat online · ${describeFreshness(newestTimestamp, now)}`}</div>} />
    <Tabs defaultValue="overview" className="mt-8"><TabsList className="w-full sm:w-fit"><TabsTrigger value="overview">Ringkasan</TabsTrigger><TabsTrigger value="devices">Perangkat</TabsTrigger></TabsList>
      <TabsContent value="overview" className="mt-6 space-y-6"><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"><KpiCard label="Total daya aktif" value={`${numberFormat.format(totalPower / 1000)} kW`} description="Total perangkat aktif" /><KpiCard label="Energi hari ini" value="-" description="Menunggu riwayat 15 menit" /><KpiCard label="Energi bulan ini" value="-" description="Menunggu riwayat 15 menit" /><KpiCard label="Estimasi biaya bulan ini" value="-" description={`Tarif Rp${numberFormat.format(tariff)}${tariffTemporary ? " (sementara)" : ""}`} action={isAdmin ? <Button type="button" variant="ghost" size="sm" className="mt-2 min-h-11" onClick={() => setTariffOpen(true)}><Pencil className="h-4 w-4" />Ubah tarif</Button> : undefined} /><KpiCard label="Rata-rata power factor" value={averagePf === null ? "-" : averagePf.toFixed(2)} description="Perangkat online" /><KpiCard label="Perangkat online" value={`${onlineCount}/${devices.length}`} description="Terlihat dalam 60 detik terakhir" /></div>
        <div className="grid gap-6 xl:grid-cols-2"><Card className="border-border/60"><CardHeader><CardTitle className="text-balance">Tren daya</CardTitle><CardDescription>Riwayat 15 menit belum diaktifkan.</CardDescription></CardHeader><CardContent><div className="flex h-48 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">Chart tersedia setelah pencatatan riwayat aktif.</div></CardContent></Card><Card className="border-border/60"><CardHeader><CardTitle className="text-balance">Konsumsi per perangkat</CardTitle><CardDescription>Perhitungan memakai delta energi dari riwayat.</CardDescription></CardHeader><CardContent><div className="flex h-48 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">Belum ada data historis.</div></CardContent></Card></div>
      </TabsContent>
      <TabsContent value="devices" className="mt-6"><Card className="border-border/60"><CardHeader><CardTitle className="text-balance">Perangkat daya</CardTitle><CardDescription>Perangkat muncul otomatis saat node menulis data ke RTDB.</CardDescription></CardHeader><CardContent>{error ? <p className="rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">Gagal memuat perangkat. Periksa koneksi Firebase lalu muat ulang.</p> : devices.length === 0 && !loading ? <div className="flex min-h-48 flex-col items-center justify-center text-center"><Gauge className="mb-3 h-8 w-8 text-muted-foreground" /><p className="font-medium">Belum ada perangkat</p><p className="mt-1 text-sm text-muted-foreground">Node akan muncul otomatis setelah mengirim telemetry.</p></div> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{devices.map((device) => <DeviceCard key={device.deviceId} device={device} canConfigure={isAdmin} onConfigure={setSelectedDevice} />)}</div>}</CardContent></Card></TabsContent>
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
    </Tabs><DeviceConfigDialog device={selectedDevice} open={selectedDevice !== null} onOpenChange={(open) => { if (!open) setSelectedDevice(null) }} /><TariffDialog currentTariff={settings.tariffRpPerKwh} open={tariffOpen} onOpenChange={setTariffOpen} /></main>
}
