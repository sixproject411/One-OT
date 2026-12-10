"use client"

import { RefreshCw } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { PowerDailyHistoryReading } from "@/features/power-monitoring/model/history-types"

type DailyHistoryTabProps = {
  readings: PowerDailyHistoryReading[]
  loading: boolean
  error: Error | null
  onRefresh: () => void
}

const dateTimeFormat = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" })
const numberFormat = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function formatNumber(value: number | undefined): string {
  return typeof value === "number" ? numberFormat.format(value) : "-"
}

export function DailyHistoryTab({ readings, loading, error, onRefresh }: DailyHistoryTabProps) {
  const sortedReadings = [...readings].sort((a, b) => b.timestamp.toMillis() - a.timestamp.toMillis())
  return <div className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-base font-semibold">Daily history</h3><p className="text-sm text-muted-foreground">Snapshot harian otomatis setiap pukul 06.00 WIB dengan nilai raw meter.</p></div><Button type="button" variant="outline" className="min-h-11" onClick={onRefresh} disabled={loading} aria-busy={loading}><RefreshCw className={loading ? "h-4 w-4 animate-spin motion-reduce:animate-none" : "h-4 w-4"} />Refresh</Button></div>{loading ? <div className="rounded-md border p-6 text-sm text-muted-foreground" role="status">Memuat daily history…</div> : error ? <div className="rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive" role="alert">Daily history gagal dimuat. Tekan Refresh untuk mencoba lagi.</div> : sortedReadings.length === 0 ? <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">Belum ada daily history untuk bulan ini.</div> : <div className="overflow-x-auto rounded-md border"><Table><caption className="sr-only">Daily history raw meter</caption><TableHeader><TableRow><TableHead>Factory date</TableHead><TableHead>Timestamp</TableHead><TableHead className="text-right">kW</TableHead><TableHead className="text-right">kWh</TableHead><TableHead className="text-right">LWBP (kWh)</TableHead><TableHead className="text-right">WBP (kWh)</TableHead><TableHead className="text-right">Voltage avg</TableHead><TableHead className="text-right">Current avg</TableHead><TableHead className="text-right">Power factor</TableHead><TableHead className="text-right">Frequency</TableHead><TableHead className="text-right">Voltage THD</TableHead><TableHead className="text-right">Current THD</TableHead><TableHead className="text-right">Voltage unbalance</TableHead><TableHead className="text-right">Current unbalance</TableHead></TableRow></TableHeader><TableBody>{sortedReadings.map((reading) => <TableRow key={reading.id}><TableCell className="whitespace-nowrap">{reading.factoryDate}</TableCell><TableCell className="whitespace-nowrap">{dateTimeFormat.format(reading.timestamp.toDate())}</TableCell><TableCell className="text-right tabular-nums">{formatNumber(reading.activePowerKw)}</TableCell><TableCell className="text-right tabular-nums">{formatNumber(reading.energyKwhDelivered)}</TableCell><TableCell className="text-right tabular-nums">{formatNumber(reading.energyLwbpKwh)}</TableCell><TableCell className="text-right tabular-nums">{formatNumber(reading.energyWbpKwh)}</TableCell><TableCell className="text-right tabular-nums">{formatNumber(reading.voltageAvg)}</TableCell><TableCell className="text-right tabular-nums">{formatNumber(reading.currentAvg)}</TableCell><TableCell className="text-right tabular-nums">{formatNumber(reading.powerFactor)}</TableCell><TableCell className="text-right tabular-nums">{formatNumber(reading.frequencyHz)}</TableCell><TableCell className="text-right tabular-nums">{formatNumber(reading.voltageThd)}</TableCell><TableCell className="text-right tabular-nums">{formatNumber(reading.currentThd)}</TableCell><TableCell className="text-right tabular-nums">{formatNumber(reading.voltageUnbalance)}</TableCell><TableCell className="text-right tabular-nums">{formatNumber(reading.currentUnbalance)}</TableCell></TableRow>)}</TableBody></Table></div>}</div>
}
