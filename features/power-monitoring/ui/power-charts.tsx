"use client"

import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

import type { PowerDevice } from "@/features/power-monitoring/model/types"
import type { PowerHistoryReading } from "@/features/power-monitoring/model/history-types"
import { buildDevicePowerChartData, buildPowerTrendData } from "@/features/power-monitoring/lib/chart-data"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"

type PowerChartsProps = {
  devices: PowerDevice[]
  historyReadings: PowerHistoryReading[]
  historyLoading: boolean
  historyError: Error | null
  onHistoryRetry: () => void
}

const timeFormat = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit" })
const numberFormat = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function ChartSkeleton() {
  return <Skeleton className="h-[280px] w-full rounded-lg motion-reduce:animate-none" aria-hidden="true" />
}

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ name?: string; value?: number | string; color?: string }>; label?: number }) {
  if (!active || !payload?.length) return null

  return <div className="rounded-md border border-border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-md"><p className="mb-1 text-xs text-muted-foreground">{typeof label === "number" ? timeFormat.format(new Date(label)) : label}</p>{payload.map((entry) => <p key={entry.name} className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} aria-hidden="true" /><span className="text-muted-foreground">{entry.name}:</span><span className="font-medium tabular-nums">{numberFormat.format(Number(entry.value))} kW</span></p>)}</div>
}

export function PowerCharts({ devices, historyReadings, historyLoading, historyError, onHistoryRetry }: PowerChartsProps) {
  const trendData = buildPowerTrendData(historyReadings)
  const deviceData = buildDevicePowerChartData(devices)

  return <div className="grid gap-6 xl:grid-cols-2"><Card className="min-w-0 border-border/60"><CardHeader><CardTitle className="text-balance">Tren daya</CardTitle><CardDescription>Jumlah daya aktif semua perangkat hari ini.</CardDescription></CardHeader><CardContent>{historyLoading ? <ChartSkeleton /> : historyError ? <div className="flex h-[280px] flex-col items-center justify-center gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-center"><p className="text-sm text-destructive">History gagal dimuat.</p><Button type="button" variant="outline" className="min-h-11" onClick={onHistoryRetry}>Coba lagi</Button></div> : trendData.length === 0 ? <div className="flex h-[280px] items-center justify-center rounded-lg border border-dashed text-center text-sm text-muted-foreground">Belum ada history daya hari ini.</div> : <figure role="img" aria-label="Grafik tren daya aktif hari ini"><div className="h-[280px] w-full min-w-0"><ResponsiveContainer width="100%" height="100%"><LineChart data={trendData} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}><CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="timestamp" tickFormatter={(value) => timeFormat.format(new Date(value))} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} tickLine={false} axisLine={false} minTickGap={24} /><YAxis tickFormatter={(value) => `${Number(value).toFixed(1)}`} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} tickLine={false} axisLine={false} width={42} /><Tooltip content={<ChartTooltip />} /><Line type="monotone" dataKey="powerKw" name="Daya" stroke="var(--chart-1)" strokeWidth={2} dot={false} isAnimationActive={false} /></LineChart></ResponsiveContainer></div><figcaption className="sr-only">Grafik menunjukkan perubahan total daya aktif dalam kilowatt berdasarkan snapshot history 15 menit.</figcaption></figure>}</CardContent></Card><Card className="min-w-0 border-border/60"><CardHeader><CardTitle className="text-balance">Daya per perangkat</CardTitle><CardDescription>Perangkat online dengan daya aktif saat ini.</CardDescription></CardHeader><CardContent>{deviceData.length === 0 ? <div className="flex h-[280px] items-center justify-center rounded-lg border border-dashed text-center text-sm text-muted-foreground">Belum ada perangkat online dengan data daya.</div> : <figure role="img" aria-label="Grafik daya aktif per perangkat"><div className="h-[280px] w-full min-w-0"><ResponsiveContainer width="100%" height="100%"><BarChart data={deviceData} layout="vertical" margin={{ top: 8, right: 8, left: 8, bottom: 4 }}><CartesianGrid stroke="var(--border)" strokeDasharray="3 3" horizontal={false} /><XAxis type="number" tickFormatter={(value) => `${Number(value).toFixed(1)}`} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} tickLine={false} axisLine={false} /><YAxis type="category" dataKey="name" width={88} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} tickLine={false} axisLine={false} /><Tooltip content={<ChartTooltip />} /><Bar dataKey="powerKw" name="Daya" fill="var(--chart-2)" radius={[0, 4, 4, 0]} isAnimationActive={false} /></BarChart></ResponsiveContainer></div><figcaption className="sr-only">Grafik membandingkan daya aktif saat ini untuk setiap perangkat online.</figcaption></figure>}</CardContent></Card></div>
}
