"use client"

import { useMemo, useState } from "react"
import { CalendarIcon, Download, Loader2, Save } from "lucide-react"
import { toast } from "sonner"
import * as XLSX from "xlsx-js-style"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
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
import { useMasterLines } from "@/features/production-flow/ui/hooks/use-master-lines"
import { useSicBoard } from "@/features/production-flow/ui/hooks/use-sic-board"
import { type SicInterval, type SicShiftId } from "@/features/production-flow/data/shared/sic-types"
import { clampDateToRange, getMonthDateRange } from "@/features/production-flow/data/shared/month-key-utils"
import { formatDateIndonesia } from "@/features/production-flow/ui/lib/shared/date-display"
import { cn } from "@/lib/utils"

import { SicRecap } from "./sic-recap"
import { SicIntervalSheet } from "./sic-interval-sheet"

interface SicTabProps {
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

function parseNumericInput(value: string): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0
}

function formatLineLabel(lineNumber: number, lineName: string): string {
  return `LINE${String(lineNumber).padStart(2, "0")} - ${lineName}`
}

function getAchievementPct(interval: SicInterval): number {
  if (interval.targetQty <= 0) return 0
  return (interval.actualQty / interval.targetQty) * 100
}

function getAchievementVariant(pct: number, yellowPct: number, greenPct: number) {
  if (pct >= greenPct) return "default"
  if (pct >= yellowPct) return "secondary"
  return "destructive"
}

function formatPreviewNumber(value: number): string {
  if (!Number.isFinite(value)) return "0.00"
  return value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function exportBoardCsv(filename: string, rows: string[][]) {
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

export function SicTab({ projectId, reportMonthKey }: SicTabProps) {
  const { activeLines, loading: linesLoading } = useMasterLines(projectId)

  const monthDateRange = useMemo(() => getMonthDateRange(reportMonthKey), [reportMonthKey])
  const todayDate = useMemo(() => new Date(), [])
  const calendarEndDate = useMemo(() => {
    if (!monthDateRange) return todayDate
    return monthDateRange.endDate < todayDate ? monthDateRange.endDate : todayDate
  }, [monthDateRange, todayDate])

  const [selectedDate, setSelectedDate] = useState<Date>(new Date())
  const [selectedShiftId, setSelectedShiftId] = useState<SicShiftId>("S1")
  const [selectedLineOverride, setSelectedLineOverride] = useState<number>(0)
  const [detailIntervalStart, setDetailIntervalStart] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<"board" | "recap">("board")
  const [mountedModes, setMountedModes] = useState({ board: true, recap: false })

  const handleViewModeChange = (mode: "board" | "recap") => {
    setViewMode(mode)
    setMountedModes((prev) => ({ ...prev, [mode]: true }))
    if (mode !== "board") {
      setDetailIntervalStart(null)
    }
  }

  const selectedLine =
    selectedLineOverride > 0 ? selectedLineOverride : (activeLines[0]?.lineNumber ?? 0)

  const activeSelectedDate = useMemo(() => {
    if (!monthDateRange) return selectedDate
    return clampDateToRange(selectedDate, {
      startDate: monthDateRange.startDate,
      endDate: calendarEndDate,
    })
  }, [calendarEndDate, monthDateRange, selectedDate])

  const dateKey = useMemo(() => toJakartaDateKey(activeSelectedDate), [activeSelectedDate])

  const {
    config,
    shiftConfig,
    board,
    loading,
    saving,
    saveError,
    setIntervalField,
    addAction,
    updateAction,
    deleteAction,
  } = useSicBoard({
    projectId,
    dateKey,
    shiftId: selectedShiftId,
    lineNumber: selectedLine,
  })

  const intervalByStart = useMemo(() => {
    const map = new Map<string, SicInterval>()
    for (const interval of board?.intervals ?? []) {
      map.set(interval.startHHmm, interval)
    }
    return map
  }, [board?.intervals])

  const activeInterval = detailIntervalStart ? intervalByStart.get(detailIntervalStart) ?? null : null
  const activeActions = useMemo(
    () => (detailIntervalStart ? (board?.actions ?? []).filter((action) => action.intervalStartHHmm === detailIntervalStart) : []),
    [board?.actions, detailIntervalStart],
  )

  const summary = useMemo(() => {
    const intervals = board?.intervals ?? []
    const totals = intervals.reduce(
      (acc, interval) => {
        acc.target += interval.targetQty
        acc.actual += interval.actualQty
        acc.downtime += interval.downtimeMin
        acc.scrap += interval.scrapQty
        return acc
      },
      { target: 0, actual: 0, downtime: 0, scrap: 0 },
    )

    const achievement = totals.target > 0 ? (totals.actual / totals.target) * 100 : 0
    return { ...totals, achievement }
  }, [board?.intervals])

  const handleExportCsv = () => {
    if (!board) return
    const rows = [
      ["Tanggal", board.dateKey],
      ["Shift", selectedShiftId],
      ["Line", String(board.lineNumber)],
      [],
      ["Interval", "Target", "Actual", "Gap", "%", "Downtime", "Scrap", "Reason", "Notes"],
      ...board.intervals.map((interval) => {
        const gap = interval.actualQty - interval.targetQty
        const pct = getAchievementPct(interval)
        return [
          interval.startHHmm,
          String(interval.targetQty),
          String(interval.actualQty),
          String(gap),
          String(pct),
          String(interval.downtimeMin),
          String(interval.scrapQty),
          interval.reasonCode,
          interval.notes,
        ]
      }),
    ]

    exportBoardCsv(`sic_${board.id}.csv`, rows)
  }

  const handleExportXlsx = () => {
    if (!board) return
    const aoa: (string | number)[][] = [
      ["Tanggal", board.dateKey],
      ["Shift", selectedShiftId],
      ["Line", board.lineNumber],
      [],
      ["Interval", "Target", "Actual", "Gap", "%", "Downtime", "Scrap", "Reason", "Notes"],
    ]

    for (const interval of board.intervals) {
      const gap = interval.actualQty - interval.targetQty
      aoa.push([
        interval.startHHmm,
        interval.targetQty,
        interval.actualQty,
        gap,
        getAchievementPct(interval),
        interval.downtimeMin,
        interval.scrapQty,
        interval.reasonCode,
        interval.notes,
      ])
    }

    const workbook = XLSX.utils.book_new()
    const sheet = XLSX.utils.aoa_to_sheet(aoa)
    XLSX.utils.book_append_sheet(workbook, sheet, "SIC")
    XLSX.writeFile(workbook, `sic_${board.id}.xlsx`)
  }

  const handleQuickEdit = (startHHmm: string, field: keyof SicInterval, value: string) => {
    const numericFields: Array<keyof SicInterval> = ["targetQty", "actualQty", "downtimeMin", "scrapQty"]
    if (numericFields.includes(field)) {
      setIntervalField(startHHmm, field, parseNumericInput(value) as SicInterval[typeof field])
      return
    }
    setIntervalField(startHHmm, field, value as SicInterval[typeof field])
  }

  const selectedLineMeta = activeLines.find((line) => line.lineNumber === selectedLine) ?? null

  if (linesLoading) {
    return (
      <Card>
        <CardContent className="flex min-h-44 items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    )
  }

  if (activeLines.length === 0) {
    return (
      <Alert>
        <AlertTitle>Belum ada LINE aktif</AlertTitle>
        <AlertDescription>Tambahkan LINE di Master Data agar SIC board bisa digunakan.</AlertDescription>
      </Alert>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 rounded-lg border bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm font-medium">SIC View</p>
        <div className="sm:hidden">
          <Select value={viewMode} onValueChange={(value) => handleViewModeChange(value as "board" | "recap")}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="board">Board SIC</SelectItem>
              <SelectItem value="recap">Rekapan SIC</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="hidden items-center gap-2 sm:flex">
          <Button type="button" variant={viewMode === "board" ? "default" : "outline"} size="sm" onClick={() => handleViewModeChange("board")}>
            Board SIC
          </Button>
          <Button type="button" variant={viewMode === "recap" ? "default" : "outline"} size="sm" onClick={() => handleViewModeChange("recap")}>
            Rekapan SIC
          </Button>
        </div>
      </div>

      {mountedModes.board ? (
        <div className={cn(viewMode === "board" ? "" : "hidden")} aria-hidden={viewMode !== "board"}>
          <Card>
        <CardHeader className="space-y-1 pb-4">
          <CardTitle className="text-base sm:text-lg">Short Interval Control (SIC)</CardTitle>
          <CardDescription>
            Input cepat per interval 60 menit, lalu lengkapi reason dan action dari panel detail.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <div className="space-y-1.5">
              <Label>Tanggal</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-full justify-start font-normal">
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {formatDateIndonesia(activeSelectedDate)}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={activeSelectedDate}
                    defaultMonth={monthDateRange?.startDate ?? activeSelectedDate}
                    disabled={(date) => {
                      if (monthDateRange && (date < monthDateRange.startDate || date > monthDateRange.endDate)) return true
                      if (date > calendarEndDate) return true
                      return false
                    }}
                    onSelect={(value) => value && setSelectedDate(value)}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>

            <div className="space-y-1.5">
              <Label>Shift</Label>
              <Select value={selectedShiftId} onValueChange={(value) => setSelectedShiftId(value as SicShiftId)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {config.shifts.map((shift) => (
                    <SelectItem key={shift.id} value={shift.id}>
                      {shift.label} ({shift.startHHmm} - {shift.endHHmm})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>LINE</Label>
              <Select
                value={String(selectedLine)}
                onValueChange={(value) => setSelectedLineOverride(Number(value) || 0)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Pilih LINE" />
                </SelectTrigger>
                <SelectContent>
                  {activeLines.map((line) => (
                    <SelectItem key={line.id} value={String(line.lineNumber)}>
                      {formatLineLabel(line.lineNumber, line.lineName)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Interval</Label>
              <Input value={`${config.intervalMinutes} menit`} disabled />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">{selectedLineMeta ? formatLineLabel(selectedLineMeta.lineNumber, selectedLineMeta.lineName) : "-"}</Badge>
            <Badge variant="outline">{shiftConfig.label}</Badge>
            <Badge variant={getAchievementVariant(summary.achievement, config.thresholds.yellowPct, config.thresholds.greenPct)}>
              {formatPreviewNumber(summary.achievement)}%
            </Badge>
            <Badge variant="secondary">Target {formatPreviewNumber(summary.target)}</Badge>
            <Badge variant="secondary">Actual {formatPreviewNumber(summary.actual)}</Badge>
            <Badge variant="secondary">Downtime {formatPreviewNumber(summary.downtime)}m</Badge>
            <Badge variant="secondary">Scrap {formatPreviewNumber(summary.scrap)}</Badge>
            {saving ? (
              <Badge variant="outline" className="gap-1">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Menyimpan...
              </Badge>
            ) : (
              <Badge variant="outline" className="gap-1">
                <Save className="h-3.5 w-3.5" />
                Autosave aktif
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={handleExportCsv} disabled={!board}>
              <Download className="mr-2 h-4 w-4" /> Export CSV
            </Button>
            <Button type="button" variant="outline" onClick={handleExportXlsx} disabled={!board}>
              <Download className="mr-2 h-4 w-4" /> Export XLSX
            </Button>
          </div>
        </CardContent>
      </Card>

      {saveError ? (
        <Alert variant="destructive">
          <AlertTitle>Gagal menyimpan</AlertTitle>
          <AlertDescription>{saveError}</AlertDescription>
        </Alert>
      ) : null}

      {loading ? (
        <Card>
          <CardContent className="flex min-h-40 items-center justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </CardContent>
        </Card>
      ) : (
        <>
          <Card className="hidden md:block">
            <CardContent className="pt-5">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[170px]">KPI</TableHead>
                    {board?.intervals.map((interval) => (
                      <TableHead key={interval.startHHmm} className="min-w-[120px] text-center">
                        {interval.startHHmm}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {([
                    { key: "targetQty", label: "Target" },
                    { key: "actualQty", label: "Actual" },
                    { key: "downtimeMin", label: "Downtime (m)" },
                    { key: "scrapQty", label: "Scrap" },
                  ] as const).map((row) => (
                    <TableRow key={row.key}>
                      <TableCell className="font-medium">{row.label}</TableCell>
                      {board?.intervals.map((interval) => (
                        <TableCell key={`${interval.startHHmm}-${row.key}`}>
                          <Input
                            type="number"
                            min={0}
                            inputMode="numeric"
                            value={interval[row.key]}
                            onChange={(event) => handleQuickEdit(interval.startHHmm, row.key, event.target.value)}
                            className="h-8 text-right"
                          />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                  <TableRow>
                    <TableCell className="font-medium">Pencapaian</TableCell>
                    {board?.intervals.map((interval) => {
                      const pct = getAchievementPct(interval)
                      return (
                        <TableCell key={`${interval.startHHmm}-pct`} className="text-center">
                          <Badge
                            variant={getAchievementVariant(pct, config.thresholds.yellowPct, config.thresholds.greenPct)}
                            className="mx-auto"
                          >
                            {formatPreviewNumber(pct)}%
                          </Badge>
                        </TableCell>
                      )
                    })}
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-medium">Reason & Action</TableCell>
                    {board?.intervals.map((interval) => {
                      const actionCount = board.actions.filter((action) => action.intervalStartHHmm === interval.startHHmm).length
                      return (
                        <TableCell key={`${interval.startHHmm}-detail`}>
                          <Button
                            type="button"
                            variant="outline"
                            className="w-full justify-between"
                            onClick={() => setDetailIntervalStart(interval.startHHmm)}
                          >
                            <span className="truncate">{interval.reasonCode || "Detail"}</span>
                            <Badge variant="secondary">{actionCount}</Badge>
                          </Button>
                        </TableCell>
                      )
                    })}
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <div className="grid gap-3 md:hidden">
            {board?.intervals.map((interval) => {
              const pct = getAchievementPct(interval)
              const actionCount = board.actions.filter((action) => action.intervalStartHHmm === interval.startHHmm).length

              return (
                <Card key={interval.startHHmm}>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-base">Interval {interval.startHHmm}</CardTitle>
                      <Badge variant={getAchievementVariant(pct, config.thresholds.yellowPct, config.thresholds.greenPct)}>
                        {formatPreviewNumber(pct)}%
                      </Badge>
                    </div>
                    <CardDescription>Target {formatPreviewNumber(interval.targetQty)} | Actual {formatPreviewNumber(interval.actualQty)}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label className="text-xs">Target</Label>
                        <Input
                          type="number"
                          min={0}
                          inputMode="numeric"
                          value={interval.targetQty}
                          onChange={(event) => handleQuickEdit(interval.startHHmm, "targetQty", event.target.value)}
                        />
                      </div>
                      <div>
                        <Label className="text-xs">Actual</Label>
                        <Input
                          type="number"
                          min={0}
                          inputMode="numeric"
                          value={interval.actualQty}
                          onChange={(event) => handleQuickEdit(interval.startHHmm, "actualQty", event.target.value)}
                        />
                      </div>
                      <div>
                        <Label className="text-xs">Downtime</Label>
                        <Input
                          type="number"
                          min={0}
                          inputMode="numeric"
                          value={interval.downtimeMin}
                          onChange={(event) => handleQuickEdit(interval.startHHmm, "downtimeMin", event.target.value)}
                        />
                      </div>
                      <div>
                        <Label className="text-xs">Scrap</Label>
                        <Input
                          type="number"
                          min={0}
                          inputMode="numeric"
                          value={interval.scrapQty}
                          onChange={(event) => handleQuickEdit(interval.startHHmm, "scrapQty", event.target.value)}
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs text-muted-foreground">
                        {interval.reasonCode ? `Reason: ${interval.reasonCode}` : "Belum ada reason code"}
                      </p>
                      <Button type="button" variant="outline" size="sm" onClick={() => setDetailIntervalStart(interval.startHHmm)}>
                        Detail ({actionCount})
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </>
      )}

          <SicIntervalSheet
            open={Boolean(detailIntervalStart)}
            onOpenChange={(open) => {
              if (!open) setDetailIntervalStart(null)
            }}
            interval={activeInterval}
            actions={activeActions}
            reasonCodes={config.reasonCodes}
            onIntervalChange={(field, value) => {
              if (!detailIntervalStart) return
              setIntervalField(detailIntervalStart, field, value)
            }}
            onAddAction={(payload) => {
              if (!detailIntervalStart) return
              addAction(detailIntervalStart, payload)
              toast.success("Aksi ditambahkan")
            }}
            onUpdateAction={updateAction}
            onDeleteAction={(actionId) => {
              deleteAction(actionId)
              toast.success("Aksi dihapus")
            }}
          />
        </div>
      ) : null}

      {mountedModes.recap ? (
        <div className={cn(viewMode === "recap" ? "" : "hidden")} aria-hidden={viewMode !== "recap"}>
          <SicRecap projectId={projectId} reportMonthKey={reportMonthKey} />
        </div>
      ) : null}
    </div>
  )
}
