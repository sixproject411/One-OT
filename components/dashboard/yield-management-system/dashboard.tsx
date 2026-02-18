"use client"

import { createElement, type DragEvent, useEffect, useMemo, useRef, useState } from "react"
import {
  AlertTriangle,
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
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { ProjectDashboardHeader } from "@/components/dashboard/shared/project-dashboard-header"
import { type AccentColor, getAccentClasses } from "@/lib/constants/project-config"
import {
  type ColumnSpec,
  DATA_LABELS,
  consolidateDailyWeeklyFiles,
  downloadConsolidatedCsv,
  downloadConsolidatedExcel,
  type ConsolidationResult,
  type LineFormat,
  type PeriodConfig,
  type PeriodMode,
  type PeriodMonthConfig,
} from "@/lib/yield-management-system/consolidate-daily-weekly"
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
import { HelpGuide } from "@/components/dashboard/yield-management-system/help-guide"
import { useAuth } from "@/lib/firebase/auth-context"
import {
  saveYieldPeriodMapConfigLatest,
  subscribeYieldPeriodMapConfigLatest,
} from "@/lib/firebase/yield-period-map-config"

interface YieldManagementSystemDashboardProps {
  projectId: string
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

const DEFAULT_DAILY_SHEET = "PERSHIFT"
const DEFAULT_WEEKLY_SHEET = "PERIODICALLY"
const DEFAULT_YTD_SHEET = "PERIODICALLY"
const DEFAULT_PERIOD_MODE: PeriodMode = "custom"

function createPeriodConfigSignature(mode: PeriodMode, months: Record<string, PeriodMonthConfig>): string {
  return JSON.stringify({ mode, months })
}

function parseMonthsDraftJson(raw: string): Record<string, PeriodMonthConfig> {
  const parsed = JSON.parse(raw) as unknown
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Months JSON harus object dengan key YYYY-MM.")
  }

  const root = parsed as Record<string, unknown>
  const candidateMonths =
    root.months && typeof root.months === "object" && !Array.isArray(root.months)
      ? (root.months as Record<string, unknown>)
      : root

  const result: Record<string, PeriodMonthConfig> = {}
  for (const [monthKey, value] of Object.entries(candidateMonths)) {
    if (!/^\d{4}-\d{2}$/.test(monthKey)) {
      continue
    }

    if (!value || typeof value !== "object") {
      continue
    }
    const rawPeriods = (value as { periods?: unknown }).periods
    if (!Array.isArray(rawPeriods)) {
      continue
    }

    const periods = rawPeriods
      .map((period) => {
        if (!period || typeof period !== "object") {
          return null
        }

        const raw = period as { p?: unknown; startDay?: unknown; endDay?: unknown }
        const p = Math.trunc(Number(raw.p))
        const startDay = Math.trunc(Number(raw.startDay))
        const endDay = Math.trunc(Number(raw.endDay))

        if (!Number.isFinite(p) || !Number.isFinite(startDay) || !Number.isFinite(endDay)) {
          return null
        }

        return { p, startDay, endDay }
      })
      .filter((period): period is { p: number; startDay: number; endDay: number } => period !== null)

    result[monthKey] = { periods }
  }

  return result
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
  projectId,
  projectName,
  projectDescription,
  iconName,
  accentColor,
}: YieldManagementSystemDashboardProps) {
  const { user, userProfile, loading: authLoading } = useAuth()
  const accentClasses = getAccentClasses(accentColor)
  const iconElement = useMemo(
    () => createElement(getIconComponent(iconName), { className: cn("h-6 w-6", accentClasses.text) }),
    [accentClasses.text, iconName]
  )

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
  const [sheetDaily, setSheetDaily] = useLocalStorage<string>(
    "yield-system-sheet-daily",
    DEFAULT_DAILY_SHEET
  )
  const [sheetWeekly, setSheetWeekly] = useLocalStorage<string>(
    "yield-system-sheet-weekly",
    DEFAULT_WEEKLY_SHEET
  )
  const [sheetYtd, setSheetYtd] = useLocalStorage<string>("yield-system-sheet-ytd", DEFAULT_YTD_SHEET)
  const [ytdFollowWeekly, setYtdFollowWeekly] = useLocalStorage<boolean>(
    "yield-system-ytd-follow-weekly",
    true
  )
  const [bsMode, setBsMode] = useLocalStorage<"raw" | "packing">("yield-system-bs-mode", "raw")
  const [periodConfigExpanded, setPeriodConfigExpanded] = useLocalStorage<boolean>(
    "yield-system-period-config-expanded",
    false
  )
  const [periodMode, setPeriodMode] = useState<PeriodMode>(DEFAULT_PERIOD_MODE)
  const [periodMonthsDraft, setPeriodMonthsDraft] = useState<string>("{}")
  const [periodConfigRevision, setPeriodConfigRevision] = useState(0)
  const [periodConfigUpdatedBy, setPeriodConfigUpdatedBy] = useState<string | null>(null)
  const [periodDraftStatus, setPeriodDraftStatus] = useState<
    "idle" | "syncing" | "saving" | "saved" | "error"
  >("idle")
  const [periodLastSyncedSignature, setPeriodLastSyncedSignature] = useState(
    createPeriodConfigSignature(DEFAULT_PERIOD_MODE, {})
  )
  const [processingProgress, setProcessingProgress] = useState(0)
  const [isProcessing, setIsProcessing] = useState(false)
  const [result, setResult] = useState<ConsolidationResult | null>(null)
  const [fileWarnings, setFileWarnings] = useState<string[]>([])

  const effectiveSheetDaily = (sheetDaily ?? "").trim() || DEFAULT_DAILY_SHEET
  const effectiveSheetWeekly = (sheetWeekly ?? "").trim() || DEFAULT_WEEKLY_SHEET
  const effectiveSheetYtd =
    ytdFollowWeekly ? effectiveSheetWeekly : (sheetYtd ?? "").trim() || effectiveSheetWeekly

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

  useEffect(() => {
    if (authLoading || !user) {
      return
    }

    setPeriodDraftStatus("syncing")

    const unsubscribe = subscribeYieldPeriodMapConfigLatest(
      projectId,
      (config) => {
        const nextMode = config.mode ?? DEFAULT_PERIOD_MODE
        const nextMonths = config.months ?? {}
        const nextSignature = createPeriodConfigSignature(nextMode, nextMonths)

        setPeriodMode(nextMode)
        setPeriodMonthsDraft(JSON.stringify(nextMonths, null, 2))
        setPeriodConfigRevision(config.revision)
        setPeriodConfigUpdatedBy(config.updatedBy?.fullName ?? config.updatedBy?.uid ?? null)
        setPeriodLastSyncedSignature(nextSignature)
        setPeriodDraftStatus("idle")
      },
      () => {
        setPeriodDraftStatus("error")
      }
    )

    return () => unsubscribe()
  }, [authLoading, projectId, user])

  const parsedPeriodMonths = useMemo(() => {
    try {
      return {
        value: parseMonthsDraftJson(periodMonthsDraft),
        error: null,
      }
    } catch (error) {
      return {
        value: null,
        error: error instanceof Error ? error.message : "Invalid period JSON",
      }
    }
  }, [periodMonthsDraft])

  const periodDraftSignature = useMemo(() => {
    if (!parsedPeriodMonths.value) {
      return ""
    }
    return createPeriodConfigSignature(periodMode, parsedPeriodMonths.value)
  }, [parsedPeriodMonths.value, periodMode])

  const hasPeriodUnsavedChanges =
    parsedPeriodMonths.value !== null && periodDraftSignature !== periodLastSyncedSignature

  const periodConfigForConsolidation: PeriodConfig | undefined =
    parsedPeriodMonths.value === null
      ? undefined
      : {
          version: 1,
          mode: periodMode,
          months: parsedPeriodMonths.value,
        }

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

    if (!periodConfigForConsolidation) {
      toast.error("Period mapping JSON is invalid", {
        description: parsedPeriodMonths.error ?? "Fix the period mapping JSON before processing.",
      })
      return
    }

    try {
      setIsProcessing(true)
      setProcessingProgress(10)
      setResult(null)

      const nextResult = await consolidateDailyWeeklyFiles(dailyFiles, weeklyFiles, {
        sheetDaily: effectiveSheetDaily,
        sheetWeekly: effectiveSheetWeekly,
        sheetYtd: ytdFollowWeekly ? undefined : effectiveSheetYtd,
        lineFormat,
        activeMetrics,
        periodMode,
        periodConfig: periodConfigForConsolidation,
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

  const handleSaveGlobalPeriodConfig = async () => {
    if (!user) {
      toast.error("User is not authenticated")
      return
    }

    if (!periodConfigForConsolidation) {
      toast.error("Period mapping JSON is invalid", {
        description: parsedPeriodMonths.error ?? "Fix the period mapping JSON before saving.",
      })
      return
    }

    setPeriodDraftStatus("saving")

    const result = await saveYieldPeriodMapConfigLatest({
      projectId,
      config: {
        version: periodConfigForConsolidation.version,
        mode: periodConfigForConsolidation.mode,
        months: periodConfigForConsolidation.months,
        revision: periodConfigRevision,
      },
      updatedBy: {
        uid: user.uid,
        fullName: userProfile?.fullName ?? user.displayName ?? user.email ?? undefined,
      },
    })

    if (result.error) {
      setPeriodDraftStatus("error")
      toast.error(result.error)
      return
    }

    if (periodDraftSignature) {
      setPeriodLastSyncedSignature(periodDraftSignature)
    }
    setPeriodDraftStatus("saved")
    toast.success("Period mapping config saved globally")
  }

  const handleExportPeriodConfig = () => {
    if (!periodConfigForConsolidation) {
      toast.error("Period mapping JSON is invalid")
      return
    }

    const payload = JSON.stringify(periodConfigForConsolidation, null, 2)
    const blob = new Blob([payload], { type: "application/json;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement("a")
    anchor.href = url
    anchor.download = "period-map.json"
    document.body.append(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)

    toast.success("Period mapping exported")
  }

  return (
    <div className="px-4 pb-10 pt-6 sm:px-6 lg:px-10">
      <div className="flex flex-col gap-6">
        <ProjectDashboardHeader
          projectName={projectName}
          projectDescription={projectDescription}
          iconElement={iconElement}
          iconContainerClassName={accentClasses.bg}
          eyebrow="Yield Management"
          rightContent={
            <div className="flex flex-wrap items-center gap-2 sm:justify-end">
              {bsMode === "raw" ? (
                <>
                  <Badge variant="secondary" className="justify-center py-1.5">
                    {dailyFiles.length} Daily
                  </Badge>
                  <Badge variant="secondary" className="justify-center py-1.5">
                    {weeklyFiles.length} Weekly
                  </Badge>
                  <Badge variant="outline" className="justify-center py-1.5">
                    {result ? `${result.stats.totalLines} Lines` : "No result yet"}
                  </Badge>
                </>
              ) : (
                <Badge variant="outline" className="justify-center py-1.5">
                  Packing (Coming soon)
                </Badge>
              )}
              <HelpGuide />
            </div>
          }
        />

        <p className="-mt-2 text-xs text-muted-foreground">
          Client-side consolidation for daily and weekly Excel reports.
        </p>

        <Tabs value={bsMode} onValueChange={(value) => setBsMode(value as "raw" | "packing")}> 
          <TabsList className="h-auto w-full flex-wrap justify-start gap-1 p-1 sm:w-auto">
            <TabsTrigger value="raw">BS Bahan Baku</TabsTrigger>
            <TabsTrigger value="packing">BS Bahan Packing</TabsTrigger>
          </TabsList>

          <TabsContent value="raw" className="mt-3 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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

            <Tabs defaultValue="processor">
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
              subtitle={`Source: ${effectiveSheetDaily} sheet`}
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
              subtitle={`Source: ${effectiveSheetWeekly} sheet`}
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
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[220px_auto_1fr_auto] lg:items-end">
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
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" className="w-full justify-between sm:w-[180px]">
                        <span>{activeMetrics.length} selected</span>
                        <Badge variant="secondary" className="ml-2 h-5 px-1.5 text-[10px]">
                          {activeMetrics.length}/{DATA_LABELS.length}
                        </Badge>
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="w-64">
                      <div className="p-2">
                        <div className="mb-2 flex items-center justify-between">
                          <p className="text-xs font-medium text-muted-foreground">Select metrics</p>
                          <div className="flex gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-6 px-2 text-[10px]"
                              onClick={() => setActiveMetrics([...DATA_LABELS])}
                            >
                              All
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-6 px-2 text-[10px]"
                              onClick={() => setActiveMetrics([])}
                            >
                              None
                            </Button>
                          </div>
                        </div>
                        <DropdownMenuSeparator />
                        <ScrollArea className="h-56">
                          <div className="space-y-1 p-1">
                            {DATA_LABELS.map((metric) => (
                              <div
                                key={metric}
                                className="flex items-center space-x-2 rounded-sm p-1.5 hover:bg-muted"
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
                                <label
                                  htmlFor={`metric-${metric}`}
                                  className="flex-1 cursor-pointer text-xs font-medium leading-none"
                                >
                                  {metric}
                                </label>
                              </div>
                            ))}
                          </div>
                        </ScrollArea>
                      </div>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium">Progress</p>
                    <span className="text-xs text-muted-foreground">{processingProgress}%</span>
                  </div>
                  <Progress value={processingProgress} className="h-2 w-full" />
                </div>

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

              <Separator />

              <div className="space-y-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm font-medium">Sheet Configuration</p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full sm:w-auto"
                    onClick={() => {
                      setSheetDaily(DEFAULT_DAILY_SHEET)
                      setSheetWeekly(DEFAULT_WEEKLY_SHEET)
                      setSheetYtd(DEFAULT_YTD_SHEET)
                      setYtdFollowWeekly(true)
                    }}
                  >
                    Reset defaults
                  </Button>
                </div>

                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  <div className="grid w-full items-center gap-2">
                    <Label htmlFor="daily-sheet-input">Daily sheet</Label>
                    <Input
                      id="daily-sheet-input"
                      value={sheetDaily}
                      onChange={(event) => setSheetDaily(event.currentTarget.value)}
                      placeholder={DEFAULT_DAILY_SHEET}
                    />
                  </div>

                  <div className="grid w-full items-center gap-2">
                    <Label htmlFor="weekly-sheet-input">Weekly sheet</Label>
                    <Input
                      id="weekly-sheet-input"
                      value={sheetWeekly}
                      onChange={(event) => setSheetWeekly(event.currentTarget.value)}
                      placeholder={DEFAULT_WEEKLY_SHEET}
                    />
                  </div>

                  <div className="grid w-full items-center gap-2 md:col-span-2 xl:col-span-1">
                    <div className="flex items-center justify-between gap-3 rounded-md border border-border/70 p-3">
                      <div className="space-y-1">
                        <Label htmlFor="ytd-follow-weekly-switch" className="cursor-pointer">
                          YTD follows Weekly sheet
                        </Label>
                        <p className="text-xs text-muted-foreground">Use Weekly sheet name as YTD source.</p>
                      </div>
                      <Switch
                        id="ytd-follow-weekly-switch"
                        checked={ytdFollowWeekly}
                        onCheckedChange={setYtdFollowWeekly}
                      />
                    </div>
                  </div>

                  <div className="grid w-full items-center gap-2 md:col-span-2 xl:col-span-3">
                    <Label htmlFor="ytd-sheet-input">YTD sheet (from Daily files)</Label>
                    <Input
                      id="ytd-sheet-input"
                      value={sheetYtd}
                      onChange={(event) => setSheetYtd(event.currentTarget.value)}
                      placeholder={DEFAULT_YTD_SHEET}
                      disabled={ytdFollowWeekly}
                    />
                    <p className="text-xs text-muted-foreground">
                      Effective YTD source sheet: <span className="font-medium">{effectiveSheetYtd}</span>
                    </p>
                  </div>
                </div>
              </div>

              <Separator />

              <Accordion
                type="single"
                collapsible
                value={periodConfigExpanded ? "global-period-config" : ""}
                onValueChange={(value) => setPeriodConfigExpanded(value === "global-period-config")}
                className="rounded-lg border border-border/70 px-3 sm:px-4"
              >
                <AccordionItem value="global-period-config" className="border-none">
                  <AccordionTrigger className="py-3 hover:no-underline">
                    <div className="flex w-full flex-col gap-2 pr-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="space-y-1 text-left">
                        <p className="text-sm font-medium">Global Period Mapping Configuration</p>
                        <p className="text-xs text-muted-foreground">
                          Collapse/expand this section to keep processor controls compact.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary" className="h-8">
                          {periodDraftStatus === "saving" && "Saving"}
                          {periodDraftStatus === "syncing" && "Syncing"}
                          {periodDraftStatus === "saved" && "Saved"}
                          {periodDraftStatus === "error" && "Save Error"}
                          {periodDraftStatus === "idle" &&
                            (hasPeriodUnsavedChanges ? "Unsaved" : "Up to Date")}
                        </Badge>
                        {periodConfigUpdatedBy ? (
                          <Badge variant="outline" className="h-8">
                            By {periodConfigUpdatedBy}
                          </Badge>
                        ) : null}
                      </div>
                    </div>
                  </AccordionTrigger>

                  <AccordionContent className="space-y-3 pt-1">
                    <div className="grid gap-4 xl:grid-cols-[220px_1fr]">
                      <div className="grid items-center gap-2">
                        <Label htmlFor="period-mode-select">Period mode</Label>
                        <Select
                          value={periodMode}
                          onValueChange={(value) => setPeriodMode(value as PeriodMode)}
                        >
                          <SelectTrigger id="period-mode-select">
                            <SelectValue placeholder="Select mode" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="custom">Custom JSON (Default)</SelectItem>
                            <SelectItem value="calendar">Calendar Week</SelectItem>
                          </SelectContent>
                        </Select>
                        <p className="text-xs text-muted-foreground">
                          Custom mode uses month period ranges (P1/P2/...). Unknown weekly P is ignored.
                        </p>
                      </div>

                      <div className="grid items-center gap-2">
                        <Label htmlFor="period-months-json">Months JSON (global for this project)</Label>
                        <Textarea
                          id="period-months-json"
                          value={periodMonthsDraft}
                          onChange={(event) => setPeriodMonthsDraft(event.currentTarget.value)}
                          className="min-h-[180px] font-mono text-xs"
                          placeholder='{"2026-02":{"periods":[{"p":1,"startDay":1,"endDay":8}]}}'
                        />
                        {parsedPeriodMonths.error ? (
                          <p className="text-xs text-destructive">{parsedPeriodMonths.error}</p>
                        ) : (
                          <p className="text-xs text-muted-foreground">
                            JSON valid. Bisa paste months-only atau full config JSON. Revisi saat ini: {periodConfigRevision}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <Button
                        type="button"
                        className="w-full sm:w-auto"
                        disabled={parsedPeriodMonths.value === null || authLoading || !user}
                        onClick={handleSaveGlobalPeriodConfig}
                      >
                        Save Global Period Config
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full sm:w-auto"
                        disabled={parsedPeriodMonths.value === null}
                        onClick={handleExportPeriodConfig}
                      >
                        Export JSON for Python
                      </Button>
                    </div>
                  </AccordionContent>
                </AccordionItem>
              </Accordion>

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
                <ScrollArea className="max-h-[60vh] rounded-lg border md:h-[420px]">
                  <div className="min-w-[760px] bg-white md:min-w-[980px]">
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
                                        "sticky left-0 z-40 min-w-[140px] border border-slate-300 px-2 py-1.5 text-left md:min-w-[180px]",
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
                                      className="sticky top-0 z-30 min-w-[72px] border border-slate-300 px-1.5 py-1.5 text-center font-semibold md:min-w-[84px]"
                                      style={{ backgroundColor: getHeaderFillByColumn(column) }}
                                    >
                                      {cell || `col-${cellIndex + 1}`}
                                    </td>
                                  )
                                }

                                return (
                                  <td
                                    key={`cell-${rowIndex}-${cellIndex}`}
                                    className="min-w-[72px] border border-slate-300 px-1.5 py-1 text-right tabular-nums md:min-w-[84px]"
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
                <ScrollArea className="max-h-[60vh] rounded-lg border p-3 md:h-[420px]">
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
          </TabsContent>

          <TabsContent value="packing" className="mt-3 space-y-4">
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>BS Bahan Packing belum tersedia</AlertTitle>
              <AlertDescription>
                Fitur ini masih placeholder. Konfigurasi upload, processing, dan preview akan ditambahkan
                pada rilis berikutnya.
              </AlertDescription>
            </Alert>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">BS Bahan Packing</CardTitle>
                <CardDescription>
                  Gunakan tab ini sebagai titik masuk untuk workflow BS bahan packing di fase selanjutnya.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="rounded-lg border border-dashed border-border/70 bg-muted/20 p-4 text-sm text-muted-foreground sm:p-5">
                  Placeholder aktif. Belum ada proses konsolidasi untuk bahan packing.
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <Card>
                    <CardHeader className="pb-2">
                      <CardDescription>Status</CardDescription>
                      <CardTitle className="text-xl">Coming soon</CardTitle>
                    </CardHeader>
                  </Card>
                  <Card>
                    <CardHeader className="pb-2">
                      <CardDescription>Input Files</CardDescription>
                      <CardTitle className="text-xl">-</CardTitle>
                    </CardHeader>
                  </Card>
                  <Card>
                    <CardHeader className="pb-2">
                      <CardDescription>Generated Output</CardDescription>
                      <CardTitle className="text-xl">-</CardTitle>
                    </CardHeader>
                  </Card>
                </div>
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
    </div>
  )
}
