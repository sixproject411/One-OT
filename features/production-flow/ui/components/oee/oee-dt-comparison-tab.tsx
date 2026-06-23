"use client"

import { useEffect, useMemo, useState, type KeyboardEvent } from "react"
import { AlertCircle, Download, FileSpreadsheet, Loader2, RotateCcw } from "lucide-react"
import { toast } from "sonner"
import * as XLSX from "xlsx-js-style"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"

import { subscribeDowntimeByMonth, type DowntimeSavedDocument } from "@/features/production-flow/data/downtime/downtime-firestore"
import { subscribeOeeEntryByMonth, type OeeEntrySavedDocument } from "@/features/production-flow/data/oee/oee-entry-firestore"
import { OeeDtComparisonDetailView } from "@/features/production-flow/ui/components/oee/oee-dt-comparison-detail-view"
import {
  buildOeeDtComparison,
  buildOeeDtComparisonExportAoA,
  filterOeeDtComparisonRows,
  type OeeDtComparisonRow,
  type OeeDtComparisonMode,
  type OeeDtComparisonStatus,
} from "@/features/production-flow/ui/lib/oee/oee-dt-comparison"
import {
  buildExportBaseFilename,
  buildSanitizedCsv,
  downloadTextFile,
  sanitizeSheetNameForExcel,
} from "@/features/production-flow/ui/lib/shared/dashboard-utils"

interface OeeDtComparisonTabProps {
  projectId: string
  reportMonthKey: string
  activeLineNumbers: Set<number>
}

const STATUS_ORDER: OeeDtComparisonStatus[] = [
  "misplaced",
  "gap",
  "dt_only",
  "oee_only",
  "match_total_unplan",
  "exact_match",
  "none",
]

const STATUS_CONFIG: Record<OeeDtComparisonStatus, { label: string; description: string; className: string }> = {
  exact_match: {
    label: "Cocok",
    description: "Machine DT OEE sama dengan Line Stop teknik.",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300",
  },
  match_total_unplan: {
    label: "Total Cocok",
    description: "Total unplanned OEE cocok, tetapi Machine DT tidak sama.",
    className: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300",
  },
  misplaced: {
    label: "Salah Tempat",
    description: "Ada DT teknik, Machine DT kosong, tetapi unplanned OEE terisi.",
    className: "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300",
  },
  gap: {
    label: "Selisih",
    description: "Machine DT OEE dan Line Stop teknik sama-sama ada tetapi nilainya beda.",
    className: "border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-900 dark:bg-orange-950 dark:text-orange-300",
  },
  oee_only: {
    label: "OEE Saja",
    description: "Machine DT OEE ada, tetapi tidak ada detail teknik.",
    className: "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-300",
  },
  dt_only: {
    label: "DT Saja",
    description: "Detail teknik ada, tetapi OEE unplanned kosong.",
    className: "border-purple-200 bg-purple-50 text-purple-700 dark:border-purple-900 dark:bg-purple-950 dark:text-purple-300",
  },
  none: {
    label: "Lainnya",
    description: "Ada unplanned OEE non-machine tanpa detail teknik.",
    className: "border-muted bg-muted/40 text-muted-foreground",
  },
}

const numberFormatter = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})

function formatNumber(value: number) {
  return numberFormatter.format(value)
}

function formatGap(value: number) {
  return `${value >= 0 ? "+" : ""}${formatNumber(value)}`
}

function formatDate(dateKey: string) {
  const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return dateKey
  return `${match[3]}/${match[2]}/${match[1]}`
}

function StatusBadge({ status }: { status: OeeDtComparisonStatus }) {
  const config = STATUS_CONFIG[status]
  return <Badge variant="outline" className={cn("whitespace-nowrap", config.className)}>{config.label}</Badge>
}

function SummaryCard({ label, value, hint, tone = "default" }: { label: string; value: string; hint?: string; tone?: "default" | "warn" | "good" }) {
  return (
    <Card className="border-dashed">
      <CardContent className="p-3">
        <p className="text-[11px] text-muted-foreground">{label}</p>
        <p className={cn("text-lg font-semibold sm:text-xl", tone === "warn" && "text-destructive", tone === "good" && "text-emerald-600")}>{value}</p>
        {hint ? <p className="mt-1 text-[10px] text-muted-foreground">{hint}</p> : null}
      </CardContent>
    </Card>
  )
}

function RowCard({ row, onOpen }: { row: OeeDtComparisonRow; onOpen: () => void }) {
  const firstEvent = row.technicalEvents[0]
  return (
    <Card
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault()
          onOpen()
        }
      }}
      className="cursor-pointer transition-colors hover:bg-muted/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <CardHeader className="space-y-2 pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="text-sm">{row.lineLabel} • {row.shiftLabel}</CardTitle>
            <p className="mt-1 text-xs text-muted-foreground">{formatDate(row.dateKey)}</p>
          </div>
          <StatusBadge status={row.status} />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {row.reguKeys.length > 0 ? <Badge variant="outline" className="text-[10px]">Regu {row.reguKeys.join(", ")}</Badge> : null}
          <Badge variant="outline" className="text-[10px]">{row.technicalEventCount} event teknik</Badge>
          {row.technicalSheets.map((sheet) => <Badge key={sheet} variant="secondary" className="text-[10px]">{sheet}</Badge>)}
        </div>
      </CardHeader>
      <CardContent className="space-y-3 pt-0">
        <div className="grid grid-cols-2 gap-2 text-xs">
          <Metric label="OEE Machine" value={`${formatNumber(row.oeeMachineDowntime)} mnt`} />
          <Metric label="DT Teknik" value={`${formatNumber(row.technicalLineStopMinutes)} mnt`} />
          <Metric label="Prod/Other" value={`${formatNumber(row.oeeProductionDowntime + row.oeeOtherDowntime)} mnt`} />
          <Metric label="Gap" value={`${formatGap(row.gapMachineVsTechnical)} mnt`} tone={row.gapMachineVsTechnical === 0 ? "default" : "warn"} />
        </div>
        {firstEvent ? (
          <div className="rounded-md bg-muted/50 p-2 text-xs text-muted-foreground">
            <p className="font-medium text-foreground">Detail pertama: {firstEvent.noMesin || "-"}</p>
            <p className="mt-1 line-clamp-2">{firstEvent.keterangan || firstEvent.stopKarena || "Tidak ada keterangan"}</p>
            <p className="mt-1">Line Stop: {firstEvent.lineStop || "-"}</p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}

function Metric({ label, value, tone = "default" }: { label: string; value: string; tone?: "default" | "warn" }) {
  return (
    <div className="rounded-md border p-2">
      <p className="text-[10px] text-muted-foreground">{label}</p>
      <p className={cn("font-semibold", tone === "warn" && "text-destructive")}>{value}</p>
    </div>
  )
}

export function OeeDtComparisonTab({ projectId, reportMonthKey, activeLineNumbers }: OeeDtComparisonTabProps) {
  const [oeeDocument, setOeeDocument] = useState<OeeEntrySavedDocument | null>(null)
  const [oeeSnapshotKey, setOeeSnapshotKey] = useState("")
  const [downtimeDocuments, setDowntimeDocuments] = useState<DowntimeSavedDocument[]>([])
  const [downtimeSnapshotKey, setDowntimeSnapshotKey] = useState("")
  const [selectedLine, setSelectedLine] = useState("all")
  const [selectedStatuses, setSelectedStatuses] = useState<Set<OeeDtComparisonStatus>>(() => new Set(["misplaced", "gap", "dt_only", "oee_only", "match_total_unplan"]))
  const [hideNone, setHideNone] = useState(true)
  const [isExportingCsv, setIsExportingCsv] = useState(false)
  const [isExportingExcel, setIsExportingExcel] = useState(false)
  const [selectedRowKey, setSelectedRowKey] = useState<string | null>(null)
  const [comparisonMode, setComparisonMode] = useState<OeeDtComparisonMode>("daily")

  const snapshotKey = reportMonthKey ? `${projectId}:${reportMonthKey}` : ""

  useEffect(() => {
    if (!reportMonthKey) {
      setOeeDocument(null)
      setOeeSnapshotKey("")
      return undefined
    }
    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    return subscribeOeeEntryByMonth(projectId, reportMonthKey, (document) => {
      setOeeDocument(document)
      setOeeSnapshotKey(currentSnapshotKey)
    })
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) {
      setDowntimeDocuments([])
      setDowntimeSnapshotKey("")
      return undefined
    }
    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    return subscribeDowntimeByMonth(projectId, reportMonthKey, (documents) => {
      setDowntimeDocuments(documents)
      setDowntimeSnapshotKey(currentSnapshotKey)
    })
  }, [projectId, reportMonthKey])

  const scopedOeeDocument = oeeSnapshotKey === snapshotKey ? oeeDocument : null
  const scopedDowntimeDocuments = useMemo(
    () => (downtimeSnapshotKey === snapshotKey ? downtimeDocuments : []),
    [downtimeDocuments, downtimeSnapshotKey, snapshotKey],
  )
  const isLoading = Boolean(snapshotKey) && (oeeSnapshotKey !== snapshotKey || downtimeSnapshotKey !== snapshotKey)

  const comparison = useMemo(
    () => buildOeeDtComparison(scopedOeeDocument, scopedDowntimeDocuments, activeLineNumbers, comparisonMode),
    [scopedOeeDocument, scopedDowntimeDocuments, activeLineNumbers, comparisonMode],
  )

  const lineOptions = useMemo(() => Array.from(new Set(comparison.rows.map((row) => row.lineNumber))).sort((a, b) => a - b), [comparison.rows])
  const filteredRows = useMemo(
    () => filterOeeDtComparisonRows(comparison.rows, { line: selectedLine, statuses: selectedStatuses, hideNone }),
    [comparison.rows, hideNone, selectedLine, selectedStatuses],
  )
  const selectedRow = useMemo(
    () => filteredRows.find((row) => row.key === selectedRowKey) ?? comparison.rows.find((row) => row.key === selectedRowKey) ?? null,
    [comparison.rows, filteredRows, selectedRowKey],
  )

  const exportAoa = useMemo(() => buildOeeDtComparisonExportAoA(filteredRows), [filteredRows])

  const handleRowKeyDown = (event: KeyboardEvent<HTMLTableRowElement>, rowKey: string) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault()
      setSelectedRowKey(rowKey)
    }
  }

  const toggleStatus = (status: OeeDtComparisonStatus, checked: boolean) => {
    setSelectedStatuses((current) => {
      const next = new Set(current)
      if (checked) next.add(status)
      else next.delete(status)
      return next
    })
  }

  const resetFilters = () => {
    setSelectedLine("all")
    setSelectedStatuses(new Set(["misplaced", "gap", "dt_only", "oee_only", "match_total_unplan"]))
    setHideNone(true)
  }

  const handleExportCsv = () => {
    if (filteredRows.length === 0 || isExportingCsv) return
    setIsExportingCsv(true)
    try {
      const csv = buildSanitizedCsv(exportAoa, "full")
      const filename = `${buildExportBaseFilename(`oee-dt-comparison-${reportMonthKey}-${comparisonMode}.xlsx`, "Perbandingan DT vs OEE")}.csv`
      downloadTextFile(filename, `\uFEFF${csv}`, "text/csv;charset=utf-8")
      toast.success("CSV perbandingan DT vs OEE berhasil diunduh")
    } finally {
      setIsExportingCsv(false)
    }
  }

  const handleExportExcel = () => {
    if (filteredRows.length === 0 || isExportingExcel) return
    setIsExportingExcel(true)
    try {
      const workbook = XLSX.utils.book_new()
      const worksheet = XLSX.utils.aoa_to_sheet(exportAoa)
      XLSX.utils.book_append_sheet(workbook, worksheet, sanitizeSheetNameForExcel("DT vs OEE"))
      XLSX.writeFile(workbook, `${buildExportBaseFilename(`oee-dt-comparison-${reportMonthKey}-${comparisonMode}.xlsx`, "Perbandingan DT vs OEE")}.xlsx`)
      toast.success("Excel perbandingan DT vs OEE berhasil diunduh")
    } finally {
      setIsExportingExcel(false)
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
            <div className="space-y-1">
              <CardTitle className="text-base sm:text-lg">Perbandingan DT Teknik vs OEE</CardTitle>
              <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground sm:text-sm">
                Membandingkan `Machine Downtime` di OEE Entry dengan total `Line Stop` dari file downtime teknik. Mode harian dipakai untuk menghindari false mismatch akibat cutoff shift berbeda.
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row xl:justify-end">
              <Button type="button" variant="outline" onClick={handleExportCsv} disabled={filteredRows.length === 0 || isExportingCsv} className="w-full sm:w-auto">
                {isExportingCsv ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Download className="mr-1.5 h-4 w-4" />}
                CSV
              </Button>
              <Button type="button" variant="outline" onClick={handleExportExcel} disabled={filteredRows.length === 0 || isExportingExcel} className="w-full sm:w-auto">
                {isExportingExcel ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <FileSpreadsheet className="mr-1.5 h-4 w-4" />}
                Excel
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary">Mode {comparisonMode === "daily" ? "Harian" : "Per Shift"}</Badge>
            <Badge variant="secondary">{comparison.summary.totalRows} kombinasi</Badge>
            <Badge variant="outline">{filteredRows.length} hasil filter</Badge>
            <Badge variant="outline">OEE Machine {formatNumber(comparison.summary.oeeMachineDowntimeTotal)} menit</Badge>
            <Badge variant="outline">DT Teknik {formatNumber(comparison.summary.technicalLineStopMinutesTotal)} menit</Badge>
            {comparisonMode === "shift" ? <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">Cutoff shift OEE dan teknik bisa berbeda</Badge> : null}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {isLoading ? (
            <div className="flex items-center gap-2 rounded-md border border-dashed p-3 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Memuat data OEE dan downtime teknik...
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            <SummaryCard label="Salah Tempat" value={formatNumber(comparison.summary.misplacedRows)} hint="DT teknik ada, Machine DT kosong" tone="warn" />
            <SummaryCard label="Selisih" value={formatNumber(comparison.summary.gapRows)} hint="Machine DT dan detail teknik berbeda" tone="warn" />
            <SummaryCard label="Cocok" value={formatNumber(comparison.summary.exactMatchRows)} hint="Machine DT sama dengan Line Stop" tone="good" />
            <SummaryCard label="Gap Total" value={`${formatGap(comparison.summary.totalGapMachineVsTechnical)} menit`} hint="OEE Machine - DT Teknik" />
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,220px)_minmax(0,180px)_minmax(0,1fr)_auto] lg:items-end">
            <div className="space-y-1.5">
              <Label className="text-xs">Mode Perbandingan</Label>
              <Tabs value={comparisonMode} onValueChange={(value) => setComparisonMode(value as OeeDtComparisonMode)}>
                <TabsList className="grid h-auto w-full grid-cols-2 rounded-xl border border-border/60 bg-muted/40 p-1">
                  <TabsTrigger value="daily" className="px-3 py-1.5 text-xs">Harian</TabsTrigger>
                  <TabsTrigger value="shift" className="px-3 py-1.5 text-xs">Per Shift</TabsTrigger>
                </TabsList>
              </Tabs>
              <p className="text-[10px] leading-relaxed text-muted-foreground">
                {comparisonMode === "daily" ? "Gabung semua shift pada tanggal dan line yang sama." : "Detail per shift; bisa muncul selisih karena cutoff berbeda."}
              </p>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Line</Label>
              <Select value={selectedLine} onValueChange={setSelectedLine}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Pilih line" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua line</SelectItem>
                  {lineOptions.map((line) => <SelectItem key={line} value={String(line)}>LINE{String(line).padStart(2, "0")}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Status</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button type="button" variant="outline" className="w-full justify-between">
                    {selectedStatuses.size === 0 ? "Semua status" : `${selectedStatuses.size} status dipilih`}
                    <AlertCircle className="h-4 w-4 text-muted-foreground" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[min(92vw,420px)]" align="start">
                  <div className="space-y-3">
                    {STATUS_ORDER.map((status) => {
                      const config = STATUS_CONFIG[status]
                      return (
                        <label key={status} className="flex cursor-pointer items-start gap-2 rounded-md p-1.5 hover:bg-muted/60">
                          <Checkbox checked={selectedStatuses.has(status)} onCheckedChange={(checked) => toggleStatus(status, !!checked)} />
                          <span className="space-y-0.5 text-sm">
                            <span className="block font-medium">{config.label}</span>
                            <span className="block text-xs leading-relaxed text-muted-foreground">{config.description}</span>
                          </span>
                        </label>
                      )
                    })}
                  </div>
                </PopoverContent>
              </Popover>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row lg:flex-col xl:flex-row">
              <div className="flex items-center gap-2 rounded-md border px-3 py-2">
                <Switch checked={hideNone} onCheckedChange={setHideNone} id="hide-none-oee-dt" />
                <Label htmlFor="hide-none-oee-dt" className="text-xs">Sembunyikan lainnya</Label>
              </div>
              <Button type="button" variant="outline" onClick={resetFilters}>
                <RotateCcw className="mr-1.5 h-4 w-4" /> Reset
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm sm:text-base">Hasil Perbandingan</CardTitle>
        </CardHeader>
        <CardContent>
          {filteredRows.length === 0 ? (
            <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
              Tidak ada data yang cocok dengan filter saat ini.
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto xl:block">
                <table className="w-full min-w-[1180px] border-separate border-spacing-0 text-sm">
                  <thead>
                    <tr className="text-left text-xs text-muted-foreground">
                      <th className="border-b px-3 py-2 font-medium">Tanggal</th>
                      <th className="border-b px-3 py-2 font-medium">Line</th>
                      <th className="border-b px-3 py-2 font-medium">Shift</th>
                      <th className="border-b px-3 py-2 text-right font-medium">OEE MachDT</th>
                      <th className="border-b px-3 py-2 text-right font-medium">Prod</th>
                      <th className="border-b px-3 py-2 text-right font-medium">Other</th>
                      <th className="border-b px-3 py-2 text-right font-medium">Total Unplan</th>
                      <th className="border-b px-3 py-2 text-right font-medium">DT Teknik</th>
                      <th className="border-b px-3 py-2 text-right font-medium">Gap</th>
                      <th className="border-b px-3 py-2 font-medium">Events</th>
                      <th className="border-b px-3 py-2 font-medium">Sheet</th>
                      <th className="border-b px-3 py-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRows.map((row) => (
                      <tr
                        key={row.key}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedRowKey(row.key)}
                        onKeyDown={(event) => handleRowKeyDown(event, row.key)}
                        className="cursor-pointer border-b hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                      >
                        <td className="border-b px-3 py-2 font-medium">{formatDate(row.dateKey)}</td>
                        <td className="border-b px-3 py-2">{row.lineLabel}</td>
                        <td className="border-b px-3 py-2">{row.shiftLabel}</td>
                        <td className="border-b px-3 py-2 text-right tabular-nums">{formatNumber(row.oeeMachineDowntime)}</td>
                        <td className="border-b px-3 py-2 text-right tabular-nums">{formatNumber(row.oeeProductionDowntime)}</td>
                        <td className="border-b px-3 py-2 text-right tabular-nums">{formatNumber(row.oeeOtherDowntime)}</td>
                        <td className="border-b px-3 py-2 text-right tabular-nums">{formatNumber(row.oeeTotalUnplannedDowntime)}</td>
                        <td className="border-b px-3 py-2 text-right tabular-nums">{formatNumber(row.technicalLineStopMinutes)}</td>
                        <td className={cn("border-b px-3 py-2 text-right font-medium tabular-nums", row.gapMachineVsTechnical !== 0 && "text-destructive")}>{formatGap(row.gapMachineVsTechnical)}</td>
                        <td className="border-b px-3 py-2">{row.technicalEventCount}</td>
                        <td className="border-b px-3 py-2 text-xs text-muted-foreground">{row.technicalSheets.join(", ") || "-"}</td>
                        <td className="border-b px-3 py-2"><StatusBadge status={row.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="grid gap-3 xl:hidden">
                {filteredRows.map((row) => <RowCard key={row.key} row={row} onOpen={() => setSelectedRowKey(row.key)} />)}
              </div>
            </>
          )}
        </CardContent>
      </Card>
      <OeeDtComparisonDetailView
        row={selectedRow}
        open={selectedRow !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedRowKey(null)
        }}
      />
    </div>
  )
}
