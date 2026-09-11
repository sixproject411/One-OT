"use client"

import { Gauge } from "lucide-react"

import { ProjectDashboardHeader } from "@/components/dashboard"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { usePowerDevices } from "@/features/power-monitoring/hooks/use-power-devices"
import type { PowerCapability } from "@/features/power-monitoring/model/types"
import { getAccentClasses, type AccentColor } from "@/lib/constants/project-config"

type DeviceDetailProps = { projectId: string; deviceId: string; projectName: string; projectDescription: string; accentColor: AccentColor }

function MetricList({ title, entries, capabilities }: { title: string; entries: [PowerCapability, string, number | undefined, string][]; capabilities: PowerCapability[] }) {
  const visibleEntries = capabilities.length > 0 ? entries.filter(([capability]) => capabilities.includes(capability)) : entries
  return <Card className="border-border/60"><CardHeader><CardTitle>{title}</CardTitle></CardHeader><CardContent className="grid gap-3 sm:grid-cols-2">{visibleEntries.length > 0 ? visibleEntries.map(([, label, value, unit]) => <div key={label} className="rounded-md bg-muted/50 p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-lg font-semibold tabular-nums">{typeof value === "number" ? `${value.toFixed(2)} ${unit}` : "-"}</p></div>) : <p className="text-sm text-muted-foreground">Tidak ada kapabilitas untuk tampilan ini.</p>}</CardContent></Card>
}

export function PowerDeviceDetail({ projectId: _projectId, deviceId, projectName, projectDescription, accentColor }: DeviceDetailProps) {
  const { devices, loading } = usePowerDevices()
  const device = devices.find((item) => item.deviceId === deviceId)
  const accent = getAccentClasses(accentColor)
  const capabilities = device?.config?.capabilities ?? device?.reported?.capabilities ?? []

  return <main className="px-4 pb-10 pt-6 sm:px-6 lg:px-10"><ProjectDashboardHeader projectName={device?.config?.displayName ?? deviceId} projectDescription={device?.config?.location || projectDescription} eyebrow={projectName} iconElement={<Gauge className="h-6 w-6" />} iconContainerClassName={`${accent.bg} ${accent.text}`} />{loading ? <p className="mt-8 text-sm text-muted-foreground">Memuat perangkat...</p> : !device ? <Card className="mt-8 border-border/60"><CardContent className="p-6 text-sm text-muted-foreground">Perangkat tidak ditemukan pada data live atau konfigurasi.</CardContent></Card> : <Tabs defaultValue="overview" className="mt-8"><TabsList className="h-auto w-full flex-wrap sm:w-fit"><TabsTrigger value="overview">Ringkasan</TabsTrigger><TabsTrigger value="live">Live data</TabsTrigger><TabsTrigger value="electrical">Kelistrikan</TabsTrigger><TabsTrigger value="quality">Kualitas daya</TabsTrigger><TabsTrigger value="config">Konfigurasi</TabsTrigger></TabsList><TabsContent value="overview" className="mt-6"><MetricList title="Status live" capabilities={capabilities} entries={[["power", "Daya aktif", device.latest?.power, "W"], ["energy", "Energi", device.latest?.energy, "kWh"]]} /></TabsContent><TabsContent value="live" className="mt-6"><MetricList title="Telemetry terbaru" capabilities={capabilities} entries={[["voltage", "Tegangan", device.latest?.voltage, "V"], ["current", "Arus", device.latest?.current, "A"], ["power", "Daya", device.latest?.power, "W"], ["energy", "Energi", device.latest?.energy, "kWh"]]} /></TabsContent><TabsContent value="electrical" className="mt-6"><MetricList title="Parameter kelistrikan" capabilities={capabilities} entries={[["voltage", "Tegangan", device.latest?.voltage, "V"], ["current", "Arus", device.latest?.current, "A"], ["power", "Daya", device.latest?.power, "W"]]} /></TabsContent><TabsContent value="quality" className="mt-6"><MetricList title="Kualitas daya" capabilities={capabilities} entries={[["frequency", "Frekuensi", device.latest?.frequency, "Hz"], ["powerFactor", "Power factor", device.latest?.powerFactor, ""]]} /></TabsContent><TabsContent value="config" className="mt-6"><Card className="border-border/60"><CardHeader><CardTitle>Konfigurasi perangkat</CardTitle><CardDescription>Ubah konfigurasi dari kartu perangkat pada halaman proyek.</CardDescription></CardHeader><CardContent className="space-y-2 text-sm"><p><span className="text-muted-foreground">Keluarga meter:</span> {device.config?.meterFamily ?? device.reported?.meterFamily ?? "-"}</p><p><span className="text-muted-foreground">Kapabilitas:</span> {capabilities.join(", ") || "-"}</p></CardContent></Card></TabsContent></Tabs>}</main>
}
