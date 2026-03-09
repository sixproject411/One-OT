"use client"

import { useMemo, useState } from "react"
import { format } from "date-fns"
import { id as localeId } from "date-fns/locale"
import { CalendarIcon, Download, Loader2 } from "lucide-react"
import * as XLSX from "xlsx-js-style"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { type SicShiftId } from "@/features/production-flow/data/sic-types"
import { clampDateToRange, getMonthDateRange } from "@/features/production-flow/data/month-key-utils"
import { useMasterLines } from "@/features/production-flow/hooks/use-master-lines"
import { useSicRecap } from "@/features/production-flow/hooks/use-sic-recap"

interface SicRecapProps {
  projectId: string
  reportMonthKey: string
}

function toJakartaDateKey(date: Date): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
  return formatter.format(date)
}

function shiftLabel(shiftId: SicShiftId): string {
  if (shiftId === "S2") return "Shift 2"
  if (shiftId === "S3") return "Shift 3"
  return "Shift 1"
}

function lineLabel(lineNumber: number) {
  return `LINE${String(lineNumber).padStart(2, "0")}`
}

function achievementVariant(pct: number) {
  if (pct >= 100) return "default"
  if (pct >= 95) return "secondary"
  return "destructive"
}

function formatPreviewNumber(value: number): string {
  if (!Number.isFinite(value)) return "0.00"
  return value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function exportCsv(filename: string, rows: Array<Array<string | number>>) {
  const content = rows
    .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","))
    .join("\n")

  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

export function SicRecap({ projectId, reportMonthKey }: SicRecapProps) {
  const { activeLines } = useMasterLines(projectId)
  const monthDateRange = useMemo(() => getMonthDateRange(reportMonthKey), [reportMonthKey])
  const todayDate = useMemo(() => new Date(), [])
  const effectiveMonthEndDate = useMemo(() => {
    if (!monthDateRange) return todayDate
    return monthDateRange.endDate < todayDate ? monthDateRange.endDate : todayDate
  }, [monthDateRange, todayDate])

  const [fromDate, setFromDate] = useState(() => monthDateRange?.startDate ?? new Date())
  const [toDate, setToDate] = useState(() => effectiveMonthEndDate)
  const [lineFilter, setLineFilter] = useState<number | "all">("all")
  const [shiftFilter, setShiftFilter] = useState<SicShiftId | "all">("all")

  const effectiveFromDate = useMemo(() => {
    if (!monthDateRange) return fromDate
    return clampDateToRange(fromDate, {
      startDate: monthDateRange.startDate,
      endDate: effectiveMonthEndDate,
    })
  }, [effectiveMonthEndDate, fromDate, monthDateRange])

  const effectiveToDate = useMemo(() => {
    const base = monthDateRange
      ? clampDateToRange(toDate, {
          startDate: monthDateRange.startDate,
          endDate: effectiveMonthEndDate,
        })
      : toDate
    return base < effectiveFromDate ? effectiveFromDate : base
  }, [effectiveFromDate, effectiveMonthEndDate, monthDateRange, toDate])

  const fromDateKey = useMemo(() => toJakartaDateKey(effectiveFromDate), [effectiveFromDate])
  const toDateKey = useMemo(() => toJakartaDateKey(effectiveToDate), [effectiveToDate])

  const { rows, summary, loading, error } = useSicRecap({
    projectId,
    fromDateKey,
    toDateKey,
    lineNumberFilter: lineFilter,
    shiftFilter,
  })

  const rowsWithLabels = useMemo(
    () =>
      rows.map((row) => {
        const lineMeta = activeLines.find((line) => line.lineNumber === row.lineNumber)
        return {
          ...row,
          lineName: lineMeta?.lineName ?? lineLabel(row.lineNumber),
        }
      }),
    [activeLines, rows],
  )

  const exportRows = useMemo(
    () => [
      ["From", fromDateKey],
      ["To", toDateKey],
      ["Line", lineFilter === "all" ? "All" : lineLabel(lineFilter)],
      ["Shift", shiftFilter === "all" ? "All" : shiftFilter],
      [],
      ["Tanggal", "Shift", "Line", "Target", "Actual", "Gap", "%", "Downtime", "Scrap", "Top Reason", "Open", "Doing", "Done"],
      ...rowsWithLabels.map((row) => [
        row.dateKey,
        row.shiftId,
        row.lineName,
        row.targetQty,
        row.actualQty,
        row.gapQty,
        row.achievementPct,
        row.downtimeMin,
        row.scrapQty,
        row.reasonTop,
        row.openActions,
        row.doingActions,
        row.doneActions,
      ]),
    ],
    [fromDateKey, lineFilter, rowsWithLabels, shiftFilter, toDateKey],
  )

  const handleExportCsv = () => {
    exportCsv(`sic_rekap_${fromDateKey}_${toDateKey}.csv`, exportRows)
  }

  const handleExportXlsx = () => {
    const workbook = XLSX.utils.book_new()
    const sheet = XLSX.utils.aoa_to_sheet(exportRows)
    XLSX.utils.book_append_sheet(workbook, sheet, "SIC Rekap")
    XLSX.writeFile(workbook, `sic_rekap_${fromDateKey}_${toDateKey}.xlsx`)
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="space-y-1 pb-4">
          <CardTitle className="text-base sm:text-lg">Rekapan SIC</CardTitle>
          <CardDescription>Ringkasan performa SIC per tanggal, shift, dan line.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <div className="space-y-1.5">
              <Label>Tanggal Mulai</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-full justify-start font-normal">
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {format(effectiveFromDate, "dd MMM yyyy", { locale: localeId })}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={effectiveFromDate}
                    defaultMonth={monthDateRange?.startDate ?? effectiveFromDate}
                    disabled={(date) => {
                      if (monthDateRange && (date < monthDateRange.startDate || date > monthDateRange.endDate)) return true
                      if (date > effectiveMonthEndDate) return true
                      return false
                    }}
                    onSelect={(value) => {
                      if (!value) return
                      setFromDate(value)
                      if (value > effectiveToDate) setToDate(value)
                    }}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>

            <div className="space-y-1.5">
              <Label>Tanggal Akhir</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-full justify-start font-normal">
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {format(effectiveToDate, "dd MMM yyyy", { locale: localeId })}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={effectiveToDate}
                    defaultMonth={monthDateRange?.startDate ?? effectiveToDate}
                    disabled={(date) => {
                      if (monthDateRange && (date < monthDateRange.startDate || date > monthDateRange.endDate)) return true
                      if (date > effectiveMonthEndDate) return true
                      if (date < effectiveFromDate) return true
                      return false
                    }}
                    onSelect={(value) => {
                      if (!value) return
                      if (value < effectiveFromDate) return
                      setToDate(value)
                    }}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>

            <div className="space-y-1.5">
              <Label>LINE</Label>
              <Select
                value={lineFilter === "all" ? "all" : String(lineFilter)}
                onValueChange={(value) => setLineFilter(value === "all" ? "all" : Number(value) || "all")}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Semua LINE" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua LINE</SelectItem>
                  {activeLines.map((line) => (
                    <SelectItem key={line.id} value={String(line.lineNumber)}>
                      {lineLabel(line.lineNumber)} - {line.lineName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Shift</Label>
              <Select value={shiftFilter} onValueChange={(value) => setShiftFilter(value as SicShiftId | "all")}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Semua Shift" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Shift</SelectItem>
                  <SelectItem value="S1">Shift 1</SelectItem>
                  <SelectItem value="S2">Shift 2</SelectItem>
                  <SelectItem value="S3">Shift 3</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={achievementVariant(summary.achievementPct)}>{formatPreviewNumber(summary.achievementPct)}%</Badge>
            <Badge variant="secondary">Target {formatPreviewNumber(summary.targetQty)}</Badge>
            <Badge variant="secondary">Actual {formatPreviewNumber(summary.actualQty)}</Badge>
            <Badge variant="secondary">Gap {formatPreviewNumber(summary.gapQty)}</Badge>
            <Badge variant="secondary">Downtime {formatPreviewNumber(summary.downtimeMin)}m</Badge>
            <Badge variant="secondary">Scrap {formatPreviewNumber(summary.scrapQty)}</Badge>
            <Badge variant="outline">Open {summary.openActions}</Badge>
            <Badge variant="outline">Doing {summary.doingActions}</Badge>
            <Badge variant="outline">Done {summary.doneActions}</Badge>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={handleExportCsv}>
              <Download className="mr-2 h-4 w-4" /> Export CSV
            </Button>
            <Button type="button" variant="outline" onClick={handleExportXlsx}>
              <Download className="mr-2 h-4 w-4" /> Export XLSX
            </Button>
          </div>
        </CardContent>
      </Card>

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Gagal memuat rekapan</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {loading ? (
        <Card>
          <CardContent className="flex min-h-40 items-center justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </CardContent>
        </Card>
      ) : rowsWithLabels.length === 0 ? (
        <Alert>
          <AlertTitle>Belum ada data SIC</AlertTitle>
          <AlertDescription>Belum ditemukan board SIC pada rentang tanggal yang dipilih.</AlertDescription>
        </Alert>
      ) : (
        <>
          <Card className="hidden md:block">
            <CardContent className="pt-5">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tanggal</TableHead>
                    <TableHead>Shift</TableHead>
                    <TableHead>LINE</TableHead>
                    <TableHead className="text-right">Target</TableHead>
                    <TableHead className="text-right">Actual</TableHead>
                    <TableHead className="text-right">Gap</TableHead>
                    <TableHead className="text-right">%</TableHead>
                    <TableHead className="text-right">Downtime</TableHead>
                    <TableHead className="text-right">Scrap</TableHead>
                    <TableHead>Top Reason</TableHead>
                    <TableHead className="text-right">O/D/D</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rowsWithLabels.map((row) => (
                    <TableRow key={row.boardId}>
                      <TableCell>{row.dateKey}</TableCell>
                      <TableCell>{shiftLabel(row.shiftId)}</TableCell>
                      <TableCell>{row.lineName}</TableCell>
                      <TableCell className="text-right">{formatPreviewNumber(row.targetQty)}</TableCell>
                      <TableCell className="text-right">{formatPreviewNumber(row.actualQty)}</TableCell>
                      <TableCell className="text-right">{formatPreviewNumber(row.gapQty)}</TableCell>
                      <TableCell className="text-right">
                        <Badge variant={achievementVariant(row.achievementPct)}>{formatPreviewNumber(row.achievementPct)}%</Badge>
                      </TableCell>
                      <TableCell className="text-right">{formatPreviewNumber(row.downtimeMin)}</TableCell>
                      <TableCell className="text-right">{formatPreviewNumber(row.scrapQty)}</TableCell>
                      <TableCell>{row.reasonTop}</TableCell>
                      <TableCell className="text-right">
                        {row.openActions}/{row.doingActions}/{row.doneActions}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <div className="grid gap-3 md:hidden">
            {rowsWithLabels.map((row) => (
              <Card key={row.boardId}>
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-base">{row.dateKey}</CardTitle>
                    <Badge variant={achievementVariant(row.achievementPct)}>{formatPreviewNumber(row.achievementPct)}%</Badge>
                  </div>
                  <CardDescription>
                    {shiftLabel(row.shiftId)} - {row.lineName}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <div className="grid grid-cols-2 gap-2">
                    <div>Target: {formatPreviewNumber(row.targetQty)}</div>
                    <div>Actual: {formatPreviewNumber(row.actualQty)}</div>
                    <div>Gap: {formatPreviewNumber(row.gapQty)}</div>
                    <div>Downtime: {formatPreviewNumber(row.downtimeMin)}m</div>
                    <div>Scrap: {formatPreviewNumber(row.scrapQty)}</div>
                    <div>Top: {row.reasonTop}</div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Actions O/D/D: {row.openActions}/{row.doingActions}/{row.doneActions}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
