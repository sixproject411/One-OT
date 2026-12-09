"use client"

import { useState } from "react"
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

import { buildHistoryChartData, type HistoryChartMetric } from "@/features/power-monitoring/lib/chart-data"
import type { PowerHistoryReading } from "@/features/power-monitoring/model/history-types"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"

type HistoryChartProps = {
  readings: PowerHistoryReading[]
  loading: boolean
  error: Error | null
  onRefresh: () => void
}

const timeFormat = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" })
const numberFormat = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const metricCopy: Record<HistoryChartMetric, { label: string; unit: string; color: string }> = {
  activePowerKw: { label: "Daya aktif", unit: "kW", color: "var(--chart-1)" },
  energyKwhDelivered: { label: "Energi total", unit: "kWh", color: "var(--chart-2)" },
  energyLwbpKwh: { label: "Energi LWBP", unit: "kWh", color: "var(--chart-3)" },
  energyWbpKwh: { label: "Energi WBP", unit: "kWh", color: "var(--chart-4)" },
}

function ChartTooltip({ active, payload, label, unit }: { active?: boolean; payload?: Array<{ name?: string; value?: number | string; color?: string }>; label?: number; unit: string }) {
  if (!active || !payload?.length) return null
  return <div className="rounded-md border border-border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-md"><p className="mb-1 text-xs text-muted-foreground">{typeof label === "number" ? timeFormat.format(new Date(label)) : "-"}</p>{payload.map((entry, index) => <p key={`${entry.name ?? "value"}-${index}`} className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} aria-hidden="true" /><span className="text-muted-foreground">{entry.name}:</span><span className="font-medium tabular-nums">{numberFormat.format(Number(entry.value))} {unit}</span></p>)}</div>
}

export function HistoryChart({ readings, loading, error, onRefresh }: HistoryChartProps) {
  const [metric, setMetric] = useState<HistoryChartMetric>("activePowerKw")
  const copy = metricCopy[metric]
  const data = buildHistoryChartData(readings, metric)

  return <div className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-base font-semibold">Tren history</h3><p className="text-sm text-muted-foreground">Snapshot 60 menit hari ini.</p></div><div className="flex items-center gap-2"><label htmlFor="history-chart-metric" className="text-sm text-muted-foreground">Metric</label><Select value={metric} onValueChange={(value) => setMetric(value as HistoryChartMetric)}><SelectTrigger id="history-chart-metric" className="min-h-11 w-[190px]"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="activePowerKw">Daya aktif (kW)</SelectItem><SelectItem value="energyKwhDelivered">Energi total (kWh)</SelectItem><SelectItem value="energyLwbpKwh">Energi LWBP (kWh)</SelectItem><SelectItem value="energyWbpKwh">Energi WBP (kWh)</SelectItem></SelectContent></Select></div></div>{loading ? <Skeleton className="h-[280px] w-full rounded-lg motion-reduce:animate-none" aria-hidden="true" /> : error ? <div className="flex h-[280px] flex-col items-center justify-center gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-center"><p className="text-sm text-destructive">History gagal dimuat. Tekan Refresh untuk mencoba lagi.</p><Button type="button" variant="outline" className="min-h-11" onClick={onRefresh}>Refresh</Button></div> : data.length === 0 ? <div className="flex h-[280px] items-center justify-center rounded-lg border border-dashed text-center text-sm text-muted-foreground">Belum ada data {copy.label.toLowerCase()} hari ini.</div> : <figure role="img" aria-label={`Grafik ${copy.label.toLowerCase()} hari ini`}><div className="h-[280px] w-full min-w-0"><ResponsiveContainer width="100%" height="100%"><LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}><CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="timestamp" tickFormatter={(value) => timeFormat.format(new Date(value))} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} tickLine={false} axisLine={false} minTickGap={24} /><YAxis tickFormatter={(value) => `${Number(value).toFixed(1)}`} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} tickLine={false} axisLine={false} width={48} /><Tooltip content={<ChartTooltip unit={copy.unit} />} /><Line type="monotone" dataKey="value" name={copy.label} stroke={copy.color} strokeWidth={2} dot={false} isAnimationActive={false} /></LineChart></ResponsiveContainer></div><figcaption className="sr-only">Grafik {copy.label.toLowerCase()} berdasarkan snapshot history 60 menit.</figcaption></figure>}</div>
}
