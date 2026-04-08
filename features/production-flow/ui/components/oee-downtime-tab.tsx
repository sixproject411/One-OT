"use client"

import { useMemo, useState } from "react"
import * as XLSX from "xlsx-js-style"
import { AlertCircle, FileSpreadsheet, Loader2 } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import {
  buildExportBaseFilename,
  buildSanitizedCsv,
  downloadTextFile,
  sanitizeSheetNameForExcel,
} from "@/features/production-flow/ui/lib/dashboard-utils"
import {
  buildOeeDowntimeExportAoA,
  buildOeeDowntimeRows,
  filterOeeDowntimeRows,
  summarizeOeeDowntimeRows,
  type OeeDowntimeRow,
  type OeeDowntimeSortKey,
} from "@/features/production-flow/ui/lib/oee-downtime-view"
import type { OeeComparisonTableRow } from "@/features/production-flow/ui/lib/oee-comparison"

interface OeeDowntimeTabProps {
  rows: OeeComparisonTableRow[]
  reportMonthKey: string
}

const numberFormatter = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 3,
})

function formatNumber(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "-"
  return numberFormatter.format(value)
}

function formatGap(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "-"
  return `${value >= 0 ? "+" : ""}${numberFormatter.format(value)}`
}

function formatDate(dateKey: string): string {
  const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return dateKey
  return `${match[3]}/${match[2]}/${match[1]}`
}

function getChecksumBadge(status: OeeDowntimeRow["plannedBreakdownStatus"]): { label: string; variant: "secondary" | "destructive" | "outline" } {
  switch (status) {
    case "ok":
      return { label: "OK", variant: "secondary" }
    case "issue":
      return { label: "Issue", variant: "destructive" }
    default:
      return { label: "Kosong", variant: "outline" }
  }
}

function SummaryCard({ label, value, hint, tone = "default" }: { label: string; value: string; hint?: string; tone?: "default" | "warn" }) {
  return (
    <div className="rounded-md border p-3">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className={tone === "warn" ? "text-sm font-semibold text-destructive" : "text-sm font-semibold"}>{value}</p>
      {hint ? <p className="mt-1 text-[10px] text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

function RowCard({ row }: { row: OeeDowntimeRow }) {
  const plannedBadge = getChecksumBadge(row.plannedBreakdownStatus)
  const unplannedBadge = getChecksumBadge(row.unplannedBreakdownStatus)

  return (
    <Card>
      <CardHeader className="space-y-2 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-sm">{row.lineLabel} • {row.shiftLabel}</CardTitle>
          <Badge variant="outline" className="text-[10px]">Regu {row.reguKey}</Badge>
        </div>
        <p className="text-xs text-muted-foreground">{formatDate(row.dateKey)}</p>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {row.entryItemDescription !== "-" ? row.entryItemDescription : row.reportItemDescription}
        </p>
      </CardHeader>
      <CardContent className="space-y-4 pt-0">
        <div className="rounded-md border p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-xs font-medium">Planned DT</p>
            <Badge variant={plannedBadge.variant} className="text-[10px]">{plannedBadge.label}</Badge>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div><span className="text-muted-foreground">Entry:</span> {formatNumber(row.entryPlannedDt)}</div>
            <div><span className="text-muted-foreground">Report:</span> {formatNumber(row.reportPlannedDt)}</div>
            <div><span className="text-muted-foreground">SET UP:</span> {formatNumber(row.entrySetUp)}</div>
            <div><span className="text-muted-foreground">CHANGE OVER:</span> {formatNumber(row.entryChangeOver)}</div>
            <div><span className="text-muted-foreground">SHUT DOWN:</span> {formatNumber(row.entryShutDown)}</div>
            <div><span className="text-muted-foreground">Breakdown:</span> {formatNumber(row.plannedBreakdownTotal)}</div>
          </div>
        </div>

        <div className="rounded-md border p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-xs font-medium">Unplanned DT</p>
            <Badge variant={unplannedBadge.variant} className="text-[10px]">{unplannedBadge.label}</Badge>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div><span className="text-muted-foreground">Entry:</span> {formatNumber(row.entryUnplannedDt)}</div>
            <div><span className="text-muted-foreground">Report:</span> {formatNumber(row.reportUnplannedDt)}</div>
            <div><span className="text-muted-foreground">Machine:</span> {formatNumber(row.entryMachineDowntime)}</div>
            <div><span className="text-muted-foreground">Production:</span> {formatNumber(row.entryProductionDowntime)}</div>
            <div><span className="text-muted-foreground">Material:</span> {formatNumber(row.entryMaterialDowntime)}</div>
            <div><span className="text-muted-foreground">Other:</span> {formatNumber(row.entryOtherDowntime)}</div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

export function OeeDowntimeTab({ rows, reportMonthKey }: OeeDowntimeTabProps) {
  const [lineFilter, setLineFilter] = useState("all")
  const [shiftFilter, setShiftFilter] = useState("all")
  const [reguFilter, setReguFilter] = useState("all")
  const [hideZeroRows, setHideZeroRows] = useState(true)
  const [onlyChecksumIssue, setOnlyChecksumIssue] = useState(false)
  const [sortBy, setSortBy] = useState<OeeDowntimeSortKey>("date-desc")
  const [isExportingCsv, setIsExportingCsv] = useState(false)
  const [isExportingExcel, setIsExportingExcel] = useState(false)

  const downtimeRows = useMemo(() => buildOeeDowntimeRows(rows), [rows])
  const summary = useMemo(() => summarizeOeeDowntimeRows(downtimeRows), [downtimeRows])

  const lineOptions = useMemo(() => Array.from(new Set(downtimeRows.map((row) => row.lineLabel))).sort(), [downtimeRows])
  const shiftOptions = useMemo(() => Array.from(new Set(downtimeRows.map((row) => row.shiftLabel))).sort(), [downtimeRows])
  const reguOptions = useMemo(
    () => Array.from(new Set(downtimeRows.map((row) => `Regu ${row.reguKey}`))).sort(),
    [downtimeRows],
  )

  const filteredRows = useMemo(
    () =>
      filterOeeDowntimeRows(downtimeRows, {
        line: lineFilter,
        shift: shiftFilter,
        regu: reguFilter,
        hideZero: hideZeroRows,
        onlyChecksumIssue,
        sortBy,
      }),
    [downtimeRows, lineFilter, shiftFilter, reguFilter, hideZeroRows, onlyChecksumIssue, sortBy],
  )

  const exportAoa = useMemo(() => buildOeeDowntimeExportAoA(filteredRows), [filteredRows])

  const handleExportCsv = () => {
    if (filteredRows.length === 0) {
      toast.error("Tidak ada data untuk diexport")
      return
    }

    setIsExportingCsv(true)
    try {
      const fileName = buildExportBaseFilename(`oee-downtime-${reportMonthKey}.xlsx`, "downtime")
      downloadTextFile(`${fileName}.csv`, `\uFEFF${buildSanitizedCsv(exportAoa)}`, "text/csv;charset=utf-8")
      toast.success("Export CSV berhasil")
    } catch (error) {
      toast.error("Gagal export CSV", { description: String(error) })
    } finally {
      setIsExportingCsv(false)
    }
  }

  const handleExportExcel = () => {
    if (filteredRows.length === 0) {
      toast.error("Tidak ada data untuk diexport")
      return
    }

    setIsExportingExcel(true)
    try {
      const workbook = XLSX.utils.book_new()
      const sheet = XLSX.utils.aoa_to_sheet(exportAoa)
      XLSX.utils.book_append_sheet(workbook, sheet, sanitizeSheetNameForExcel("OEE Downtime"))
      XLSX.writeFile(workbook, `oee-downtime-${reportMonthKey}.xlsx`)
      toast.success("Export Excel berhasil")
    } catch (error) {
      toast.error("Gagal export Excel", { description: String(error) })
    } finally {
      setIsExportingExcel(false)
    }
  }

  if (rows.length === 0) {
    return (
      <div className="rounded-md border border-dashed px-4 py-8 text-center text-xs text-muted-foreground">
        Data OEE belum tersedia untuk menampilkan downtime.
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-6">
        <SummaryCard label="Total Group" value={String(summary.totalRows)} hint={`${summary.activeRows} baris punya downtime`} />
        <SummaryCard label="Planned DT Entry" value={formatNumber(summary.plannedEntryTotal)} hint={`Report ${formatNumber(summary.plannedReportTotal)}`} />
        <SummaryCard label="Unplanned DT Entry" value={formatNumber(summary.unplannedEntryTotal)} hint={`Report ${formatNumber(summary.unplannedReportTotal)}`} />
        <SummaryCard label="Checksum Issue" value={String(summary.checksumIssueCount)} hint="Mismatch antara total dan breakdown" tone="warn" />
        <SummaryCard label="Top Planned" value={summary.topPlannedCategory.label} hint={formatNumber(summary.topPlannedCategory.value)} />
        <SummaryCard label="Top Unplanned" value={summary.topUnplannedCategory.label} hint={formatNumber(summary.topUnplannedCategory.value)} />
      </div>

      <div className="flex flex-col gap-3 rounded-md border p-3 md:flex-row md:flex-wrap md:items-end">
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="space-y-1.5">
            <Label className="text-xs">Line</Label>
            <Select value={lineFilter} onValueChange={setLineFilter}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Line</SelectItem>
                {lineOptions.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Shift</Label>
            <Select value={shiftFilter} onValueChange={setShiftFilter}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Shift</SelectItem>
                {shiftOptions.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Regu</Label>
            <Select value={reguFilter} onValueChange={setReguFilter}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Regu</SelectItem>
                {reguOptions.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Urutkan</Label>
            <Select value={sortBy} onValueChange={(value) => setSortBy(value as OeeDowntimeSortKey)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="date-desc">Tanggal terbaru</SelectItem>
                <SelectItem value="date-asc">Tanggal terlama</SelectItem>
                <SelectItem value="planned-desc">Planned DT terbesar</SelectItem>
                <SelectItem value="unplanned-desc">Unplanned DT terbesar</SelectItem>
                <SelectItem value="total-desc">Total downtime terbesar</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="flex items-center gap-2">
            <Switch id="oee-downtime-hide-zero" checked={hideZeroRows} onCheckedChange={setHideZeroRows} />
            <Label htmlFor="oee-downtime-hide-zero" className="cursor-pointer text-xs">Sembunyikan nol</Label>
          </div>
          <div className="flex items-center gap-2">
            <Switch id="oee-downtime-checksum-only" checked={onlyChecksumIssue} onCheckedChange={setOnlyChecksumIssue} />
            <Label htmlFor="oee-downtime-checksum-only" className="cursor-pointer text-xs">Hanya checksum issue</Label>
          </div>
          <Badge variant="outline" className="text-[10px] whitespace-nowrap">{filteredRows.length} / {downtimeRows.length}</Badge>
          <Button variant="outline" size="sm" onClick={handleExportCsv} disabled={isExportingCsv || filteredRows.length === 0} className="h-8 gap-1.5 text-xs">
            {isExportingCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
            Export CSV
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportExcel} disabled={isExportingExcel || filteredRows.length === 0} className="h-8 gap-1.5 text-xs">
            {isExportingExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
            Export Excel
          </Button>
        </div>
      </div>

      <div className="hidden md:block rounded-md border overflow-hidden">
        <div className="overflow-auto">
          <table className="min-w-[1700px] w-full text-xs">
            <thead className="bg-muted/50">
              <tr className="border-b">
                <th className="px-2 py-2 text-left font-semibold text-muted-foreground">Tanggal</th>
                <th className="px-2 py-2 text-left font-semibold text-muted-foreground">Line</th>
                <th className="px-2 py-2 text-left font-semibold text-muted-foreground">Shift</th>
                <th className="px-2 py-2 text-left font-semibold text-muted-foreground">Regu</th>
                <th className="px-2 py-2 text-right font-semibold text-muted-foreground">Planned E/R/Δ</th>
                <th className="px-2 py-2 text-right font-semibold text-muted-foreground">SET UP</th>
                <th className="px-2 py-2 text-right font-semibold text-muted-foreground">C/OVER</th>
                <th className="px-2 py-2 text-right font-semibold text-muted-foreground">S/DOWN</th>
                <th className="px-2 py-2 text-center font-semibold text-muted-foreground">Chk Planned</th>
                <th className="px-2 py-2 text-right font-semibold text-muted-foreground">Unplanned E/R/Δ</th>
                <th className="px-2 py-2 text-right font-semibold text-muted-foreground">Machine</th>
                <th className="px-2 py-2 text-right font-semibold text-muted-foreground">Prod.</th>
                <th className="px-2 py-2 text-right font-semibold text-muted-foreground">Material</th>
                <th className="px-2 py-2 text-right font-semibold text-muted-foreground">Other</th>
                <th className="px-2 py-2 text-center font-semibold text-muted-foreground">Chk Unplanned</th>
                <th className="px-2 py-2 text-right font-semibold text-muted-foreground">Other Time Loss</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={16} className="px-4 py-10 text-center text-sm text-muted-foreground">Tidak ada data downtime yang sesuai filter.</td>
                </tr>
              ) : (
                filteredRows.map((row, index) => {
                  const plannedBadge = getChecksumBadge(row.plannedBreakdownStatus)
                  const unplannedBadge = getChecksumBadge(row.unplannedBreakdownStatus)

                  return (
                    <tr key={row.key} className={index % 2 === 0 ? "border-b bg-background" : "border-b bg-muted/20"}>
                      <td className="px-2 py-2 font-mono">{formatDate(row.dateKey)}</td>
                      <td className="px-2 py-2 font-mono">{row.lineLabel}</td>
                      <td className="px-2 py-2">{row.shiftLabel}</td>
                      <td className="px-2 py-2">Regu {row.reguKey}</td>
                      <td className="px-2 py-2 text-right font-mono leading-relaxed">
                        <div>{formatNumber(row.entryPlannedDt)} / {formatNumber(row.reportPlannedDt)}</div>
                        <div className="text-muted-foreground">{formatGap(row.gapPlannedDt)}</div>
                      </td>
                      <td className="px-2 py-2 text-right font-mono">{formatNumber(row.entrySetUp)}</td>
                      <td className="px-2 py-2 text-right font-mono">{formatNumber(row.entryChangeOver)}</td>
                      <td className="px-2 py-2 text-right font-mono">{formatNumber(row.entryShutDown)}</td>
                      <td className="px-2 py-2 text-center"><Badge variant={plannedBadge.variant} className="text-[10px]">{plannedBadge.label}</Badge></td>
                      <td className="px-2 py-2 text-right font-mono leading-relaxed">
                        <div>{formatNumber(row.entryUnplannedDt)} / {formatNumber(row.reportUnplannedDt)}</div>
                        <div className="text-muted-foreground">{formatGap(row.gapUnplannedDt)}</div>
                      </td>
                      <td className="px-2 py-2 text-right font-mono">{formatNumber(row.entryMachineDowntime)}</td>
                      <td className="px-2 py-2 text-right font-mono">{formatNumber(row.entryProductionDowntime)}</td>
                      <td className="px-2 py-2 text-right font-mono">{formatNumber(row.entryMaterialDowntime)}</td>
                      <td className="px-2 py-2 text-right font-mono">{formatNumber(row.entryOtherDowntime)}</td>
                      <td className="px-2 py-2 text-center"><Badge variant={unplannedBadge.variant} className="text-[10px]">{unplannedBadge.label}</Badge></td>
                      <td className="px-2 py-2 text-right text-[11px] leading-relaxed">
                        <div>Cal: {formatNumber(row.entryCalendarTime)} / {formatNumber(row.reportCalendarTime)}</div>
                        <div>Sched: {formatNumber(row.entryScheduleLoss)} / {formatNumber(row.reportScheduleLoss)}</div>
                        <div>NoOrd: {formatNumber(row.entryNoOrder)} / {formatNumber(row.reportNoOrder)}</div>
                        <div>Break: {formatNumber(row.entryBreakTime)} / {formatNumber(row.reportBreakTime)}</div>
                        <div>Maint: {formatNumber(row.entryMaintenance)} / {formatNumber(row.reportMaintenance)}</div>
                        <div>Trial: {formatNumber(row.entryTrial)} / {formatNumber(row.reportTrial)}</div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="space-y-3 md:hidden">
        {filteredRows.length === 0 ? (
          <div className="rounded-md border border-dashed px-4 py-8 text-center text-xs text-muted-foreground">
            Tidak ada data downtime yang sesuai filter.
          </div>
        ) : (
          filteredRows.map((row) => <RowCard key={row.key} row={row} />)
        )}
      </div>

      <div className="rounded-md border bg-muted/20 p-3 text-xs text-muted-foreground">
        <div className="flex items-start gap-2">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <p>
            Breakdown detail `SET UP`, `CHANGE OVER`, `SHUT DOWN`, `Machine`, `Production`, `Material`, dan `Other`
            hanya tersedia dari OEE Entry. Sisi Report hanya punya total Planned DT dan Unplanned DT.
          </p>
        </div>
      </div>
    </div>
  )
}
