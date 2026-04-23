"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import * as XLSX from "xlsx-js-style"
import { Database, FileSpreadsheet, Loader2, Rows3 } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { subscribeMppTkByMonth, type MppTkSavedDocument } from "@/features/production-flow/data/mpp-tk-firestore"
import { VirtualizedGrid } from "@/features/production-flow/ui/components/virtualized-grid"
import {
  buildDateFormattedAoA,
  buildSanitizedCsv,
  computeAutoFitColumnWidths,
  downloadTextFile,
  pxToWch,
  sanitizeSheetNameForExcel,
  type Density,
  type HeaderMode,
} from "@/features/production-flow/ui/lib/dashboard-utils"
import {
  DATE_DISPLAY_MODE_OPTIONS,
  formatDateTimeIndonesia,
  type DateDisplayMode,
} from "@/features/production-flow/ui/lib/date-display"
import { buildLightweightSheetPreviewModel } from "@/features/production-flow/ui/lib/lightweight-sheet-preview"
import { buildMppTkDisplayModel } from "@/features/production-flow/ui/lib/mpp-tk-display"

interface MppTkProcessingTabProps {
  projectId: string
  reportMonthKey: string
}

function buildExportFileBaseName(): string {
  return "MPP TK"
}

function getTotalLineCount(aoa: (string | number | boolean | Date | null)[][] | null): number {
  if (!aoa) return 0
  return aoa.slice(3).filter((row) => String(row[0] ?? "").startsWith("TOTAL LINE ")).length
}

function getSummaryRowCount(aoa: (string | number | boolean | Date | null)[][] | null, label: string): number {
  if (!aoa) return 0
  return aoa.slice(3).filter((row) => String(row[0] ?? "") === label).length
}

function isAmberRow(label: string): boolean {
  return label === "TKL In Line" || label === "TKL Alokasi" || label === "TKL Total"
}

function isVioletRow(label: string): boolean {
  return label === "Borongan In Line" || label === "Borongan Alokasi" || label === "Borongan Total"
}

function isAmberGrandTotalRow(label: string): boolean {
  return label === "TOTAL TKL In Line" || label === "TOTAL TKL Alokasi" || label === "TOTAL TKL"
}

function isVioletGrandTotalRow(label: string): boolean {
  return label === "TOTAL Borongan In Line" || label === "TOTAL Borongan Alokasi" || label === "TOTAL Borongan"
}

export function MppTkProcessingTab({ projectId, reportMonthKey }: MppTkProcessingTabProps) {
  const snapshotKey = reportMonthKey ? `${projectId}:${reportMonthKey}` : ""
  const [mppTkData, setMppTkData] = useState<MppTkSavedDocument | null>(null)
  const [mppTkSnapshotKey, setMppTkSnapshotKey] = useState("")
  const [density, setDensity] = useState<Density>("compact")
  const [headerMode, setHeaderMode] = useState<HeaderMode>("excel")
  const [dateDisplayMode, setDateDisplayMode] = useState<DateDisplayMode>("day")
  const [jumpRowInput, setJumpRowInput] = useState("1")
  const [jumpColInput, setJumpColInput] = useState("1")
  const [columnWidths, setColumnWidths] = useState<number[]>([])
  const [isAutoFitting, setIsAutoFitting] = useState(false)
  const [isExportingCsv, setIsExportingCsv] = useState(false)
  const [isExportingExcel, setIsExportingExcel] = useState(false)

  useEffect(() => {
    if (!reportMonthKey) return

    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    const unsubscribe = subscribeMppTkByMonth(
      projectId,
      reportMonthKey,
      (data) => {
        setMppTkData(data)
        setMppTkSnapshotKey(currentSnapshotKey)
      },
      () => {
        setMppTkData(null)
        setMppTkSnapshotKey(currentSnapshotKey)
      },
    )

    return unsubscribe
  }, [projectId, reportMonthKey])

  const scopedData = useMemo(
    () => (mppTkSnapshotKey === snapshotKey ? mppTkData : null),
    [mppTkData, mppTkSnapshotKey, snapshotKey],
  )
  const loading = Boolean(snapshotKey) && mppTkSnapshotKey !== snapshotKey
  const displayModel = useMemo(() => buildMppTkDisplayModel(scopedData?.aoa ?? null), [scopedData])
  const displayAoa = displayModel.displayAoa
  const previewModel = useMemo(
    () => (displayAoa ? buildLightweightSheetPreviewModel(displayAoa, "Pengolahan MPP TK") : { preview: null, tableModel: null }),
    [displayAoa],
  )

  const totalDataRows = Math.max(0, (scopedData?.aoa.length ?? 0) - 3)
  const totalTklInlineRows = getSummaryRowCount(displayAoa, "TKL In Line")
  const totalBoronganInlineRows = getSummaryRowCount(displayAoa, "Borongan In Line")
  const totalTklAlokasiRows = getSummaryRowCount(displayAoa, "TKL Alokasi")
  const totalBoronganAlokasiRows = getSummaryRowCount(displayAoa, "Borongan Alokasi")
  const totalTklRows = getSummaryRowCount(displayAoa, "TKL Total")
  const totalBoronganRows = getSummaryRowCount(displayAoa, "Borongan Total")
  const totalGrandTklRows = getSummaryRowCount(displayAoa, "TOTAL TKL")
  const totalGrandBoronganRows = getSummaryRowCount(displayAoa, "TOTAL Borongan")
  const totalLineRows = getTotalLineCount(displayAoa)
  const savedAtLabel = scopedData?.savedAt ? formatDateTimeIndonesia(scopedData.savedAt) : "-"
  const savedByLabel = scopedData?.savedBy?.fullName ?? scopedData?.savedBy?.uid ?? "-"
  const effectiveColumnWidths = columnWidths.length === (displayAoa?.[0]?.length ?? 0) ? columnWidths : []

  const getRowClassName = useCallback(
    (rowIndex: number): string => {
      const firstCell = String(displayAoa?.[rowIndex]?.[0] ?? "")
      if (rowIndex <= 1) return "bg-slate-50 font-semibold dark:bg-slate-900/50"
      if (rowIndex === 2) return "bg-slate-100 font-semibold dark:bg-slate-900/70"
      if (firstCell === "TOTAL") return "bg-blue-200 font-semibold dark:bg-blue-900/60"
      if (isAmberGrandTotalRow(firstCell)) return "bg-amber-200 font-semibold dark:bg-amber-900/45"
      if (isVioletGrandTotalRow(firstCell)) return "bg-violet-200 font-semibold dark:bg-violet-900/45"
      if (isAmberRow(firstCell)) return "bg-amber-100 font-medium dark:bg-amber-900/30"
      if (isVioletRow(firstCell)) return "bg-violet-100 font-medium dark:bg-violet-900/30"
      if (firstCell.startsWith("TOTAL LINE ")) return "bg-blue-100 font-medium dark:bg-blue-900/40"
      return ""
    },
    [displayAoa],
  )

  async function handleAutoFit() {
    if (!previewModel.preview || !previewModel.tableModel) return

    setIsAutoFitting(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    const widths = await computeAutoFitColumnWidths(
      previewModel.preview,
      previewModel.tableModel,
      density,
      () => {},
      headerMode,
      dateDisplayMode,
    )
    setColumnWidths(widths)
    setIsAutoFitting(false)
  }

  async function handleExportCsv() {
    if (!displayAoa) return

    setIsExportingCsv(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    const csv = buildSanitizedCsv(displayAoa, dateDisplayMode)
    downloadTextFile(`${buildExportFileBaseName()}.csv`, `\uFEFF${csv}`, "text/csv;charset=utf-8")
    setIsExportingCsv(false)
    toast.success("CSV Pengolahan MPP TK berhasil di-export")
  }

  async function handleExportExcel() {
    if (!displayAoa) return

    setIsExportingExcel(true)
    await new Promise((resolve) => setTimeout(resolve, 50))

    const workbook = XLSX.utils.book_new()
    const exportAoa = buildDateFormattedAoA(displayAoa, dateDisplayMode)
    const worksheet = XLSX.utils.aoa_to_sheet(exportAoa)
    const rows = exportAoa.length
    const cols = exportAoa[0]?.length ?? 0

    worksheet["!freeze"] = { xSplit: 3, ySplit: 3 }
    worksheet["!cols"] = (effectiveColumnWidths.length > 0 ? effectiveColumnWidths : Array.from({ length: cols }, () => 120)).map((width) => ({ wch: pxToWch(width) }))

    for (let rowIndex = 0; rowIndex < rows; rowIndex += 1) {
      const firstCell = String(displayAoa[rowIndex]?.[0] ?? "")
      const isHeaderLight = rowIndex <= 1
      const isHeaderMedium = rowIndex === 2
      const isTotal = firstCell === "TOTAL"
      const isTotalTkl = isAmberGrandTotalRow(firstCell)
      const isTotalBorongan = isVioletGrandTotalRow(firstCell)
      const isTkl = isAmberRow(firstCell)
      const isBorongan = isVioletRow(firstCell)
      const isSubtotal = firstCell.startsWith("TOTAL LINE ")

      for (let colIndex = 0; colIndex < cols; colIndex += 1) {
        const address = XLSX.utils.encode_cell({ r: rowIndex, c: colIndex })
        const cell = worksheet[address]
        if (!cell) continue

        cell.s = {
          border: {
            top: { style: "thin", color: { rgb: "B0B0B0" } },
            bottom: { style: "thin", color: { rgb: "B0B0B0" } },
            left: { style: "thin", color: { rgb: "B0B0B0" } },
            right: { style: "thin", color: { rgb: "B0B0B0" } },
          },
          alignment: { horizontal: "center", vertical: "center", wrapText: true },
          font: {
            bold: isHeaderLight || isHeaderMedium || isTotalTkl || isTotalBorongan || isTkl || isBorongan || isSubtotal || isTotal,
            color: { rgb: "1E3A5F" },
          },
          fill: isHeaderLight
            ? { patternType: "solid", fgColor: { rgb: "EBF5FF" } }
            : isHeaderMedium
              ? { patternType: "solid", fgColor: { rgb: "DBEAFE" } }
              : isTotal
                ? { patternType: "solid", fgColor: { rgb: "BFDBFE" } }
                : isTotalTkl
                  ? { patternType: "solid", fgColor: { rgb: "FDE68A" } }
                  : isTotalBorongan
                    ? { patternType: "solid", fgColor: { rgb: "DDD6FE" } }
                : isTkl
                  ? { patternType: "solid", fgColor: { rgb: "FEF3C7" } }
                  : isBorongan
                    ? { patternType: "solid", fgColor: { rgb: "EDE9FE" } }
                    : isSubtotal
                      ? { patternType: "solid", fgColor: { rgb: "DBEAFE" } }
                      : undefined,
        }
      }
    }

    XLSX.utils.book_append_sheet(workbook, worksheet, sanitizeSheetNameForExcel("Pengolahan MPP TK"))
    XLSX.writeFile(workbook, `${buildExportFileBaseName()}.xlsx`)
    setIsExportingExcel(false)
    toast.success("Excel Pengolahan MPP TK berhasil di-export")
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="flex min-h-[220px] items-center justify-center">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Memuat data MPP TK...
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!displayAoa || !previewModel.preview || !previewModel.tableModel || !scopedData) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Database className="h-4 w-4" />
            Pengolahan MPP TK
          </CardTitle>
          <CardDescription>
            Data MPP TK untuk bulan ini belum tersedia di Rekap Data.
          </CardDescription>
        </CardHeader>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader className="gap-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-1.5">
            <CardTitle className="flex items-center gap-2 text-base">
              <Rows3 className="h-4 w-4" />
              Pengolahan MPP TK
            </CardTitle>
            <CardDescription>
              Menampilkan tabel MPP TK dengan subtotal per line dan total keseluruhan seperti pola Plan vs Actual.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary">Month: {reportMonthKey}</Badge>
            <Badge variant="outline">Rows Data: {totalDataRows}</Badge>
            <Badge variant="outline">TKL In Line: {totalTklInlineRows}</Badge>
            <Badge variant="outline">Bor. In Line: {totalBoronganInlineRows}</Badge>
            <Badge variant="outline">TKL Alokasi: {totalTklAlokasiRows}</Badge>
            <Badge variant="outline">Bor. Alokasi: {totalBoronganAlokasiRows}</Badge>
            <Badge variant="outline">TKL: {totalTklRows}</Badge>
            <Badge variant="outline">Borongan: {totalBoronganRows}</Badge>
            <Badge variant="outline">Total TKL: {totalGrandTklRows}</Badge>
            <Badge variant="outline">Total Borongan: {totalGrandBoronganRows}</Badge>
            <Badge variant="outline">Subtotal: {totalLineRows}</Badge>
          </div>
        </div>
        <div className="grid gap-2 text-xs text-muted-foreground sm:grid-cols-2 lg:grid-cols-4">
          <div>Source: {scopedData.metadata.fileName || "MPP TK"}</div>
          <div>Sheet: {scopedData.metadata.sheetName || "Pengolahan MPP TK"}</div>
          <div>Saved At: {savedAtLabel}</div>
          <div>Saved By: {savedByLabel}</div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 rounded-lg border bg-muted/20 p-3 md:grid-cols-2 xl:grid-cols-6">
          <div className="space-y-1">
            <Label className="text-xs">Density</Label>
            <Select value={density} onValueChange={(value) => setDensity(value as Density)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="compact">Compact</SelectItem>
                <SelectItem value="comfortable">Comfortable</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Header</Label>
            <Select value={headerMode} onValueChange={(value) => setHeaderMode(value as HeaderMode)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="excel">Excel</SelectItem>
                <SelectItem value="sequential">Sequential</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Format Tanggal</Label>
            <Select value={dateDisplayMode} onValueChange={(value) => setDateDisplayMode(value as DateDisplayMode)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {DATE_DISPLAY_MODE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Jump Row</Label>
            <Input className="h-8 text-xs" value={jumpRowInput} onChange={(event) => setJumpRowInput(event.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Jump Col</Label>
            <Input className="h-8 text-xs" value={jumpColInput} onChange={(event) => setJumpColInput(event.target.value)} />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={handleAutoFit} disabled={isAutoFitting} className="h-8 gap-1.5 px-3">
            {isAutoFitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            <span className="text-xs">Auto-fit</span>
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setColumnWidths([])} className="h-8 gap-1.5 px-3">
            <span className="text-xs">Reset</span>
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={handleExportCsv} disabled={isExportingCsv} className="h-8 gap-1.5 px-3">
            {isExportingCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
            <span className="text-xs">Export CSV</span>
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={handleExportExcel} disabled={isExportingExcel} className="h-8 gap-1.5 px-3">
            {isExportingExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
            <span className="text-xs">Export Excel</span>
          </Button>
        </div>

        <VirtualizedGrid
          preview={previewModel.preview}
          density={density}
          jumpRowInput={jumpRowInput}
          jumpColInput={jumpColInput}
          headerMode={headerMode}
          dateDisplayMode={dateDisplayMode}
          columnWidths={effectiveColumnWidths}
          tableModel={previewModel.tableModel}
          getRowClassName={getRowClassName}
        />
      </CardContent>
    </Card>
  )
}
