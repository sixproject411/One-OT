"use client"

import { useRouter } from "next/navigation"
import { useState } from "react"
<<<<<<< HEAD
import { AlertCircle, CheckCircle2, Gauge, Pencil, Settings2, Trash2, TriangleAlert, type LucideIcon } from "lucide-react"
=======
import { Gauge, Pencil, Trash2 } from "lucide-react"
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)

import { ProjectDashboardHeader } from "@/components/dashboard"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
<<<<<<< HEAD
import { useDailyHistory } from "@/features/power-monitoring/hooks/use-daily-history"
import { useDeviceHistory } from "@/features/power-monitoring/hooks/use-device-history"
import { usePowerDevices } from "@/features/power-monitoring/hooks/use-power-devices"
import { getFactoryDayRange, getFactoryMonthRange } from "@/features/power-monitoring/lib/history"
import type { PowerCapability, PowerDeviceStatus } from "@/features/power-monitoring/model/types"
import { DeviceConfigDialog } from "@/features/power-monitoring/ui/device-config-dialog"
import { DeviceDeleteDialog } from "@/features/power-monitoring/ui/device-delete-dialog"
import { DeviceRuntimeConfigDialog } from "@/features/power-monitoring/ui/device-runtime-config-dialog"
import { DailyHistoryTab } from "@/features/power-monitoring/ui/daily-history-tab"
import { FirmwareOtaPanel } from "@/features/power-monitoring/ui/firmware-ota-panel"
import { HistoryChart } from "@/features/power-monitoring/ui/history-chart"
import { HistoryTable } from "@/features/power-monitoring/ui/history-table"
import { PowerCrashLogTab, PowerResetHistoryTab } from "@/features/power-monitoring/ui/diagnostics-tabs"
import { getAccentClasses, type AccentColor } from "@/lib/constants/project-config"
import { useRole } from "@/lib/hooks/use-role"
import { cn } from "@/lib/utils"

type DeviceDetailProps = { projectId: string; deviceId: string; projectName: string; projectDescription: string; accentColor: AccentColor }
type Metric = [PowerCapability, string, number | undefined, string]
type LiveHealth = { label: string; detail: string; icon: LucideIcon; className: string }

const dateTimeFormat = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" })
const statusCopy = { online: "Online", offline: "Offline", unknown: "Belum ada data" } as const

function getLiveHealth(status: PowerDeviceStatus | undefined, reading: { quality?: string; error?: string } | null): LiveHealth {
  if (status === "offline") return { label: "Offline", detail: "Tidak ada telemetry dalam 60 detik terakhir.", icon: TriangleAlert, className: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400" }
  if (status === "unknown") return { label: "Belum ada data", detail: "Perangkat belum mengirim telemetry.", icon: TriangleAlert, className: "border-border bg-muted/50 text-muted-foreground" }
  if (reading?.error) return { label: "Error", detail: reading.error, icon: AlertCircle, className: "border-destructive/30 bg-destructive/10 text-destructive" }
  if (reading?.quality?.toLowerCase() === "error") return { label: "Error", detail: "Meter melaporkan kualitas pembacaan error.", icon: AlertCircle, className: "border-destructive/30 bg-destructive/10 text-destructive" }
  if (reading?.quality?.toLowerCase() === "good") return { label: "Good", detail: "Kualitas pembacaan normal.", icon: CheckCircle2, className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" }
  if (reading?.quality) return { label: "Degraded", detail: `Quality: ${reading.quality}`, icon: TriangleAlert, className: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400" }
  return { label: "Status tidak tersedia", detail: "Telemetry quality belum dikirim.", icon: TriangleAlert, className: "border-border bg-muted/50 text-muted-foreground" }
}

=======
import { usePowerDevices } from "@/features/power-monitoring/hooks/use-power-devices"
import type { PowerCapability } from "@/features/power-monitoring/model/types"
import { DeviceConfigDialog } from "@/features/power-monitoring/ui/device-config-dialog"
import { DeviceDeleteDialog } from "@/features/power-monitoring/ui/device-delete-dialog"
import { getAccentClasses, type AccentColor } from "@/lib/constants/project-config"
import { useRole } from "@/lib/hooks/use-role"

type DeviceDetailProps = { projectId: string; deviceId: string; projectName: string; projectDescription: string; accentColor: AccentColor }
type Metric = [PowerCapability, string, number | undefined, string]

const dateTimeFormat = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" })
const statusCopy = { online: "Online", offline: "Offline", unknown: "Belum ada data" } as const

>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
function MetricList({ title, entries, capabilities }: { title: string; entries: Metric[]; capabilities: PowerCapability[] }) {
  const visible = capabilities.length ? entries.filter(([capability]) => capabilities.includes(capability)) : entries
  return <Card className="border-border/60"><CardHeader><CardTitle className="text-balance">{title}</CardTitle></CardHeader><CardContent className="grid gap-3 sm:grid-cols-2">{visible.length ? visible.map(([, label, value, unit]) => <div key={label} className="rounded-md bg-muted/50 p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-lg font-semibold tabular-nums">{typeof value === "number" ? `${value.toFixed(2)} ${unit}` : "-"}</p></div>) : <p className="text-sm text-muted-foreground">Tidak ada kapabilitas untuk tampilan ini.</p>}</CardContent></Card>
}

export function PowerDeviceDetail({ projectId: _projectId, deviceId, projectName, projectDescription, accentColor }: DeviceDetailProps) {
  const router = useRouter()
  const { devices, loading } = usePowerDevices()
  const { isAdmin } = useRole()
  const [configOpen, setConfigOpen] = useState(false)
<<<<<<< HEAD
  const [runtimeOpen, setRuntimeOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const device = devices.find((item) => item.deviceId === deviceId)
  const history = useDeviceHistory(deviceId, getFactoryDayRange(new Date()))
  const dailyHistory = useDailyHistory(deviceId, getFactoryMonthRange(new Date()))
=======
  const [deleteOpen, setDeleteOpen] = useState(false)
  const device = devices.find((item) => item.deviceId === deviceId)
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
  const capabilities = device?.config?.capabilities ?? device?.reported?.capabilities ?? []
  const hasQuality = capabilities.some((item) => item === "frequency" || item === "powerFactor")
  const accent = getAccentClasses(accentColor)
  const lastSeen = device?.latest?.timestamp
<<<<<<< HEAD
  const liveHealth = getLiveHealth(device?.status, device?.latest ?? null)
  const HealthIcon = liveHealth.icon
  const header = <><ProjectDashboardHeader projectName={device?.config?.displayName ?? deviceId} projectDescription={device?.config?.location || projectDescription} eyebrow={projectName} iconElement={<Gauge className="h-6 w-6" />} iconContainerClassName={`${accent.bg} ${accent.text}`} backHref="/projects/power-monitoring" backLabel="Back to Power Monitoring" /><FirmwareOtaPanel device={device} isAdmin={isAdmin} /></>
  if (loading) return <main className="px-4 pb-10 pt-6 sm:px-6 lg:px-10">{header}<p className="mt-8 text-sm text-muted-foreground">Memuat perangkat...</p></main>
  if (!device) return <main className="px-4 pb-10 pt-6 sm:px-6 lg:px-10">{header}<Card className="mt-8 border-border/60"><CardContent className="p-6 text-sm text-muted-foreground">Perangkat tidak ditemukan pada data live atau konfigurasi.</CardContent></Card></main>

  return <main className="px-4 pb-10 pt-6 sm:px-6 lg:px-10">{header}<div className={cn("mt-6 flex items-start gap-3 rounded-md border p-4", liveHealth.className)}><HealthIcon className="mt-0.5 h-5 w-5 shrink-0" /><div><p className="font-medium">{liveHealth.label}</p><p className="mt-1 text-sm opacity-90">{liveHealth.detail}</p></div></div><Tabs defaultValue="overview" className="mt-8"><TabsList className="h-auto w-full flex-wrap sm:w-fit"><TabsTrigger value="overview">Overview</TabsTrigger><TabsTrigger value="electrical">Electrical</TabsTrigger><TabsTrigger value="energy">Energy</TabsTrigger><TabsTrigger value="daily-history">Daily History</TabsTrigger>{hasQuality ? <TabsTrigger value="quality">Power Quality</TabsTrigger> : null}<TabsTrigger value="reset-history">Reset History</TabsTrigger><TabsTrigger value="crash-log">Crash Log</TabsTrigger><TabsTrigger value="device">Device</TabsTrigger></TabsList><TabsContent value="overview" className="mt-6"><MetricList title="Status live" capabilities={capabilities} entries={[["power", "Daya aktif", device.latest?.power, "kW"], ["energy", "Energi", device.latest?.energy, "kWh"]]} /></TabsContent><TabsContent value="electrical" className="mt-6"><MetricList title="Parameter kelistrikan" capabilities={capabilities} entries={[["voltage", "Tegangan", device.latest?.voltage, "V"], ["current", "Arus", device.latest?.current, "A"], ["power", "Daya", device.latest?.power, "kW"]]} /></TabsContent><TabsContent value="energy" className="mt-6 space-y-6"><Card className="border-border/60"><CardHeader><CardTitle className="text-balance">Energi</CardTitle><CardDescription>Perhitungan delta energi dari snapshot history hari ini.</CardDescription></CardHeader><CardContent className="space-y-6"><HistoryChart readings={history.readings} loading={history.loading} error={history.error} onRefresh={history.reload} /><HistoryTable readings={history.readings} loading={history.loading} error={history.error} onRefresh={history.reload} /></CardContent></Card></TabsContent><TabsContent value="daily-history" className="mt-6"><Card className="border-border/60"><CardContent className="p-6"><DailyHistoryTab readings={dailyHistory.readings} loading={dailyHistory.loading} error={dailyHistory.error} onRefresh={dailyHistory.reload} /></CardContent></Card></TabsContent>{hasQuality ? <TabsContent value="quality" className="mt-6"><MetricList title="Power Quality" capabilities={capabilities} entries={[["frequency", "Frekuensi", device.latest?.frequency, "Hz"], ["powerFactor", "Power factor", device.latest?.powerFactor, ""]]} /></TabsContent> : null}<TabsContent value="reset-history" className="mt-6"><PowerResetHistoryTab deviceId={deviceId} /></TabsContent><TabsContent value="crash-log" className="mt-6"><PowerCrashLogTab deviceId={deviceId} /></TabsContent><TabsContent value="device" className="mt-6"><Card className="border-border/60"><CardHeader><CardTitle className="text-balance">Perangkat</CardTitle><CardDescription>Identitas teknis dan metadata konfigurasi.</CardDescription></CardHeader><CardContent className="space-y-2 text-sm"><p><span className="text-muted-foreground">Device ID:</span> <span className="font-mono" translate="no">{device.deviceId}</span></p><p><span className="text-muted-foreground">Display name:</span> {device.config?.displayName ?? "-"}</p><p><span className="text-muted-foreground">Location:</span> {device.config?.location || "-"}</p><p><span className="text-muted-foreground">Meter family:</span> {device.config?.meterFamily ?? device.reported?.meterFamily ?? "-"}</p><p><span className="text-muted-foreground">Meter model:</span> {device.config?.meterModel ?? device.reported?.meterModel ?? "-"}</p><p><span className="text-muted-foreground">Description:</span> {device.config?.description || "-"}</p><p><span className="text-muted-foreground">Status:</span> {statusCopy[device.status]}</p><p><span className="text-muted-foreground">Last seen:</span> {typeof lastSeen === "number" ? dateTimeFormat.format(new Date(lastSeen)) : "-"}</p><p><span className="text-muted-foreground">Reported firmware:</span> {device.reported?.firmware ?? "-"}</p>{isAdmin ? <div className="flex flex-wrap gap-2 pt-2"><Button type="button" variant="outline" className="min-h-11 active:scale-[.97]" onClick={() => setConfigOpen(true)}><Pencil className="h-4 w-4" />Edit</Button><Button type="button" variant="outline" className="min-h-11 active:scale-[.97]" onClick={() => setRuntimeOpen(true)}><Settings2 className="h-4 w-4" />Runtime config</Button><Button type="button" variant="destructive" className="min-h-11 active:scale-[.97]" onClick={() => setDeleteOpen(true)}><Trash2 className="h-4 w-4" />Delete</Button></div> : null}</CardContent></Card></TabsContent></Tabs><DeviceConfigDialog device={device} open={configOpen} onOpenChange={setConfigOpen} /><DeviceRuntimeConfigDialog device={device} open={runtimeOpen} onOpenChange={setRuntimeOpen} /><DeviceDeleteDialog device={device} open={deleteOpen} onOpenChange={setDeleteOpen} onDeleted={() => router.push("/projects/power-monitoring")} /></main>
=======
  const header = <ProjectDashboardHeader projectName={device?.config?.displayName ?? deviceId} projectDescription={device?.config?.location || projectDescription} eyebrow={projectName} iconElement={<Gauge className="h-6 w-6" />} iconContainerClassName={`${accent.bg} ${accent.text}`} backHref="/projects/power-monitoring" backLabel="Back to Power Monitoring" />
  if (loading) return <main className="px-4 pb-10 pt-6 sm:px-6 lg:px-10">{header}<p className="mt-8 text-sm text-muted-foreground">Memuat perangkat…</p></main>
  if (!device) return <main className="px-4 pb-10 pt-6 sm:px-6 lg:px-10">{header}<Card className="mt-8 border-border/60"><CardContent className="p-6 text-sm text-muted-foreground">Perangkat tidak ditemukan pada data live atau konfigurasi.</CardContent></Card></main>
  return <main className="px-4 pb-10 pt-6 sm:px-6 lg:px-10">{header}<Tabs defaultValue="overview" className="mt-8"><TabsList className="h-auto w-full flex-wrap sm:w-fit"><TabsTrigger value="overview">Overview</TabsTrigger><TabsTrigger value="electrical">Electrical</TabsTrigger><TabsTrigger value="energy">Energy</TabsTrigger>{hasQuality ? <TabsTrigger value="quality">Power Quality</TabsTrigger> : null}<TabsTrigger value="device">Device</TabsTrigger></TabsList><TabsContent value="overview" className="mt-6"><MetricList title="Status live" capabilities={capabilities} entries={[["power", "Daya aktif", device.latest?.power, "W"], ["energy", "Energi", device.latest?.energy, "kWh"]]} /></TabsContent><TabsContent value="electrical" className="mt-6"><MetricList title="Parameter kelistrikan" capabilities={capabilities} entries={[["voltage", "Tegangan", device.latest?.voltage, "V"], ["current", "Arus", device.latest?.current, "A"], ["power", "Daya", device.latest?.power, "W"]]} /></TabsContent><TabsContent value="energy" className="mt-6"><Card className="border-border/60"><CardHeader><CardTitle className="text-balance">Energi</CardTitle><CardDescription>Perhitungan memakai delta energi dari riwayat.</CardDescription></CardHeader><CardContent><div className="flex h-48 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">Riwayat 15 menit belum diaktifkan.</div></CardContent></Card></TabsContent>{hasQuality ? <TabsContent value="quality" className="mt-6"><MetricList title="Power Quality" capabilities={capabilities} entries={[["frequency", "Frekuensi", device.latest?.frequency, "Hz"], ["powerFactor", "Power factor", device.latest?.powerFactor, ""]]} /></TabsContent> : null}<TabsContent value="device" className="mt-6"><Card className="border-border/60"><CardHeader><CardTitle className="text-balance">Perangkat</CardTitle><CardDescription>Identitas teknis dan metadata konfigurasi.</CardDescription></CardHeader><CardContent className="space-y-2 text-sm"><p><span className="text-muted-foreground">Device ID:</span> <span className="font-mono" translate="no">{device.deviceId}</span></p><p><span className="text-muted-foreground">Display name:</span> {device.config?.displayName ?? "-"}</p><p><span className="text-muted-foreground">Location:</span> {device.config?.location || "-"}</p><p><span className="text-muted-foreground">Meter family:</span> {device.config?.meterFamily ?? device.reported?.meterFamily ?? "-"}</p><p><span className="text-muted-foreground">Meter model:</span> {device.config?.meterModel || "-"}</p><p><span className="text-muted-foreground">Description:</span> {device.config?.description || "-"}</p><p><span className="text-muted-foreground">Status:</span> {statusCopy[device.status]}</p><p><span className="text-muted-foreground">Last seen:</span> {typeof lastSeen === "number" ? dateTimeFormat.format(new Date(lastSeen)) : "-"}</p><p><span className="text-muted-foreground">Reported firmware:</span> {device.reported?.firmware ?? "-"}</p>{isAdmin ? <div className="flex flex-wrap gap-2 pt-2"><Button type="button" variant="outline" className="min-h-11 active:scale-[.97]" onClick={() => setConfigOpen(true)}><Pencil className="h-4 w-4" />Edit</Button><Button type="button" variant="destructive" className="min-h-11 active:scale-[.97]" onClick={() => setDeleteOpen(true)}><Trash2 className="h-4 w-4" />Delete</Button></div> : null}</CardContent></Card></TabsContent></Tabs><DeviceConfigDialog device={device} open={configOpen} onOpenChange={setConfigOpen} /><DeviceDeleteDialog device={device} open={deleteOpen} onOpenChange={setDeleteOpen} onDeleted={() => router.push("/projects/power-monitoring")} /></main>
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
}
