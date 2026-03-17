"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import * as XLSX from "xlsx-js-style"
import { ArrowLeftRight, Calendar as CalendarIcon, CalendarRange, Columns3, Database, FileSpreadsheet, Loader2 } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { type SanitizedSheetPreview } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { subscribeDowntimeByMonth, type DowntimeSavedDocument } from "@/features/production-flow/data/downtime-firestore"
import { VirtualizedGrid } from "@/features/production-flow/ui/components/virtualized-grid"
import {
  buildDateFormattedAoA,
  buildExportBaseFilename,
  buildSanitizedCsv,
  computeAutoFitColumnWidths,
  downloadTextFile,
  sanitizeSheetNameForExcel,
  type Density,
  type HeaderMode,
  type PreviewTableModel,
} from "@/features/production-flow/ui/lib/dashboard-utils"
import { type DateDisplayMode } from "@/features/production-flow/ui/lib/date-display"
import {
  buildDowntimeFilterRange,
  buildDowntimeProcessingAoA,
  buildDowntimeProcessingRows,
  filterDowntimeProcessingRows,
  getDowntimeLineOptions,
} from "@/features/production-flow/ui/lib/downtime-processing"

interface DowntimeProcessingTabProps {
  projectId: string
  reportMonthKey: string
  activeLineNumbers: Set<number>
}

function parseDateInput(value: string): Date | undefined {
  if (!value) return undefined
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return undefined

  const year = Number(match[1])
  const monthIndex = Number(match[2]) - 1
  const day = Number(match[3])
  const parsed = new Date(year, monthIndex, day)

  if (parsed.getFullYear() !== year || parsed.getMonth() !== monthIndex || parsed.getDate() !== day) {
    return undefined
  }

  return parsed
}

function formatDateInput(date: Date | undefined): string {
  if (!date) return ""
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

function formatDateButtonLabel(value: string): string {
  const date = parseDateInput(value)
  if (!date) return "Pilih tanggal"
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date)
}

function buildPreviewFromAoa(aoa: (string | number | null)[][]): {
  preview: SanitizedSheetPreview
  tableModel: PreviewTableModel
} {
  const worksheet = XLSX.utils.aoa_to_sheet(aoa)
  const rowCount = aoa.length
  const colCount = aoa.reduce((max, row) => Math.max(max, row.length), 0)
  const visibleRows = Array.from({ length: rowCount }, (_, index) => index)
  const visibleCols = Array.from({ length: colCount }, (_, index) => index)
  const rowPosByActual = new Map<number, number>()
  const colPosByActual = new Map<number, number>()

  visibleRows.forEach((actual, pos) => rowPosByActual.set(actual, pos))
  visibleCols.forEach((actual, pos) => colPosByActual.set(actual, pos))

  return {
    preview: {
      sheetName: "Downtime Processing",
      worksheet,
      visibleRows,
      visibleCols,
      report: {
        sheetName: "Downtime Processing",
        sourceMaxRow: rowCount,
        sourceMaxCol: colCount,
        effectiveMaxRow: rowCount,
        hiddenRowsSkipped: 0,
        hiddenColsSkipped: 0,
        rowsWritten: rowCount,
        colsWritten: colCount,
        emptyRowsDropped: 0,
        errorCellsBlanked: 0,
        cellsWrittenNonEmpty: aoa.reduce(
          (total, row) => total + row.filter((cell) => cell !== null && cell !== "").length,
          0,
        ),
        formulaCellsWithoutCachedValue: 0,
      },
    },
    tableModel: {
      aoa,
      rowPosByActual,
      colPosByActual,
    },
  }
}

function buildFilteredAoa(
  aoa: (string | number | null)[][],
  visibleColumnIndexes: number[],
): (string | number | null)[][] {
  return aoa.map((row) => visibleColumnIndexes.map((index) => row[index] ?? null))
}

export function DowntimeProcessingTab({ projectId, reportMonthKey, activeLineNumbers }: DowntimeProcessingTabProps) {
  const snapshotKey = reportMonthKey ? `${projectId}:${reportMonthKey}` : ""
  const [documents, setDocuments] = useState<DowntimeSavedDocument[]>([])
  const [documentsSnapshotKey, setDocumentsSnapshotKey] = useState("")
  const [selectedLine, setSelectedLine] = useState("all")
  const [lineStopFilter, setLineStopFilter] = useState<"all" | "with-line-stop" | "without-line-stop">("all")
  const [dateSortOrder, setDateSortOrder] = useState<"asc" | "desc">("asc")
  const [startDate, setStartDate] = useState("")
  const [endDate, setEndDate] = useState("")
  const [isStartDateOpen, setIsStartDateOpen] = useState(false)
  const [isEndDateOpen, setIsEndDateOpen] = useState(false)
  const [isExportingCsv, setIsExportingCsv] = useState(false)
  const [isExportingExcel, setIsExportingExcel] = useState(false)
  const [density, setDensity] = useState<Density>("compact")
  const [headerMode, setHeaderMode] = useState<HeaderMode>("excel")
  const [dateDisplayMode, setDateDisplayMode] = useState<DateDisplayMode>("full")
  const [jumpRowInput, setJumpRowInput] = useState("1")
  const [jumpColInput, setJumpColInput] = useState("1")
  const [columnWidths, setColumnWidths] = useState<number[]>([])
  const [isAutoFitting, setIsAutoFitting] = useState(false)
  const [visibleColumnKeys, setVisibleColumnKeys] = useState<string[]>([])

  useEffect(() => {
    if (!reportMonthKey) {
      setDocuments([])
      setDocumentsSnapshotKey("")
      return () => {}
    }

    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    const unsubscribe = subscribeDowntimeByMonth(
      projectId,
      reportMonthKey,
      (data) => {
        setDocuments(data)
        setDocumentsSnapshotKey(currentSnapshotKey)
      },
      () => {
        setDocuments([])
        setDocumentsSnapshotKey(currentSnapshotKey)
      },
    )

    return unsubscribe
  }, [projectId, reportMonthKey])

  useEffect(() => {
    const nextRange = buildDowntimeFilterRange(reportMonthKey)
    setStartDate(nextRange.startDate)
    setEndDate(nextRange.endDate)
  }, [reportMonthKey])

  const scopedDocuments = useMemo(
    () => (documentsSnapshotKey === snapshotKey ? documents : []),
    [documents, documentsSnapshotKey, snapshotKey],
  )
  const loading = Boolean(snapshotKey) && documentsSnapshotKey !== snapshotKey
  const rows = useMemo(() => buildDowntimeProcessingRows(scopedDocuments), [scopedDocuments])
  const lineOptions = useMemo(() => getDowntimeLineOptions(rows, activeLineNumbers), [activeLineNumbers, rows])

  useEffect(() => {
    if (selectedLine !== "all" && !lineOptions.includes(selectedLine)) {
      setSelectedLine("all")
    }
  }, [lineOptions, selectedLine])

  const filteredRows = useMemo(
    () => filterDowntimeProcessingRows(rows, { line: selectedLine, lineStop: lineStopFilter, startDate, endDate }),
    [endDate, lineStopFilter, rows, selectedLine, startDate],
  )

  const sortedRows = useMemo(
    () =>
      [...filteredRows].sort((left, right) => {
        const dateCompare = left.dateKey.localeCompare(right.dateKey)
        if (dateCompare !== 0) {
          return dateSortOrder === "asc" ? dateCompare : -dateCompare
        }

        if (left.line !== right.line) {
          return left.line - right.line
        }

        if (left.shift !== right.shift) {
          return left.shift - right.shift
        }

        return left.id.localeCompare(right.id)
      }),
    [dateSortOrder, filteredRows],
  )

  const resultAoa = useMemo(() => buildDowntimeProcessingAoA(sortedRows), [sortedRows])
  const totalSheets = useMemo(() => new Set(sortedRows.map((row) => row.sheetName)).size, [sortedRows])
  const totalLineStopMinutes = useMemo(
    () => sortedRows.reduce((total, row) => total + row.lineStopMinutes, 0),
    [sortedRows],
  )
  const rowsWithLineStop = useMemo(
    () => sortedRows.filter((row) => row.lineStop.trim().length > 0).length,
    [sortedRows],
  )
  const averageLineStopMinutes = useMemo(
    () => (rowsWithLineStop > 0 ? Math.round(totalLineStopMinutes / rowsWithLineStop) : 0),
    [rowsWithLineStop, totalLineStopMinutes],
  )
  const columnOptions = useMemo(
    () =>
      (resultAoa[0] ?? []).map((header, index) => ({
        key: `${index}:${String(header)}`,
        label: String(header),
        index,
      })),
    [resultAoa],
  )
  const visibleColumns = useMemo(() => {
    const keySet = new Set(visibleColumnKeys)
    return columnOptions.filter((column) => keySet.has(column.key))
  }, [columnOptions, visibleColumnKeys])
  const displayAoa = useMemo(() => buildFilteredAoa(resultAoa, visibleColumns.map((column) => column.index)), [resultAoa, visibleColumns])
  const gridData = useMemo(() => {
    if (filteredRows.length === 0) {
      return { preview: null, tableModel: null }
    }

    return buildPreviewFromAoa(displayAoa)
  }, [displayAoa, filteredRows.length])
  const filterRange = useMemo(() => buildDowntimeFilterRange(reportMonthKey), [reportMonthKey])
  const startDateValue = useMemo(() => parseDateInput(startDate), [startDate])
  const endDateValue = useMemo(() => parseDateInput(endDate), [endDate])
  const minFilterDate = useMemo(() => parseDateInput(filterRange.startDate), [filterRange.startDate])
  const maxFilterDate = useMemo(() => parseDateInput(filterRange.endDate), [filterRange.endDate])

  useEffect(() => {
    if (columnOptions.length === 0) {
      if (visibleColumnKeys.length > 0) {
        setVisibleColumnKeys([])
      }
      return
    }

    const validKeys = new Set(columnOptions.map((column) => column.key))
    const nextKeys = visibleColumnKeys.filter((key) => validKeys.has(key))

    if (nextKeys.length === 0) {
      setVisibleColumnKeys(columnOptions.map((column) => column.key))
      return
    }

    if (nextKeys.length !== visibleColumnKeys.length) {
      setVisibleColumnKeys(nextKeys)
    }
  }, [columnOptions, visibleColumnKeys])

  useEffect(() => {
    setColumnWidths([])
    setJumpRowInput("1")
    setJumpColInput("1")
  }, [reportMonthKey, selectedLine, lineStopFilter, startDate, endDate, visibleColumnKeys])

  useEffect(() => {
    if (!gridData.preview || !gridData.tableModel || columnWidths.length > 0) {
      return
    }

    let cancelled = false
    setIsAutoFitting(true)

    computeAutoFitColumnWidths(
      gridData.preview,
      gridData.tableModel,
      density,
      () => {},
      headerMode,
      dateDisplayMode,
    ).then((widths) => {
      if (!cancelled) {
        setColumnWidths(widths)
        setIsAutoFitting(false)
      }
    })

    return () => {
      cancelled = true
    }
  }, [columnWidths.length, dateDisplayMode, density, gridData, headerMode])

  const handleResetFilters = useCallback(() => {
    setSelectedLine("all")
    setLineStopFilter("all")
    setDateSortOrder("asc")
    setStartDate(filterRange.startDate)
    setEndDate(filterRange.endDate)
  }, [filterRange.endDate, filterRange.startDate])

  const handleAutoFit = useCallback(async () => {
    if (!gridData.preview || !gridData.tableModel) {
      return
    }

    setIsAutoFitting(true)
    const widths = await computeAutoFitColumnWidths(
      gridData.preview,
      gridData.tableModel,
      density,
      () => {},
      headerMode,
      dateDisplayMode,
    )
    setColumnWidths(widths)
    setIsAutoFitting(false)
  }, [dateDisplayMode, density, gridData, headerMode])

  const handleExportCsv = useCallback(async () => {
    if (filteredRows.length === 0 || isExportingCsv) {
      return
    }

    setIsExportingCsv(true)
    try {
      const csv = buildSanitizedCsv(resultAoa, "full")
      downloadTextFile(buildExportBaseFilename(`downtime-processing-${reportMonthKey}`, selectedLine === "all" ? "all-lines" : `line-${selectedLine}`) + ".csv", `\uFEFF${csv}`, "text/csv;charset=utf-8")
      toast.success("CSV downtime berhasil diexport")
    } finally {
      setIsExportingCsv(false)
    }
  }, [filteredRows.length, isExportingCsv, reportMonthKey, resultAoa, selectedLine])

  const handleExportExcel = useCallback(async () => {
    if (filteredRows.length === 0 || isExportingExcel) {
      return
    }

    setIsExportingExcel(true)
    try {
      const workbook = XLSX.utils.book_new()
      const worksheet = XLSX.utils.aoa_to_sheet(buildDateFormattedAoA(resultAoa, "full"))
      XLSX.utils.book_append_sheet(workbook, worksheet, sanitizeSheetNameForExcel("Downtime Processing"))
      XLSX.writeFile(
        workbook,
        buildExportBaseFilename(`downtime-processing-${reportMonthKey}`, selectedLine === "all" ? "all-lines" : `line-${selectedLine}`) + ".xlsx",
      )
      toast.success("Excel downtime berhasil diexport")
    } finally {
      setIsExportingExcel(false)
    }
  }, [filteredRows.length, isExportingExcel, reportMonthKey, resultAoa, selectedLine])

  const handleVisibleColumnChange = useCallback((columnKey: string, checked: boolean) => {
    setVisibleColumnKeys((current) => {
      if (checked) {
        return current.includes(columnKey) ? current : columnOptions.filter((column) => current.includes(column.key) || column.key === columnKey).map((column) => column.key)
      }

      if (current.length <= 1) {
        toast.error("Minimal satu kolom harus tetap tampil")
        return current
      }

      return current.filter((key) => key !== columnKey)
    })
  }, [columnOptions])

  const handleShowAllColumns = useCallback(() => {
    setVisibleColumnKeys(columnOptions.map((column) => column.key))
  }, [columnOptions])

  const handleHideAllColumns = useCallback(() => {
    if (columnOptions.length === 0) {
      return
    }

    const firstColumnKey = columnOptions[0]?.key
    if (!firstColumnKey) {
      return
    }

    setVisibleColumnKeys([firstColumnKey])
    toast.success(`Semua kolom disembunyikan kecuali ${columnOptions[0]?.label}`)
  }, [columnOptions])

  const handleCopyCell = useCallback(async (rowIndex: number, colIndex: number) => {
    if (rowIndex <= 0) {
      return
    }

    const cell = displayAoa[rowIndex]?.[colIndex]
    if (cell === undefined) {
      return
    }

    const headerLabel = String(displayAoa[0]?.[colIndex] ?? `Kolom ${colIndex + 1}`)
    const clipboardText = cell === null ? "" : String(cell)

    try {
      await navigator.clipboard.writeText(clipboardText)
      toast.success(`Isi cell ${headerLabel} berhasil disalin`)
    } catch {
      toast.error("Gagal menyalin isi cell")
    }
  }, [displayAoa])

  const handleCopyRow = useCallback(async (rowIndex: number) => {
    if (rowIndex <= 0) {
      return
    }

    const row = displayAoa[rowIndex]
    if (!row || row.length === 0) {
      return
    }

    const clipboardText = row.map((cell) => (cell === null || cell === undefined ? "" : String(cell))).join("\t")

    try {
      await navigator.clipboard.writeText(clipboardText)
      toast.success(`Baris ${rowIndex} berhasil disalin ke clipboard`)
    } catch {
      toast.error("Gagal menyalin baris ke clipboard")
    }
  }, [displayAoa])

  const getCopyableRowClassName = useCallback(
    (rowIndex: number) =>
      rowIndex > 0
        ? "cursor-copy transition-colors hover:bg-emerald-50 active:bg-emerald-100"
        : "",
    [],
  )

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Memuat data downtime...</p>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="space-y-2">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <CardTitle className="text-base sm:text-lg">Pengolahan Downtime</CardTitle>
              <CardDescription>
                Filter data downtime berdasarkan line dan rentang tanggal pada bulan laporan aktif.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary">{rows.length} data sumber</Badge>
              <Badge variant="outline">{filteredRows.length} hasil filter</Badge>
              <Badge variant="outline">{totalSheets} sheet</Badge>
              <Badge variant="outline">{totalLineStopMinutes} menit stop</Badge>
              <Badge variant="outline">{visibleColumns.length} kolom tampil</Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
            <div className="min-w-0 space-y-1">
              <Label className="text-xs">Line</Label>
              <Select value={selectedLine} onValueChange={setSelectedLine}>
                <SelectTrigger className="h-9 min-w-0 w-full text-xs sm:text-sm">
                  <SelectValue placeholder="Pilih line" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua line</SelectItem>
                  {lineOptions.map((line) => (
                    <SelectItem key={line} value={line}>
                      LINE{line.padStart(2, "0")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-0 space-y-1">
              <Label className="text-xs">Line Stop</Label>
              <Select value={lineStopFilter} onValueChange={(value) => setLineStopFilter(value as "all" | "with-line-stop" | "without-line-stop")}>
                <SelectTrigger className="h-9 min-w-0 w-full text-xs sm:text-sm">
                  <SelectValue placeholder="Pilih filter line stop" />
                </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Semua</SelectItem>
                  <SelectItem value="with-line-stop">Stop Line &gt; 0 Menit</SelectItem>
                  <SelectItem value="without-line-stop">Stop Line = 0 Menit</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            <div className="min-w-0 space-y-1">
              <Label className="text-xs">Urutan Tanggal</Label>
              <Select value={dateSortOrder} onValueChange={(value) => setDateSortOrder(value as "asc" | "desc")}>
                <SelectTrigger className="h-9 min-w-0 w-full text-xs sm:text-sm">
                  <SelectValue placeholder="Pilih urutan tanggal" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="asc">Terkecil ke Besar</SelectItem>
                  <SelectItem value="desc">Terbesar ke Kecil</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-0 space-y-1">
              <Label className="text-xs">Tanggal Mulai</Label>
              <Popover open={isStartDateOpen} onOpenChange={setIsStartDateOpen}>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="h-9 min-w-0 w-full justify-start text-left text-xs font-normal sm:text-sm">
                    <CalendarIcon className="mr-2 h-4 w-4 shrink-0" />
                    <span className="truncate">{formatDateButtonLabel(startDate)}</span>
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={startDateValue}
                    defaultMonth={startDateValue ?? minFilterDate}
                    disabled={(date) => {
                      if (minFilterDate && date < minFilterDate) return true
                      if (maxFilterDate && date > maxFilterDate) return true
                      if (endDateValue && date > endDateValue) return true
                      return false
                    }}
                    onSelect={(value) => {
                      if (!value) return
                      setStartDate(formatDateInput(value))
                      setIsStartDateOpen(false)
                    }}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>
            <div className="min-w-0 space-y-1">
              <Label className="text-xs">Tanggal Akhir</Label>
              <Popover open={isEndDateOpen} onOpenChange={setIsEndDateOpen}>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="h-9 min-w-0 w-full justify-start text-left text-xs font-normal sm:text-sm">
                    <CalendarIcon className="mr-2 h-4 w-4 shrink-0" />
                    <span className="truncate">{formatDateButtonLabel(endDate)}</span>
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={endDateValue}
                    defaultMonth={endDateValue ?? startDateValue ?? minFilterDate}
                    disabled={(date) => {
                      if (minFilterDate && date < minFilterDate) return true
                      if (maxFilterDate && date > maxFilterDate) return true
                      if (startDateValue && date < startDateValue) return true
                      return false
                    }}
                    onSelect={(value) => {
                      if (!value) return
                      setEndDate(formatDateInput(value))
                      setIsEndDateOpen(false)
                    }}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>
            <div className="flex min-w-0 items-end gap-2 md:col-span-2 xl:col-span-3 2xl:col-span-1">
              <Button type="button" variant="outline" onClick={handleResetFilters} className="h-9 w-full text-xs sm:text-sm">
                Reset Filter
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-2 rounded-lg border border-dashed p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2">
              <CalendarRange className="mt-0.5 h-4 w-4 text-muted-foreground" />
              <p className="text-xs text-muted-foreground sm:text-sm">
                Menampilkan data downtime bulan <span className="font-medium text-foreground">{reportMonthKey || "-"}</span>
                {selectedLine !== "all" ? ` untuk LINE${selectedLine.padStart(2, "0")}` : " untuk semua line"}.
                {lineStopFilter === "with-line-stop" ? " Hanya row dengan Stop Line lebih dari 0 menit." : ""}
                {lineStopFilter === "without-line-stop" ? " Hanya row dengan Stop Line 0 menit." : ""}
                {dateSortOrder === "asc" ? " Urutan tanggal dari kecil ke besar." : " Urutan tanggal dari besar ke kecil."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={handleExportCsv} disabled={filteredRows.length === 0 || isExportingCsv} className="h-8 gap-1.5 px-3 text-xs">
                {isExportingCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                CSV
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={handleExportExcel} disabled={filteredRows.length === 0 || isExportingExcel} className="h-8 gap-1.5 px-3 text-xs">
                {isExportingExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                Excel
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <Card className="border-dashed">
              <CardContent className="p-3">
                <p className="text-xs text-muted-foreground">Total Stop Line</p>
                <p className="text-lg font-semibold sm:text-xl">{totalLineStopMinutes} menit</p>
              </CardContent>
            </Card>
            <Card className="border-dashed">
              <CardContent className="p-3">
                <p className="text-xs text-muted-foreground">Row dengan Line Stop</p>
                <p className="text-lg font-semibold sm:text-xl">{rowsWithLineStop}</p>
              </CardContent>
            </Card>
            <Card className="border-dashed">
              <CardContent className="p-3">
                <p className="text-xs text-muted-foreground">Rata-rata per Row Stop</p>
                <p className="text-lg font-semibold sm:text-xl">{averageLineStopMinutes} menit</p>
              </CardContent>
            </Card>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="space-y-1">
          <CardTitle className="text-sm sm:text-base">Hasil Filter Downtime</CardTitle>
          <CardDescription>
            Data mentah yang sesuai dengan line dan rentang tanggal terpilih.
            Klik cell atau nomor baris untuk memilih aksi copy isi cell atau seluruh row.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {scopedDocuments.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed py-12 text-center">
              <Database className="h-10 w-10 text-muted-foreground/50" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-muted-foreground">Belum ada data downtime tersimpan</p>
                <p className="text-xs text-muted-foreground">Simpan data downtime dari tab Input untuk bulan ini terlebih dahulu.</p>
              </div>
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed py-12 text-center">
              <CalendarRange className="h-10 w-10 text-muted-foreground/50" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-muted-foreground">Tidak ada hasil di rentang ini</p>
                <p className="text-xs text-muted-foreground">Coba ubah filter line atau rentang tanggal.</p>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
                <div className="space-y-1">
                  <Label className="text-xs">Density</Label>
                  <Select value={density} onValueChange={(value) => setDensity(value as Density)}>
                    <SelectTrigger className="h-9 text-xs sm:text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="compact">Compact</SelectItem>
                      <SelectItem value="comfortable">Comfortable</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Header</Label>
                  <Select value={headerMode} onValueChange={(value) => setHeaderMode(value as HeaderMode)}>
                    <SelectTrigger className="h-9 text-xs sm:text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="excel">Excel</SelectItem>
                      <SelectItem value="sequential">Sequential</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              <div className="space-y-1">
                <Label className="text-xs">Format Tanggal</Label>
                <Select value={dateDisplayMode} onValueChange={(value) => setDateDisplayMode(value as DateDisplayMode)}>
                    <SelectTrigger className="h-9 text-xs sm:text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="full">Full</SelectItem>
                      <SelectItem value="date-only">Date only</SelectItem>
                      <SelectItem value="datetime">Datetime</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1 md:col-span-2 xl:col-span-2">
                  <Label className="text-xs">Kolom Tampil</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className="h-9 w-full justify-between gap-2 text-xs font-normal sm:text-sm">
                        <span className="truncate text-left">
                          {visibleColumns.length === columnOptions.length
                            ? "Semua kolom"
                            : `${visibleColumns.length} dari ${columnOptions.length} kolom`}
                        </span>
                        <Columns3 className="h-4 w-4 shrink-0 text-muted-foreground" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent align="start" className="w-[calc(100vw-2rem)] max-w-sm p-0 sm:max-w-md">
                      <div className="space-y-3 p-4">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <p className="text-sm font-medium">Tampilkan Kolom</p>
                            <p className="text-xs text-muted-foreground">Pilih header yang ingin tampil di tabel downtime.</p>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            <Button type="button" variant="ghost" size="sm" onClick={handleShowAllColumns} className="h-8 px-2 text-xs">
                              Pilih semua
                            </Button>
                            <Button type="button" variant="ghost" size="sm" onClick={handleHideAllColumns} className="h-8 px-2 text-xs text-destructive hover:text-destructive">
                              Hapus semua
                            </Button>
                          </div>
                        </div>
                        <div className="grid max-h-72 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                          {columnOptions.map((column) => {
                            const isChecked = visibleColumnKeys.includes(column.key)
                            const isOnlyVisibleColumn = isChecked && visibleColumnKeys.length === 1

                            return (
                              <label
                                key={column.key}
                                className="flex items-start gap-2 rounded-md border p-2 text-xs transition-colors hover:bg-muted/40 sm:text-sm"
                              >
                                <Checkbox
                                  checked={isChecked}
                                  disabled={isOnlyVisibleColumn}
                                  onCheckedChange={(checked) => handleVisibleColumnChange(column.key, checked === true)}
                                  className="mt-0.5"
                                />
                                <span className="min-w-0 leading-5">{column.label}</span>
                              </label>
                            )
                          })}
                        </div>
                      </div>
                    </PopoverContent>
                  </Popover>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Jump Row</Label>
                  <Select value={jumpRowInput} onValueChange={setJumpRowInput}>
                    <SelectTrigger className="h-9 text-xs sm:text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Array.from({ length: Math.min(resultAoa.length, 50) }, (_, index) => String(index + 1)).map((value) => (
                        <SelectItem key={value} value={value}>{value}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Jump Col</Label>
                  <Select value={jumpColInput} onValueChange={setJumpColInput}>
                    <SelectTrigger className="h-9 text-xs sm:text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Array.from({ length: Math.min(displayAoa[0]?.length ?? 0, 30) }, (_, index) => String(index + 1)).map((value) => (
                        <SelectItem key={value} value={value}>{value}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" onClick={handleAutoFit} disabled={isAutoFitting} className="h-8 gap-1.5 px-3 text-xs">
                  {isAutoFitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowLeftRight className="h-3.5 w-3.5" />}
                  Auto-fit
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => setColumnWidths([])} className="h-8 gap-1.5 px-3 text-xs">
                  Reset Width
                </Button>
              </div>

              <VirtualizedGrid
                preview={gridData.preview!}
                density={density}
                jumpRowInput={jumpRowInput}
                jumpColInput={jumpColInput}
                headerMode={headerMode}
                dateDisplayMode={dateDisplayMode}
                columnWidths={columnWidths}
                tableModel={gridData.tableModel}
                getRowClassName={getCopyableRowClassName}
                onCopyCell={handleCopyCell}
                onCopyRow={handleCopyRow}
              />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
