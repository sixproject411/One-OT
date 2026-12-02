"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { format } from "date-fns"
import { Bar, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from "recharts"
import {
  ArrowLeft,
  ArrowUpDown,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  FileDown,
  FileText,
  Search,
  Timer,
} from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"

import { subscribeMachines } from "../data/machines-firestore"
import { fetchAllReports, fetchReportsInMonth } from "../data/machine-history-firestore"
import {
  buildDailySeries,
  buildMonthlySeries,
  currentMonthKey,
  displayMachineLabel,
  filterMachineReports,
  formatMonthLabel,
  machineHistoryStats,
  monthLastDate,
  normalizeMachineLabel,
  reportMachineLabel,
  reportMachineNumber,
  reportNumber,
} from "../lib/machine-history"
import {
  buildMachineHistoryPrintHtml,
  type MachineHistoryPrintRow,
} from "../lib/machine-history-print"
import { CATEGORY_LABELS, STATUS_LABELS, TECHNICAL_RECORD_TYPE_LABELS } from "../model/constants"
import type { LaporanTeknik, Machine } from "../model/types"

const ALL_MACHINES = "all"
const ALL_LINES = "all"
const NO_LINE = "Tanpa line"
type SortKey = "nomor" | "tanggal" | "mesin" | "downtime"
type PeriodMode = "month" | "all"

const dailyChartConfig = {
  downtime: { label: "Downtime (menit)", color: "var(--chart-1)" },
  laporan: { label: "Jumlah laporan", color: "var(--chart-2)" },
} satisfies ChartConfig

function sortValue(report: LaporanTeknik, key: SortKey): string | number {
  if (key === "downtime") return Number(report.downtimeMenit) || 0
  if (key === "tanggal") return report.tanggalKejadian?.toMillis?.() ?? 0
  if (key === "mesin") return normalizeMachineLabel(reportMachineLabel(report))
  return normalizeMachineLabel(reportNumber(report))
}

function sparePartsText(report: LaporanTeknik): string {
  if (!Array.isArray(report.recordData?.sparePartsUsed) || report.recordData.sparePartsUsed.length === 0) return "-"
  return report.recordData.sparePartsUsed.map((part) => `${part.name} (${part.quantity})`).join(", ")
}

export function MachineHistoryPage() {
  const [machines, setMachines] = useState<Machine[]>([])
  const [periodMode, setPeriodMode] = useState<PeriodMode>("month")
  const [month, setMonth] = useState(() => currentMonthKey())
  const [lineFilter, setLineFilter] = useState(ALL_LINES)
  const [machineFilter, setMachineFilter] = useState(ALL_MACHINES)
  const [machineNumberFilter, setMachineNumberFilter] = useState(ALL_MACHINES)
  const [date, setDate] = useState("")
  const [search, setSearch] = useState("")
  const [sort, setSort] = useState<{ key: SortKey; direction: "asc" | "desc" }>({ key: "tanggal", direction: "desc" })
  const [reports, setReports] = useState<LaporanTeknik[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => subscribeMachines(
    setMachines,
    (subscriptionError) => console.error(subscriptionError)
  ), [])

  useEffect(() => {
    let active = true

    async function loadReports() {
      setLoading(true)
      setError(null)
      try {
        const data = periodMode === "all" ? await fetchAllReports() : await fetchReportsInMonth(month)
        if (active) setReports(data)
      } catch (fetchError) {
        if (!active) return
        console.error(fetchError)
        setError(fetchError instanceof Error ? fetchError.message : "Gagal memuat riwayat mesin.")
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadReports()

    return () => {
      active = false
    }
  }, [month, periodMode])

  const periodReports = useMemo(() => filterMachineReports(reports, "", date), [reports, date])
  const lineScopedReports = useMemo(
    () => lineFilter === ALL_LINES
      ? periodReports
      : periodReports.filter((report) => (report.line?.trim() || NO_LINE) === lineFilter),
    [periodReports, lineFilter]
  )
  const machineNumberScopedReports = useMemo(
    () => machineNumberFilter === ALL_MACHINES
      ? lineScopedReports
      : lineScopedReports.filter((report) => reportMachineNumber(report) === machineNumberFilter),
    [lineScopedReports, machineNumberFilter]
  )
  const machineReports = useMemo(
    () => filterMachineReports(machineNumberScopedReports, machineFilter === ALL_MACHINES ? "" : machineFilter),
    [machineNumberScopedReports, machineFilter]
  )
  const stats = useMemo(() => machineHistoryStats(machineReports), [machineReports])
  const trendSeries = useMemo(
    () => periodMode === "month" ? buildDailySeries(machineReports, month) : buildMonthlySeries(machineReports),
    [machineReports, month, periodMode]
  )
  const peakPoint = useMemo(() => {
    let best: (typeof trendSeries)[number] | null = null
    for (const point of trendSeries) {
      if (point.downtime <= 0 && point.laporan <= 0) continue
      if (!best || point.downtime > best.downtime || (point.downtime === best.downtime && point.laporan > best.laporan)) {
        best = point
      }
    }
    return best
  }, [trendSeries])

  const lineOptions = useMemo(() => Array.from(new Set([
    ...machines.map((machine) => machine.line.trim()),
    ...periodReports.map((report) => report.line.trim()),
    ...(periodReports.some((report) => !report.line.trim()) ? [NO_LINE] : []),
  ].filter(Boolean))).sort((a, b) => a.localeCompare(b)), [machines, periodReports])

  const machineNumberOptions = useMemo(() => Array.from(new Set([
    ...machines
      .filter((machine) => lineFilter === ALL_LINES || (machine.line.trim() || NO_LINE) === lineFilter)
      .map((machine) => machine.code.trim()),
    ...lineScopedReports.map(reportMachineNumber),
  ].filter(Boolean))).sort((a, b) => a.localeCompare(b)), [machines, lineFilter, lineScopedReports])

  const machineOptions = useMemo(() => Array.from(new Set([
    ...machines
      .filter((machine) => (
        (lineFilter === ALL_LINES || (machine.line.trim() || NO_LINE) === lineFilter)
        && (machineNumberFilter === ALL_MACHINES || machine.code.trim() === machineNumberFilter)
      ))
      .map((machine) => machine.name.trim()),
    ...machineNumberScopedReports.map(reportMachineLabel),
  ].filter(Boolean))).sort((a, b) => a.localeCompare(b)), [machines, lineFilter, machineNumberFilter, machineNumberScopedReports])

  const topMachines = useMemo(() => {
    const counts = new Map<string, number>()
    for (const report of machineNumberScopedReports) {
      const label = reportMachineLabel(report)
      if (label) counts.set(label, (counts.get(label) ?? 0) + 1)
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8)
  }, [machineNumberScopedReports])

  const displayedReports = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    const matching = keyword
      ? machineReports.filter((report) => [
        reportNumber(report),
        report.deskripsi,
        report.line,
        reportMachineLabel(report),
        reportMachineNumber(report),
        report.recordData?.timKerja,
        report.kategori ? CATEGORY_LABELS[report.kategori] ?? report.kategori : "",
      ].some((value) => String(value ?? "").toLowerCase().includes(keyword)))
      : machineReports

    return [...matching].sort((a, b) => {
      const left = sortValue(a, sort.key)
      const right = sortValue(b, sort.key)
      const comparison = typeof left === "number" && typeof right === "number"
        ? left - right
        : String(left).localeCompare(String(right))
      return sort.direction === "asc" ? comparison : -comparison
    })
  }, [machineReports, search, sort])

  const selectedMachineLabel = machineFilter === ALL_MACHINES ? "Semua mesin" : displayMachineLabel(machineFilter)
  const periodLabel = periodMode === "all" ? "Semua waktu" : formatMonthLabel(month)
  const dateLabel = date ? format(new Date(`${date}T00:00:00`), "dd MMM yyyy") : ""
  const lastDate = monthLastDate(month)

  function toggleSort(key: SortKey) {
    setSort((current) => current.key === key
      ? { key, direction: current.direction === "asc" ? "desc" : "asc" }
      : { key, direction: key === "tanggal" ? "desc" : "asc" })
  }

  function resetFilters() {
    setLineFilter(ALL_LINES)
    setMachineFilter(ALL_MACHINES)
    setMachineNumberFilter(ALL_MACHINES)
    setDate("")
    setSearch("")
  }

  function handlePrint() {
    if (machineReports.length === 0) {
      toast.error("Tidak ada laporan untuk dicetak pada filter ini.")
      return
    }

    const printWindow = window.open("", "_blank")
    if (!printWindow) {
      toast.error("Jendela cetak diblokir browser. Izinkan popup untuk mencetak.")
      return
    }

    printWindow.document.open()
    printWindow.document.write("<p>Menyiapkan cetakan A5...</p>")
    printWindow.document.close()

    const rows: MachineHistoryPrintRow[] = displayedReports.map((report) => ({
      nomor: reportNumber(report),
      tanggal: report.tanggalKejadian ? format(report.tanggalKejadian.toDate(), "dd MMM yyyy") : "-",
      jenis: report.recordType ? TECHNICAL_RECORD_TYPE_LABELS[report.recordType] : "Laporan Kerusakan",
      line: report.line || "-",
      tim: report.recordData?.timKerja || "-",
      kategori: report.kategori ? CATEGORY_LABELS[report.kategori] ?? report.kategori : "-",
      deskripsi: report.deskripsi || "-",
      spareParts: Array.isArray(report.recordData?.sparePartsUsed)
        ? report.recordData.sparePartsUsed
            .map((part) => `${part.name} (${part.quantity})`)
            .join(", ")
        : "-",
      tindakan: report.tindakanSementara || "-",
      downtime: Number(report.downtimeMenit) || 0,
    }))

    const html = buildMachineHistoryPrintHtml({
      machineLabel: selectedMachineLabel,
      machineNumberLabel: machineNumberFilter === ALL_MACHINES ? undefined : machineNumberFilter,
      lineLabel: lineFilter === ALL_LINES ? undefined : lineFilter,
      periodLabel,
      dateLabel,
      generatedLabel: format(new Date(), "dd MMM yyyy HH:mm"),
      stats,
      rows,
    })

    printWindow.document.open()
    printWindow.document.write(html)
    printWindow.document.close()
  }

  const kpis = [
    { label: "Total laporan", value: stats.total, icon: ClipboardList, tone: "from-sky-50 to-white text-sky-700 border-sky-100" },
    { label: "Total downtime WO", value: `${stats.downtimeMenit} mnt`, icon: Timer, tone: "from-amber-50 to-white text-amber-700 border-amber-100" },
    { label: "Rata-rata/WO", value: `${stats.rataRataDowntime} mnt`, icon: CalendarDays, tone: "from-violet-50 to-white text-violet-700 border-violet-100" },
    { label: "LKM/PM selesai", value: `${stats.selesai}/${stats.workOrders}`, icon: CheckCircle2, tone: "from-emerald-50 to-white text-emerald-700 border-emerald-100" },
    { label: "% LKM/PM selesai", value: `${stats.persentaseSelesai}%`, icon: FileText, tone: "from-rose-50 to-white text-rose-700 border-rose-100" },
  ] as const

  return (
    <div className="min-h-screen space-y-6 px-4 pb-12 pt-6 sm:px-6 lg:px-10">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex items-start gap-3">
          <Button variant="ghost" size="icon" asChild className="mt-1 shrink-0">
            <Link href="/projects/input-laporan-teknik" aria-label="Kembali ke Laporan Teknik">
              <ArrowLeft className="h-5 w-5" />
            </Link>
          </Button>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-muted-foreground">Input Laporan Teknik</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Daftar Riwayat Mesin</h1>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              Satu halaman untuk menelusuri riwayat mesin, menilai efektivitasnya, dan membandingkan performa tiap line produksi.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 lg:justify-end">
          <div className="flex items-center rounded-lg bg-muted p-1">
            <Button
              type="button"
              size="sm"
              variant={periodMode === "month" ? "secondary" : "ghost"}
              onClick={() => setPeriodMode("month")}
            >
              Per bulan
            </Button>
            <Button
              type="button"
              size="sm"
              variant={periodMode === "all" ? "secondary" : "ghost"}
              onClick={() => setPeriodMode("all")}
            >
              Semua waktu
            </Button>
          </div>
          <Button type="button" variant="outline" className="gap-2" onClick={resetFilters}>
            Reset filter
          </Button>
          <Button type="button" onClick={handlePrint} disabled={loading || machineReports.length === 0} className="gap-2 shadow-sm">
            <FileDown className="h-4 w-4" />
            Cetak A5 Landscape
          </Button>
        </div>
      </div>

      <Card className="sticky top-14 z-20 border-border/70 bg-background/95 shadow-sm backdrop-blur sm:top-16">
        <CardContent className="space-y-3 p-4">
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-6">
            <div className="space-y-1.5">
              <Label htmlFor="history-line">Line</Label>
              <Select value={lineFilter} onValueChange={(value) => {
                setLineFilter(value)
                setMachineFilter(ALL_MACHINES)
                setMachineNumberFilter(ALL_MACHINES)
              }}>
                <SelectTrigger id="history-line">
                  <SelectValue placeholder="Pilih line" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_LINES}>Semua line</SelectItem>
                  {lineOptions.map((line) => (
                    <SelectItem key={line} value={line}>{line}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="history-machine">Mesin</Label>
              <Select value={machineFilter} onValueChange={(value) => {
                setMachineFilter(value)
                setMachineNumberFilter(ALL_MACHINES)
              }}>
                <SelectTrigger id="history-machine">
                  <SelectValue placeholder="Pilih mesin" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_MACHINES}>Semua mesin</SelectItem>
                  {machineOptions.map((machine) => (
                    <SelectItem key={machine} value={machine}>{displayMachineLabel(machine)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="history-machine-number">Nomor mesin</Label>
              <Select value={machineNumberFilter} onValueChange={setMachineNumberFilter}>
                <SelectTrigger id="history-machine-number">
                  <SelectValue placeholder="Pilih nomor" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_MACHINES}>Semua nomor</SelectItem>
                  {machineNumberOptions.map((number) => (
                    <SelectItem key={number} value={number}>{number}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="history-month">Periode bulan</Label>
              <Input
                id="history-month"
                type="month"
                disabled={periodMode === "all"}
                value={month}
                onChange={(event) => {
                  if (!event.target.value) return
                  setMonth(event.target.value)
                  setDate("")
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="history-date">Tanggal (opsional)</Label>
              <Input
                id="history-date"
                type="date"
                min={`${month}-01`}
                max={lastDate}
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="history-search">Cari di riwayat</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="history-search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Nomor, mesin, atau uraian..."
                  className="pl-9"
                />
              </div>
            </div>
          </div>
          {topMachines.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-t pt-3">
              <span className="mr-1 text-xs text-muted-foreground">Mesin teratas:</span>
              <Button
                type="button"
                size="sm"
                variant={machineFilter === ALL_MACHINES ? "secondary" : "outline"}
                onClick={() => setMachineFilter(ALL_MACHINES)}
              >
                Semua
              </Button>
              {topMachines.map(([label, count]) => (
                <Button
                  key={label}
                  type="button"
                  size="sm"
                  variant={machineFilter === label ? "secondary" : "outline"}
                  onClick={() => setMachineFilter(label)}
                  className="gap-1.5"
                >
                  {displayMachineLabel(label)}
                  <span className="text-xs text-muted-foreground">{count}</span>
                </Button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">{error}</div>
      )}

      {loading ? (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="h-28 animate-pulse rounded-xl border bg-muted/40" />
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="h-80 animate-pulse rounded-xl border bg-muted/40 lg:col-span-7" />
            <div className="h-80 animate-pulse rounded-xl border bg-muted/40 lg:col-span-5" />
          </div>
          <div className="h-96 animate-pulse rounded-xl border bg-muted/40" />
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {kpis.map((item) => {
              const Icon = item.icon
              return (
                <div
                  key={item.label}
                  className={cn(
                    "group relative overflow-hidden rounded-xl border bg-gradient-to-br p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md",
                    item.tone
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-medium uppercase tracking-wide opacity-80">{item.label}</p>
                    <Icon className="h-4 w-4 opacity-70 transition-transform group-hover:scale-110" />
                  </div>
                  <p className="mt-3 text-2xl font-semibold tabular-nums">{item.value}</p>
                </div>
              )
            })}
          </div>

          <Card>
            <CardHeader className="pb-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-base">Tren downtime {selectedMachineLabel}</CardTitle>
                  <CardDescription>
                    {periodMode === "month"
                      ? `Batang = downtime (menit, sumbu kiri) · Garis = jumlah laporan (sumbu kanan) per hari pada ${periodLabel}`
                      : "Batang = downtime (menit, sumbu kiri) · Garis = jumlah laporan (sumbu kanan) per bulan"}
                    {dateLabel ? ` · ${dateLabel}` : ""}.
                  </CardDescription>
                </div>
                {peakPoint && (
                  <Badge variant="secondary" className="text-xs font-medium">
                    Puncak: {periodMode === "month" ? `Tgl ${peakPoint.label}` : peakPoint.label} ({peakPoint.downtime} mnt · {peakPoint.laporan} laporan)
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {machineReports.length === 0 ? (
                <div className="flex h-[260px] items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
                  Belum ada data downtime pada filter dan periode ini.
                </div>
              ) : (
                <ChartContainer config={dailyChartConfig} className="h-[320px] w-full">
                  <ComposedChart data={trendSeries} margin={{ top: 12, right: 12, left: 4, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tickLine={false}
                      axisLine={false}
                      minTickGap={16}
                      tickMargin={8}
                    />
                    <YAxis
                      yAxisId="downtime"
                      tickLine={false}
                      axisLine={false}
                      allowDecimals={false}
                      width={56}
                      tickFormatter={(value) => `${value} mnt`}
                    />
                    <YAxis
                      yAxisId="laporan"
                      orientation="right"
                      tickLine={false}
                      axisLine={false}
                      allowDecimals={false}
                      width={40}
                    />
                    <ChartTooltip
                      content={
                        <ChartTooltipContent
                          labelFormatter={(label) =>
                            periodMode === "month" ? `Tanggal ${label} ${periodLabel}` : `Bulan ${label}`
                          }
                          formatter={(value, name) => (
                            <div className="flex w-full items-center justify-between gap-4">
                              <span className="text-muted-foreground">
                                {name === "downtime" ? "Downtime" : "Jumlah laporan"}
                              </span>
                              <span className="font-mono font-semibold tabular-nums text-foreground">
                                {value} {name === "downtime" ? "menit" : "laporan"}
                              </span>
                            </div>
                          )}
                        />
                      }
                    />
                    <ChartLegend content={<ChartLegendContent />} />
                    <Bar
                      yAxisId="downtime"
                      dataKey="downtime"
                      fill="var(--color-downtime)"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={24}
                      isAnimationActive={false}
                    />
                    <Line
                      yAxisId="laporan"
                      type="monotone"
                      dataKey="laporan"
                      stroke="var(--color-laporan)"
                      strokeWidth={2.5}
                      dot={{ r: 3, fill: "var(--color-laporan)", strokeWidth: 0 }}
                      activeDot={{ r: 5 }}
                      isAnimationActive={false}
                    />
                  </ComposedChart>
                </ChartContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">Riwayat {selectedMachineLabel}</CardTitle>
                  <CardDescription>{periodLabel}{dateLabel ? ` · ${dateLabel}` : ""} — klik judul kolom untuk mengurutkan.</CardDescription>
                </div>
                <Badge variant="secondary">{displayedReports.length} dari {machineReports.length} laporan</Badge>
              </div>
            </CardHeader>
            <CardContent className="px-0">
              <div className="max-h-[560px] overflow-auto">
                <Table>
                  <TableHeader className="sticky top-0 bg-muted/60">
                    <TableRow>
                      {([
                        ["nomor", "Nomor"],
                        ["tanggal", "Tanggal"],
                        ["mesin", "Mesin"],
                        ["downtime", "Downtime"],
                      ] as Array<[SortKey, string]>).map(([key, label]) => (
                        <TableHead key={key}>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => toggleSort(key)}
                            className="-ml-2 h-8 gap-1 px-2 text-xs font-semibold uppercase tracking-wide"
                          >
                            {label}
                            <ArrowUpDown className={cn("h-3.5 w-3.5", sort.key === key && "text-primary")} />
                          </Button>
                        </TableHead>
                      ))}
                      <TableHead>No. Mesin</TableHead>
                      <TableHead>Jenis</TableHead>
                      <TableHead>Line / Tim</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Uraian kendala</TableHead>
                      <TableHead>Tindakan / Perbaikan</TableHead>
                      <TableHead>Spare parts</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {displayedReports.map((report) => (
                      <TableRow key={report.id} className="transition-colors hover:bg-muted/50">
                        <TableCell className="whitespace-nowrap font-medium">{reportNumber(report)}</TableCell>
                        <TableCell className="whitespace-nowrap text-muted-foreground">
                          {report.tanggalKejadian ? format(report.tanggalKejadian.toDate(), "dd MMM yyyy") : "-"}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">{displayMachineLabel(reportMachineLabel(report)) || "-"}</TableCell>
                        <TableCell className="whitespace-nowrap tabular-nums">{reportMachineNumber(report) || "-"}</TableCell>
                        <TableCell className="whitespace-nowrap tabular-nums">{report.downtimeMenit} mnt</TableCell>
                        <TableCell className="whitespace-nowrap">
                          {report.recordType ? TECHNICAL_RECORD_TYPE_LABELS[report.recordType] : "Laporan Kerusakan"}
                        </TableCell>
                        <TableCell>
                          <p className="font-medium">{report.line || "-"}</p>
                          <p className="text-xs text-muted-foreground">{report.recordData?.timKerja || "-"}</p>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="whitespace-nowrap">{STATUS_LABELS[report.status]}</Badge>
                        </TableCell>
                        <TableCell className="max-w-xs truncate" title={report.deskripsi}>
                          {report.deskripsi || "-"}
                        </TableCell>
                        <TableCell className="max-w-xs truncate" title={report.tindakanSementara}>
                          {report.tindakanSementara || "-"}
                        </TableCell>
                        <TableCell className="max-w-xs truncate" title={sparePartsText(report)}>
                          {sparePartsText(report)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button variant="ghost" size="icon" asChild>
                            <Link
                              href={`/projects/input-laporan-teknik/catat/${report.recordType ?? "lkm"}?edit=${report.id}`}
                              aria-label={`Buka ${reportNumber(report)}`}
                            >
                              <ExternalLink className="h-4 w-4" />
                            </Link>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                    {displayedReports.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={12} className="py-12 text-center text-sm text-muted-foreground">
                          Tidak ada laporan yang cocok dengan filter ini.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          <p className="text-center text-xs text-muted-foreground">
            {loading ? "Memuat data..." : `Menampilkan ${periodLabel} · ${reports.length} laporan pada bulan ini · data diambil langsung dari Firestore tanpa batas 50.`}
          </p>
        </>
      )}
    </div>
  )
}
