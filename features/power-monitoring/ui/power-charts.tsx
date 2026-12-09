"use client"

import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

import { buildConsumptionByDeviceData, buildPowerTrendData, type DeviceHistorySeries } from "@/features/power-monitoring/lib/chart-data"
import type { PowerHistoryReading } from "@/features/power-monitoring/model/history-types"
import type { PowerDevice } from "@/features/power-monitoring/model/types"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"

type PowerChartsProps = {
  devices: PowerDevice[]
  historyReadings: PowerHistoryReading[]
  deviceHistories: Array<{ deviceId: string; readings: PowerHistoryReading[] }>
  historyLoading: boolean
  historyError: Error | null
  onHistoryRetry: () => void
}

const timeFormat = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" })
const numberFormat = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function ChartSkeleton() {
  return <Skeleton className="h-[280px] w-full rounded-lg motion-reduce:animate-none" aria-hidden="true" />
}

function ChartError({ onRetry }: { onRetry: () => void }) {
  return <div className="flex h-[280px] flex-col items-center justify-center gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-center"><p className="text-sm text-destructive">History gagal dimuat.</p><Button type="button" variant="outline" className="min-h-11" onClick={onRetry}>Coba lagi</Button></div>
}

function ChartTooltip({ active, payload, label, unit }: { active?: boolean; payload?: Array<{ name?: string; value?: number | string; color?: string }>; label?: number | string; unit: string }) {
  if (!active || !payload?.length) return null

  return <div className="rounded-md border border-border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-md"><p className="mb-1 text-xs text-muted-foreground">{typeof label === "number" ? timeFormat.format(new Date(label)) : label}</p>{payload.map((entry, index) => <p key={`${entry.name ?? "value"}-${index}`} className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} aria-hidden="true" /><span className="text-muted-foreground">{entry.name}:</span><span className="font-medium tabular-nums">{numberFormat.format(Number(entry.value))} {unit}</span></p>)}</div>
}

export function PowerCharts({ devices, historyReadings, deviceHistories, historyLoading, historyError, onHistoryRetry }: PowerChartsProps) {
  const trendData = buildPowerTrendData(historyReadings)
  const historySeries: DeviceHistorySeries[] = deviceHistories.map(({ deviceId, readings }) => {
    const device = devices.find((item) => item.deviceId === deviceId)
    return { deviceId, readings, name: device?.config?.displayName || deviceId }
  })
  const consumptionData = buildConsumptionByDeviceData(historySeries)

  return <div className="grid gap-6 xl:grid-cols-2"><Card className="min-w-0 border-border/60"><CardHeader><CardTitle className="text-balance">Tren daya</CardTitle><CardDescription>Jumlah daya aktif semua perangkat hari ini.</CardDescription></CardHeader><CardContent>{historyLoading ? <ChartSkeleton /> : historyError ? <ChartError onRetry={onHistoryRetry} /> : trendData.length === 0 ? <div className="flex h-[280px] items-center justify-center rounded-lg border border-dashed text-center text-sm text-muted-foreground">Belum ada history daya hari ini.</div> : <figure role="img" aria-label="Grafik tren daya aktif hari ini"><div className="h-[280px] w-full min-w-0"><ResponsiveContainer width="100%" height="100%"><LineChart data={trendData} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}><CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="timestamp" tickFormatter={(value) => timeFormat.format(new Date(value))} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} tickLine={false} axisLine={false} minTickGap={24} /><YAxis tickFormatter={(value) => `${Number(value).toFixed(1)}`} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} tickLine={false} axisLine={false} width={42} /><Tooltip content={<ChartTooltip unit="kW" />} /><Line type="monotone" dataKey="powerKw" name="Daya" stroke="var(--chart-1)" strokeWidth={2} dot={false} isAnimationActive={false} /></LineChart></ResponsiveContainer></div><figcaption className="sr-only">Grafik menunjukkan perubahan total daya aktif dalam kilowatt berdasarkan snapshot history 60 menit.</figcaption></figure>}</CardContent></Card><Card className="min-w-0 border-border/60"><CardHeader><CardTitle className="text-balance">Konsumsi per perangkat</CardTitle><CardDescription>Selisih energi delivered dari snapshot pertama sampai terakhir hari ini.</CardDescription></CardHeader><CardContent>{historyLoading ? <ChartSkeleton /> : historyError ? <ChartError onRetry={onHistoryRetry} /> : consumptionData.length === 0 ? <div className="flex h-[280px] items-center justify-center rounded-lg border border-dashed text-center text-sm text-muted-foreground">Belum ada cukup history konsumsi hari ini.</div> : <figure role="img" aria-label="Grafik konsumsi energi per perangkat hari ini"><div className="h-[280px] w-full min-w-0"><ResponsiveContainer width="100%" height="100%"><BarChart data={consumptionData} layout="vertical" margin={{ top: 8, right: 12, left: 8, bottom: 4 }}><CartesianGrid stroke="var(--border)" strokeDasharray="3 3" horizontal={false} /><XAxis type="number" tickFormatter={(value) => `${Number(value).toFixed(1)}`} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} tickLine={false} axisLine={false} /><YAxis type="category" dataKey="name" width={90} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} tickLine={false} axisLine={false} tickFormatter={(value) => String(value).slice(0, 16)} /><Tooltip content={<ChartTooltip unit="kWh" />} /><Bar dataKey="energyKwh" name="Energi" fill="var(--chart-2)" radius={[0, 4, 4, 0]} isAnimationActive={false} /></BarChart></ResponsiveContainer></div><figcaption className="sr-only">Grafik membandingkan konsumsi energi delivered setiap perangkat dalam kilowatt-jam.</figcaption></figure>}</CardContent></Card></div>
}
