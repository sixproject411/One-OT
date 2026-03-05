"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import * as XLSX from "xlsx-js-style"
import { Database, FileSpreadsheet, Loader2 } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import {
  subscribeBpRekapBsLatest,
  type BpRekapBsSavedDocument,
} from "@/features/production-flow/data/bp-rekap-bs-firestore"
import { type SanitizedSheetPreview } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { VirtualizedGrid } from "@/features/production-flow/ui/components/virtualized-grid"
import {
  buildExportBaseFilename,
  buildSanitizedCsv,
  computeAutoFitColumnWidths,
  downloadTextFile,
  sanitizeSheetNameForExcel,
  type CellValue,
  type Density,
  type HeaderMode,
  type PreviewTableModel,
} from "@/features/production-flow/ui/lib/dashboard-utils"
import {
  filterBpRows,
  injectBpAggregateRows,
  injectBpEstimasiColumn,
  parsePercentValue,
  type BpDisplayMode,
  type BpSectionMode,
} from "@/features/production-flow/ui/lib/bp-bs-processing"

interface BsProcessingTabProps {
  projectId: string
}

export function BsProcessingTab({ projectId }: BsProcessingTabProps) {
  const [bpData, setBpData] = useState<BpRekapBsSavedDocument | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const [density, setDensity] = useState<Density>("compact")
  const [headerMode, setHeaderMode] = useState<HeaderMode>("excel")
  const [jumpRowInput, setJumpRowInput] = useState("")
  const [jumpColInput, setJumpColInput] = useState("")
  const [columnWidths, setColumnWidths] = useState<number[]>([])
  const [isAutoFitting, setIsAutoFitting] = useState(false)
  const [isExportingCsv, setIsExportingCsv] = useState(false)
  const [isExportingExcel, setIsExportingExcel] = useState(false)

  const [hideEmptyRows, setHideEmptyRows] = useState(false)
  const [displayMode, setDisplayMode] = useState<BpDisplayMode>("all")
  const [sectionModeLine, setSectionModeLine] = useState<BpSectionMode>("all")
  const [sectionModeTotal, setSectionModeTotal] = useState<BpSectionMode>("all")

  useEffect(() => {
    const unsub = subscribeBpRekapBsLatest(
      projectId,
      (data) => {
        setBpData(data)
        setIsLoading(false)
      },
      () => {
        setBpData(null)
        setIsLoading(false)
      },
    )

    return unsub
  }, [projectId])

  const sourceAoa = useMemo<CellValue[][]>(() => {
    if (!bpData?.aoa) return []
    return bpData.aoa as CellValue[][]
  }, [bpData])

  const aoaWithEstimasi = useMemo(() => injectBpEstimasiColumn(sourceAoa), [sourceAoa])
  const aoaWithAggregates = useMemo(() => injectBpAggregateRows(aoaWithEstimasi), [aoaWithEstimasi])

  const filteredAoa = useMemo(() => {
    if (aoaWithAggregates.length === 0) return []
    return filterBpRows(aoaWithAggregates, 3, 5, hideEmptyRows, displayMode, sectionModeLine, sectionModeTotal)
  }, [aoaWithAggregates, displayMode, hideEmptyRows, sectionModeLine, sectionModeTotal])

  const hiddenRowCount = Math.max(0, aoaWithAggregates.length - filteredAoa.length)

  const preview = useMemo((): SanitizedSheetPreview | null => {
    if (filteredAoa.length === 0) return null
    const maxRow = filteredAoa.length
    const maxCol = filteredAoa[0]?.length ?? 0
    const worksheet = XLSX.utils.aoa_to_sheet(filteredAoa)
    return {
      sheetName: bpData?.metadata.sheetName || "BP_BS",
      worksheet,
      visibleRows: Array.from({ length: maxRow }, (_, i) => i),
      visibleCols: Array.from({ length: maxCol }, (_, i) => i),
      report: {
        sheetName: bpData?.metadata.sheetName || "BP_BS",
        sourceMaxRow: maxRow,
        sourceMaxCol: maxCol,
        effectiveMaxRow: maxRow,
        hiddenRowsSkipped: 0,
        hiddenColsSkipped: 0,
        rowsWritten: maxRow,
        colsWritten: maxCol,
        emptyRowsDropped: 0,
        errorCellsBlanked: 0,
        cellsWrittenNonEmpty: filteredAoa.reduce((sum, row) => sum + row.filter((cell) => cell !== null && cell !== "").length, 0),
        formulaCellsWithoutCachedValue: 0,
      },
    }
  }, [bpData?.metadata.sheetName, filteredAoa])

  const tableModel = useMemo((): PreviewTableModel | null => {
    if (filteredAoa.length === 0) return null
    return {
      aoa: filteredAoa,
      rowPosByActual: new Map(filteredAoa.map((_, i) => [i, i])),
      colPosByActual: new Map((filteredAoa[0] ?? []).map((_, i) => [i, i])),
    }
  }, [filteredAoa])

  useEffect(() => {
    if (!preview || !tableModel) return
    let cancelled = false

    computeAutoFitColumnWidths(preview, tableModel, density, () => {}, headerMode).then((widths) => {
      if (!cancelled) setColumnWidths(widths)
    })

    return () => {
      cancelled = true
    }
  }, [density, headerMode, preview, tableModel])

  const getRowClassName = useCallback((rowIndex: number) => {
    if (rowIndex <= 1) return "bg-primary/5"
    if (rowIndex === 2) return "bg-primary/10 font-medium"

    const row = filteredAoa[rowIndex] ?? []
    const firstCell = String(row[0] ?? "").trim()
    const itemLabel = String(row[3] ?? "").trim()
    const isBlueTotalItem =
      itemLabel === "Total Pakai" ||
      itemLabel === "Total BS" ||
      itemLabel === "Total % BS (Overall)"

    if (firstCell === "TOTAL") return "bg-blue-200 dark:bg-blue-900/60 font-semibold"
    if (isBlueTotalItem) return "bg-blue-100 dark:bg-blue-900/40 font-medium"
    return ""
  }, [filteredAoa])

  const getCellClassName = useCallback((rowIndex: number, colIndex: number) => {
    if (rowIndex <= 2) {
      const headerVal = filteredAoa[0]?.[colIndex]
      if (typeof headerVal !== "string") return ""
      if (/^P[1-5]$/.test(headerVal)) return "bg-blue-50/70 dark:bg-blue-950/20"
      if (headerVal.startsWith("YTD")) return "bg-green-50/70 dark:bg-green-950/20"
      if (headerVal === "GRAND") return "bg-amber-50/70 dark:bg-amber-950/20"
      return ""
    }

    const row = filteredAoa[rowIndex]
    if (!row || String(row[1] ?? "").trim() !== "%") return ""
    if (colIndex < 5) return ""

    const estimasiValue = parsePercentValue(row[4] ?? null)
    if (estimasiValue === null) return ""
    const actualPercent = parsePercentValue(row[colIndex] ?? null)
    if (actualPercent === null) return ""

    if (actualPercent >= estimasiValue) {
      return "bg-red-100/70 text-red-700 dark:bg-red-950/30 dark:text-red-400"
    }

    return "bg-green-100/70 text-green-700 dark:bg-green-950/30 dark:text-green-400"
  }, [filteredAoa])

  async function handleAutoFit() {
    if (!preview || !tableModel) return
    setIsAutoFitting(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    const widths = await computeAutoFitColumnWidths(preview, tableModel, density, () => {}, headerMode)
    setColumnWidths(widths)
    setIsAutoFitting(false)
  }

  async function handleExportCsv() {
    if (!bpData || filteredAoa.length === 0) return
    setIsExportingCsv(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    const csv = buildSanitizedCsv(filteredAoa)
    const baseFileName = buildExportBaseFilename(bpData.metadata.fileName, `${bpData.metadata.sheetName || "BP_BS"} - Pengolahan BS`)
    downloadTextFile(`${baseFileName}.csv`, `\uFEFF${csv}`, "text/csv;charset=utf-8")
    setIsExportingCsv(false)
    toast.success("CSV berhasil di-export")
  }

  async function handleExportExcel() {
    if (!bpData || filteredAoa.length === 0) return
    setIsExportingExcel(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    const wb = XLSX.utils.book_new()
    const ws = XLSX.utils.aoa_to_sheet(filteredAoa)
    const sheetName = sanitizeSheetNameForExcel(`${bpData.metadata.sheetName || "BP_BS"}_Olah`)
    XLSX.utils.book_append_sheet(wb, ws, sheetName)
    const baseFileName = buildExportBaseFilename(bpData.metadata.fileName, `${bpData.metadata.sheetName || "BP_BS"} - Pengolahan BS`)
    XLSX.writeFile(wb, `${baseFileName}.xlsx`)
    setIsExportingExcel(false)
    toast.success("Excel berhasil di-export")
  }

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16 sm:py-20">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Memuat data Pengolahan BS...</p>
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!bpData) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16 sm:py-20">
          <div className="flex flex-col items-center gap-4 text-center">
            <Database className="h-12 w-12 text-muted-foreground/50" />
            <div className="space-y-1.5">
              <p className="text-base font-medium text-muted-foreground">Data BP Rekap BS belum tersedia</p>
              <p className="max-w-sm text-sm text-muted-foreground/70">
                Simpan data BP Rekap BS di tab Input &rarr; Preview terlebih dahulu.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    )
  }

  const savedAtLabel = bpData.savedAt
    ? new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(bpData.savedAt)
    : "-"
  const savedByLabel = bpData.savedBy?.fullName ?? bpData.savedBy?.uid ?? "-"

  return (
    <Card>
      <CardHeader className="space-y-3 pb-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <CardTitle className="break-words text-sm leading-snug sm:text-base lg:text-lg">Pengolahan BS</CardTitle>
            <CardDescription className="break-words text-[11px] leading-relaxed sm:text-xs">
              {bpData.metadata.fileName ? <>{bpData.metadata.fileName} &mdash; </> : null}
              Disimpan {savedAtLabel} oleh {savedByLabel}
            </CardDescription>
          </div>
        </div>

        <div className="flex flex-wrap gap-1 sm:gap-1.5">
          {bpData.metadata.monthKey ? <Badge variant="secondary" className="text-[10px] sm:text-xs">{bpData.metadata.monthKey}</Badge> : null}
          <Badge variant="secondary" className="text-[10px] sm:text-xs">{bpData.metadata.weekMode === "auto" ? "Auto" : "Custom"}</Badge>
          <Badge variant="outline" className="text-[10px] sm:text-xs">{bpData.metadata.rowCount}&times;{bpData.metadata.colCount}</Badge>
          {bpData.metadata.sheetName ? <Badge variant="outline" className="max-w-[12rem] truncate text-[10px] sm:max-w-none sm:text-xs">{bpData.metadata.sheetName}</Badge> : null}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
            <Label className="text-xs">Jump Row</Label>
            <Input
              className="h-8 min-w-0 text-xs"
              type="text"
              value={jumpRowInput}
              onChange={(event) => setJumpRowInput(event.target.value)}
              placeholder="e.g. 10"
            />
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Jump Col</Label>
            <Input
              className="h-8 min-w-0 text-xs"
              type="text"
              value={jumpColInput}
              onChange={(event) => setJumpColInput(event.target.value)}
              placeholder="e.g. 5"
            />
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Tampilan</Label>
            <Select value={displayMode} onValueChange={(value) => setDisplayMode(value as BpDisplayMode)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua</SelectItem>
                <SelectItem value="values">Nilai saja</SelectItem>
                <SelectItem value="percent">Persentase saja</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Section Line</Label>
            <Select value={sectionModeLine} onValueChange={(value) => setSectionModeLine(value as BpSectionMode)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua</SelectItem>
                <SelectItem value="total">Total saja</SelectItem>
                <SelectItem value="gramasi">Per Gramasi saja</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Section Total</Label>
            <Select value={sectionModeTotal} onValueChange={(value) => setSectionModeTotal(value as BpSectionMode)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua</SelectItem>
                <SelectItem value="total">Total saja</SelectItem>
                <SelectItem value="gramasi">Per Gramasi saja</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-2 self-end pb-1">
            <Switch id="hide-empty-rows-bs-processing" checked={hideEmptyRows} onCheckedChange={setHideEmptyRows} />
            <Label htmlFor="hide-empty-rows-bs-processing" className="cursor-pointer text-xs leading-tight">
              Sembunyikan baris kosong{hiddenRowCount > 0 ? ` (${hiddenRowCount})` : ""}
            </Label>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 sm:gap-2">
          <Button type="button" variant="outline" size="sm" onClick={handleAutoFit} disabled={isAutoFitting} className="h-8 gap-1.5 px-2 sm:px-3">
            {isAutoFitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            <span className="text-xs">Auto-fit</span>
          </Button>

          <Button type="button" variant="outline" size="sm" onClick={() => setColumnWidths([])} className="h-8 gap-1.5 px-2 sm:px-3">
            <span className="text-xs">Reset</span>
          </Button>

          <Button type="button" variant="outline" size="sm" onClick={handleExportCsv} disabled={isExportingCsv} className="h-8 gap-1.5 px-2 sm:px-3">
            {isExportingCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
            <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">CSV</span>
          </Button>

          <Button type="button" variant="outline" size="sm" onClick={handleExportExcel} disabled={isExportingExcel} className="h-8 gap-1.5 px-2 sm:px-3">
            {isExportingExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
            <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">Excel</span>
          </Button>
        </div>

        {preview && tableModel ? (
          <VirtualizedGrid
            preview={preview}
            density={density}
            jumpRowInput={jumpRowInput}
            jumpColInput={jumpColInput}
            headerMode={headerMode}
            columnWidths={columnWidths}
            tableModel={tableModel}
            getRowClassName={getRowClassName}
            getCellClassName={getCellClassName}
          />
        ) : (
          <div className="rounded-lg border border-dashed px-4 py-12 text-center text-sm text-muted-foreground">
            Tidak ada data yang bisa ditampilkan untuk filter saat ini.
          </div>
        )}
      </CardContent>
    </Card>
  )
}
