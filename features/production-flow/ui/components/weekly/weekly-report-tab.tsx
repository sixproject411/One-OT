"use client"

import { useEffect, useMemo, useState } from "react"

import { pdf, Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer"
import { CalendarDays, Download, FileText, Loader2 } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useMasterLines } from "@/features/production-flow/ui/hooks/use-master-lines"
import { useWeekGroupingConfig } from "@/features/production-flow/ui/hooks/use-week-grouping-config"
import { useWeeklyReport } from "@/features/production-flow/ui/hooks/use-weekly-report"
import { WeeklyReportOeeSubTab } from "@/features/production-flow/ui/components/weekly/weekly-report-ooe-sub-tab"
import { buildSanitizedCsv, downloadTextFile } from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import type { WeeklyOeeSummaryLine } from "@/features/production-flow/ui/lib/weekly/weekly-report-types"
import { useIsMobile } from "@/hooks/use-mobile"

interface WeeklyReportTabProps {
  projectId: string
  reportMonthKey: string
}

type WeeklySubTab = "achievement" | "oee" | "bs-bb" | "bs-bk" | "mpp"

const WEEKLY_SUB_TABS: Array<{ value: WeeklySubTab; label: string }> = [
  { value: "achievement", label: "Pencapaian Hasil" },
  { value: "oee", label: "Pencapaian OEE" },
  { value: "bs-bb", label: "BS Bahan Baku" },
  { value: "bs-bk", label: "BS Bahan Kemas" },
  { value: "mpp", label: "MPP / Ratio TK" },
]

function PlaceholderPanel({ label }: { label: string }) {
  return (
    <Card className="border-dashed">
      <CardContent className="flex min-h-56 flex-col items-center justify-center gap-3 p-6 text-center sm:min-h-64">
        <div className="rounded-full bg-muted p-3">
          <CalendarDays className="h-5 w-5 text-muted-foreground" />
        </div>
        <div className="space-y-1">
          <p className="font-medium">{label} masih placeholder</p>
          <p className="text-sm text-muted-foreground">Sub-tab ini akan diisi di iterasi berikutnya. Phase awal fokus pada Pencapaian OEE.</p>
        </div>
      </CardContent>
    </Card>
  )
}

function formatPercent(value: number | null | undefined): string {
  return typeof value === "number" && Number.isFinite(value) ? `${value.toFixed(2)}%` : "-"
}

function buildLineLabel(lineNumber: number): string {
  return `LINE ${String(lineNumber).padStart(2, "0")}`
}

function buildSummaryRows(summaryLines: WeeklyOeeSummaryLine[]) {
  return summaryLines.map((line) => [
    buildLineLabel(line.lineNumber),
    formatPercent(line.availabilityRate),
    formatPercent(line.performanceRate),
    formatPercent(line.qualityRate),
    formatPercent(line.oeePercent),
    line.totalDowntimeMinutes ?? 0,
  ])
}

function buildCsvRows({
  monthKey,
  periodLabel,
  lineLabel,
  summaryRows,
  asIs,
  polaMasalah,
  correctiveAction,
  preventiveAction,
}: {
  monthKey: string
  periodLabel: string
  lineLabel: string
  summaryRows: Array<Array<string | number>>
  asIs: string
  polaMasalah: string
  correctiveAction: string
  preventiveAction: string
}) {
  return [
    ["Weekly Report - Pencapaian OEE"],
    [monthKey, periodLabel, lineLabel],
    [],
    ["Line", "AR", "PR", "QR", "OEE", "Downtime (Menit)"],
    ...summaryRows,
    [],
    ["Analisa", lineLabel],
    ["AS IS", asIs],
    ["Pola Masalah", polaMasalah],
    ["Corrective Action", correctiveAction],
    ["Preventive Action", preventiveAction],
  ]
}

const pdfStyles = StyleSheet.create({
  page: { padding: 28, fontSize: 10, color: "#111827" },
  title: { fontSize: 16, marginBottom: 6, fontWeight: 700 },
  subtitle: { marginBottom: 16, color: "#4B5563" },
  table: { display: "flex", width: "100%", borderWidth: 1, borderColor: "#D1D5DB" },
  row: { flexDirection: "row" },
  headRow: { backgroundColor: "#F3F4F6" },
  cell: { flexGrow: 1, padding: 6, borderRightWidth: 1, borderBottomWidth: 1, borderColor: "#D1D5DB" },
  lineCell: { width: "20%" },
  metricCell: { width: "16%" },
  noteTitle: { marginTop: 18, marginBottom: 8, fontSize: 12, fontWeight: 700 },
  noteText: { marginBottom: 4, lineHeight: 1.4 },
})

function WeeklyReportPdfDocument({
  monthKey,
  periodLabel,
  summaryRows,
  lineLabel,
  asIs,
  polaMasalah,
  correctiveAction,
  preventiveAction,
}: {
  monthKey: string
  periodLabel: string
  summaryRows: Array<Array<string | number>>
  lineLabel: string
  asIs: string
  polaMasalah: string
  correctiveAction: string
  preventiveAction: string
}) {
  return (
    <Document title={`Weekly OEE ${monthKey} ${periodLabel}`}>
      <Page size="A4" style={pdfStyles.page}>
        <Text style={pdfStyles.title}>Weekly Report - Pencapaian OEE</Text>
        <Text style={pdfStyles.subtitle}>{monthKey} / {periodLabel} / {lineLabel}</Text>
        <View style={pdfStyles.table}>
          <View style={[pdfStyles.row, pdfStyles.headRow]}>
            <Text style={[pdfStyles.cell, pdfStyles.lineCell]}>Line</Text>
            <Text style={[pdfStyles.cell, pdfStyles.metricCell]}>AR</Text>
            <Text style={[pdfStyles.cell, pdfStyles.metricCell]}>PR</Text>
            <Text style={[pdfStyles.cell, pdfStyles.metricCell]}>QR</Text>
            <Text style={[pdfStyles.cell, pdfStyles.metricCell]}>OEE</Text>
            <Text style={[pdfStyles.cell, pdfStyles.metricCell]}>Downtime</Text>
          </View>
          {summaryRows.map((row, index) => (
            <View key={`${row[0]}-${index}`} style={pdfStyles.row}>
              <Text style={[pdfStyles.cell, pdfStyles.lineCell]}>{String(row[0])}</Text>
              <Text style={[pdfStyles.cell, pdfStyles.metricCell]}>{String(row[1])}</Text>
              <Text style={[pdfStyles.cell, pdfStyles.metricCell]}>{String(row[2])}</Text>
              <Text style={[pdfStyles.cell, pdfStyles.metricCell]}>{String(row[3])}</Text>
              <Text style={[pdfStyles.cell, pdfStyles.metricCell]}>{String(row[4])}</Text>
              <Text style={[pdfStyles.cell, pdfStyles.metricCell]}>{String(row[5])}</Text>
            </View>
          ))}
        </View>
        <Text style={pdfStyles.noteTitle}>Analisa {lineLabel}</Text>
        <Text style={pdfStyles.noteText}>AS IS: {asIs || "-"}</Text>
        <Text style={pdfStyles.noteText}>Pola Masalah: {polaMasalah || "-"}</Text>
        <Text style={pdfStyles.noteText}>Corrective Action: {correctiveAction || "-"}</Text>
        <Text style={pdfStyles.noteText}>Preventive Action: {preventiveAction || "-"}</Text>
      </Page>
    </Document>
  )
}

export function WeeklyReportTab({ projectId, reportMonthKey }: WeeklyReportTabProps) {
  const isMobile = useIsMobile()
  const { activeLines } = useMasterLines(projectId)
  const weekGrouping = useWeekGroupingConfig(projectId, reportMonthKey)
  const [activeSubTab, setActiveSubTab] = useState<WeeklySubTab>("oee")
  const [activePeriodNumber, setActivePeriodNumber] = useState<number | null>(null)
  const [selectedLineNumber, setSelectedLineNumber] = useState<number | null>(null)
  const [isExportingExcel, setIsExportingExcel] = useState(false)
  const [isExportingCsv, setIsExportingCsv] = useState(false)
  const [isExportingPdf, setIsExportingPdf] = useState(false)

  const activePeriod = useMemo(
    () => weekGrouping.periodInfo.find((item) => item.periodNumber === activePeriodNumber) ?? weekGrouping.periodInfo[0] ?? null,
    [activePeriodNumber, weekGrouping.periodInfo],
  )
  const weeklyReport = useWeeklyReport(projectId, reportMonthKey, activePeriod)

  const lineOptions = useMemo(() => {
    if (activeLines.length > 0) {
      return activeLines.map((line) => ({
        lineNumber: line.lineNumber,
        label: `LINE ${String(line.lineNumber).padStart(2, "0")}`,
      }))
    }

    return weeklyReport.autoData.summaryByLine.map((line) => ({
      lineNumber: line.lineNumber,
      label: buildLineLabel(line.lineNumber),
    }))
  }, [activeLines, weeklyReport.autoData.summaryByLine])

  useEffect(() => {
    if (weekGrouping.periodInfo.length === 0) {
      setActivePeriodNumber(null)
      return
    }
    setActivePeriodNumber((prev) => prev ?? weekGrouping.periodInfo[0]?.periodNumber ?? null)
  }, [weekGrouping.periodInfo])

  useEffect(() => {
    if (lineOptions.length === 0) {
      setSelectedLineNumber(null)
      return
    }
    setSelectedLineNumber((prev) => (
      prev !== null && lineOptions.some((item) => item.lineNumber === prev)
        ? prev
        : lineOptions[0]?.lineNumber ?? null
    ))
  }, [lineOptions])

  const activeSummary = useMemo(
    () => weeklyReport.autoData.summaryByLine.find((line) => line.lineNumber === selectedLineNumber) ?? null,
    [selectedLineNumber, weeklyReport.autoData.summaryByLine],
  )
  const activeLineLabel = lineOptions.find((item) => item.lineNumber === selectedLineNumber)?.label ?? "Pilih line"
  const activeLineAnalysis = selectedLineNumber !== null
    ? weeklyReport.values.analisaOee.perLine[String(selectedLineNumber)]
    : undefined
  const activeDowntimeRows = weeklyReport.autoData.downtimeReferenceRows.filter((row) => row.line === selectedLineNumber)

  const exportExcel = async () => {
    if (!activePeriod) return
    setIsExportingExcel(true)
    try {
      const ExcelJS = await import("exceljs")
      const workbook = new ExcelJS.Workbook()
      const worksheet = workbook.addWorksheet("Pencapaian OEE", {
        views: [{ state: "frozen", ySplit: 2, topLeftCell: "A3", activeCell: "A3" }],
      })

      worksheet.addRow(["Weekly Report - Pencapaian OEE"])
      worksheet.addRow([`${reportMonthKey} / ${activePeriod.label} / ${activeLineLabel}`])
      worksheet.addRow([])
      worksheet.addRow(["Line", "AR", "PR", "QR", "OEE", "Downtime (Menit)"])
      buildSummaryRows(weeklyReport.autoData.summaryByLine).forEach((row) => worksheet.addRow(row))

      worksheet.getRow(4).font = { bold: true, color: { argb: "FFFFFFFF" } }
      worksheet.getRow(4).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1D4ED8" } }
      worksheet.columns = [
        { width: 16 },
        { width: 12 },
        { width: 12 },
        { width: 12 },
        { width: 12 },
        { width: 18 },
      ]

      const detailStartRow = worksheet.rowCount + 3
      worksheet.getCell(`A${detailStartRow}`).value = `Analisa ${activeLineLabel}`
      worksheet.getCell(`A${detailStartRow}`).font = { bold: true, size: 12 }
      worksheet.addRow(["AS IS", activeLineAnalysis?.asIs ?? ""])
      worksheet.addRow(["Pola Masalah", activeLineAnalysis?.polaMasalah ?? ""])
      worksheet.addRow(["Corrective Action", activeLineAnalysis?.correctiveAction ?? ""])
      worksheet.addRow(["Preventive Action", activeLineAnalysis?.preventiveAction ?? ""])
      worksheet.getColumn(2).width = 60

      const buffer = await workbook.xlsx.writeBuffer()
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      })
      const url = window.URL.createObjectURL(blob)
      const anchor = document.createElement("a")
      anchor.href = url
      anchor.download = `weekly-oee-${reportMonthKey}-${activePeriod.label.toLowerCase()}.xlsx`
      anchor.click()
      window.URL.revokeObjectURL(url)
    } finally {
      setIsExportingExcel(false)
    }
  }

  const exportCsv = () => {
    if (!activePeriod) return
    setIsExportingCsv(true)
    try {
      const csv = buildSanitizedCsv(buildCsvRows({
        monthKey: reportMonthKey,
        periodLabel: activePeriod.label,
        lineLabel: activeLineLabel,
        summaryRows: buildSummaryRows(weeklyReport.autoData.summaryByLine),
        asIs: activeLineAnalysis?.asIs ?? "",
        polaMasalah: activeLineAnalysis?.polaMasalah ?? "",
        correctiveAction: activeLineAnalysis?.correctiveAction ?? "",
        preventiveAction: activeLineAnalysis?.preventiveAction ?? "",
      }))

      downloadTextFile(
        `weekly-oee-${reportMonthKey}-${activePeriod.label.toLowerCase()}.csv`,
        csv,
        "text/csv;charset=utf-8",
      )
    } finally {
      setIsExportingCsv(false)
    }
  }

  const exportPdf = async () => {
    if (!activePeriod) return
    setIsExportingPdf(true)
    try {
      const blob = await pdf(
        <WeeklyReportPdfDocument
          monthKey={reportMonthKey}
          periodLabel={activePeriod.label}
          summaryRows={buildSummaryRows(weeklyReport.autoData.summaryByLine)}
          lineLabel={activeLineLabel}
          asIs={activeLineAnalysis?.asIs ?? ""}
          polaMasalah={activeLineAnalysis?.polaMasalah ?? ""}
          correctiveAction={activeLineAnalysis?.correctiveAction ?? ""}
          preventiveAction={activeLineAnalysis?.preventiveAction ?? ""}
        />,
      ).toBlob()

      const url = window.URL.createObjectURL(blob)
      const anchor = document.createElement("a")
      anchor.href = url
      anchor.download = `weekly-oee-${reportMonthKey}-${activePeriod.label.toLowerCase()}.pdf`
      anchor.click()
      window.URL.revokeObjectURL(url)
    } finally {
      setIsExportingPdf(false)
    }
  }

  if (!reportMonthKey) {
    return (
      <Card className="border-dashed">
        <CardContent className="p-6 text-sm text-muted-foreground">
          Pilih bulan laporan terlebih dahulu untuk membuka weekly report.
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
            <div className="space-y-1">
              <CardTitle className="text-base sm:text-lg">Weekly Report</CardTitle>
              <CardDescription>
                Ringkasan mingguan berbasis konfigurasi week grouping global. Fokus phase awal: Pencapaian OEE.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {weeklyReport.weekKey ? <Badge variant="outline">{weeklyReport.weekKey}</Badge> : null}
              {weeklyReport.updatedAt ? <span>Auto-save: {weeklyReport.updatedAt.toLocaleString("id-ID")}</span> : <span>Belum pernah disimpan</span>}
              {weeklyReport.updatedByName ? <span>oleh {weeklyReport.updatedByName}</span> : null}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(240px,0.85fr)] xl:grid-cols-[minmax(0,1fr)_minmax(220px,220px)_minmax(220px,220px)]">
            <div className="space-y-2">
              <Label className="text-sm font-medium">Periode</Label>
              <div className="flex flex-wrap gap-2">
                {weekGrouping.periodInfo.length === 0 ? (
                  <div className="rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground">Belum ada period untuk bulan ini.</div>
                ) : (
                  weekGrouping.periodInfo.map((period) => (
                    <Button
                      key={period.periodNumber}
                      type="button"
                      size="sm"
                      variant={activePeriodNumber === period.periodNumber ? "default" : "outline"}
                      className="min-w-20"
                      onClick={() => setActivePeriodNumber(period.periodNumber)}
                    >
                      {period.label}
                    </Button>
                  ))
                )}
              </div>
              {activePeriod ? (
                <p className="text-xs text-muted-foreground">{activePeriod.startDateKey} s/d {activePeriod.endDateKey} • {activePeriod.dayCount} hari</p>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="weekly-line-select" className="text-sm font-medium">Line</Label>
              <Select
                value={selectedLineNumber !== null ? String(selectedLineNumber) : undefined}
                onValueChange={(value) => setSelectedLineNumber(Number(value))}
                disabled={lineOptions.length === 0}
              >
                <SelectTrigger id="weekly-line-select">
                  <SelectValue placeholder="Pilih line" />
                </SelectTrigger>
                <SelectContent>
                  {lineOptions.map((line) => (
                    <SelectItem key={line.lineNumber} value={String(line.lineNumber)}>{line.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end xl:grid-cols-1 xl:justify-stretch">
              <Button type="button" variant="outline" onClick={() => void exportExcel()} disabled={!activePeriod || isExportingExcel} className="w-full xl:w-auto">
                {isExportingExcel ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Download className="mr-1.5 h-4 w-4" />}Excel
              </Button>
              <Button type="button" variant="outline" onClick={exportCsv} disabled={!activePeriod || isExportingCsv} className="w-full xl:w-auto">
                {isExportingCsv ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Download className="mr-1.5 h-4 w-4" />}CSV
              </Button>
              <Button type="button" variant="outline" onClick={() => void exportPdf()} disabled={!activePeriod || isExportingPdf} className="w-full xl:w-auto">
                {isExportingPdf ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <FileText className="mr-1.5 h-4 w-4" />}PDF
              </Button>
            </div>
          </div>

          {weeklyReport.loading ? (
            <div className="flex items-center gap-2 rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />Memuat data weekly report...
            </div>
          ) : null}
          {weeklyReport.saveError ? (
            <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              {weeklyReport.saveError}
            </div>
          ) : null}
          {weeklyReport.saving ? (
            <div className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-sm text-primary">
              Menyimpan perubahan weekly report...
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Tabs value={activeSubTab} onValueChange={(value) => setActiveSubTab(value as WeeklySubTab)} className="space-y-4">
        {isMobile ? (
          <Select value={activeSubTab} onValueChange={(value) => setActiveSubTab(value as WeeklySubTab)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {WEEKLY_SUB_TABS.map((item) => (
                <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <TabsList className="flex h-auto w-full justify-start gap-2 overflow-x-auto rounded-lg bg-muted/60 p-1">
            {WEEKLY_SUB_TABS.map((item) => (
              <TabsTrigger key={item.value} value={item.value} className="h-9 whitespace-nowrap rounded-md px-3 text-xs md:text-sm">
                {item.label}
              </TabsTrigger>
            ))}
          </TabsList>
        )}

        <TabsContent value="achievement"><PlaceholderPanel label="Pencapaian Hasil" /></TabsContent>
        <TabsContent value="bs-bb"><PlaceholderPanel label="BS Bahan Baku" /></TabsContent>
        <TabsContent value="bs-bk"><PlaceholderPanel label="BS Bahan Kemas" /></TabsContent>
        <TabsContent value="mpp"><PlaceholderPanel label="MPP / Ratio TK" /></TabsContent>
        <TabsContent value="oee">
          <WeeklyReportOeeSubTab
            selectedLineNumber={selectedLineNumber}
            lineLabel={activeLineLabel}
            summaryLines={weeklyReport.autoData.summaryByLine}
            activeSummary={activeSummary}
            downtimeRows={activeDowntimeRows}
            asIs={activeLineAnalysis?.asIs ?? ""}
            kendala={activeLineAnalysis?.kendala ?? []}
            polaMasalah={activeLineAnalysis?.polaMasalah ?? ""}
            correctiveAction={activeLineAnalysis?.correctiveAction ?? ""}
            preventiveAction={activeLineAnalysis?.preventiveAction ?? ""}
            onFieldChange={(field, value) => {
              if (selectedLineNumber === null) return
              weeklyReport.updateLineAnalysisField(selectedLineNumber, field, value)
            }}
            onAddKendala={() => {
              if (selectedLineNumber === null) return
              weeklyReport.addKendala(selectedLineNumber)
            }}
            onUpdateKendala={(kendalaId, field, value) => {
              if (selectedLineNumber === null) return
              weeklyReport.updateKendala(selectedLineNumber, kendalaId, field, value)
            }}
            onRemoveKendala={(kendalaId) => {
              if (selectedLineNumber === null) return
              weeklyReport.removeKendala(selectedLineNumber, kendalaId)
            }}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}
