"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import * as XLSX from "xlsx-js-style"
import { Calendar as CalendarIcon, CalendarRange, Database, FileSpreadsheet, Loader2 } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { subscribeDowntimeByMonth, type DowntimeSavedDocument } from "@/features/production-flow/data/downtime-firestore"
import {
  buildDateFormattedAoA,
  buildExportBaseFilename,
  buildSanitizedCsv,
  downloadTextFile,
  sanitizeSheetNameForExcel,
} from "@/features/production-flow/ui/lib/dashboard-utils"
import {
  buildDowntimeFilterRange,
  buildDowntimeProcessingAoA,
  buildDowntimeProcessingRows,
  filterDowntimeProcessingRows,
  formatDowntimeDate,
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

export function DowntimeProcessingTab({ projectId, reportMonthKey, activeLineNumbers }: DowntimeProcessingTabProps) {
  const snapshotKey = reportMonthKey ? `${projectId}:${reportMonthKey}` : ""
  const [documents, setDocuments] = useState<DowntimeSavedDocument[]>([])
  const [documentsSnapshotKey, setDocumentsSnapshotKey] = useState("")
  const [selectedLine, setSelectedLine] = useState("all")
  const [startDate, setStartDate] = useState("")
  const [endDate, setEndDate] = useState("")
  const [isStartDateOpen, setIsStartDateOpen] = useState(false)
  const [isEndDateOpen, setIsEndDateOpen] = useState(false)
  const [isExportingCsv, setIsExportingCsv] = useState(false)
  const [isExportingExcel, setIsExportingExcel] = useState(false)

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
    () => filterDowntimeProcessingRows(rows, { line: selectedLine, startDate, endDate }),
    [endDate, rows, selectedLine, startDate],
  )

  const resultAoa = useMemo(() => buildDowntimeProcessingAoA(filteredRows), [filteredRows])
  const totalSheets = useMemo(() => new Set(filteredRows.map((row) => row.sheetName)).size, [filteredRows])
  const filterRange = useMemo(() => buildDowntimeFilterRange(reportMonthKey), [reportMonthKey])
  const startDateValue = useMemo(() => parseDateInput(startDate), [startDate])
  const endDateValue = useMemo(() => parseDateInput(endDate), [endDate])
  const minFilterDate = useMemo(() => parseDateInput(filterRange.startDate), [filterRange.startDate])
  const maxFilterDate = useMemo(() => parseDateInput(filterRange.endDate), [filterRange.endDate])

  const handleResetFilters = useCallback(() => {
    setSelectedLine("all")
    setStartDate(filterRange.startDate)
    setEndDate(filterRange.endDate)
  }, [filterRange.endDate, filterRange.startDate])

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
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            <div className="space-y-1">
              <Label className="text-xs">Line</Label>
              <Select value={selectedLine} onValueChange={setSelectedLine}>
                <SelectTrigger className="h-9 text-xs sm:text-sm">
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
            <div className="space-y-1">
              <Label className="text-xs">Tanggal Mulai</Label>
              <Popover open={isStartDateOpen} onOpenChange={setIsStartDateOpen}>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="h-9 w-full justify-start text-left text-xs font-normal sm:text-sm">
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
            <div className="space-y-1">
              <Label className="text-xs">Tanggal Akhir</Label>
              <Popover open={isEndDateOpen} onOpenChange={setIsEndDateOpen}>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="h-9 w-full justify-start text-left text-xs font-normal sm:text-sm">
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
            <div className="flex items-end gap-2">
              <Button type="button" variant="outline" onClick={handleResetFilters} className="h-9 flex-1 text-xs sm:text-sm">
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
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="space-y-1">
          <CardTitle className="text-sm sm:text-base">Hasil Filter Downtime</CardTitle>
          <CardDescription>
            Data mentah yang sesuai dengan line dan rentang tanggal terpilih.
          </CardDescription>
        </CardHeader>
        <CardContent>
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
            <div className="rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tanggal</TableHead>
                    <TableHead>Shift</TableHead>
                    <TableHead>Line</TableHead>
                    <TableHead>Sheet</TableHead>
                    <TableHead>Kode DT</TableHead>
                    <TableHead>No Mesin</TableHead>
                    <TableHead>Keterangan</TableHead>
                    <TableHead>Tindakan</TableHead>
                    <TableHead>Teknisi</TableHead>
                    <TableHead>Operator</TableHead>
                    <TableHead>Jam A</TableHead>
                    <TableHead>Jam B</TableHead>
                    <TableHead>Jam C</TableHead>
                    <TableHead>Jam D</TableHead>
                    <TableHead>Resp.</TableHead>
                    <TableHead>Repair</TableHead>
                    <TableHead>Spare Part</TableHead>
                    <TableHead>Line Stop</TableHead>
                    <TableHead>Start Awal</TableHead>
                    <TableHead>Stop Karena</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRows.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-medium">{formatDowntimeDate(row.dateKey)}</TableCell>
                      <TableCell>{row.shift}</TableCell>
                      <TableCell>LINE{String(row.line).padStart(2, "0")}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="max-w-[9rem] truncate">{row.sheetName}</Badge>
                      </TableCell>
                      <TableCell>{row.kodeDowntime || "-"}</TableCell>
                      <TableCell>{row.noMesin || "-"}</TableCell>
                      <TableCell className="max-w-[14rem] whitespace-normal">{row.keterangan || "-"}</TableCell>
                      <TableCell className="max-w-[14rem] whitespace-normal">{row.tindakan || "-"}</TableCell>
                      <TableCell>{row.teknisi || "-"}</TableCell>
                      <TableCell>{row.operator || "-"}</TableCell>
                      <TableCell>{row.jamTerima || "-"}</TableCell>
                      <TableCell>{row.jamMulai || "-"}</TableCell>
                      <TableCell>{row.jamSelesai || "-"}</TableCell>
                      <TableCell>{row.jamDiterima || "-"}</TableCell>
                      <TableCell>{row.responseTime ?? "-"}</TableCell>
                      <TableCell>{row.repairTime ?? "-"}</TableCell>
                      <TableCell className="max-w-[10rem] whitespace-normal">{row.sparePart || "-"}</TableCell>
                      <TableCell>{row.lineStop || "-"}</TableCell>
                      <TableCell>{row.startAwal || "-"}</TableCell>
                      <TableCell className="max-w-[12rem] whitespace-normal">{row.stopKarena || "-"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
