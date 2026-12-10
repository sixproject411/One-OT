"use client"

import { RefreshCw } from "lucide-react"

import type { PowerHistoryReading } from "@/features/power-monitoring/model/history-types"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

type HistoryTableProps = {
  readings: PowerHistoryReading[]
  loading: boolean
  error: Error | null
  onRefresh: () => void
}

const dateTimeFormat = new Intl.DateTimeFormat("id-ID", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Jakarta" })
const numberFormat = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function formatNumber(value: number | undefined): string {
  return typeof value === "number" ? numberFormat.format(value) : "-"
}

export function HistoryTable({ readings, loading, error, onRefresh }: HistoryTableProps) {
  const sortedReadings = [...readings].sort((a, b) => b.timestamp.toMillis() - a.timestamp.toMillis())
  return <div className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-base font-semibold">History hari ini</h3><p className="text-sm text-muted-foreground">Snapshot 60 menit dari data meter.</p></div><Button type="button" variant="outline" className="min-h-11" onClick={onRefresh} disabled={loading} aria-busy={loading}><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin motion-reduce:animate-none" : ""}`} />Refresh</Button></div>{loading ? <div className="rounded-md border p-6 text-sm text-muted-foreground" role="status">Memuat history…</div> : error ? <div className="rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive" role="alert">History gagal dimuat. Tekan Refresh untuk mencoba lagi.</div> : sortedReadings.length === 0 ? <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">Belum ada history untuk hari ini.</div> : <div className="overflow-x-auto rounded-md border"><Table><caption className="sr-only">Riwayat konsumsi listrik hari ini</caption><TableHeader><TableRow><TableHead>Waktu</TableHead><TableHead className="text-right">kW</TableHead><TableHead className="text-right">kWh</TableHead><TableHead className="text-right">LWBP (kWh)</TableHead><TableHead className="text-right">WBP (kWh)</TableHead><TableHead className="text-right">Tegangan</TableHead><TableHead className="text-right">Arus</TableHead><TableHead className="text-right">Power factor</TableHead><TableHead className="text-right">Frekuensi</TableHead></TableRow></TableHeader><TableBody>{sortedReadings.map((reading) => <TableRow key={reading.id}><TableCell className="whitespace-nowrap">{dateTimeFormat.format(reading.timestamp.toDate())}</TableCell><TableCell className="text-right tabular-nums">{formatNumber(reading.activePowerKw)}</TableCell><TableCell className="text-right tabular-nums">{formatNumber(reading.energyKwhDelivered)}</TableCell><TableCell className="text-right tabular-nums">{formatNumber(reading.energyLwbpKwh)}</TableCell><TableCell className="text-right tabular-nums">{formatNumber(reading.energyWbpKwh)}</TableCell><TableCell className="text-right tabular-nums">{formatNumber(reading.voltageAvg)}</TableCell><TableCell className="text-right tabular-nums">{formatNumber(reading.currentAvg)}</TableCell><TableCell className="text-right tabular-nums">{formatNumber(reading.powerFactor)}</TableCell><TableCell className="text-right tabular-nums">{formatNumber(reading.frequencyHz)}</TableCell></TableRow>)}</TableBody></Table></div>}</div>
}
