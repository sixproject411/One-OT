"use client"

import { useEffect, useMemo, useState } from "react"
import * as XLSX from "xlsx-js-style"
import { Database, FileSpreadsheet, Loader2 } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  subscribeOeeEntryByMonth,
  type OeeEntrySavedDocument,
} from "@/features/production-flow/data/oee-entry-firestore"
import {
  subscribeOeeReportByMonth,
  type OeeReportSavedDocument,
} from "@/features/production-flow/data/oee-report-firestore"
import {
  buildDateFormattedAoA,
  buildExportBaseFilename,
  buildSanitizedCsv,
  downloadTextFile,
  sanitizeSheetNameForExcel,
  type CellValue,
} from "@/features/production-flow/ui/lib/dashboard-utils"
import { formatDateTimeIndonesia, type DateDisplayMode } from "@/features/production-flow/ui/lib/date-display"
import {
  buildOeeComparison,
  filterOeeComparisonRows,
  type OeeComparisonRow,
  type OeeComparisonStatus,
  type OeeComparisonStatusFilter,
} from "@/features/production-flow/ui/lib/oee-comparison"
import { OeeComparisonDetailView } from "@/features/production-flow/ui/components/oee-comparison-detail-view"

interface OeeProcessingTabProps {
  projectId: string
  reportMonthKey: string
  activeLineNumbers: Set<number>
}

function formatComparisonDate(dateKey: string): string {
  const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return dateKey
  return `${match[3]}/${match[2]}/${match[1]}`
}

function formatOutputNumber(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "-"
  return new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  }).format(value)
}

function getStatusLabel(status: OeeComparisonStatus): string {
  switch (status) {
    case "ok":
      return "OK"
    case "mismatch":
      return "Selisih"
    case "missing-entry":
      return "Missing Entry"
    case "missing-report":
      return "Missing Report"
    default:
      return status
  }
}

function getStatusBadgeVariant(status: OeeComparisonStatus): "outline" | "secondary" | "destructive" {
  switch (status) {
    case "ok":
      return "secondary"
    case "mismatch":
    case "missing-entry":
    case "missing-report":
      return "destructive"
    default:
      return "outline"
  }
}

export function OeeProcessingTab({ projectId, reportMonthKey, activeLineNumbers }: OeeProcessingTabProps) {
  const [entryData, setEntryData] = useState<OeeEntrySavedDocument | null>(null)
  const [entrySnapshotKey, setEntrySnapshotKey] = useState("")
  const [reportData, setReportData] = useState<OeeReportSavedDocument | null>(null)
  const [reportSnapshotKey, setReportSnapshotKey] = useState("")

  const [statusFilter, setStatusFilter] = useState<OeeComparisonStatusFilter>("all")
  const [hideMatchedRows, setHideMatchedRows] = useState(false)
  const [hideZeroRows, setHideZeroRows] = useState(false)
  const [isExportingCsv, setIsExportingCsv] = useState(false)
  const [isExportingExcel, setIsExportingExcel] = useState(false)
  const [selectedDetailRowKey, setSelectedDetailRowKey] = useState<string | null>(null)

  const activeMonthSnapshotKey = reportMonthKey ? `${projectId}:${reportMonthKey}` : ""

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeOeeEntryByMonth(projectId, reportMonthKey, (monthlyData) => {
      setEntryData(monthlyData)
      setEntrySnapshotKey(snapshotKey)
    })

    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeOeeReportByMonth(projectId, reportMonthKey, (monthlyData) => {
      setReportData(monthlyData)
      setReportSnapshotKey(snapshotKey)
    })

    return unsub
  }, [projectId, reportMonthKey])

  const scopedEntryData = entrySnapshotKey === activeMonthSnapshotKey ? entryData : null
  const scopedReportData = reportSnapshotKey === activeMonthSnapshotKey ? reportData : null

  const entryLoading = Boolean(activeMonthSnapshotKey) && entrySnapshotKey !== activeMonthSnapshotKey
  const reportLoading = Boolean(activeMonthSnapshotKey) && reportSnapshotKey !== activeMonthSnapshotKey
  const isLoading = entryLoading || reportLoading

  const comparisonResult = useMemo(() => {
    if (!scopedEntryData?.aoa || !scopedReportData?.aoa) return null
    return buildOeeComparison({
      entryAoa: scopedEntryData.aoa as CellValue[][],
      reportAoa: scopedReportData.aoa as CellValue[][],
      activeLineNumbers,
    })
  }, [activeLineNumbers, scopedEntryData?.aoa, scopedReportData?.aoa])

  const comparisonRows = useMemo<OeeComparisonRow[]>(() => comparisonResult?.rows ?? [], [comparisonResult?.rows])

  const filteredComparisonRows = useMemo(
    () =>
      filterOeeComparisonRows(comparisonRows, {
        status: statusFilter,
        hideMatched: hideMatchedRows,
        hideZero: hideZeroRows,
      }),
    [comparisonRows, hideMatchedRows, hideZeroRows, statusFilter],
  )

  const selectedDetailRow = useMemo(
    () => comparisonRows.find((row) => row.key === selectedDetailRowKey) ?? null,
    [comparisonRows, selectedDetailRowKey]
  )

  function handleOpenDetail(rowKey: string) {
    setSelectedDetailRowKey(rowKey)
  }

  function handleDetailOpenChange(open: boolean) {
    if (!open) {
      setSelectedDetailRowKey(null)
    }
  }

  const comparisonExportAoa = useMemo<CellValue[][]>(() => {
    const header: CellValue[] = [
      "Tanggal",
      "Line",
      "Shift",
      "Regu",
      "Calendar Time Entry",
      "Calendar Time Report",
      "Selisih Calendar Time",
      "Schedule Loss Entry",
      "Schedule Loss Report",
      "Selisih Schedule Loss",
      "Planned DT Entry",
      "Planned DT Report",
      "Selisih Planned DT",
      "Unplanned DT Entry",
      "Unplanned DT Report",
      "Selisih Unplanned DT",
      "Standard Output Entry",
      "Standard Output Report",
      "Selisih Standard Output",
      "Good Output Kg Entry",
      "Good Output Kg Report",
      "Selisih Good Output Kg",
      "Item Distinct Entry",
      "Item Distinct Report",
      "Status",
      "Catatan",
      "Jumlah Row Entry",
      "Jumlah Row Report",
    ]

    if (filteredComparisonRows.length === 0) {
      return [header]
    }

    const rows = filteredComparisonRows.map<CellValue[]>((row) => [
      row.dateKey,
      row.lineLabel,
      row.shiftLabel,
      row.reguKey,
      row.entryCalendarTime,
      row.reportCalendarTime,
      row.gapCalendarTime,
      row.entryScheduleLoss,
      row.reportScheduleLoss,
      row.gapScheduleLoss,
      row.entryPlannedDt,
      row.reportPlannedDt,
      row.gapPlannedDt,
      row.entryUnplannedDt,
      row.reportUnplannedDt,
      row.gapUnplannedDt,
      row.entryStandardOutput,
      row.reportStandardOutput,
      row.gapStandardOutput,
      row.entryGoodOutputKg,
      row.reportGoodOutputKg,
      row.gapGoodOutputKg,
      row.entryItemDistinctCount,
      row.reportItemDistinctCount,
      getStatusLabel(row.status),
      row.notes.join("; "),
      row.entryRowCount,
      row.reportRowCount,
    ])

    return [header, ...rows]
  }, [filteredComparisonRows])

  async function handleExportCsv() {
    if (!scopedEntryData || filteredComparisonRows.length === 0) return
    setIsExportingCsv(true)
    await new Promise((resolve) => setTimeout(resolve, 50))

    const csv = buildSanitizedCsv(comparisonExportAoa, "full" as DateDisplayMode)
    const baseFileName = buildExportBaseFilename(scopedEntryData.metadata.fileName, "Banding OEE Group Compare")
    downloadTextFile(`${baseFileName}.csv`, `\uFEFF${csv}`, "text/csv;charset=utf-8")

    setIsExportingCsv(false)
    toast.success("CSV Banding OEE berhasil di-export")
  }

  async function handleExportExcel() {
    if (!scopedEntryData || filteredComparisonRows.length === 0) return
    setIsExportingExcel(true)
    await new Promise((resolve) => setTimeout(resolve, 50))

    const wb = XLSX.utils.book_new()
    const exportAoa = buildDateFormattedAoA(comparisonExportAoa, "full" as DateDisplayMode)
    const ws = XLSX.utils.aoa_to_sheet(exportAoa)
    ws["!freeze"] = { xSplit: 0, ySplit: 1 }

    const rows = exportAoa.length
    const cols = exportAoa[0]?.length ?? 0
    const colInfos: XLSX.ColInfo[] = []
    for (let c = 0; c < cols; c += 1) {
      let max = 10
      for (let r = 0; r < rows; r += 1) {
        const len = String(exportAoa[r]?.[c] ?? "").length
        if (len + 2 > max) max = len + 2
      }
      colInfos.push({ wch: Math.min(max, 44) })
    }
    ws["!cols"] = colInfos

    XLSX.utils.book_append_sheet(wb, ws, sanitizeSheetNameForExcel("Banding OEE Compare"))
    const baseFileName = buildExportBaseFilename(scopedEntryData.metadata.fileName, "Banding OEE Group Compare")
    XLSX.writeFile(wb, `${baseFileName}.xlsx`)

    setIsExportingExcel(false)
    toast.success("Excel Banding OEE berhasil di-export")
  }

  const savedAtEntry = scopedEntryData?.savedAt ? formatDateTimeIndonesia(scopedEntryData.savedAt) : "-"
  const savedAtReport = scopedReportData?.savedAt ? formatDateTimeIndonesia(scopedReportData.savedAt) : "-"

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16 sm:py-20">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Memuat data OEE Entry dan OEE Report...</p>
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!scopedEntryData || !scopedReportData) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16 sm:py-20">
          <div className="flex flex-col items-center gap-4 text-center">
            <Database className="h-12 w-12 text-muted-foreground/50" />
            <div className="space-y-1.5">
              <p className="text-base font-medium text-muted-foreground">Data OEE belum lengkap untuk dibandingkan</p>
              <p className="max-w-sm text-sm text-muted-foreground/70">
                Simpan OEE Entry dan OEE Report untuk bulan yang sama di tab Input -&gt; Preview terlebih dahulu.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader className="space-y-3 pb-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <CardTitle className="break-words text-sm leading-snug sm:text-base lg:text-lg">
              Pengolahan OEE - Group Compare
            </CardTitle>
            <CardDescription className="break-words text-[11px] leading-relaxed sm:text-xs">
              Perbandingan level grup Tanggal + Line + Shift + Regu sesuai workbook OEE. Item dipakai sebagai breakdown diagnostik.
            </CardDescription>
          </div>
        </div>

        <div className="flex flex-wrap gap-1 sm:gap-1.5">
          {scopedEntryData.metadata.monthKey ? (
            <Badge variant="secondary" className="text-[10px] sm:text-xs">
              Bulan: {scopedEntryData.metadata.monthKey}
            </Badge>
          ) : null}
          <Badge variant="outline" className="text-[10px] sm:text-xs">
            Entry: {savedAtEntry}
          </Badge>
          <Badge variant="outline" className="text-[10px] sm:text-xs">
            Report: {savedAtReport}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {comparisonResult ? (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-md border p-2">
                <p className="text-[11px] text-muted-foreground">Overlap Hari</p>
                <p className="text-sm font-semibold">{comparisonResult.summary.overlapDateCount}</p>
              </div>
              <div className="rounded-md border p-2">
                <p className="text-[11px] text-muted-foreground">OK</p>
                <p className="text-sm font-semibold">{comparisonResult.summary.okCount}</p>
              </div>
              <div className="rounded-md border p-2">
                <p className="text-[11px] text-muted-foreground">Selisih</p>
                <p className="text-sm font-semibold text-destructive">{comparisonResult.summary.mismatchCount}</p>
              </div>
              <div className="rounded-md border p-2">
                <p className="text-[11px] text-muted-foreground">Missing Entry</p>
                <p className="text-sm font-semibold text-destructive">{comparisonResult.summary.missingEntryCount}</p>
              </div>
              <div className="rounded-md border p-2">
                <p className="text-[11px] text-muted-foreground">Missing Report</p>
                <p className="text-sm font-semibold text-destructive">{comparisonResult.summary.missingReportCount}</p>
              </div>
              <div className="rounded-md border p-2">
                <p className="text-[11px] text-muted-foreground">Split Item</p>
                <p className="text-sm font-semibold">{comparisonResult.summary.splitItemCount}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <Label className="text-xs">Status</Label>
                <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as OeeComparisonStatusFilter)}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Semua</SelectItem>
                    <SelectItem value="mismatch">Selisih saja</SelectItem>
                    <SelectItem value="missing">Missing saja</SelectItem>
                    <SelectItem value="split-item">Split item</SelectItem>
                    <SelectItem value="duplicate-note">Ada catatan duplikat</SelectItem>
                    <SelectItem value="ok">OK saja</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-2 self-end pb-1">
                <Switch id="hide-matched-oee-comparison" checked={hideMatchedRows} onCheckedChange={setHideMatchedRows} />
                <Label htmlFor="hide-matched-oee-comparison" className="cursor-pointer text-xs leading-tight">
                  Sembunyikan OK
                </Label>
              </div>

              <div className="flex items-center gap-2 self-end pb-1">
                <Switch id="hide-zero-oee-comparison" checked={hideZeroRows} onCheckedChange={setHideZeroRows} />
                <Label htmlFor="hide-zero-oee-comparison" className="cursor-pointer text-xs leading-tight">
                  Sembunyikan nol-nol
                </Label>
              </div>

              <div className="flex items-end">
                <Badge variant="outline" className="text-[10px] sm:text-xs">
                  Ditampilkan: {filteredComparisonRows.length} / {comparisonRows.length}
                </Badge>
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExportCsv}
                disabled={filteredComparisonRows.length === 0 || isExportingCsv}
                className="h-8 w-full justify-center gap-1.5 sm:w-auto"
              >
                {isExportingCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                <span className="text-xs">Export CSV</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExportExcel}
                disabled={filteredComparisonRows.length === 0 || isExportingExcel}
                className="h-8 w-full justify-center gap-1.5 sm:w-auto"
              >
                {isExportingExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                <span className="text-xs">Export Excel</span>
              </Button>
            </div>

            <div className="rounded-md border">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="whitespace-nowrap text-xs">Tanggal</TableHead>
                      <TableHead className="whitespace-nowrap text-xs">Line</TableHead>
                      <TableHead className="whitespace-nowrap text-xs">Shift</TableHead>
                      <TableHead className="whitespace-nowrap text-xs">Regu</TableHead>
                      <TableHead className="whitespace-nowrap text-xs text-right">Calendar (E/R)</TableHead>
                      <TableHead className="whitespace-nowrap text-xs text-right">Schedule Loss (E/R)</TableHead>
                      <TableHead className="whitespace-nowrap text-xs text-right">Planned DT (E/R)</TableHead>
                      <TableHead className="whitespace-nowrap text-xs text-right">Unplanned DT (E/R)</TableHead>
                      <TableHead className="whitespace-nowrap text-xs text-right">Std Output (E/R)</TableHead>
                      <TableHead className="whitespace-nowrap text-xs text-right">Good Kg (E/R)</TableHead>
                      <TableHead className="whitespace-nowrap text-xs text-right">Item Distinct (E/R)</TableHead>
                      <TableHead className="whitespace-nowrap text-xs">Status</TableHead>
                      <TableHead className="whitespace-nowrap text-xs">Catatan</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredComparisonRows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={13} className="py-8 text-center text-xs text-muted-foreground">
                          Tidak ada data perbandingan untuk filter saat ini.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredComparisonRows.map((row) => (
                        <TableRow key={row.key}>
                          <TableCell className="text-xs">{formatComparisonDate(row.dateKey)}</TableCell>
                          <TableCell className="text-xs">{row.lineLabel}</TableCell>
                          <TableCell className="text-xs">{row.shiftLabel}</TableCell>
                          <TableCell className="text-xs">{row.reguKey}</TableCell>
                          <TableCell className="text-right text-xs">
                            {formatOutputNumber(row.entryCalendarTime)} / {formatOutputNumber(row.reportCalendarTime)}
                          </TableCell>
                          <TableCell className="text-right text-xs">
                            {formatOutputNumber(row.entryScheduleLoss)} / {formatOutputNumber(row.reportScheduleLoss)}
                          </TableCell>
                          <TableCell className="text-right text-xs">
                            {formatOutputNumber(row.entryPlannedDt)} / {formatOutputNumber(row.reportPlannedDt)}
                          </TableCell>
                          <TableCell className="text-right text-xs">
                            {formatOutputNumber(row.entryUnplannedDt)} / {formatOutputNumber(row.reportUnplannedDt)}
                          </TableCell>
                          <TableCell className="text-right text-xs">
                            {formatOutputNumber(row.entryStandardOutput)} / {formatOutputNumber(row.reportStandardOutput)}
                          </TableCell>
                          <TableCell className="text-right text-xs">
                            {formatOutputNumber(row.entryGoodOutputKg)} / {formatOutputNumber(row.reportGoodOutputKg)}
                          </TableCell>
                          <TableCell className="text-right text-xs">
                            {row.entryItemDistinctCount} / {row.reportItemDistinctCount}
                          </TableCell>
                          <TableCell>
                            <button
                              type="button"
                              onClick={() => handleOpenDetail(row.key)}
                              className="inline-flex focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                              aria-label={`Lihat detail ${getStatusLabel(row.status)} untuk ${row.lineLabel} ${row.shiftLabel} Regu ${row.reguKey}`}
                            >
                              <Badge variant={getStatusBadgeVariant(row.status)} className="cursor-pointer text-[10px] hover:opacity-90 sm:text-xs">
                                {getStatusLabel(row.status)}
                              </Badge>
                            </button>
                          </TableCell>
                          <TableCell className="max-w-[14rem] text-xs text-muted-foreground">
                            {row.notes.length > 0 ? row.notes.join(", ") : "-"}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          </>
        ) : (
          <div className="rounded-md border border-dashed px-4 py-8 text-center text-xs text-muted-foreground">
            Struktur data OEE Entry/OEE Report belum sesuai untuk dibandingkan.
          </div>
        )}

        <OeeComparisonDetailView
          row={selectedDetailRow}
          open={Boolean(selectedDetailRow)}
          onOpenChange={handleDetailOpenChange}
        />
      </CardContent>
    </Card>
  )
}
