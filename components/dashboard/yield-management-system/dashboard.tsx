"use client"

import { type DragEvent, useMemo, useRef, useState } from "react"
import Link from "next/link"
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Trash2,
  Upload,
  X,
} from "lucide-react"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { type AccentColor, getAccentClasses } from "@/lib/constants/project-config"
import {
  type ColumnSpec,
  DATA_LABELS,
  consolidateDailyWeeklyFiles,
  downloadConsolidatedCsv,
  downloadConsolidatedExcel,
  type ConsolidationResult,
  type LineFormat,
} from "@/lib/yield-management/consolidate-daily-weekly"
import { cn } from "@/lib/utils"
import { getIconComponent } from "@/lib/utils/icon-mapper"
import { useLocalStorage } from "@/hooks/use-local-storage"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Label } from "@/components/ui/label"
import { Filter } from "lucide-react"

interface YieldManagementSystemDashboardProps {
  projectName: string
  projectDescription: string
  iconName: string
  accentColor: AccentColor
}

interface DropZoneCardProps {
  title: string
  subtitle: string
  files: File[]
  dragging: boolean
  onBrowse: () => void
  onDrop: (event: DragEvent<HTMLDivElement>) => void
  onDragOver: (event: DragEvent<HTMLDivElement>) => void
  onDragLeave: (event: DragEvent<HTMLDivElement>) => void
  onRemoveFile: (fileName: string) => void
  onClear: () => void
}

const PREVIEW_ROWS_LIMIT = 200

const EXCEL_COLOR_DAY = "#D9E1F2"
const EXCEL_COLOR_LINE = "#EDF2F7"
const EXCEL_COLOR_P = "#FFF2CC"
const EXCEL_COLOR_YTD = "#F4CCCC"

function MetricSelector({
  activeMetrics,
  onChange,
}: {
  activeMetrics: string[]
  onChange: (metrics: string[]) => void
}) {
  const allSelected = activeMetrics.length === DATA_LABELS.length
  const isIndeterminate = activeMetrics.length > 0 && !allSelected

  const toggleAll = () => {
    if (allSelected) {
      onChange([])
    } else {
      onChange([...DATA_LABELS])
    }
  }

  const toggleMetric = (metric: string) => {
    if (activeMetrics.includes(metric)) {
      onChange(activeMetrics.filter((m) => m !== metric))
    } else {
      onChange([...activeMetrics, metric])
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="w-full justify-between sm:w-auto">
          <span>Filter Metrics</span>
          <Badge variant="secondary" className="ml-2">
            {activeMetrics.length}/{DATA_LABELS.length}
          </Badge>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56" align="start">
        <div className="flex items-center space-x-2 p-2">
          <Checkbox
            id="select-all"
            checked={allSelected ? true : isIndeterminate ? "indeterminate" : false}
            onCheckedChange={toggleAll}
          />
          <label
            htmlFor="select-all"
            className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
          >
            Select All
          </label>
        </div>
        <DropdownMenuSeparator />
        <ScrollArea className="h-[300px]">
          <div className="p-1">
            {DATA_LABELS.map((metric) => (
              <div key={metric} className="flex items-center space-x-2 rounded-sm px-2 py-1.5 hover:bg-accent">
                <Checkbox
                  id={`metric-${metric}`}
                  checked={activeMetrics.includes(metric)}
                  onCheckedChange={() => toggleMetric(metric)}
                />
                <label
                  htmlFor={`metric-${metric}`}
                  className="w-full cursor-pointer text-sm leading-none"
                >
                  {metric}
                </label>
              </div>
            ))}
          </div>
        </ScrollArea>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function getFileKey(file: File): string {
  return `${file.name}::${file.size}::${file.lastModified}`
}

function isExcelFile(file: File): boolean {
  return file.name.toLowerCase().endsWith(".xlsx")
}

function mergeUniqueFiles(existing: File[], incoming: File[]): File[] {
  const map = new Map<string, File>()
  for (const file of existing) {
    map.set(getFileKey(file), file)
  }
  for (const file of incoming) {
    map.set(getFileKey(file), file)
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name))
}

function isLineHeaderRow(row: string[]): boolean {
  return row.length > 0 && /^LINE\s+/i.test(row[0] ?? "")
}

function isSeparatorRow(row: string[]): boolean {
  return row.length === 0 || row.every((cell) => !cell)
}

function getHeaderFillByColumn(column: ColumnSpec | undefined): string {
  if (!column) {
    return EXCEL_COLOR_DAY
  }
  if (column.kind === "p") {
    return EXCEL_COLOR_P
  }
  if (column.kind === "ytd") {
    return EXCEL_COLOR_YTD
  }
  return EXCEL_COLOR_DAY
}

function DropZoneCard({
  title,
  subtitle,
  files,
  dragging,
  onBrowse,
  onDrop,
  onDragOver,
  onDragLeave,
  onRemoveFile,
  onClear,
}: DropZoneCardProps) {
  return (
    <Card>
      <CardHeader className="pb-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="text-base sm:text-lg">{title}</CardTitle>
            <CardDescription>{subtitle}</CardDescription>
          </div>
          <Badge variant="outline" className="shrink-0">
            {files.length} files
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div
          className={cn(
            "rounded-xl border-2 border-dashed p-4 text-center transition-colors sm:p-5",
            dragging
              ? "border-primary bg-primary/5"
              : "border-border/70 bg-muted/30 hover:border-primary/50"
          )}
          onDrop={onDrop}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
        >
          <Upload className="mx-auto h-6 w-6 text-muted-foreground" />
          <p className="mt-2 text-sm font-medium">Drag & drop files here</p>
          <p className="text-xs text-muted-foreground">Only .xlsx files are accepted</p>
          <Button variant="secondary" size="sm" className="mt-3" onClick={onBrowse}>
            Browse files
          </Button>
        </div>

        {files.length > 0 ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Selected files
              </p>
              <Button variant="ghost" size="sm" onClick={onClear}>
                <Trash2 className="mr-2 h-4 w-4" />
                Clear
              </Button>
            </div>
            <ScrollArea className="h-40 rounded-lg border border-border/70">
              <div className="space-y-2 p-2">
                {files.map((file) => (
                  <div
                    key={getFileKey(file)}
                    className="flex items-center justify-between gap-2 rounded-md border border-border/50 bg-background px-2 py-1.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium">{file.name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {(file.size / 1024).toFixed(1)} KB
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 shrink-0"
                      onClick={() => onRemoveFile(file.name)}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}

export function YieldManagementSystemDashboard({
  projectName,
  projectDescription,
  iconName,
  accentColor,
}: YieldManagementSystemDashboardProps) {
  const IconComponent = getIconComponent(iconName)
  const accentClasses = getAccentClasses(accentColor)

  const dailyInputRef = useRef<HTMLInputElement | null>(null)
  const weeklyInputRef = useRef<HTMLInputElement | null>(null)

  const [dailyFiles, setDailyFiles] = useState<File[]>([])
  const [weeklyFiles, setWeeklyFiles] = useState<File[]>([])
  const [dailyDragging, setDailyDragging] = useState(false)
  const [weeklyDragging, setWeeklyDragging] = useState(false)
  const [lineFormat, setLineFormat] = useState<LineFormat>("number")
  const [activeMetrics, setActiveMetrics] = useLocalStorage<string[]>(
    "yield-system-active-metrics",
    [...DATA_LABELS]
  )
  const [processingProgress, setProcessingProgress] = useState(0)
  const [isProcessing, setIsProcessing] = useState(false)
  const [result, setResult] = useState<ConsolidationResult | null>(null)
  const [fileWarnings, setFileWarnings] = useState<string[]>([])

  const totalInputFiles = dailyFiles.length + weeklyFiles.length
  const canProcess = totalInputFiles > 0 && !isProcessing

  const previewRows = useMemo(() => {
    if (!result) {
      return []
    }
    return result.rows.slice(0, PREVIEW_ROWS_LIMIT)
  }, [result])

  const allWarnings = useMemo(() => {
    const processingWarnings = result?.warnings ?? []
    return [...fileWarnings, ...processingWarnings]
  }, [fileWarnings, result?.warnings])

  const pushFiles = (incomingFiles: File[], type: "daily" | "weekly") => {
    const accepted = incomingFiles.filter(isExcelFile)
    const rejected = incomingFiles
      .filter((file) => !isExcelFile(file))
      .map((file) => `File ignored (not .xlsx): ${file.name}`)

    if (rejected.length > 0) {
      setFileWarnings((previous) => [...rejected, ...previous])
      toast.warning("Some files were ignored", {
        description: `${rejected.length} non-.xlsx file(s) skipped.`,
      })
    }

    if (accepted.length === 0) {
      return
    }

    if (type === "daily") {
      setDailyFiles((previous) => mergeUniqueFiles(previous, accepted))
      return
    }
    setWeeklyFiles((previous) => mergeUniqueFiles(previous, accepted))
  }

  const handleDailyDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDailyDragging(false)
    const files = [...event.dataTransfer.files]
    pushFiles(files, "daily")
  }

  const handleWeeklyDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setWeeklyDragging(false)
    const files = [...event.dataTransfer.files]
    pushFiles(files, "weekly")
  }

  const runConsolidation = async () => {
    if (!canProcess) {
      return
    }

    try {
      setIsProcessing(true)
      setProcessingProgress(10)
      setResult(null)

      const nextResult = await consolidateDailyWeeklyFiles(dailyFiles, weeklyFiles, {
        lineFormat,
        activeMetrics,
      })

      setProcessingProgress(100)

      setResult(nextResult)
      toast.success("Consolidation completed", {
        description: `${nextResult.stats.totalLines} lines and ${nextResult.stats.totalColumns} columns generated.`,
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unexpected processing error"
      toast.error("Consolidation failed", { description: message })
    } finally {
      setIsProcessing(false)
      window.setTimeout(() => setProcessingProgress(0), 500)
    }
  }

  return (
    <div className="px-4 pb-8 pt-5 sm:px-6 lg:px-10 lg:pt-6">
      <div className="flex flex-col gap-4">
        <Button variant="ghost" asChild className="w-fit">
          <Link href="/projects">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Projects
          </Link>
        </Button>

        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className={cn("flex h-12 w-12 items-center justify-center rounded-2xl", accentClasses.bg)}>
              <IconComponent className={cn("h-6 w-6", accentClasses.text)} />
            </div>
            <div>
              <h1 className="text-2xl font-semibold leading-tight sm:text-3xl">{projectName}</h1>
              <p className="mt-1 max-w-2xl text-sm text-muted-foreground sm:text-base">
                {projectDescription}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Client-side consolidation for daily and weekly Excel reports.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end">
            <Badge variant="secondary" className="justify-center py-1.5">
              {dailyFiles.length} Daily
            </Badge>
            <Badge variant="secondary" className="justify-center py-1.5">
              {weeklyFiles.length} Weekly
            </Badge>
            <Badge variant="outline" className="col-span-2 justify-center py-1.5 sm:col-span-1">
              {result ? `${result.stats.totalLines} Lines` : "No result yet"}
            </Badge>
          </div>
        </div>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Input Files</CardDescription>
            <CardTitle className="text-2xl">{totalInputFiles}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Line Format</CardDescription>
            <CardTitle className="text-2xl uppercase">{lineFormat}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Generated Lines</CardDescription>
            <CardTitle className="text-2xl">{result?.stats.totalLines ?? 0}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Generated Columns</CardDescription>
            <CardTitle className="text-2xl">{result?.stats.totalColumns ?? 0}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Tabs defaultValue="processor" className="mt-5">
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1 p-1 sm:w-auto">
          <TabsTrigger value="processor">Data Processor</TabsTrigger>
          <TabsTrigger value="preview">Excel Preview</TabsTrigger>
          <TabsTrigger value="warnings">Warnings</TabsTrigger>
        </TabsList>

        <TabsContent value="processor" className="mt-3 space-y-4">
          <Alert>
            <FileSpreadsheet className="h-4 w-4" />
            <AlertTitle>Consolidate Daily + Weekly reports</AlertTitle>
            <AlertDescription>
              Upload files from daily and weekly folders, then process them directly in your browser.
              No server-side conversion is used.
            </AlertDescription>
          </Alert>

          <div className="grid gap-4 md:grid-cols-2">
            <DropZoneCard
              title="Daily Input"
              subtitle="Source: PERSHIFT sheet"
              files={dailyFiles}
              dragging={dailyDragging}
              onBrowse={() => dailyInputRef.current?.click()}
              onDrop={handleDailyDrop}
              onDragOver={(event) => {
                event.preventDefault()
                setDailyDragging(true)
              }}
              onDragLeave={() => setDailyDragging(false)}
              onRemoveFile={(fileName) => {
                setDailyFiles((previous) => previous.filter((file) => file.name !== fileName))
              }}
              onClear={() => setDailyFiles([])}
            />

            <DropZoneCard
              title="Weekly Input"
              subtitle="Source: PERIODICALLY sheet"
              files={weeklyFiles}
              dragging={weeklyDragging}
              onBrowse={() => weeklyInputRef.current?.click()}
              onDrop={handleWeeklyDrop}
              onDragOver={(event) => {
                event.preventDefault()
                setWeeklyDragging(true)
              }}
              onDragLeave={() => setWeeklyDragging(false)}
              onRemoveFile={(fileName) => {
                setWeeklyFiles((previous) => previous.filter((file) => file.name !== fileName))
              }}
              onClear={() => setWeeklyFiles([])}
            />
          </div>

          <Card>
            <CardHeader className="space-y-3">
              <CardTitle className="text-base">Processing Controls</CardTitle>
              <CardDescription>
                The operation mirrors the Python consolidation flow and produces CSV/Excel output.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[220px_1fr_auto] lg:items-end">
                <div className="space-y-2">
                  <p className="text-sm font-medium">Line format</p>
                  <Select value={lineFormat} onValueChange={(value) => setLineFormat(value as LineFormat)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select format" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="number">Number (LINE 9)</SelectItem>
                      <SelectItem value="roman">Roman (LINE IX)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <p className="text-sm font-medium">Metrics</p>
                  <MetricSelector activeMetrics={activeMetrics} onChange={setActiveMetrics} />
                </div>

                <div className="space-y-2">
                  <p className="text-sm font-medium">Progress</p>
                  <Progress value={processingProgress} />
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" className="w-full sm:w-auto">
                        <Filter className="mr-2 h-4 w-4" />
                        Metrics ({activeMetrics.length})
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-64">
                      <div className="p-2">
                        <p className="text-xs font-medium text-muted-foreground mb-2">
                          Select visible metrics
                        </p>
                        <div className="flex gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={() => setActiveMetrics([...DATA_LABELS])}
                          >
                            All
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={() => setActiveMetrics([])}
                          >
                            None
                          </Button>
                        </div>
                      </div>
                      <DropdownMenuSeparator />
                      <ScrollArea className="h-64">
                        <div className="p-2 space-y-1">
                          {DATA_LABELS.map((metric) => (
                            <div
                              key={metric}
                              className="flex items-center space-x-2 rounded-sm p-1 hover:bg-muted"
                            >
                              <Checkbox
                                id={`metric-${metric}`}
                                checked={activeMetrics.includes(metric)}
                                onCheckedChange={(checked) => {
                                  if (checked) {
                                    setActiveMetrics([...activeMetrics, metric])
                                  } else {
                                    setActiveMetrics(activeMetrics.filter((m) => m !== metric))
                                  }
                                }}
                              />
                              <Label
                                htmlFor={`metric-${metric}`}
                                className="flex-1 cursor-pointer text-xs font-normal"
                              >
                                {metric}
                              </Label>
                            </div>
                          ))}
                        </div>
                      </ScrollArea>
                    </DropdownMenuContent>
                  </DropdownMenu>

                  <Button className="w-full sm:w-auto" disabled={!canProcess} onClick={runConsolidation}>
                    {isProcessing ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Processing
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="mr-2 h-4 w-4" />
                        Process Files
                      </>
                    )}
                  </Button>
                </div>
              </div>

              <Separator />

              <div className="flex flex-col gap-2 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
                <span>Daily files: {dailyFiles.length}</span>
                <span>Weekly files: {weeklyFiles.length}</span>
                <span>Warnings: {allWarnings.length}</span>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="preview" className="mt-3 space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-base">Consolidated Excel-like Preview</CardTitle>
                  <CardDescription>
                    Styled to mirror the generated Excel output. Showing first {PREVIEW_ROWS_LIMIT} rows.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    disabled={!result}
                    onClick={() => result && downloadConsolidatedCsv(result.csv)}
                  >
                    <Download className="mr-2 h-4 w-4" />
                    Download CSV
                  </Button>
                  <Button
                    disabled={!result}
                    onClick={() => result && downloadConsolidatedExcel(result.rows)}
                  >
                    <Download className="mr-2 h-4 w-4" />
                    Download Excel
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {!result ? (
                <div className="rounded-lg border border-dashed border-border/70 p-6 text-center text-sm text-muted-foreground">
                  Process Daily + Weekly files first to preview consolidated data.
                </div>
              ) : (
                <ScrollArea className="h-[420px] rounded-lg border">
                  <div className="min-w-[980px] bg-white">
                    <table className="w-full border-collapse text-[11px] text-slate-900">
                      <tbody>
                        {previewRows.map((row, rowIndex) => {
                          if (isSeparatorRow(row)) {
                            return (
                              <tr key={`separator-${rowIndex}`}>
                                <td
                                  colSpan={result.columns.length + 1}
                                  className="h-2 border border-slate-300"
                                  style={{ backgroundColor: EXCEL_COLOR_LINE }}
                                />
                              </tr>
                            )
                          }

                          const headerRow = isLineHeaderRow(row)
                          return (
                            <tr key={`row-${rowIndex}`}>
                              {row.map((cell, cellIndex) => {
                                const column = cellIndex > 0 ? result.columns[cellIndex - 1] : undefined

                                if (cellIndex === 0) {
                                  return (
                                    <td
                                      key={`cell-${rowIndex}-${cellIndex}`}
                                      className={cn(
                                        "sticky left-0 z-40 min-w-[180px] border border-slate-300 px-2 py-1.5 text-left",
                                        headerRow ? "sticky top-0 z-50 text-[12px] font-semibold" : "z-20 font-medium"
                                      )}
                                      style={{ backgroundColor: headerRow ? EXCEL_COLOR_LINE : "#FFFFFF" }}
                                    >
                                      {cell || "-"}
                                    </td>
                                  )
                                }

                                if (headerRow) {
                                  return (
                                    <td
                                      key={`cell-${rowIndex}-${cellIndex}`}
                                      className="sticky top-0 z-30 min-w-[84px] border border-slate-300 px-1.5 py-1.5 text-center font-semibold"
                                      style={{ backgroundColor: getHeaderFillByColumn(column) }}
                                    >
                                      {cell || `col-${cellIndex + 1}`}
                                    </td>
                                  )
                                }

                                return (
                                  <td
                                    key={`cell-${rowIndex}-${cellIndex}`}
                                    className="min-w-[84px] border border-slate-300 px-1.5 py-1 text-right tabular-nums"
                                  >
                                    {cell || ""}
                                  </td>
                                )
                              })}
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </ScrollArea>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="warnings" className="mt-3 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Processing Warnings</CardTitle>
              <CardDescription>
                Warnings follow the same style as the Python script for easier validation.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {allWarnings.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border/70 p-6 text-center text-sm text-muted-foreground">
                  No warnings found.
                </div>
              ) : (
                <ScrollArea className="h-[420px] rounded-lg border p-3">
                  <div className="space-y-2">
                    {allWarnings.map((warning, index) => (
                      <div
                        key={`${warning}-${index}`}
                        className="flex gap-2 rounded-md border border-amber-500/25 bg-amber-500/5 p-2"
                      >
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                        <p className="text-xs text-foreground">{warning}</p>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <input
        ref={dailyInputRef}
        type="file"
        accept=".xlsx"
        multiple
        className="hidden"
        onChange={(event) => {
          const selected = [...(event.currentTarget.files ?? [])]
          pushFiles(selected, "daily")
          event.currentTarget.value = ""
        }}
      />
      <input
        ref={weeklyInputRef}
        type="file"
        accept=".xlsx"
        multiple
        className="hidden"
        onChange={(event) => {
          const selected = [...(event.currentTarget.files ?? [])]
          pushFiles(selected, "weekly")
          event.currentTarget.value = ""
        }}
      />
    </div>
  )
}
