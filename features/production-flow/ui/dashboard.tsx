"use client"

import { type ChangeEvent, type DragEvent, createElement, useCallback, useEffect, useMemo, useRef, useState } from "react"
import * as XLSX from "xlsx-js-style"
import { useVirtualizer } from "@tanstack/react-virtual"
import { AlertCircle, ArrowLeftRight, ArrowRight, Check, ChevronsUpDown, Database, FileSpreadsheet, FileText, Link2, Loader2, Package, RefreshCw, Trash2, Unlink2, UploadCloud } from "lucide-react"
import { toast } from "sonner"

import { ProjectDashboardHeader } from "@/components/dashboard"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useAuth } from "@/lib/firebase/auth-context"
import {
  deleteRpWaferLatest,
  getRpWaferLatest,
  saveRpWaferLatest,
  serializeAoa,
  subscribeRpWaferLatest,
  type RpWaferSavedDocument,
} from "@/features/production-flow/data/rp-wafer-firestore"
import {
  deleteLhpInputFgLatest,
  getLhpInputFgLatest,
  saveLhpInputFgLatest,
  subscribeLhpInputFgLatest,
  type LhpInputFgSavedDocument,
} from "@/features/production-flow/data/lhp-input-fg-firestore"
import {
  extractUniqueItems,
  saveLhpInputFgItems,
  saveRpWaferItems,
  subscribeLhpInputFgItems,
  subscribeRpWaferItems,
  type ProductionItemsDocument,
} from "@/features/production-flow/data/production-items-firestore"
import { getAccentClasses } from "@/lib/constants/project-config"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import {
  addItemMapping,
  deleteItemMapping,
  subscribeItemMappings,
  type ItemMapping,
} from "@/features/production-flow/data/item-mapping-firestore"
import { buildPlanVsActualAoa } from "@/features/production-flow/data/plan-vs-actual-builder"
import { cn } from "@/lib/utils"
import { getIconComponent } from "@/lib/utils/icon-mapper"
import {
  buildSanitizedSheetAoA,
  DEFAULT_SANITIZER_OPTIONS,
  formatDateJakarta,
  getPreviewCellDisplay,
  sanitizeWorkbookForPreview,
  type SanitizedSheetPreview,
  type SanitizerOptions,
} from "@/features/production-flow/model/xlsx-preview-sanitizer"
import {
  applyPresetPostFilter,
  detectPreset,
  type MonthlyPlanPresetMode,
  type MonthlyPlanPresetId,
} from "@/features/production-flow/model/presets/preset-registry"
import {
  DEFAULT_LHP_WEEKLY_OPTIONS,
  buildPivotPreviewFromInputFgRows,
  extractInputFgRows,
  listMonthOptions,
  pickDominantMonth,
  type LhpWeekMode,
  type LhpWeeklyOptions,
  type LhpInputFgRow,
} from "@/features/production-flow/model/presets/lhp-input-fg-extractor"
import {
  buildBpRekapBsPreviewTableModel,
  buildPivotPreviewFromBpRekapBs,
  DEFAULT_BP_WEEKLY_OPTIONS,
  type BpWeekMode,
  type BpWeeklyOptions,
} from "@/features/production-flow/model/presets/bp-rekap-bs-preset"
import { buildEepePreviewTableModel, normalizeEepeWorkbookStrict } from "@/features/production-flow/model/presets/eepe-preset"
import {
  DEFAULT_RP_WAFER_WEEKLY_OPTIONS,
  getRpWaferMonthSelection,
  type RpWaferWeekMode,
  type RpWaferWeeklyOptions,
} from "@/features/production-flow/model/presets/rp-wafer-preset"

interface ProductionFlowDashboardProps {
  projectId: string
  projectName: string
  projectDescription: string
  iconName: string
  accentColor: "amber" | "sky" | "orange" | "emerald" | "violet" | "rose" | "cyan" | "indigo"
}

type LoadStatus = "idle" | "reading" | "ready" | "error"
type SubTab = "upload" | "preview"
type Density = "compact" | "comfortable"
type HeaderMode = "excel" | "sequential"
type CellValue = string | number | boolean | Date | null

interface PreviewTableModel {
  aoa: CellValue[][]
  rowPosByActual: Map<number, number>
  colPosByActual: Map<number, number>
}

const DIM = {
  compact: { row: 30, col: 128, header: 30, rowHeader: 56 },
  comfortable: { row: 36, col: 160, header: 36, rowHeader: 64 },
} as const

export function ProductionFlowDashboard({ projectId, projectName, projectDescription, iconName, accentColor }: ProductionFlowDashboardProps) {
  const accent = getAccentClasses(accentColor)
  const iconElement = createElement(getIconComponent(iconName), { className: cn("h-6 w-6", accent.text) })

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pb-10 pt-6 sm:px-6 lg:px-8">
      <ProjectDashboardHeader
        projectName={projectName}
        projectDescription={projectDescription}
        eyebrow="Production Flow"
        iconElement={iconElement}
        iconContainerClassName={cn("border", accent.bg, accent.border)}
        rightContent={<Badge variant="secondary">Project: {projectId}</Badge>}
      />

      <Tabs defaultValue="input" className="mt-6 gap-4">
        <TabsList className="w-full justify-start overflow-x-auto sm:w-fit">
          <TabsTrigger value="input" className="gap-1.5">
            <UploadCloud className="hidden h-3.5 w-3.5 sm:block" />
            Input
          </TabsTrigger>
          <TabsTrigger value="laporan" className="gap-1.5">
            <FileText className="hidden h-3.5 w-3.5 sm:block" />
            <span className="sm:hidden">Laporan</span>
            <span className="hidden sm:inline">Laporan Hasil Produksi</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="input">
          <RencanaProduksiTab projectId={projectId} />
        </TabsContent>

        <TabsContent value="laporan">
          <Tabs defaultValue="database" className="gap-4">
            <TabsList className="w-full justify-start overflow-x-auto sm:w-fit">
              <TabsTrigger value="database" className="gap-1.5">
                <Database className="hidden h-3.5 w-3.5 sm:block" />
                Rekap Data
              </TabsTrigger>
              <TabsTrigger value="item-database" className="gap-1.5">
                <Package className="hidden h-3.5 w-3.5 sm:block" />
                Item
              </TabsTrigger>
              <TabsTrigger value="plan-vs-actual" className="gap-1.5">
                <ArrowLeftRight className="hidden h-3.5 w-3.5 sm:block" />
                Plan vs Actual
              </TabsTrigger>
            </TabsList>
            <TabsContent value="database"><RencanaProduksiDatabaseTab projectId={projectId} /></TabsContent>
            <TabsContent value="item-database"><ItemDatabaseTab projectId={projectId} /></TabsContent>
            <TabsContent value="plan-vs-actual"><PlanVsActualTab projectId={projectId} /></TabsContent>
          </Tabs>
        </TabsContent>
      </Tabs>
    </div>
  )
}

function RencanaProduksiTab({ projectId }: { projectId: string }) {
  const { user, userProfile } = useAuth()
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [status, setStatus] = useState<LoadStatus>("idle")
  const [tab, setTab] = useState<SubTab>("upload")
  const [error, setError] = useState<string | null>(null)
  const [fileName, setFileName] = useState("")
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null)
  const [order, setOrder] = useState<string[]>([])
  const [previews, setPreviews] = useState<Record<string, SanitizedSheetPreview>>({})
  const [sheet, setSheet] = useState("")
  const [options, setOptions] = useState<SanitizerOptions>(DEFAULT_SANITIZER_OPTIONS)
  const [presetMode, setPresetMode] = useState<MonthlyPlanPresetMode>("auto")
  const [detectedPreset, setDetectedPreset] = useState<MonthlyPlanPresetId>("none")
  const [dragActive, setDragActive] = useState(false)
  const [density, setDensity] = useState<Density>("comfortable")
  const [headerMode, setHeaderMode] = useState<HeaderMode>("sequential")
  const [jumpRowInput, setJumpRowInput] = useState("1")
  const [jumpColInput, setJumpColInput] = useState("1")
  const [columnWidthsByKey, setColumnWidthsByKey] = useState<Record<string, number[]>>({})
  const [isAutoFitting, setIsAutoFitting] = useState(false)
  const [autoFitProgress, setAutoFitProgress] = useState<{ processed: number; total: number } | null>(null)
  const [isExportingCsv, setIsExportingCsv] = useState(false)
  const [isExportingExcel, setIsExportingExcel] = useState(false)
  const [isSavingToDb, setIsSavingToDb] = useState(false)
  const [isExtractingLhp, setIsExtractingLhp] = useState(false)
  const [lhpRows, setLhpRows] = useState<LhpInputFgRow[]>([])
  const [lhpMonthOptions, setLhpMonthOptions] = useState<string[]>([])
  const [lhpSelectedMonth, setLhpSelectedMonth] = useState("")
  const [lhpWeekMode, setLhpWeekMode] = useState<LhpWeekMode>(DEFAULT_LHP_WEEKLY_OPTIONS.mode)
  const [lhpCustomEndDaysInput, setLhpCustomEndDaysInput] = useState("8,15,22")
  const [bpMonthOptions, setBpMonthOptions] = useState<string[]>([])
  const [bpSelectedMonth, setBpSelectedMonth] = useState("")
  const [bpWeekMode, setBpWeekMode] = useState<BpWeekMode>(DEFAULT_BP_WEEKLY_OPTIONS.mode)
  const [bpCustomEndDaysInput, setBpCustomEndDaysInput] = useState("8,15,22")
  const [rpMonthOptions, setRpMonthOptions] = useState<string[]>([])
  const [rpSelectedMonth, setRpSelectedMonth] = useState("")
  const [rpWeekMode, setRpWeekMode] = useState<RpWaferWeekMode>(DEFAULT_RP_WAFER_WEEKLY_OPTIONS.mode)
  const [rpCustomEndDaysInput, setRpCustomEndDaysInput] = useState("8,15,22")

  const active = previews[sheet]
  const canPreview = status === "ready" && Boolean(active)
  const activePreset = presetMode === "auto" ? detectedPreset : presetMode
  const rpWaferWeeklyOptions = useMemo<RpWaferWeeklyOptions>(() => {
    if (rpWeekMode === "custom") {
      return {
        mode: "custom",
        customEndDays: parseCustomEndDaysInput(rpCustomEndDaysInput),
        monthKey: rpSelectedMonth || undefined,
      }
    }

    return {
      mode: "auto",
      customEndDays: [],
      monthKey: rpSelectedMonth || undefined,
    }
  }, [rpWeekMode, rpCustomEndDaysInput, rpSelectedMonth])
  const lhpWeeklyOptions = useMemo<LhpWeeklyOptions>(() => {
    if (lhpWeekMode === "custom") {
      return {
        mode: "custom",
        customEndDays: parseCustomEndDaysInput(lhpCustomEndDaysInput),
      }
    }

    return {
      mode: "auto",
      customEndDays: [],
    }
  }, [lhpWeekMode, lhpCustomEndDaysInput])
  const bpWeeklyOptions = useMemo<BpWeeklyOptions>(() => {
    if (bpWeekMode === "custom") {
      return {
        mode: "custom",
        customEndDays: parseCustomEndDaysInput(bpCustomEndDaysInput),
      }
    }

    return {
      mode: "auto",
      customEndDays: [],
    }
  }, [bpWeekMode, bpCustomEndDaysInput])
  const tablePreviewModel = useMemo(() => {
    if (!active) {
      return null
    }

    if (activePreset === "eepe") {
      return buildEepePreviewTableModel(active)
    }

    if (activePreset === "bp-rekap-bs") {
      return buildBpRekapBsPreviewTableModel(active)
    }

    return buildRoundedAoAWithDateSum(active)
  }, [active, activePreset])

  const applyLhpPreview = useCallback((rows: LhpInputFgRow[], monthKey: string) => {
    const preview = buildPivotPreviewFromInputFgRows(rows, monthKey, lhpWeeklyOptions)
    setPreviews({ [preview.sheetName]: preview })
    setOrder([preview.sheetName])
    setSheet(preview.sheetName)
    setStatus("ready")
    setTab("preview")
  }, [lhpWeeklyOptions])

  const runLhpExtraction = async (wb: XLSX.WorkBook) => {
    setIsExtractingLhp(true)
    setStatus("reading")
    setError(null)

    try {
      const rows = await extractInputFgRows(wb)
      const monthOptions = listMonthOptions(rows)
      const dominantMonth = pickDominantMonth(rows)
      const selectedMonth = dominantMonth || monthOptions[0] || ""

      setLhpRows(rows)
      setLhpMonthOptions(monthOptions)
      setLhpSelectedMonth(selectedMonth)
      setLhpWeekMode(DEFAULT_LHP_WEEKLY_OPTIONS.mode)
      setLhpCustomEndDaysInput("8,15,22")
      setBpMonthOptions([])
      setBpSelectedMonth("")
      setColumnWidthsByKey({})
      setJumpRowInput("1")
      setJumpColInput("1")

      applyLhpPreview(rows, selectedMonth)
      setDetectedPreset("lhp-input-fg")
    } catch (extractError) {
      setStatus("error")
      setError(extractError instanceof Error ? extractError.message : "Gagal extract Input FG")
    } finally {
      setIsExtractingLhp(false)
    }
  }

  const applyBpPreview = useCallback((wb: XLSX.WorkBook, monthKey: string) => {
    const preview = buildPivotPreviewFromBpRekapBs(wb, monthKey, bpWeeklyOptions)
    if (!preview) {
      throw new Error("Gagal membangun preview REKAP_BS")
    }

    setPreviews({ [preview.sheetName]: preview })
    setOrder([preview.sheetName])
    setSheet(preview.sheetName)
    setStatus("ready")
    setTab("preview")
  }, [bpWeeklyOptions])

  const runBpRekapBsExtraction = async (wb: XLSX.WorkBook, preferredMonth?: string) => {
    setStatus("reading")
    setError(null)

    try {
      const autoMonth = parseMonthKeyFromFilename(fileName) ?? toMonthKey(new Date())
      const monthOptions = buildYearMonthOptionsFromMonthKey(autoMonth)
      const selectedMonth =
        preferredMonth && monthOptions.includes(preferredMonth)
          ? preferredMonth
          : monthOptions.includes(autoMonth)
            ? autoMonth
            : monthOptions[0] ?? autoMonth

      setBpMonthOptions(monthOptions)
      setBpSelectedMonth(selectedMonth)
      setBpWeekMode(DEFAULT_BP_WEEKLY_OPTIONS.mode)
      setBpCustomEndDaysInput("8,15,22")
      setColumnWidthsByKey({})
      setJumpRowInput("1")
      setJumpColInput("1")

      applyBpPreview(wb, selectedMonth)
      setDetectedPreset("bp-rekap-bs")
    } catch (extractError) {
      setStatus("error")
      setError(extractError instanceof Error ? extractError.message : "Gagal membangun preview BP REKAP_BS")
    }
  }

  const handleFiles = async (files: FileList | null) => {
    const file = files?.[0]
    if (!file) return
    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      setStatus("error"); setError("File harus berformat .xlsx"); return
    }
    setStatus("reading"); setError(null); setFileName(file.name)
    try {
      const buffer = await file.arrayBuffer()
      const rawWorkbook = XLSX.read(buffer, { type: "array", cellDates: true, cellStyles: true })
      const rawDetectedPreset = detectPreset(rawWorkbook)
      const resolvedPreset: MonthlyPlanPresetId =
        presetMode === "auto"
          ? rawDetectedPreset
          : presetMode === "none"
            ? "none"
            : presetMode

      const normalizedEepe = resolvedPreset === "eepe" ? normalizeEepeWorkbookStrict(rawWorkbook) : null
      const wb = normalizedEepe?.workbook ?? rawWorkbook
      const autoPreset = detectPreset(wb)

      const sanitized = sanitizeWorkbookForPreview(wb, options)
      const rpMonthSelection = getRpWaferMonthSelection(wb, sanitized.previewsBySheet, sanitized.defaultSheetName)
      const nextRpSelectedMonth =
        rpMonthSelection.monthOptions.includes(rpSelectedMonth)
          ? rpSelectedMonth
          : rpMonthSelection.dominantMonth ?? rpMonthSelection.monthOptions[0] ?? ""

      setRpMonthOptions(rpMonthSelection.monthOptions)
      setRpSelectedMonth(nextRpSelectedMonth)

      const postFiltered = applyPresetPostFilter({
        workbook: wb,
        previewsBySheet: sanitized.previewsBySheet,
        defaultSheetName: sanitized.defaultSheetName,
        mode: presetMode,
        rpWaferWeeklyOptions: {
          ...rpWaferWeeklyOptions,
          monthKey: nextRpSelectedMonth || undefined,
        },
      })
      setWorkbook(wb)

      if (resolvedPreset === "lhp-input-fg") {
        setDetectedPreset(autoPreset)
        await runLhpExtraction(wb)
        return
      }

      if (resolvedPreset === "bp-rekap-bs") {
        setDetectedPreset(autoPreset)
        setLhpRows([])
        setLhpMonthOptions([])
        setLhpSelectedMonth("")
        await runBpRekapBsExtraction(wb)
        return
      }

      setLhpRows([])
      setLhpMonthOptions([])
      setLhpSelectedMonth("")
      setBpMonthOptions([])
      setBpSelectedMonth("")
      setOrder(wb.SheetNames.filter((name) => Boolean(postFiltered.previewsBySheet[name])))
      setPreviews(postFiltered.previewsBySheet)
      setSheet(postFiltered.defaultSheetName || wb.SheetNames[0] || "")
      setDetectedPreset(postFiltered.detectedPreset)
      setColumnWidthsByKey({})
      setJumpRowInput("1")
      setJumpColInput("1")
      setStatus("ready")
      setTab("preview")
    } catch (e) {
      setStatus("error")
      setError(e instanceof Error ? e.message : "Gagal membaca file Excel")
    }
  }

  const resanitize = () => {
    if (!workbook) return

    const autoPresetFromSource = detectPreset(workbook)
    const resolvedPreset: MonthlyPlanPresetId =
      presetMode === "auto"
        ? autoPresetFromSource
        : presetMode === "none"
          ? "none"
          : presetMode

    const normalizedEepe = resolvedPreset === "eepe" ? normalizeEepeWorkbookStrict(workbook) : null
    const workbookForRun = normalizedEepe?.workbook ?? workbook
    if (resolvedPreset === "lhp-input-fg") {
      void runLhpExtraction(workbookForRun)
      return
    }

    if (resolvedPreset === "bp-rekap-bs") {
      void runBpRekapBsExtraction(workbookForRun, bpSelectedMonth)
      return
    }

    setStatus("reading"); setError(null)
    try {
      const sanitized = sanitizeWorkbookForPreview(workbookForRun, options)
      const rpMonthSelection = getRpWaferMonthSelection(
        workbookForRun,
        sanitized.previewsBySheet,
        sanitized.defaultSheetName
      )
      const nextRpSelectedMonth =
        rpMonthSelection.monthOptions.includes(rpSelectedMonth)
          ? rpSelectedMonth
          : rpMonthSelection.dominantMonth ?? rpMonthSelection.monthOptions[0] ?? ""

      setRpMonthOptions(rpMonthSelection.monthOptions)
      setRpSelectedMonth(nextRpSelectedMonth)

      const postFiltered = applyPresetPostFilter({
        workbook: workbookForRun,
        previewsBySheet: sanitized.previewsBySheet,
        defaultSheetName: sanitized.defaultSheetName,
        mode: presetMode,
        rpWaferWeeklyOptions: {
          ...rpWaferWeeklyOptions,
          monthKey: nextRpSelectedMonth || undefined,
        },
      })
      setWorkbook(workbookForRun)
      setOrder(workbookForRun.SheetNames.filter((name) => Boolean(postFiltered.previewsBySheet[name])))
      setPreviews(postFiltered.previewsBySheet)
      setSheet((prev) => (prev && postFiltered.previewsBySheet[prev] ? prev : postFiltered.defaultSheetName || workbookForRun.SheetNames[0] || ""))
      setDetectedPreset(postFiltered.detectedPreset)
      setColumnWidthsByKey({})
      setJumpRowInput("1")
      setJumpColInput("1")
      setStatus("ready")
      setTab("preview")
    } catch (e) {
      setStatus("error")
      setError(e instanceof Error ? e.message : "Gagal sanitize data")
    }
  }

  const clear = () => {
    setWorkbook(null); setOrder([]); setPreviews({}); setSheet(""); setStatus("idle"); setError(null); setFileName(""); setTab("upload")
    setColumnWidthsByKey({}); setIsAutoFitting(false); setAutoFitProgress(null)
    setLhpRows([]); setLhpMonthOptions([]); setLhpSelectedMonth("")
    setLhpWeekMode(DEFAULT_LHP_WEEKLY_OPTIONS.mode); setLhpCustomEndDaysInput("8,15,22")
    setBpMonthOptions([]); setBpSelectedMonth("")
    setBpWeekMode(DEFAULT_BP_WEEKLY_OPTIONS.mode); setBpCustomEndDaysInput("8,15,22")
    setRpMonthOptions([]); setRpSelectedMonth("")
    setDetectedPreset("none")
    if (inputRef.current) inputRef.current.value = ""
  }

  useEffect(() => {
    if (activePreset !== "lhp-input-fg" || lhpRows.length === 0) {
      return
    }

    applyLhpPreview(lhpRows, lhpSelectedMonth)
  }, [activePreset, applyLhpPreview, lhpRows, lhpSelectedMonth])

  useEffect(() => {
    if (activePreset !== "bp-rekap-bs" || !workbook || !bpSelectedMonth) {
      return
    }

    applyBpPreview(workbook, bpSelectedMonth)
  }, [activePreset, applyBpPreview, workbook, bpSelectedMonth])

  const handleAutoFitColumns = useCallback(async () => {
    if (!active || !sheet || isAutoFitting) {
      return
    }

    setIsAutoFitting(true)
    setAutoFitProgress({ processed: 0, total: active.visibleRows.length })

    try {
      const widths = await computeAutoFitColumnWidths(active, tablePreviewModel, density, (processed, total) => {
        setAutoFitProgress({ processed, total })
      }, headerMode)

      setColumnWidthsByKey((prev) => ({
        ...prev,
        [buildSheetWidthKey(sheet, headerMode)]: widths,
      }))
    } finally {
      setIsAutoFitting(false)
    }
  }, [active, density, headerMode, isAutoFitting, sheet, tablePreviewModel])

  const handleResetColumnWidths = () => {
    if (!sheet) {
      return
    }

    setColumnWidthsByKey((prev) => {
      const next = { ...prev }
      delete next[buildSheetWidthKey(sheet, headerMode)]
      return next
    })
  }

  const handleExportCsv = async () => {
    if (!active || !sheet || isExportingCsv || !tablePreviewModel) {
      return
    }

    setIsExportingCsv(true)
    try {
      const csv = buildSanitizedCsv(tablePreviewModel.aoa)
      const filename = buildExportBaseFilename(fileName, sheet)
      downloadTextFile(`${filename}.csv`, `\uFEFF${csv}`, "text/csv;charset=utf-8")
    } finally {
      setIsExportingCsv(false)
    }
  }

  const handleExportExcel = async () => {
    if (!active || !sheet || isExportingExcel || !tablePreviewModel) {
      return
    }

    setIsExportingExcel(true)
    try {
      const worksheet = XLSX.utils.aoa_to_sheet(tablePreviewModel.aoa)

      const widths = columnWidthsByKey[widthKey]
      if (widths && widths.length > 0) {
        worksheet["!cols"] = widths.map((widthPx) => ({ wch: pxToWch(widthPx) }))
      }

      const workbook = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(workbook, worksheet, sanitizeSheetNameForExcel(sheet))

      const filename = buildExportBaseFilename(fileName, sheet)
      XLSX.writeFile(workbook, `${filename}.xlsx`)
    } finally {
      setIsExportingExcel(false)
    }
  }

  const widthKey = buildSheetWidthKey(sheet, headerMode)

  useEffect(() => {
    if (!canPreview || !active || !sheet || isAutoFitting) {
      return
    }

    if (columnWidthsByKey[widthKey]) {
      return
    }

    void handleAutoFitColumns()
  }, [active, canPreview, columnWidthsByKey, handleAutoFitColumns, isAutoFitting, sheet, widthKey])

  const report = active?.report

  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v as SubTab)} className="space-y-4">
      <TabsList className="w-full justify-start overflow-x-auto sm:w-fit">
        <TabsTrigger value="upload">Input</TabsTrigger>
        <TabsTrigger value="preview">Preview</TabsTrigger>
      </TabsList>

      <TabsContent value="upload" className="space-y-4">
        <Card>
          <CardHeader><CardTitle className="text-base sm:text-lg">Upload File</CardTitle><CardDescription>Drag &amp; drop file .xlsx. Data akan diproses otomatis — hanya nilai final yang diambil, baris dan kolom tersembunyi dilewati.</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            <div
              role="button"
              tabIndex={0}
              onDragOver={(e) => { e.preventDefault(); setDragActive(true) }}
              onDragLeave={() => setDragActive(false)}
              onDrop={async (e: DragEvent<HTMLDivElement>) => { e.preventDefault(); setDragActive(false); await handleFiles(e.dataTransfer.files) }}
              onClick={() => inputRef.current?.click()}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); inputRef.current?.click() } }}
              className={cn("rounded-xl border border-dashed p-5 text-center transition-colors", dragActive ? "border-primary bg-primary/5" : "border-border hover:border-primary/50")}
            >
              <UploadCloud className="mx-auto h-6 w-6 text-muted-foreground" />
              <p className="mt-3 text-sm font-medium">Drop file .xlsx di sini</p>
              <p className="text-xs text-muted-foreground">atau klik untuk pilih file</p>
              <input ref={inputRef} type="file" accept=".xlsx" className="hidden" onChange={async (e: ChangeEvent<HTMLInputElement>) => handleFiles(e.target.files)} />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" onClick={() => inputRef.current?.click()}>Browse .xlsx</Button>
              <Button variant="ghost" onClick={clear} disabled={status === "reading"}>Clear</Button>
              <Button onClick={() => setTab("preview")} disabled={!canPreview} className="sm:ml-auto">Lihat Preview <ArrowRight className="ml-2 h-4 w-4" /></Button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[220px_1fr] sm:items-end">
              <div className="space-y-1">
                <Label>Preset</Label>
                <Select value={presetMode} onValueChange={(value) => setPresetMode(value as MonthlyPlanPresetMode)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="auto">Auto (Recommended)</SelectItem>
                    <SelectItem value="rp-wafer">RP Wafer</SelectItem>
                    <SelectItem value="lhp-input-fg">LHP Oracle - Input FG</SelectItem>
                    <SelectItem value="eepe">EEPE</SelectItem>
                    <SelectItem value="bp-rekap-bs">BP Packing - REKAP_BS</SelectItem>
                    <SelectItem value="none">None (Raw Sanitized)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="text-xs text-muted-foreground">
                Detected preset: <span className="font-medium text-foreground">{getPresetLabel(detectedPreset)}</span>
              </div>
            </div>

            <div className="rounded-md border bg-muted/30 p-3 text-xs text-muted-foreground">
              <p className="font-medium text-foreground">{fileName || "Belum ada file dipilih"}</p>
              <p className="mt-1">Status: {status === "reading" ? "Membaca & sanitize..." : status === "ready" ? "Siap" : status === "error" ? "Error" : "Idle"}</p>
            </div>

            {status === "error" && error ? (<Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertTitle>Sanitizer Error</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>) : null}

            {activePreset === "lhp-input-fg" ? (
              <div className="space-y-3 rounded-lg border p-3">
                <p className="text-sm font-medium">Input FG Extractor</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Dominant Month</Label>
                    <Select value={lhpSelectedMonth || undefined} onValueChange={setLhpSelectedMonth} disabled={lhpMonthOptions.length === 0 || isExtractingLhp}>
                      <SelectTrigger><SelectValue placeholder="Select month" /></SelectTrigger>
                      <SelectContent>
                        {lhpMonthOptions.map((month) => (
                          <SelectItem key={month} value={month}>{month}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>LHP Week Grouping</Label>
                    <Select value={lhpWeekMode} onValueChange={(value) => setLhpWeekMode(value as LhpWeekMode)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="auto">Auto (Mon-Sun)</SelectItem>
                        <SelectItem value="custom">Custom (End Days)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label htmlFor="lhp-custom-end-days">Custom End Days</Label>
                    <Input
                      id="lhp-custom-end-days"
                      value={lhpCustomEndDaysInput}
                      onChange={(event) => setLhpCustomEndDaysInput(event.target.value)}
                      placeholder="8,15,22"
                      disabled={lhpWeekMode !== "custom"}
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Format: comma separated (contoh 8,15,22). Sisa otomatis akhir bulan.
                    </p>
                  </div>
                  <div className="space-y-1 text-xs text-muted-foreground">
                    <Label className="text-xs font-medium text-foreground">Default Line Filter</Label>
                    <p>LINE09, LINE17, LINE18, LINE19, LINE20, LINE21, LINE22, LINE23, LINE24</p>
                    <p>Actual Qty minus diperlakukan sebagai kosong.</p>
                  </div>
                </div>
                <Button onClick={resanitize} disabled={!workbook || status === "reading" || isExtractingLhp} className="w-full">
                  {status === "reading" || isExtractingLhp ? <span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Extracting Input FG...</span> : "Run Input FG Extract"}
                </Button>
              </div>
            ) : activePreset === "bp-rekap-bs" ? (
              <div className="space-y-3 rounded-lg border p-3">
                <p className="text-sm font-medium">BP REKAP_BS Pivot</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Month Override</Label>
                    <Select value={bpSelectedMonth || undefined} onValueChange={setBpSelectedMonth} disabled={bpMonthOptions.length === 0 || status === "reading"}>
                      <SelectTrigger><SelectValue placeholder="Select month" /></SelectTrigger>
                      <SelectContent>
                        {bpMonthOptions.map((month) => (
                          <SelectItem key={month} value={month}>{month}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>BP Week Grouping</Label>
                    <Select value={bpWeekMode} onValueChange={(value) => setBpWeekMode(value as BpWeekMode)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="auto">Auto (Mon-Sun)</SelectItem>
                        <SelectItem value="custom">Custom (End Days)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label htmlFor="bp-custom-end-days">Custom End Days</Label>
                    <Input
                      id="bp-custom-end-days"
                      value={bpCustomEndDaysInput}
                      onChange={(event) => setBpCustomEndDaysInput(event.target.value)}
                      placeholder="8,15,22"
                      disabled={bpWeekMode !== "custom"}
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Format: comma separated (contoh 8,15,22). Sisa otomatis akhir bulan.
                    </p>
                  </div>
                  <div className="space-y-1 text-xs text-muted-foreground">
                    <Label className="text-xs font-medium text-foreground">Mode</Label>
                    <p>Auto detect month dari nama file, bisa override manual.</p>
                    <p>Output mengikuti format pivot RP/LHP (single table).</p>
                  </div>
                </div>
                <Button onClick={resanitize} disabled={!workbook || status === "reading"} className="w-full">
                  {status === "reading" ? <span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Building BP Pivot...</span> : "Build BP REKAP_BS Pivot"}
                </Button>
              </div>
            ) : (
              <div className="space-y-3 rounded-lg border p-3">
                <p className="text-sm font-medium">Sanitizer Controls</p>
                {activePreset === "rp-wafer" ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Dominant Month</Label>
                    <Select value={rpSelectedMonth || undefined} onValueChange={setRpSelectedMonth}>
                      <SelectTrigger><SelectValue placeholder="Select month" /></SelectTrigger>
                      <SelectContent>
                        {rpMonthOptions.map((month) => (
                          <SelectItem key={month} value={month}>{month}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>RP Week Grouping</Label>
                    <Select value={rpWeekMode} onValueChange={(value) => setRpWeekMode(value as RpWaferWeekMode)}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="auto">Auto (Mon-Sun)</SelectItem>
                          <SelectItem value="custom">Custom (End Days)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="rp-custom-end-days">Custom End Days</Label>
                      <Input
                        id="rp-custom-end-days"
                        value={rpCustomEndDaysInput}
                        onChange={(event) => setRpCustomEndDaysInput(event.target.value)}
                        placeholder="8,15,22"
                        disabled={rpWeekMode !== "custom"}
                      />
                      <p className="text-[11px] text-muted-foreground">
                        Format: comma separated (contoh 8,15,22). Sisa otomatis akhir bulan.
                      </p>
                    </div>
                  </div>
                ) : null}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <ControlInput id="scan-col" label="Row Scan Col" value={options.rowScanCol} min={0} onChange={(v) => setOptions((p) => ({ ...p, rowScanCol: v }))} />
                  <ControlInput id="streak" label="Empty Streak Stop" value={options.rowEmptyStreakStop} min={1} onChange={(v) => setOptions((p) => ({ ...p, rowEmptyStreakStop: Math.max(1, v) }))} />
                  <ControlInput id="buffer" label="Row Buffer" value={options.rowBuffer} min={0} onChange={(v) => setOptions((p) => ({ ...p, rowBuffer: Math.max(0, v) }))} />
                  <ControlInput id="max-source" label="Max Source Rows" value={options.maxSourceRows} min={0} onChange={(v) => setOptions((p) => ({ ...p, maxSourceRows: Math.max(0, v) }))} />
                </div>
                <Button onClick={resanitize} disabled={!workbook || status === "reading"} className="w-full">
                  {status === "reading" ? <span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Processing...</span> : "Apply Sanitizer"}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="preview" className="space-y-4">
        <Card>
          <CardHeader className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-base sm:text-lg">Preview Table</CardTitle>
              {status === "reading" ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /> : null}
            </div>
            <CardDescription>Semua hasil sanitizer ditampilkan penuh dengan virtualized grid.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!canPreview || !active ? (
              <div className="rounded-lg border border-dashed px-4 py-12 text-center text-sm text-muted-foreground">Upload file pada tab Input terlebih dahulu untuk melihat preview.</div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="space-y-1"><Label>Sheet</Label><Select value={sheet} onValueChange={(value) => { setSheet(value); setJumpRowInput("1"); setJumpColInput("1") }}><SelectTrigger><SelectValue placeholder="Pilih sheet" /></SelectTrigger><SelectContent>{order.map((name) => <SelectItem key={name} value={name}>{name}</SelectItem>)}</SelectContent></Select></div>
                  <div className="space-y-1"><Label>Density</Label><Select value={density} onValueChange={(v) => setDensity(v as Density)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="compact">Compact</SelectItem><SelectItem value="comfortable">Comfortable</SelectItem></SelectContent></Select></div>
                  {activePreset === "lhp-input-fg" ? (
                    <div className="space-y-1"><Label>Month</Label><Select value={lhpSelectedMonth || undefined} onValueChange={setLhpSelectedMonth}><SelectTrigger><SelectValue placeholder="Select month" /></SelectTrigger><SelectContent>{lhpMonthOptions.map((month) => <SelectItem key={month} value={month}>{month}</SelectItem>)}</SelectContent></Select></div>
                  ) : activePreset === "bp-rekap-bs" ? (
                    <div className="space-y-1"><Label>Month</Label><Select value={bpSelectedMonth || undefined} onValueChange={setBpSelectedMonth}><SelectTrigger><SelectValue placeholder="Select month" /></SelectTrigger><SelectContent>{bpMonthOptions.map((month) => <SelectItem key={month} value={month}>{month}</SelectItem>)}</SelectContent></Select></div>
                  ) : activePreset === "rp-wafer" ? (
                    <div className="space-y-1"><Label>Month</Label><Select value={rpSelectedMonth || undefined} onValueChange={setRpSelectedMonth}><SelectTrigger><SelectValue placeholder="Select month" /></SelectTrigger><SelectContent>{rpMonthOptions.map((month) => <SelectItem key={month} value={month}>{month}</SelectItem>)}</SelectContent></Select></div>
                  ) : (
                    <div className="space-y-1"><Label>Header Mode</Label><Select value={headerMode} onValueChange={(v) => setHeaderMode(v as HeaderMode)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="sequential">Sequential</SelectItem><SelectItem value="excel">Excel</SelectItem></SelectContent></Select></div>
                  )}
                  {activePreset === "rp-wafer" ? (
                    <div className="space-y-1"><Label htmlFor="rp-custom-end-days-preview">Custom End Days</Label><Input id="rp-custom-end-days-preview" value={rpCustomEndDaysInput} onChange={(event) => setRpCustomEndDaysInput(event.target.value)} placeholder="8,15,22" disabled={rpWeekMode !== "custom"} /></div>
                  ) : activePreset === "lhp-input-fg" ? (
                    <>
                      <div className="space-y-1"><Label>LHP Week</Label><Select value={lhpWeekMode} onValueChange={(value) => setLhpWeekMode(value as LhpWeekMode)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="auto">Auto (Mon-Sun)</SelectItem><SelectItem value="custom">Custom (End Days)</SelectItem></SelectContent></Select></div>
                      <div className="space-y-1"><Label htmlFor="lhp-custom-end-days-preview">Custom End Days</Label><Input id="lhp-custom-end-days-preview" value={lhpCustomEndDaysInput} onChange={(event) => setLhpCustomEndDaysInput(event.target.value)} placeholder="8,15,22" disabled={lhpWeekMode !== "custom"} /></div>
                    </>
                  ) : activePreset === "bp-rekap-bs" ? (
                    <>
                      <div className="space-y-1"><Label>BP Week</Label><Select value={bpWeekMode} onValueChange={(value) => setBpWeekMode(value as BpWeekMode)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="auto">Auto (Mon-Sun)</SelectItem><SelectItem value="custom">Custom (End Days)</SelectItem></SelectContent></Select></div>
                      <div className="space-y-1"><Label htmlFor="bp-custom-end-days-preview">Custom End Days</Label><Input id="bp-custom-end-days-preview" value={bpCustomEndDaysInput} onChange={(event) => setBpCustomEndDaysInput(event.target.value)} placeholder="8,15,22" disabled={bpWeekMode !== "custom"} /></div>
                    </>
                  ) : null}
                  <div className="space-y-1"><Label htmlFor="jump-row">Jump Row (visible)</Label><Input id="jump-row" inputMode="numeric" value={jumpRowInput} onChange={(e) => setJumpRowInput(e.target.value)} /></div>
                  <div className="space-y-1"><Label htmlFor="jump-col">Jump Col (visible)</Label><Input id="jump-col" inputMode="numeric" value={jumpColInput} onChange={(e) => setJumpColInput(e.target.value)} /></div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" onClick={handleAutoFitColumns} disabled={isAutoFitting}>
                    {isAutoFitting ? (
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" /> Auto-fitting...
                      </span>
                    ) : (
                      "Auto-fit Columns (All Sanitized)"
                    )}
                  </Button>
                  <Button type="button" variant="ghost" onClick={handleResetColumnWidths} disabled={isAutoFitting || !columnWidthsByKey[widthKey]}>
                    Reset Widths
                  </Button>
                  <Button type="button" variant="outline" onClick={handleExportCsv} disabled={isExportingCsv || isAutoFitting}>
                    {isExportingCsv ? (
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" /> Exporting CSV...
                      </span>
                    ) : (
                      "Export CSV"
                    )}
                  </Button>
                  <Button type="button" variant="outline" onClick={handleExportExcel} disabled={isExportingExcel || isAutoFitting}>
                    {isExportingExcel ? (
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" /> Exporting Excel...
                      </span>
                    ) : (
                      "Export Excel"
                    )}
                  </Button>
                  {activePreset === "rp-wafer" && tablePreviewModel ? (
                    <Button
                      type="button"
                      variant="default"
                      onClick={async () => {
                        if (!user || !tablePreviewModel) return
                        setIsSavingToDb(true)
                         const { error } = await saveRpWaferLatest(projectId, {
                          aoa: serializeAoa(tablePreviewModel.aoa as unknown[][]),
                          metadata: {
                            fileName: fileName,
                            presetId: activePreset,
                            monthKey: rpSelectedMonth || null,
                            weekMode: rpWeekMode,
                            customEndDays: rpWeekMode === "custom" ? parseCustomEndDaysInput(rpCustomEndDaysInput) : [],
                            sheetName: sheet,
                            rowCount: tablePreviewModel.aoa.length,
                            colCount: tablePreviewModel.aoa.length > 0 ? tablePreviewModel.aoa[0].length : 0,
                          },
                          savedBy: {
                            uid: user.uid,
                            fullName: userProfile?.fullName ?? undefined,
                          },
                        })
                        setIsSavingToDb(false)
                        if (error) {
                          toast.error("Gagal menyimpan ke database", { description: error })
                        } else {
                          toast.success("Data berhasil disimpan ke database")
                          const serializedAoaData = serializeAoa(tablePreviewModel.aoa as unknown[][])
                          const items = extractUniqueItems(serializedAoaData)
                          saveRpWaferItems(projectId, {
                            items,
                            metadata: { presetId: activePreset, fileName, monthKey: rpSelectedMonth || null, itemCount: items.length },
                            savedBy: { uid: user.uid, fullName: userProfile?.fullName ?? undefined },
                          }).catch(() => toast.error("Gagal menyimpan item database"))
                        }
                      }}
                      disabled={isSavingToDb || !user}
                    >
                      {isSavingToDb ? (
                        <span className="inline-flex items-center gap-2">
                          <Loader2 className="h-4 w-4 animate-spin" /> Menyimpan...
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-2">
                          <Database className="h-4 w-4" /> Simpan ke Database
                        </span>
                      )}
                    </Button>
                  ) : null}
                  {activePreset === "lhp-input-fg" && tablePreviewModel ? (
                    <Button
                      type="button"
                      variant="default"
                      onClick={async () => {
                        if (!user || !tablePreviewModel) return
                        setIsSavingToDb(true)
                        const { error } = await saveLhpInputFgLatest(projectId, {
                          aoa: serializeAoa(tablePreviewModel.aoa as unknown[][]),
                          metadata: {
                            fileName: fileName,
                            presetId: activePreset,
                            monthKey: lhpSelectedMonth || null,
                            weekMode: lhpWeekMode,
                            customEndDays: lhpWeekMode === "custom" ? parseCustomEndDaysInput(lhpCustomEndDaysInput) : [],
                            sheetName: sheet,
                            rowCount: tablePreviewModel.aoa.length,
                            colCount: tablePreviewModel.aoa.length > 0 ? tablePreviewModel.aoa[0].length : 0,
                          },
                          savedBy: {
                            uid: user.uid,
                            fullName: userProfile?.fullName ?? undefined,
                          },
                        })
                        setIsSavingToDb(false)
                        if (error) {
                          toast.error("Gagal menyimpan ke database", { description: error })
                        } else {
                          toast.success("Data LHP berhasil disimpan ke database")
                          const serializedAoaData = serializeAoa(tablePreviewModel.aoa as unknown[][])
                          const items = extractUniqueItems(serializedAoaData)
                          saveLhpInputFgItems(projectId, {
                            items,
                            metadata: { presetId: activePreset, fileName, monthKey: lhpSelectedMonth || null, itemCount: items.length },
                            savedBy: { uid: user.uid, fullName: userProfile?.fullName ?? undefined },
                          }).catch(() => toast.error("Gagal menyimpan item database"))
                        }
                      }}
                      disabled={isSavingToDb || !user}
                    >
                      {isSavingToDb ? (
                        <span className="inline-flex items-center gap-2">
                          <Loader2 className="h-4 w-4 animate-spin" /> Menyimpan...
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-2">
                          <Database className="h-4 w-4" /> Simpan ke Database
                        </span>
                      )}
                    </Button>
                  ) : null}
                </div>

                {autoFitProgress ? (
                  <p className="text-xs text-muted-foreground">
                    Auto-fit progress: {autoFitProgress.processed.toLocaleString("id-ID")} / {autoFitProgress.total.toLocaleString("id-ID")} rows
                  </p>
                ) : null}

                {report && report.formulaCellsWithoutCachedValue > 0 ? (
                  <Alert><AlertCircle className="h-4 w-4" /><AlertTitle>Formula cached value missing</AlertTitle><AlertDescription>Ditemukan {report.formulaCellsWithoutCachedValue.toLocaleString("id-ID")} formula cells tanpa cached value.</AlertDescription></Alert>
                ) : null}

                {report ? (
                  <Card className="bg-muted/20"><CardHeader className="pb-3"><CardTitle className="text-sm sm:text-base">Sanitizer Report - {report.sheetName}</CardTitle></CardHeader><CardContent><dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-3 sm:text-sm"><Stat label="Rows Written" value={report.rowsWritten} /><Stat label="Cols Written" value={report.colsWritten} /><Stat label="Hidden Rows" value={report.hiddenRowsSkipped} /><Stat label="Hidden Cols" value={report.hiddenColsSkipped} /><Stat label="Empty Dropped" value={report.emptyRowsDropped} /><Stat label="Error Blanked" value={report.errorCellsBlanked} /></dl></CardContent></Card>
                ) : null}

                <VirtualizedGrid
                  preview={active}
                  density={density}
                  jumpRowInput={jumpRowInput}
                  jumpColInput={jumpColInput}
                  headerMode={headerMode}
                  columnWidths={columnWidthsByKey[widthKey]}
                  tableModel={tablePreviewModel}
                />
              </>
            )}
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  )
}

// ---------------------------------------------------------------------------
// Tab: Rencana Produksi Database
// ---------------------------------------------------------------------------

function RencanaProduksiDatabaseTab({ projectId }: { projectId: string }) {
  // RP Wafer subscription
  const [rpData, setRpData] = useState<RpWaferSavedDocument | null>(null)
  const [rpLoading, setRpLoading] = useState(true)

  // LHP Input FG subscription
  const [lhpData, setLhpData] = useState<LhpInputFgSavedDocument | null>(null)
  const [lhpLoading, setLhpLoading] = useState(true)

  useEffect(() => {
    const unsub = subscribeRpWaferLatest(
      projectId,
      (data) => { setRpData(data); setRpLoading(false) },
      () => { setRpLoading(false) },
    )
    return unsub
  }, [projectId])

  useEffect(() => {
    const unsub = subscribeLhpInputFgLatest(
      projectId,
      (data) => { setLhpData(data); setLhpLoading(false) },
      () => { setLhpLoading(false) },
    )
    return unsub
  }, [projectId])

  const isLoading = rpLoading || lhpLoading

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16 sm:py-20">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Memuat data dari database...</p>
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!rpData && !lhpData) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16 sm:py-20">
          <div className="flex flex-col items-center gap-4 text-center">
            <Database className="h-12 w-12 text-muted-foreground/50" />
            <div className="space-y-1.5">
              <p className="text-base font-medium text-muted-foreground">Belum ada data tersimpan</p>
              <p className="max-w-xs text-sm text-muted-foreground/70">
                Upload file di tab &ldquo;Input&rdquo;, lalu simpan ke database dari preview.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      {rpData ? (
        <DatabasePresetCard
          label="Rencana Produksi (RP Wafer)"
          savedData={rpData}
          onDelete={() => deleteRpWaferLatest(projectId)}
          deleteTitle="Hapus Data Rencana Produksi?"
        />
      ) : null}
      {lhpData ? (
        <DatabasePresetCard
          label="LHP Input FG"
          savedData={lhpData}
          onDelete={() => deleteLhpInputFgLatest(projectId)}
          deleteTitle="Hapus Data LHP Input FG?"
        />
      ) : null}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Shared Card for displaying saved preset data from Firestore
// ---------------------------------------------------------------------------

interface DatabasePresetCardData {
  aoa: (string | number | null)[][]
  metadata: {
    fileName: string
    monthKey: string | null
    weekMode: string
    rowCount: number
    colCount: number
    sheetName: string
  }
  savedAt: Date | null
  savedBy: { uid: string; fullName?: string } | null
}

interface DatabasePresetCardProps {
  label: string
  savedData: DatabasePresetCardData
  onDelete: () => Promise<{ error: string | null }>
  deleteTitle: string
}

function DatabasePresetCard({ label, savedData, onDelete, deleteTitle }: DatabasePresetCardProps) {
  const [isDeleting, setIsDeleting] = useState(false)
  const [density, setDensity] = useState<Density>("compact")
  const [headerMode, setHeaderMode] = useState<HeaderMode>("excel")
  const [jumpRowInput, setJumpRowInput] = useState("")
  const [jumpColInput, setJumpColInput] = useState("")
  const [columnWidths, setColumnWidths] = useState<number[]>([])
  const [isAutoFitting, setIsAutoFitting] = useState(false)
  const [isExportingCsv, setIsExportingCsv] = useState(false)
  const [isExportingExcel, setIsExportingExcel] = useState(false)

  const meta = savedData.metadata

  const dbPreview = useMemo((): SanitizedSheetPreview | null => {
    if (savedData.aoa.length === 0) return null
    const maxRow = savedData.aoa.length
    const maxCol = savedData.aoa[0].length
    const ws = XLSX.utils.aoa_to_sheet(savedData.aoa)
    return {
      sheetName: meta.sheetName || "Database",
      worksheet: ws,
      visibleRows: Array.from({ length: maxRow }, (_, i) => i),
      visibleCols: Array.from({ length: maxCol }, (_, i) => i),
      report: {
        sheetName: meta.sheetName || "Database",
        sourceMaxRow: maxRow,
        sourceMaxCol: maxCol,
        effectiveMaxRow: maxRow,
        hiddenRowsSkipped: 0,
        hiddenColsSkipped: 0,
        rowsWritten: maxRow,
        colsWritten: maxCol,
        emptyRowsDropped: 0,
        errorCellsBlanked: 0,
        cellsWrittenNonEmpty: savedData.aoa.reduce((sum, row) => sum + row.filter((c) => c !== null && c !== "").length, 0),
        formulaCellsWithoutCachedValue: 0,
      },
    }
  }, [savedData, meta.sheetName])

  const dbTableModel = useMemo((): PreviewTableModel | null => {
    if (savedData.aoa.length === 0) return null
    return {
      aoa: savedData.aoa as CellValue[][],
      rowPosByActual: new Map(savedData.aoa.map((_, i) => [i, i])),
      colPosByActual: new Map(savedData.aoa[0].map((_, i) => [i, i])),
    }
  }, [savedData])

  // Auto-fit column widths when data loads or changes
  useEffect(() => {
    if (!dbPreview || !dbTableModel) return
    let cancelled = false
    computeAutoFitColumnWidths(dbPreview, dbTableModel, density, () => {}, headerMode).then((widths) => {
      if (!cancelled) setColumnWidths(widths)
    })
    return () => { cancelled = true }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dbPreview, dbTableModel])

  if (!dbPreview || !dbTableModel) return null

  const savedAtLabel = savedData.savedAt
    ? new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(savedData.savedAt)
    : "-"
  const savedByLabel = savedData.savedBy?.fullName ?? savedData.savedBy?.uid ?? "-"

  async function handleAutoFit() {
    setIsAutoFitting(true)
    await new Promise((r) => setTimeout(r, 50))
    const widths = await computeAutoFitColumnWidths(dbPreview!, dbTableModel, density, () => {}, headerMode)
    setColumnWidths(widths)
    setIsAutoFitting(false)
  }

  async function handleExportCsv() {
    if (!dbTableModel) return
    setIsExportingCsv(true)
    await new Promise((r) => setTimeout(r, 50))
    const csv = buildSanitizedCsv(dbTableModel.aoa)
    downloadTextFile(buildExportBaseFilename(meta.fileName, meta.sheetName) + ".csv", `\uFEFF${csv}`, "text/csv;charset=utf-8")
    setIsExportingCsv(false)
    toast.success("CSV berhasil di-export")
  }

  async function handleExportExcel() {
    if (!dbTableModel) return
    setIsExportingExcel(true)
    await new Promise((r) => setTimeout(r, 50))
    const wb = XLSX.utils.book_new()
    const ws = XLSX.utils.aoa_to_sheet(dbTableModel.aoa)
    XLSX.utils.book_append_sheet(wb, ws, sanitizeSheetNameForExcel(meta.sheetName))
    XLSX.writeFile(wb, buildExportBaseFilename(meta.fileName, meta.sheetName) + ".xlsx")
    setIsExportingExcel(false)
    toast.success("Excel berhasil di-export")
  }

  async function handleDelete() {
    setIsDeleting(true)
    const { error } = await onDelete()
    setIsDeleting(false)
    if (error) {
      toast.error("Gagal menghapus data", { description: error })
    } else {
      toast.success("Data berhasil dihapus dari database")
    }
  }

  return (
    <Card>
      <CardHeader className="space-y-3 pb-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <CardTitle className="break-words text-sm leading-snug sm:text-base lg:text-lg">{label}</CardTitle>
            <CardDescription className="break-words text-[11px] leading-relaxed sm:text-xs">
              {meta.fileName ? <>{meta.fileName} &mdash; </> : null}Disimpan {savedAtLabel} oleh {savedByLabel}
            </CardDescription>
          </div>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" size="sm" disabled={isDeleting} className="h-8 w-full shrink-0 gap-1.5 text-xs sm:w-auto">
                {isDeleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                Hapus
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="mx-4 max-w-[calc(100vw-2rem)] sm:mx-auto sm:max-w-lg">
              <AlertDialogHeader>
                <AlertDialogTitle>{deleteTitle}</AlertDialogTitle>
                <AlertDialogDescription>
                  Data yang tersimpan di database akan dihapus secara permanen. Tindakan ini tidak dapat dibatalkan.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Batal</AlertDialogCancel>
                <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                  Ya, Hapus
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>

        <div className="flex flex-wrap gap-1 sm:gap-1.5">
          {meta.monthKey ? <Badge variant="secondary" className="text-[10px] sm:text-xs">{meta.monthKey}</Badge> : null}
          <Badge variant="secondary" className="text-[10px] sm:text-xs">{meta.weekMode === "auto" ? "Auto" : "Custom"}</Badge>
          <Badge variant="outline" className="text-[10px] sm:text-xs">{meta.rowCount}&times;{meta.colCount}</Badge>
          {meta.sheetName ? <Badge variant="outline" className="max-w-[10rem] truncate text-[10px] sm:max-w-none sm:text-xs">{meta.sheetName}</Badge> : null}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <Label className="text-xs">Density</Label>
            <Select value={density} onValueChange={(v) => setDensity(v as Density)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="compact">Compact</SelectItem>
                <SelectItem value="comfortable">Comfortable</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Header</Label>
            <Select value={headerMode} onValueChange={(v) => setHeaderMode(v as HeaderMode)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="excel">Excel</SelectItem>
                <SelectItem value="sequential">Sequential</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Jump Row</Label>
            <Input className="h-8 min-w-0 text-xs" type="text" value={jumpRowInput} onChange={(e) => setJumpRowInput(e.target.value)} placeholder="e.g. 10" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Jump Col</Label>
            <Input className="h-8 min-w-0 text-xs" type="text" value={jumpColInput} onChange={(e) => setJumpColInput(e.target.value)} placeholder="e.g. 5" />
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

        <VirtualizedGrid
          preview={dbPreview}
          density={density}
          jumpRowInput={jumpRowInput}
          jumpColInput={jumpColInput}
          headerMode={headerMode}
          columnWidths={columnWidths}
          tableModel={dbTableModel}
        />
      </CardContent>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// Tab: Plan vs Actual
// ---------------------------------------------------------------------------

function PlanVsActualTab({ projectId }: { projectId: string }) {
  const [rpData, setRpData] = useState<RpWaferSavedDocument | null>(null)
  const [lhpData, setLhpData] = useState<LhpInputFgSavedDocument | null>(null)
  const [mappings, setMappings] = useState<ItemMapping[]>([])
  const [rpLoading, setRpLoading] = useState(true)
  const [lhpLoading, setLhpLoading] = useState(true)
  const [mappingsLoading, setMappingsLoading] = useState(true)

  const [density, setDensity] = useState<Density>("compact")
  const [headerMode, setHeaderMode] = useState<HeaderMode>("excel")
  const [jumpRowInput, setJumpRowInput] = useState("")
  const [jumpColInput, setJumpColInput] = useState("")
  const [columnWidths, setColumnWidths] = useState<number[]>([])
  const [isAutoFitting, setIsAutoFitting] = useState(false)
  const [isExportingCsv, setIsExportingCsv] = useState(false)
  const [isExportingExcel, setIsExportingExcel] = useState(false)
  const [hideRpMeta, setHideRpMeta] = useState(false)
  const [hideLhpMeta, setHideLhpMeta] = useState(false)
  const [cutoffDay, setCutoffDay] = useState<number | null>(null)

  useEffect(() => {
    const unsub = subscribeRpWaferLatest(
      projectId,
      (data) => { setRpData(data); setRpLoading(false) },
      () => { setRpLoading(false) },
    )
    return unsub
  }, [projectId])

  useEffect(() => {
    const unsub = subscribeLhpInputFgLatest(
      projectId,
      (data) => { setLhpData(data); setLhpLoading(false) },
      () => { setLhpLoading(false) },
    )
    return unsub
  }, [projectId])

  useEffect(() => {
    const unsub = subscribeItemMappings(projectId, (data) => {
      setMappings(data)
      setMappingsLoading(false)
    })
    return unsub
  }, [projectId])

  const mergedAoa = useMemo(() => {
    if (!rpData || !lhpData) return null
    const result = buildPlanVsActualAoa(rpData.aoa, lhpData.aoa, mappings, cutoffDay ?? undefined)
    return result.length > 0 ? result : null
  }, [rpData, lhpData, mappings, cutoffDay])

  // Apply hide-meta filters: remove rows (unpaired items) and columns (meta cols)
  const filteredAoa = useMemo(() => {
    if (!mergedAoa || mergedAoa.length === 0) return null

    // Step 1: Filter rows — keep headers (first 3), filter data rows
    const headers = mergedAoa.slice(0, 3)
    const dataRows = mergedAoa.slice(3).filter((row) => {
      // hideRpMeta → focus on LHP side → hide rows where LHP has no data (col[3] === '—')
      if (hideRpMeta && String(row[3] ?? '') === '—') return false
      // hideLhpMeta → focus on RP side → hide rows where RP has no data (col[1] === '—')
      if (hideLhpMeta && String(row[1] ?? '') === '—') return false
      return true
    })

    const rowFiltered = [...headers, ...dataRows]

    // Step 2: Determine which columns to hide
    const hideCols = new Set<number>()
    if (hideRpMeta) { hideCols.add(1); hideCols.add(2) }
    if (hideLhpMeta) { hideCols.add(3); hideCols.add(4) }

    if (hideCols.size === 0) return rowFiltered

    // Remove hidden columns from every row
    return rowFiltered.map((row) =>
      row.filter((_, colIdx) => !hideCols.has(colIdx))
    )
  }, [mergedAoa, hideRpMeta, hideLhpMeta])

  // Build displayAoa: filteredAoa + subtotal rows per LINE + TOTAL row
  const displayAoa = useMemo(() => {
    if (!filteredAoa || filteredAoa.length <= 3) return filteredAoa

    const colCount = filteredAoa[0]?.length ?? 0
    const headerRow2 = filteredAoa[2] ?? []
    const dataRows = filteredAoa.slice(3)

    // Determine meta col count (LINE + visible item cols)
    const metaCount = hideRpMeta && hideLhpMeta ? 1 : hideRpMeta || hideLhpMeta ? 3 : 5

    // Helper: build a summary row (subtotal or grand total)
    function buildSummaryRow(label: string, rows: CellValue[][]): CellValue[] {
      const row: CellValue[] = new Array(colCount).fill(null)
      row[0] = label
      for (let i = 1; i < metaCount; i++) row[i] = ''

      const sums: number[] = new Array(colCount).fill(0)
      const hasVal: boolean[] = new Array(colCount).fill(false)

      for (const r of rows) {
        for (let c = metaCount; c < colCount; c++) {
          const lbl = String(headerRow2[c] ?? '')
          if (lbl === '%') continue
          const val = r[c]
          if (val == null || val === '') continue
          const n = typeof val === 'number' ? val : Number(val)
          if (!isNaN(n)) { sums[c] += n; hasVal[c] = true }
        }
      }

      for (let c = metaCount; c < colCount; c++) {
        const lbl = String(headerRow2[c] ?? '')
        if (lbl === '%') {
          const totalPlan = sums[c - 2] ?? 0
          const totalActual = sums[c - 1] ?? 0
          if (totalPlan === 0 || (!hasVal[c - 2] && !hasVal[c - 1])) {
            row[c] = ''
          } else {
            row[c] = `${((totalActual / totalPlan) * 100).toFixed(2)}%`
          }
        } else {
          row[c] = hasVal[c] ? sums[c] : null
        }
      }

      return row
    }

    // Group data rows by LINE (col 0), preserving order
    const result: CellValue[][] = [...filteredAoa.slice(0, 3)]
    let currentLine = ''
    let currentGroup: CellValue[][] = []

    for (const row of dataRows) {
      const line = String(row[0] ?? '').trim()
      if (line !== currentLine && currentGroup.length > 0) {
        // Flush previous group: data rows + subtotal
        result.push(...currentGroup)
        result.push(buildSummaryRow(`TOTAL LINE ${currentLine}`, currentGroup))
        currentGroup = []
      }
      currentLine = line
      currentGroup.push(row)
    }

    // Flush last group
    if (currentGroup.length > 0) {
      result.push(...currentGroup)
      result.push(buildSummaryRow(`TOTAL LINE ${currentLine}`, currentGroup))
    }

    // Grand total from all data rows
    result.push(buildSummaryRow('TOTAL', dataRows))

    return result
  }, [filteredAoa, hideRpMeta, hideLhpMeta])

  // Reset column widths when hide-meta toggles or cutoff change
  useEffect(() => {
    setColumnWidths([])
  }, [hideRpMeta, hideLhpMeta, cutoffDay])

  const pvaPreview = useMemo((): SanitizedSheetPreview | null => {
    if (!displayAoa || displayAoa.length === 0) return null
    const maxRow = displayAoa.length
    const maxCol = displayAoa[0]?.length ?? 0
    const ws = XLSX.utils.aoa_to_sheet(displayAoa)
    return {
      sheetName: "Plan vs Actual",
      worksheet: ws,
      visibleRows: Array.from({ length: maxRow }, (_, i) => i),
      visibleCols: Array.from({ length: maxCol }, (_, i) => i),
      report: {
        sheetName: "Plan vs Actual",
        sourceMaxRow: maxRow,
        sourceMaxCol: maxCol,
        effectiveMaxRow: maxRow,
        hiddenRowsSkipped: 0,
        hiddenColsSkipped: 0,
        rowsWritten: maxRow,
        colsWritten: maxCol,
        emptyRowsDropped: 0,
        errorCellsBlanked: 0,
        cellsWrittenNonEmpty: displayAoa.reduce((sum, row) => sum + row.filter((c) => c !== null && c !== "").length, 0),
        formulaCellsWithoutCachedValue: 0,
      },
    }
  }, [displayAoa])

  const pvaTableModel = useMemo((): PreviewTableModel | null => {
    if (!displayAoa || displayAoa.length === 0) return null
    return {
      aoa: displayAoa as CellValue[][],
      rowPosByActual: new Map(displayAoa.map((_, i) => [i, i])),
      colPosByActual: new Map(displayAoa[0].map((_, i) => [i, i])),
    }
  }, [displayAoa])

  // Auto-fit on mount
  useEffect(() => {
    if (!pvaTableModel || !pvaPreview || columnWidths.length > 0) return
    let cancelled = false
    setIsAutoFitting(true)
    computeAutoFitColumnWidths(pvaPreview, pvaTableModel, density, () => {}, headerMode).then((widths) => {
      if (!cancelled) {
        setColumnWidths(widths)
        setIsAutoFitting(false)
      }
    })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pvaTableModel, pvaPreview])

  // Stats
  const rpItemCount = rpData ? rpData.aoa.length - 3 : 0
  const lhpItemCount = lhpData ? lhpData.aoa.length - 3 : 0
  const matchedCount = mappings.filter((m) => m.rpItemNo && m.lhpItemNo).length

  async function handleAutoFit() {
    if (!pvaTableModel || !pvaPreview) return
    setIsAutoFitting(true)
    const widths = await computeAutoFitColumnWidths(pvaPreview, pvaTableModel, density, () => {}, headerMode)
    setColumnWidths(widths)
    setIsAutoFitting(false)
  }

  async function handleExportCsv() {
    if (!pvaTableModel) return
    setIsExportingCsv(true)
    try {
      const csv = buildSanitizedCsv(pvaTableModel.aoa)
      downloadTextFile("plan-vs-actual.csv", "\uFEFF" + csv, "text/csv;charset=utf-8")
    } finally {
      setIsExportingCsv(false)
    }
  }

  async function handleExportExcel() {
    if (!displayAoa) return
    setIsExportingExcel(true)
    try {
      const wb = XLSX.utils.book_new()
      const ws = XLSX.utils.aoa_to_sheet(displayAoa)

      const rows = displayAoa.length
      const cols = displayAoa[0]?.length ?? 0

      // ── Style constants ──
      const border = {
        top:    { style: "thin" as const, color: { rgb: "B0B0B0" } },
        bottom: { style: "thin" as const, color: { rgb: "B0B0B0" } },
        left:   { style: "thin" as const, color: { rgb: "B0B0B0" } },
        right:  { style: "thin" as const, color: { rgb: "B0B0B0" } },
      }
      const headerFont   = { bold: true, sz: 10, color: { rgb: "1E3A5F" } }
      const centerAlign   = { horizontal: "center" as const, vertical: "center" as const, wrapText: true }
      const fillHeaderL   = { fgColor: { rgb: "EBF5FF" } }   // header row 0-1
      const fillHeaderM   = { fgColor: { rgb: "DBEAFE" } }   // header row 2
      const fillSubtotal  = { fgColor: { rgb: "DBEAFE" } }   // blue-100 subtotal
      const fillTotal     = { fgColor: { rgb: "BFDBFE" } }   // blue-200 grand total
      const fillPeriod    = { fgColor: { rgb: "EFF6FF" } }   // P1-P4 header
      const fillYtd       = { fgColor: { rgb: "F0FDF4" } }   // YTD header
      const fillGrand     = { fgColor: { rgb: "FFFBEB" } }   // GRAND header
      const fillPctBad    = { fgColor: { rgb: "FEE2E2" } }   // % >= 100
      const fillPctGood   = { fgColor: { rgb: "DCFCE7" } }   // % < 100

      // ── Apply cell styling ──
      for (let r = 0; r < rows; r++) {
        const firstCol = String(displayAoa[r]?.[0] ?? "")
        const isTotalRow    = firstCol === "TOTAL"
        const isSubtotalRow = firstCol.startsWith("TOTAL LINE")

        for (let c = 0; c < cols; c++) {
          const ref = XLSX.utils.encode_cell({ r, c })
          if (!ws[ref]) ws[ref] = { t: "s", v: "" }

          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const s: Record<string, any> = { border }

          // ── Row-level styling ──
          if (r <= 1) {
            s.fill = fillHeaderL; s.font = headerFont; s.alignment = centerAlign
          } else if (r === 2) {
            s.fill = fillHeaderM; s.font = headerFont; s.alignment = centerAlign
          } else if (isTotalRow) {
            s.fill = fillTotal; s.font = { bold: true, sz: 10 }
          } else if (isSubtotalRow) {
            s.fill = fillSubtotal; s.font = { bold: true, sz: 10 }
          }

          // ── Cell-level overrides for period/YTD/GRAND column headers ──
          if (r <= 2 && c >= 5) {
            const hdr = String(displayAoa[0]?.[c] ?? "").trim()
            if (/^P\d+$/.test(hdr))     s.fill = fillPeriod
            else if (hdr.startsWith("YTD")) s.fill = fillYtd
            else if (hdr === "GRAND")        s.fill = fillGrand
            s.font = headerFont; s.alignment = centerAlign
          }

          // ── Cell-level overrides for % achievement columns ──
          if (r > 2 && c >= 5) {
            const label = String(displayAoa[2]?.[c] ?? "")
            if (label === "%") {
              const raw = String(displayAoa[r]?.[c] ?? "")
              if (raw && raw !== "—") {
                const num = parseInt(raw, 10)
                if (!isNaN(num)) {
                  if (num >= 100) {
                    s.fill = fillPctBad
                    s.font = { ...(s.font ?? {}), color: { rgb: "B91C1C" } }
                  } else {
                    s.fill = fillPctGood
                    s.font = { ...(s.font ?? {}), color: { rgb: "15803D" } }
                  }
                }
              }
            }
          }

          ws[ref].s = s
        }
      }

      // ── Auto-fit column widths ──
      const colInfos: XLSX.ColInfo[] = []
      for (let c = 0; c < cols; c++) {
        let max = 8
        for (let r = 0; r < rows; r++) {
          const len = String(displayAoa[r]?.[c] ?? "").length
          if (len + 2 > max) max = len + 2
        }
        colInfos.push({ wch: Math.min(max, 40) })
      }
      ws["!cols"] = colInfos

      // ── Freeze header rows ──
      ws["!freeze"] = { xSplit: 0, ySplit: 3 }

      XLSX.utils.book_append_sheet(wb, ws, "Plan vs Actual")
      XLSX.writeFile(wb, "plan-vs-actual.xlsx")
    } finally {
      setIsExportingExcel(false)
    }
  }

  const isLoading = rpLoading || lhpLoading || mappingsLoading

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16 sm:py-20">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Memuat data Plan vs Actual...</p>
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!rpData || !lhpData) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16 sm:py-20">
          <div className="flex flex-col items-center gap-4 text-center">
            <ArrowLeftRight className="h-12 w-12 text-muted-foreground/50" />
            <div className="space-y-1.5">
              <p className="text-base font-medium text-muted-foreground">Data belum lengkap</p>
              <p className="max-w-sm text-sm text-muted-foreground/70">
                Simpan data <strong>RP Wafer</strong> dan <strong>LHP Input FG</strong> di tab &ldquo;Input&rdquo; → &ldquo;Rekap Data&rdquo; terlebih dahulu untuk melihat perbandingan Plan vs Actual.
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                {rpData ? (
                  <Badge variant="outline" className="gap-1 border-emerald-500/40 bg-emerald-50 text-xs text-emerald-700"><Check className="h-3 w-3" />RP Wafer</Badge>
                ) : (
                  <Badge variant="outline" className="gap-1 text-xs text-muted-foreground"><AlertCircle className="h-3 w-3" />RP Wafer belum ada</Badge>
                )}
                {lhpData ? (
                  <Badge variant="outline" className="gap-1 border-emerald-500/40 bg-emerald-50 text-xs text-emerald-700"><Check className="h-3 w-3" />LHP Input FG</Badge>
                ) : (
                  <Badge variant="outline" className="gap-1 text-xs text-muted-foreground"><AlertCircle className="h-3 w-3" />LHP Input FG belum ada</Badge>
                )}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!pvaPreview || !pvaTableModel) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16 sm:py-20">
          <div className="flex flex-col items-center gap-3 text-center">
            <AlertCircle className="h-10 w-10 text-muted-foreground/50" />
            <p className="text-sm text-muted-foreground">Gagal membangun data gabungan.</p>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader className="space-y-2 pb-4">
        <div className="min-w-0 space-y-1">
          <CardTitle className="text-sm sm:text-base lg:text-lg">Plan vs Actual</CardTitle>
          <CardDescription className="break-words text-[11px] leading-relaxed sm:text-xs">
            Perbandingan rencana produksi (RP) dan aktual (LHP) per item &mdash; digabungkan berdasarkan mapping item.
          </CardDescription>
        </div>
        <div className="flex flex-wrap gap-1 sm:gap-1.5">
          <Badge variant="secondary" className="text-[10px] sm:text-xs">{rpItemCount} item RP</Badge>
          <Badge variant="secondary" className="text-[10px] sm:text-xs">{lhpItemCount} item LHP</Badge>
          <Badge variant="outline" className="gap-1 border-emerald-500/40 bg-emerald-50 text-[10px] text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400 sm:text-xs">
            <Link2 className="h-2.5 w-2.5" />{matchedCount} matched
          </Badge>
          <Badge variant="outline" className="text-[10px] sm:text-xs">
            {(displayAoa?.length ?? 0) - 4} baris + total
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 sm:space-y-4">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {/* Density */}
          <Select value={density} onValueChange={(v) => setDensity(v as Density)}>
            <SelectTrigger className="h-7 w-auto gap-1 px-2 text-[10px] sm:h-8 sm:px-3 sm:text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="compact">Compact</SelectItem>
              <SelectItem value="comfortable">Comfortable</SelectItem>
            </SelectContent>
          </Select>

          {/* Header mode */}
          <Select value={headerMode} onValueChange={(v) => setHeaderMode(v as HeaderMode)}>
            <SelectTrigger className="h-7 w-auto gap-1 px-2 text-[10px] sm:h-8 sm:px-3 sm:text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="excel">Excel Header</SelectItem>
              <SelectItem value="sequential">Sequential</SelectItem>
            </SelectContent>
          </Select>

          {/* Auto-fit */}
          <Button variant="outline" size="sm" onClick={handleAutoFit} disabled={isAutoFitting} className="h-7 gap-1 px-2 text-[10px] sm:h-8 sm:px-3 sm:text-xs">
            {isAutoFitting ? <Loader2 className="h-3 w-3 animate-spin" /> : <ArrowLeftRight className="h-3 w-3" />}
            <span className="hidden sm:inline">Auto-Fit</span>
          </Button>

          {/* Hide meta toggles */}
          <div className="flex items-center gap-3 rounded-md border border-border/60 bg-muted/30 px-2 py-1 sm:gap-4 sm:px-3 sm:py-1.5">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <Switch
                id="hide-rp-meta"
                checked={hideRpMeta}
                onCheckedChange={setHideRpMeta}
                className="scale-75 sm:scale-90"
              />
              <Label htmlFor="hide-rp-meta" className="cursor-pointer text-[10px] leading-none sm:text-xs">
                <span className="sm:hidden">RP</span>
                <span className="hidden sm:inline">Hide RP</span>
              </Label>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2">
              <Switch
                id="hide-lhp-meta"
                checked={hideLhpMeta}
                onCheckedChange={setHideLhpMeta}
                className="scale-75 sm:scale-90"
              />
              <Label htmlFor="hide-lhp-meta" className="cursor-pointer text-[10px] leading-none sm:text-xs">
                <span className="sm:hidden">LHP</span>
                <span className="hidden sm:inline">Hide LHP</span>
              </Label>
            </div>
          </div>

          {/* Cut-off day */}
          <div className="flex items-center gap-1.5 rounded-md border border-border/60 bg-muted/30 px-2 py-1 sm:gap-2 sm:px-3 sm:py-1.5">
            <Label htmlFor="cutoff-day" className="cursor-pointer whitespace-nowrap text-[10px] leading-none sm:text-xs">
              <span className="sm:hidden">s/d</span>
              <span className="hidden sm:inline">Cut-Off s/d tgl</span>
            </Label>
            <Input
              id="cutoff-day"
              type="number"
              min={1}
              max={31}
              placeholder="—"
              value={cutoffDay ?? ''}
              onChange={(e) => {
                const val = e.target.value
                if (val === '') { setCutoffDay(null); return }
                const n = parseInt(val, 10)
                if (!isNaN(n) && n >= 1 && n <= 31) setCutoffDay(n)
              }}
              className="h-6 w-10 px-1 text-center text-[10px] sm:h-7 sm:w-12 sm:px-2 sm:text-xs [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
          </div>

          {/* Spacer */}
          <div className="flex-1" />

          {/* Jump to */}
          <Input
            type="number"
            min={1}
            placeholder="Row"
            value={jumpRowInput}
            onChange={(e) => setJumpRowInput(e.target.value)}
            className="h-7 w-14 px-1.5 text-[10px] sm:h-8 sm:w-16 sm:text-xs"
          />
          <Input
            type="number"
            min={1}
            placeholder="Col"
            value={jumpColInput}
            onChange={(e) => setJumpColInput(e.target.value)}
            className="h-7 w-14 px-1.5 text-[10px] sm:h-8 sm:w-16 sm:text-xs"
          />

          {/* Export CSV */}
          <Button variant="outline" size="sm" onClick={handleExportCsv} disabled={isExportingCsv} className="h-7 gap-1 px-2 text-[10px] sm:h-8 sm:px-3 sm:text-xs">
            {isExportingCsv ? <Loader2 className="h-3 w-3 animate-spin" /> : <FileSpreadsheet className="h-3 w-3" />}
            <span className="hidden sm:inline">CSV</span>
          </Button>

          {/* Export Excel */}
          <Button variant="outline" size="sm" onClick={handleExportExcel} disabled={isExportingExcel} className="h-7 gap-1 px-2 text-[10px] sm:h-8 sm:px-3 sm:text-xs">
            {isExportingExcel ? <Loader2 className="h-3 w-3 animate-spin" /> : <FileSpreadsheet className="h-3 w-3" />}
            <span className="hidden sm:inline">Excel</span>
          </Button>
        </div>

        {/* Grid */}
        <VirtualizedGrid
          preview={pvaPreview}
          density={density}
          jumpRowInput={jumpRowInput}
          jumpColInput={jumpColInput}
          headerMode={headerMode}
          columnWidths={columnWidths}
          tableModel={pvaTableModel}
          getRowClassName={(rowIndex) => {
            if (rowIndex <= 1) return 'bg-primary/5'
            if (rowIndex === 2) return 'bg-primary/10 font-medium'
            const val = String(displayAoa?.[rowIndex]?.[0] ?? '')
            if (val === 'TOTAL') return 'bg-blue-200 dark:bg-blue-900/60 font-semibold'
            if (val.startsWith('TOTAL LINE')) return 'bg-blue-100 dark:bg-blue-900/40 font-medium'
            return ''
          }}
          getCellClassName={(_rowIndex, colIndex) => {
            if (!displayAoa || colIndex < 5) return ''
            if (_rowIndex <= 2) {
              const tgl = String(displayAoa[0]?.[colIndex] ?? '').trim()
              if (tgl === 'P1' || tgl === 'P2' || tgl === 'P3' || tgl === 'P4') return 'bg-blue-50/70 dark:bg-blue-950/20'
              if (tgl.startsWith('YTD')) return 'bg-green-50/70 dark:bg-green-950/20'
              if (tgl === 'GRAND') return 'bg-amber-50/70 dark:bg-amber-950/20'
              return ''
            }
            const label = String(displayAoa[2]?.[colIndex] ?? '')
            if (label === '%') {
              const val = String(displayAoa[_rowIndex]?.[colIndex] ?? '')
              if (!val || val === '—') return ''
              const num = parseInt(val, 10)
              if (isNaN(num)) return ''
              if (num >= 100) return 'bg-red-100/70 text-red-700 dark:bg-red-950/30 dark:text-red-400'
              return 'bg-green-100/70 text-green-700 dark:bg-green-950/30 dark:text-green-400'
            }
            return ''
          }}
        />
      </CardContent>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// Tab: Item Database
// ---------------------------------------------------------------------------

function ItemDatabaseTab({ projectId }: { projectId: string }) {
  const { user, userProfile } = useAuth()
  const [rpItems, setRpItems] = useState<ProductionItemsDocument | null>(null)
  const [lhpItems, setLhpItems] = useState<ProductionItemsDocument | null>(null)
  const [mappings, setMappings] = useState<ItemMapping[]>([])
  const [rpLoading, setRpLoading] = useState(true)
  const [lhpLoading, setLhpLoading] = useState(true)
  const [mappingsLoading, setMappingsLoading] = useState(true)
  const [isSyncing, setIsSyncing] = useState(false)

  useEffect(() => {
    const unsub = subscribeRpWaferItems(
      projectId,
      (data) => { setRpItems(data); setRpLoading(false) },
      () => { setRpLoading(false) },
    )
    return unsub
  }, [projectId])

  useEffect(() => {
    const unsub = subscribeLhpInputFgItems(
      projectId,
      (data) => { setLhpItems(data); setLhpLoading(false) },
      () => { setLhpLoading(false) },
    )
    return unsub
  }, [projectId])

  useEffect(() => {
    const unsub = subscribeItemMappings(projectId, (data) => {
      setMappings(data)
      setMappingsLoading(false)
    })
    return unsub
  }, [projectId])

  async function handleSync() {
    if (!user) return
    setIsSyncing(true)
    let rpCount = 0
    let lhpCount = 0

    try {
      const rpData = await getRpWaferLatest(projectId)
      if (rpData) {
        const items = extractUniqueItems(rpData.aoa)
        rpCount = items.length
        await saveRpWaferItems(projectId, {
          items,
          metadata: { presetId: "rp-wafer", fileName: rpData.metadata.fileName, monthKey: rpData.metadata.monthKey, itemCount: items.length },
          savedBy: { uid: user.uid, fullName: userProfile?.fullName ?? undefined },
        })
      }

      const lhpData = await getLhpInputFgLatest(projectId)
      if (lhpData) {
        const items = extractUniqueItems(lhpData.aoa)
        lhpCount = items.length
        await saveLhpInputFgItems(projectId, {
          items,
          metadata: { presetId: "lhp-input-fg", fileName: lhpData.metadata.fileName, monthKey: lhpData.metadata.monthKey, itemCount: items.length },
          savedBy: { uid: user.uid, fullName: userProfile?.fullName ?? undefined },
        })
      }
    } catch {
      toast.error("Gagal sync item dari database")
      setIsSyncing(false)
      return
    }

    setIsSyncing(false)

    if (rpCount === 0 && lhpCount === 0) {
      toast.error("Tidak ada data pivot di database untuk di-sync")
    } else {
      const parts: string[] = []
      if (rpCount > 0) parts.push(`${rpCount} item RP`)
      if (lhpCount > 0) parts.push(`${lhpCount} item LHP`)
      toast.success("Sync berhasil", { description: parts.join(", ") })
    }
  }

  const isLoading = rpLoading || lhpLoading || mappingsLoading

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16 sm:py-20">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Memuat item database...</p>
          </div>
        </CardContent>
      </Card>
    )
  }

  const matchedRpNos = new Set(mappings.filter((m) => m.rpItemNo && m.lhpItemNo).map((m) => m.rpItemNo))
  const registeredRpNos = new Set(mappings.filter((m) => m.rpItemNo && !m.lhpItemNo).map((m) => m.rpItemNo))
  const matchedLhpNos = new Set(mappings.filter((m) => m.rpItemNo && m.lhpItemNo).map((m) => m.lhpItemNo))
  const registeredLhpNos = new Set(mappings.filter((m) => !m.rpItemNo && m.lhpItemNo).map((m) => m.lhpItemNo))

  return (
    <Tabs defaultValue="item-list" className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <TabsList className="h-8 w-full sm:w-auto">
          <TabsTrigger value="item-list" className="h-7 flex-1 gap-1.5 text-xs sm:flex-none">
            <Package className="hidden h-3.5 w-3.5 sm:block" />
            Daftar Item
          </TabsTrigger>
          <TabsTrigger value="item-mapping" className="h-7 flex-1 gap-1.5 text-xs sm:flex-none">
            <Link2 className="hidden h-3.5 w-3.5 sm:block" />
            Mapping
            {mappings.length > 0 && (
              <Badge variant="secondary" className="ml-1 h-4 px-1 text-[10px]">{mappings.length}</Badge>
            )}
          </TabsTrigger>
        </TabsList>

        {/* Sync button — shown on Daftar Item only context */}
        <Button variant="outline" size="sm" onClick={handleSync} disabled={isSyncing || !user} className="h-8 w-full gap-1.5 sm:w-auto">
          {isSyncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          <span className="text-xs">Sync dari Database</span>
        </Button>
      </div>

      {/* Sub-tab: Daftar Item */}
      <TabsContent value="item-list" className="mt-0 space-y-4">
        {!rpItems && !lhpItems ? (
          <Card>
            <CardContent className="flex items-center justify-center py-16 sm:py-20">
              <div className="flex flex-col items-center gap-4 text-center">
                <Package className="h-12 w-12 text-muted-foreground/50" />
                <div className="space-y-1.5">
                  <p className="text-base font-medium text-muted-foreground">Belum ada item tersimpan</p>
                  <p className="max-w-xs text-sm text-muted-foreground/70">
                    Klik &ldquo;Sync dari Database&rdquo; untuk mengambil item dari data pivot, atau simpan data dari tab &ldquo;Input&rdquo;.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        ) : (
          <>
            {rpItems ? <ItemPresetCard label="Item RP Wafer" data={rpItems} matchedNos={matchedRpNos} registeredNos={registeredRpNos} /> : null}
            {lhpItems ? <ItemPresetCard label="Item LHP Input FG" data={lhpItems} matchedNos={matchedLhpNos} registeredNos={registeredLhpNos} /> : null}
          </>
        )}
      </TabsContent>

      {/* Sub-tab: Mapping */}
      <TabsContent value="item-mapping" className="mt-0">
        <MappingEditor
          projectId={projectId}
          rpItems={rpItems?.items ?? []}
          lhpItems={lhpItems?.items ?? []}
          mappings={mappings}
        />
      </TabsContent>
    </Tabs>
  )
}

// ---------------------------------------------------------------------------
// Mapping Editor
// ---------------------------------------------------------------------------

interface ProductionItem { itemNo: string; item: string; lines: string[] }

function ItemCombobox({
  items,
  value,
  onChange,
  placeholder,
  emptyLabel,
  disabled,
}: {
  items: ProductionItem[]
  value: string
  onChange: (val: string) => void
  placeholder: string
  emptyLabel: string
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const selected = items.find((i) => i.itemNo === value)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className="h-auto min-h-9 w-full justify-between gap-2 px-3 py-2 text-left font-normal"
        >
          <span className="min-w-0 flex-1 truncate text-xs">
            {selected ? (
              <span className="flex flex-col gap-0.5">
                <span className="font-mono text-[11px] text-muted-foreground">{selected.itemNo}</span>
                <span className="truncate text-xs">{selected.item}</span>
                {selected.lines.length > 0 && (
                  <span className="text-[10px] text-muted-foreground/70">LINE {selected.lines.join(", ")}</span>
                )}
              </span>
            ) : (
              <span className="text-muted-foreground">{placeholder}</span>
            )}
          </span>
          <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(420px,_90vw)] p-0" align="start">
        <Command>
          <CommandInput placeholder="Cari kode atau nama item..." className="h-9 text-xs" />
          <CommandList className="max-h-64">
            <CommandEmpty>
              <span className="text-xs text-muted-foreground">{emptyLabel}</span>
            </CommandEmpty>
            <CommandGroup>
              {items.map((item) => (
                <CommandItem
                  key={item.itemNo}
                  value={`${item.itemNo} ${item.item}`}
                  onSelect={() => {
                    onChange(item.itemNo === value ? "" : item.itemNo)
                    setOpen(false)
                  }}
                  className="flex items-start gap-2 py-2"
                >
                  <Check className={cn("mt-0.5 h-3.5 w-3.5 shrink-0", value === item.itemNo ? "opacity-100" : "opacity-0")} />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="font-mono text-[11px] text-muted-foreground">{item.itemNo}</span>
                    <span className="break-words text-xs leading-snug">{item.item}</span>
                    {item.lines.length > 0 && (
                      <span className="text-[10px] text-muted-foreground/60">LINE {item.lines.join(", ")}</span>
                    )}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

function MappingEditor({
  projectId,
  rpItems,
  lhpItems,
  mappings,
}: {
  projectId: string
  rpItems: ProductionItem[]
  lhpItems: ProductionItem[]
  mappings: ItemMapping[]
}) {
  const { user } = useAuth()
  const [selectedRp, setSelectedRp] = useState("")
  const [selectedLhp, setSelectedLhp] = useState("")
  const [isAdding, setIsAdding] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const mappedRpNos = useMemo(() => new Set(mappings.map((m) => m.rpItemNo)), [mappings])
  const mappedLhpNos = useMemo(() => new Set(mappings.map((m) => m.lhpItemNo)), [mappings])

  // Available items = not yet mapped (exclude currently selected in other box)
  const availableRp = useMemo(
    () => rpItems.filter((i) => !mappedRpNos.has(i.itemNo)),
    [rpItems, mappedRpNos],
  )
  const availableLhp = useMemo(
    () => lhpItems.filter((i) => !mappedLhpNos.has(i.itemNo)),
    [lhpItems, mappedLhpNos],
  )

  // Sort mappings: group by LINE, RP matched first, then RP-only, then LHP-only
  const sortedMappings = useMemo(
    () => [...mappings].sort((a, b) => {
      // Primary: LINE terkecil (rpLines first, fallback lhpLines)
      const lineA = a.rpLines?.[0] ?? a.lhpLines?.[0] ?? "zzz"
      const lineB = b.rpLines?.[0] ?? b.lhpLines?.[0] ?? "zzz"
      const lineCmp = lineA.localeCompare(lineB, undefined, { numeric: true })
      if (lineCmp !== 0) return lineCmp

      // Secondary: matched (both sides) → RP-only → LHP-only
      const rankA = (a.rpItemNo && a.lhpItemNo) ? 0 : a.rpItemNo ? 1 : 2
      const rankB = (b.rpItemNo && b.lhpItemNo) ? 0 : b.rpItemNo ? 1 : 2
      if (rankA !== rankB) return rankA - rankB

      // Tertiary: by item code
      const codeA = a.rpItemNo || a.lhpItemNo
      const codeB = b.rpItemNo || b.lhpItemNo
      return codeA.localeCompare(codeB)
    }),
    [mappings],
  )

  async function handleAdd() {
    if ((!selectedRp && !selectedLhp) || !user) return
    const rpItem = rpItems.find((i) => i.itemNo === selectedRp)
    const lhpItem = lhpItems.find((i) => i.itemNo === selectedLhp)

    setIsAdding(true)
    try {
      await addItemMapping(projectId, {
        rpItemNo: rpItem?.itemNo ?? "",
        rpItemName: rpItem?.item ?? "",
        rpLines: rpItem?.lines ?? [],
        lhpItemNo: lhpItem?.itemNo ?? "",
        lhpItemName: lhpItem?.item ?? "",
        lhpLines: lhpItem?.lines ?? [],
      })
      setSelectedRp("")
      setSelectedLhp("")
      toast.success("Mapping berhasil ditambahkan")
    } catch {
      toast.error("Gagal menambahkan mapping")
    } finally {
      setIsAdding(false)
    }
  }

  async function handleDelete(id: string) {
    setDeletingId(id)
    try {
      await deleteItemMapping(projectId, id)
      toast.success("Mapping dihapus")
    } catch {
      toast.error("Gagal menghapus mapping")
    } finally {
      setDeletingId(null)
    }
  }

  const canAdd = (!!selectedRp || !!selectedLhp) && !isAdding

  const noItemsAtAll = rpItems.length === 0 && lhpItems.length === 0

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Editor card */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm sm:text-base">Tambah Mapping</CardTitle>
          <CardDescription className="text-xs">
            Cocokkan item RP (rencana) dengan item LHP (aktual Oracle). Item yang sudah dipasangkan tidak akan muncul di pilihan.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {noItemsAtAll ? (
            <div className="rounded-lg border border-dashed px-4 py-8 text-center text-xs text-muted-foreground">
              Belum ada item. Sync item terlebih dahulu dari tab ini atau simpan data dari tab &ldquo;Input&rdquo;.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_1fr]">
                {/* RP Combobox */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">Item RP (Rencana)</Label>
                  <ItemCombobox
                    items={availableRp}
                    value={selectedRp}
                    onChange={setSelectedRp}
                    placeholder="Pilih item RP..."
                    emptyLabel="Semua item RP sudah dipasangkan"
                    disabled={isAdding}
                  />
                </div>

                {/* Arrow */}
                <div className="flex items-end justify-center pb-1 sm:items-center sm:pb-0">
                  <ArrowRight className="h-4 w-4 text-muted-foreground" />
                </div>

                {/* LHP Combobox */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">Item LHP (Aktual Oracle)</Label>
                  <ItemCombobox
                    items={availableLhp}
                    value={selectedLhp}
                    onChange={setSelectedLhp}
                    placeholder="Pilih item LHP..."
                    emptyLabel="Semua item LHP sudah dipasangkan"
                    disabled={isAdding}
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <Button size="sm" onClick={handleAdd} disabled={!canAdd} className="h-8 gap-1.5 text-xs">
                  {isAdding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
                  Tambah Mapping
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Mapping list card */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <div className="space-y-0.5">
              <CardTitle className="text-sm sm:text-base">
                Daftar Mapping
                {mappings.length > 0 && (
                  <Badge variant="secondary" className="ml-2 text-[10px]">{mappings.length} pasangan</Badge>
                )}
              </CardTitle>
              <CardDescription className="text-xs">
                Pasangan item RP ↔ LHP yang sudah dikonfigurasi
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {mappings.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed py-10 text-center">
              <Unlink2 className="h-8 w-8 text-muted-foreground/40" />
              <p className="text-xs text-muted-foreground">Belum ada mapping. Tambahkan pasangan item di atas.</p>
            </div>
          ) : (
            <>
              {/* Desktop (≥ 1024px): horizontal table */}
              <div className="hidden overflow-x-auto rounded-md border lg:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="whitespace-nowrap text-xs">#</TableHead>
                      <TableHead className="whitespace-nowrap text-xs">LINE RP</TableHead>
                      <TableHead className="whitespace-nowrap text-xs">RP Item No</TableHead>
                      <TableHead className="text-xs">Nama RP</TableHead>
                      <TableHead className="whitespace-nowrap text-xs">LINE LHP</TableHead>
                      <TableHead className="whitespace-nowrap text-xs">LHP Item No</TableHead>
                      <TableHead className="text-xs">Nama LHP</TableHead>
                      <TableHead className="whitespace-nowrap text-xs" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedMappings.map((m, idx) => (
                      <TableRow key={m.id}>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{idx + 1}</TableCell>
                        <TableCell className="whitespace-nowrap text-[11px] text-muted-foreground">
                          {m.rpLines && m.rpLines.length > 0
                            ? m.rpLines.map((l) => (
                                <Badge key={l} variant="secondary" className="mr-0.5 px-1 py-0 text-[10px]">{l}</Badge>
                              ))
                            : m.lhpLines && m.lhpLines.length > 0
                              ? m.lhpLines.map((l) => (
                                  <Badge key={l} variant="outline" className="mr-0.5 px-1 py-0 text-[10px] opacity-50">{l}</Badge>
                                ))
                              : <span className="text-muted-foreground/40">—</span>
                          }
                        </TableCell>
                        <TableCell className="whitespace-nowrap font-mono text-[11px]">
                          {m.rpItemNo || <span className="text-muted-foreground/50">—</span>}
                        </TableCell>
                        <TableCell className="text-xs leading-snug">
                          {m.rpItemName || (
                            <Badge variant="outline" className="px-1.5 py-0 text-[10px] text-muted-foreground">Tanpa pasangan</Badge>
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-[11px] text-muted-foreground">
                          {m.lhpLines && m.lhpLines.length > 0
                            ? m.lhpLines.map((l) => (
                                <Badge key={l} variant="secondary" className="mr-0.5 px-1 py-0 text-[10px]">{l}</Badge>
                              ))
                            : m.rpLines && m.rpLines.length > 0
                              ? m.rpLines.map((l) => (
                                  <Badge key={l} variant="outline" className="mr-0.5 px-1 py-0 text-[10px] opacity-50">{l}</Badge>
                                ))
                              : <span className="text-muted-foreground/40">—</span>
                          }
                        </TableCell>
                        <TableCell className="whitespace-nowrap font-mono text-[11px]">
                          {m.lhpItemNo || <span className="text-muted-foreground/50">—</span>}
                        </TableCell>
                        <TableCell className="text-xs leading-snug">
                          {m.lhpItemName || (
                            <Badge variant="outline" className="px-1.5 py-0 text-[10px] text-muted-foreground">Tanpa pasangan</Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            disabled={deletingId === m.id}
                            onClick={() => handleDelete(m.id)}
                          >
                            {deletingId === m.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile & Tablet (< 1024px): card layout */}
              <div className="space-y-3 lg:hidden">
                {sortedMappings.map((m, idx) => (
                  <div key={m.id} className="rounded-lg border bg-card p-3 sm:p-4">
                    {/* Header: number + delete */}
                    <div className="mb-3 flex items-center justify-between">
                      <Badge variant="secondary" className="text-[10px]">#{idx + 1}</Badge>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        disabled={deletingId === m.id}
                        onClick={() => handleDelete(m.id)}
                      >
                        {deletingId === m.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    </div>

                    {/* RP section */}
                    <div className="space-y-1 rounded-md bg-muted/40 p-2.5">
                      <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">RP (Rencana)</p>
                      {m.rpItemNo ? (
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[11px]">{m.rpItemNo}</span>
                            {m.rpLines && m.rpLines.length > 0 ? (
                              <span className="flex flex-wrap gap-0.5">
                                {m.rpLines.map((l) => (
                                  <Badge key={l} variant="secondary" className="px-1 py-0 text-[10px]">{l}</Badge>
                                ))}
                              </span>
                            ) : m.lhpLines && m.lhpLines.length > 0 ? (
                              <span className="flex flex-wrap gap-0.5">
                                {m.lhpLines.map((l) => (
                                  <Badge key={l} variant="outline" className="px-1 py-0 text-[10px] opacity-50">{l}</Badge>
                                ))}
                              </span>
                            ) : null}
                          </div>
                          <p className="break-words text-xs leading-snug">{m.rpItemName}</p>
                        </div>
                      ) : (
                        <div className="space-y-0.5">
                          {m.lhpLines && m.lhpLines.length > 0 && (
                            <div className="flex flex-wrap gap-0.5">
                              {m.lhpLines.map((l) => (
                                <Badge key={l} variant="outline" className="px-1 py-0 text-[10px] opacity-50">{l}</Badge>
                              ))}
                            </div>
                          )}
                          <p className="text-xs text-muted-foreground/50">— Tanpa pasangan</p>
                        </div>
                      )}
                    </div>

                    {/* Arrow divider */}
                    <div className="flex justify-center py-1.5">
                      <ArrowRight className="h-3.5 w-3.5 rotate-90 text-muted-foreground/50" />
                    </div>

                    {/* LHP section */}
                    <div className="space-y-1 rounded-md bg-muted/40 p-2.5">
                      <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">LHP (Aktual Oracle)</p>
                      {m.lhpItemNo ? (
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[11px]">{m.lhpItemNo}</span>
                            {m.lhpLines && m.lhpLines.length > 0 ? (
                              <span className="flex flex-wrap gap-0.5">
                                {m.lhpLines.map((l) => (
                                  <Badge key={l} variant="secondary" className="px-1 py-0 text-[10px]">{l}</Badge>
                                ))}
                              </span>
                            ) : m.rpLines && m.rpLines.length > 0 ? (
                              <span className="flex flex-wrap gap-0.5">
                                {m.rpLines.map((l) => (
                                  <Badge key={l} variant="outline" className="px-1 py-0 text-[10px] opacity-50">{l}</Badge>
                                ))}
                              </span>
                            ) : null}
                          </div>
                          <p className="break-words text-xs leading-snug">{m.lhpItemName}</p>
                        </div>
                      ) : (
                        <div className="space-y-0.5">
                          {m.rpLines && m.rpLines.length > 0 && (
                            <div className="flex flex-wrap gap-0.5">
                              {m.rpLines.map((l) => (
                                <Badge key={l} variant="outline" className="px-1 py-0 text-[10px] opacity-50">{l}</Badge>
                              ))}
                            </div>
                          )}
                          <p className="text-xs text-muted-foreground/50">— Tanpa pasangan</p>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Shared Card for displaying item list
// ---------------------------------------------------------------------------

function ItemPresetCard({
  label,
  data,
  matchedNos,
  registeredNos,
}: {
  label: string
  data: ProductionItemsDocument
  matchedNos: Set<string>
  registeredNos: Set<string>
}) {
  const meta = data.metadata
  const savedAtLabel = data.savedAt
    ? new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(data.savedAt)
    : "-"

  const matchedCount = data.items.filter((i) => matchedNos.has(i.itemNo)).length
  const registeredCount = data.items.filter((i) => registeredNos.has(i.itemNo)).length

  return (
    <Card>
      <CardHeader className="space-y-2 pb-4">
        <div className="min-w-0 space-y-1">
          <CardTitle className="text-sm sm:text-base lg:text-lg">{label}</CardTitle>
          <CardDescription className="break-words text-[11px] leading-relaxed sm:text-xs">
            {meta.fileName ? <>{meta.fileName} &mdash; </> : null}{meta.itemCount} item &mdash; Disimpan {savedAtLabel}
          </CardDescription>
        </div>
        <div className="flex flex-wrap gap-1 sm:gap-1.5">
          {meta.monthKey ? <Badge variant="secondary" className="text-[10px] sm:text-xs">{meta.monthKey}</Badge> : null}
          <Badge variant="outline" className="text-[10px] sm:text-xs">{meta.itemCount} item</Badge>
          {matchedCount > 0 && (
            <Badge variant="outline" className="gap-1 border-emerald-500/40 bg-emerald-50 text-[10px] text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400 sm:text-xs">
              <Check className="h-2.5 w-2.5" />{matchedCount} matched
            </Badge>
          )}
          {registeredCount > 0 && (
            <Badge variant="outline" className="gap-1 border-amber-500/40 bg-amber-50 text-[10px] text-amber-700 dark:bg-amber-950/30 dark:text-amber-400 sm:text-xs">
              {registeredCount} terdaftar
            </Badge>
          )}
          {meta.itemCount - matchedCount - registeredCount > 0 && (
            <Badge variant="outline" className="text-[10px] text-muted-foreground sm:text-xs">
              {meta.itemCount - matchedCount - registeredCount} unmatched
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="whitespace-nowrap text-xs">#</TableHead>
                <TableHead className="whitespace-nowrap text-xs">LINE</TableHead>
                <TableHead className="whitespace-nowrap text-xs">ITEM NO</TableHead>
                <TableHead className="text-xs">ITEM</TableHead>
                <TableHead className="whitespace-nowrap text-xs">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((item, idx) => {
                const isMatched = matchedNos.has(item.itemNo)
                const isRegistered = registeredNos.has(item.itemNo)
                return (
                  <TableRow key={`${item.itemNo}-${idx}`}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{idx + 1}</TableCell>
                    <TableCell className="whitespace-nowrap text-[11px]">
                      {item.lines.length > 0
                        ? item.lines.map((l) => (
                            <Badge key={l} variant="secondary" className="mr-0.5 px-1 py-0 text-[10px]">{l}</Badge>
                          ))
                        : <span className="text-muted-foreground/40">—</span>
                      }
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-mono text-xs">{item.itemNo}</TableCell>
                    <TableCell className="text-xs leading-snug">{item.item}</TableCell>
                    <TableCell>
                      {isMatched ? (
                        <Badge variant="outline" className="gap-1 border-emerald-500/40 bg-emerald-50 px-1.5 py-0 text-[10px] text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400">
                          <Check className="h-2.5 w-2.5" />Matched
                        </Badge>
                      ) : isRegistered ? (
                        <Badge variant="outline" className="px-1.5 py-0 text-[10px] text-amber-700 border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 dark:text-amber-400">
                          Terdaftar
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="px-1.5 py-0 text-[10px] text-muted-foreground">
                          Unmatched
                        </Badge>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}
              {data.items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-8 text-center text-xs text-muted-foreground">
                    Tidak ada item
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  )
}

function VirtualizedGrid({
  preview,
  density,
  jumpRowInput,
  jumpColInput,
  headerMode,
  columnWidths,
  tableModel,
  getRowClassName,
  getCellClassName,
}: {
  preview: SanitizedSheetPreview
  density: Density
  jumpRowInput: string
  jumpColInput: string
  headerMode: HeaderMode
  columnWidths?: number[]
  tableModel: PreviewTableModel | null
  getRowClassName?: (rowIndex: number) => string
  getCellClassName?: (rowIndex: number, colIndex: number) => string
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const dims = DIM[density]

  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: preview.visibleRows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => dims.row,
    overscan: 8,
  })
  const colVirtualizer = useVirtualizer({
    horizontal: true,
    count: preview.visibleCols.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (index) => columnWidths?.[index] ?? dims.col,
    overscan: 6,
  })

  const virtualRows = rowVirtualizer.getVirtualItems()
  const virtualCols = colVirtualizer.getVirtualItems()

  const totalHeight = rowVirtualizer.getTotalSize() + dims.header
  const totalWidth = colVirtualizer.getTotalSize() + dims.rowHeader

  useEffect(() => {
    rowVirtualizer.measure()
    colVirtualizer.measure()
  }, [density, rowVirtualizer, colVirtualizer, columnWidths])

  useEffect(() => {
    const target = Math.max(0, toSafeNumber(jumpRowInput, 1) - 1)
    rowVirtualizer.scrollToIndex(Math.min(target, Math.max(0, preview.visibleRows.length - 1)), { align: "start" })
  }, [jumpRowInput, preview.visibleRows.length, rowVirtualizer])

  useEffect(() => {
    const target = Math.max(0, toSafeNumber(jumpColInput, 1) - 1)
    colVirtualizer.scrollToIndex(Math.min(target, Math.max(0, preview.visibleCols.length - 1)), { align: "start" })
  }, [jumpColInput, preview.visibleCols.length, colVirtualizer])

  return (
    <div className="overflow-hidden rounded-lg border">
      <div ref={scrollRef} className="relative h-[58vh] overflow-auto sm:h-[60vh] lg:h-[58vh]">
        <div style={{ height: totalHeight, width: totalWidth, position: "relative" }}>
          <div className="sticky left-0 top-0 z-30 border-b bg-background" style={{ height: dims.header }}>
            <div className="absolute left-0 top-0 z-40 border-r border-b bg-muted/70 px-2 text-xs font-medium text-muted-foreground" style={{ width: dims.rowHeader, height: dims.header, lineHeight: `${dims.header}px` }}>#</div>
            {virtualCols.map((col) => {
              const actualCol = preview.visibleCols[col.index]
              return (
                <div key={`h-${col.key}`} className="absolute top-0 border-b border-r bg-background px-2 text-xs font-medium text-muted-foreground" style={{ left: dims.rowHeader + col.start, width: col.size, height: dims.header, lineHeight: `${dims.header}px` }}>
                  {formatColumnHeader(col.index, actualCol, headerMode)}
                </div>
              )
            })}
          </div>

          <div className="sticky left-0 z-20" style={{ width: dims.rowHeader }}>
            {virtualRows.map((row) => {
              const actualRow = preview.visibleRows[row.index]
              return (
                <div key={`r-${row.key}`} className={cn("absolute left-0 border-b border-r bg-muted/50 px-2 text-xs font-medium text-muted-foreground", getRowClassName?.(row.index))} style={{ top: row.start, width: dims.rowHeader, height: row.size, lineHeight: `${row.size}px` }}>
                  {formatRowHeader(row.index, actualRow, headerMode)}
                </div>
              )
            })}
          </div>

          <div style={{ position: "absolute", left: dims.rowHeader, top: dims.header }}>
            {virtualRows.map((row) => {
                const actualRow = preview.visibleRows[row.index]
                return virtualCols.map((col) => {
                  const actualCol = preview.visibleCols[col.index]
                  const value = getDisplayValue(preview, tableModel, actualRow, actualCol)
                  return (
                  <div key={`c-${row.key}-${col.key}`} className={cn("absolute border-b border-r px-2 text-xs sm:text-sm", getRowClassName?.(row.index), getCellClassName?.(row.index, col.index))} style={{ transform: `translate(${col.start}px, ${row.start}px)`, width: col.size, height: row.size, lineHeight: `${row.size}px` }}>
                    <span className="block truncate">{value}</span>
                  </div>
                )
              })
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

function ControlInput({ id, label, value, min, onChange }: { id: string; label: string; value: number; min: number; onChange: (value: number) => void }) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="number" min={min} value={value} onChange={(event) => onChange(toSafeNumber(event.target.value, value))} />
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium text-foreground">{value.toLocaleString("id-ID")}</dd>
    </>
  )
}

function toSafeNumber(raw: string, fallback: number) {
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? parsed : fallback
}

function toExcelColumn(index: number) {
  let current = index + 1
  let label = ""
  while (current > 0) {
    const remainder = (current - 1) % 26
    label = String.fromCharCode(65 + remainder) + label
    current = Math.floor((current - 1) / 26)
  }
  return label
}

async function computeAutoFitColumnWidths(
  preview: SanitizedSheetPreview,
  tableModel: PreviewTableModel | null,
  density: Density,
  onProgress: (processed: number, total: number) => void,
  headerMode: HeaderMode
) {
  const dims = DIM[density]
  const canvas = document.createElement("canvas")
  const context = canvas.getContext("2d")

  if (!context) {
    return preview.visibleCols.map(() => dims.col)
  }

  context.font = density === "compact" ? "500 12px ui-sans-serif" : "500 14px ui-sans-serif"

  const widths = preview.visibleCols.map((actualCol, visibleColIndex) => {
    const header = formatColumnHeader(visibleColIndex, actualCol, headerMode)
    return Math.max(dims.col, Math.ceil(context.measureText(header).width) + 24)
  })

  const totalRows = preview.visibleRows.length
  const chunkSize = 80

  for (let rowCursor = 0; rowCursor < totalRows; rowCursor += chunkSize) {
    const rowEnd = Math.min(totalRows, rowCursor + chunkSize)

    for (let rowIndex = rowCursor; rowIndex < rowEnd; rowIndex += 1) {
      const actualRow = preview.visibleRows[rowIndex]

      for (let colIndex = 0; colIndex < preview.visibleCols.length; colIndex += 1) {
        const actualCol = preview.visibleCols[colIndex]
        const value = getDisplayValue(preview, tableModel, actualRow, actualCol)
        if (!value) {
          continue
        }

        const width = Math.ceil(context.measureText(value).width) + 24
        if (width > widths[colIndex]) {
          widths[colIndex] = width
        }
      }
    }

    onProgress(rowEnd, totalRows)
    await new Promise<void>((resolve) => {
      window.setTimeout(resolve, 0)
    })
  }

  return widths
}

function formatColumnHeader(visibleColIndex: number, actualColIndex: number, mode: HeaderMode) {
  if (mode === "sequential") {
    return `${toExcelColumn(visibleColIndex)} (${visibleColIndex + 1})`
  }

  return `${toExcelColumn(actualColIndex)} (${actualColIndex + 1})`
}

function formatRowHeader(visibleRowIndex: number, actualRowIndex: number, mode: HeaderMode) {
  if (mode === "sequential") {
    return visibleRowIndex + 1
  }

  return actualRowIndex + 1
}

function buildSheetWidthKey(sheetName: string, headerMode: HeaderMode) {
  return `${sheetName}::${headerMode}`
}

function getPresetLabel(preset: MonthlyPlanPresetId) {
  if (preset === "rp-wafer") {
    return "RP Wafer"
  }

  if (preset === "lhp-input-fg") {
    return "LHP Oracle - Input FG"
  }

  if (preset === "eepe") {
    return "EEPE"
  }

  if (preset === "bp-rekap-bs") {
    return "BP Packing - REKAP_BS"
  }

  return "None"
}

function parseMonthKeyFromFilename(fileName: string) {
  const normalized = fileName.toUpperCase()
  const monthPattern = /(JANUARI|FEBRUARI|MARET|APRIL|MEI|JUNI|JULI|AGUSTUS|SEPTEMBER|OKTOBER|NOVEMBER|DESEMBER)\s+(20\d{2})/
  const match = normalized.match(monthPattern)
  if (!match) {
    return null
  }

  const month = mapIndonesianMonthToNumber(match[1])
  const year = Number(match[2])
  if (!month || !Number.isFinite(year)) {
    return null
  }

  return `${year}-${String(month).padStart(2, "0")}`
}

function mapIndonesianMonthToNumber(monthName: string) {
  const map: Record<string, number> = {
    JANUARI: 1,
    FEBRUARI: 2,
    MARET: 3,
    APRIL: 4,
    MEI: 5,
    JUNI: 6,
    JULI: 7,
    AGUSTUS: 8,
    SEPTEMBER: 9,
    OKTOBER: 10,
    NOVEMBER: 11,
    DESEMBER: 12,
  }

  return map[monthName] ?? null
}

function toMonthKey(date: Date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`
}

function buildYearMonthOptionsFromMonthKey(monthKey: string) {
  const match = monthKey.match(/^(\d{4})-(\d{2})$/)
  const year = match ? Number(match[1]) : new Date().getUTCFullYear()

  return Array.from({ length: 12 }, (_, index) => {
    return `${year}-${String(index + 1).padStart(2, "0")}`
  })
}

function parseCustomEndDaysInput(raw: string) {
  const values = raw
    .split(",")
    .map((part) => Number(part.trim()))
    .filter((value) => Number.isFinite(value) && Number.isInteger(value))
    .map((value) => Math.min(31, Math.max(1, value)))

  const unique = Array.from(new Set(values)).sort((a, b) => a - b)
  return unique.slice(0, 4)
}

function buildSanitizedCsv(aoa: CellValue[][]) {
  return aoa
    .map((row) => {
      return row
        .map((cell) => {
          const value = formatCsvCellValue(cell)
          return `"${value.replaceAll("\"", "\"\"")}"`
        })
        .join(",")
    })
    .join("\n")
}

function roundToNearestIntegerIfDecimal(value: string | number | boolean | Date | null) {
  if (typeof value === "number" && Number.isFinite(value) && !Number.isInteger(value)) {
    return Math.round(value)
  }

  if (typeof value === "string") {
    const normalized = value.trim().replaceAll(",", "")
    if (normalized === "") {
      return value
    }

    const parsed = Number(normalized)
    if (Number.isFinite(parsed) && !Number.isInteger(parsed)) {
      return Math.round(parsed)
    }
  }

  return value
}

function buildRoundedAoAWithDateSum(preview: SanitizedSheetPreview): PreviewTableModel {
  const aoa = buildSanitizedSheetAoA(preview).map((row) =>
    row.map((cell) => roundToNearestIntegerIfDecimal(cell) as CellValue)
  )

  const rowPosByActual = new Map<number, number>()
  const colPosByActual = new Map<number, number>()

  preview.visibleRows.forEach((actual, pos) => rowPosByActual.set(actual, pos))
  preview.visibleCols.forEach((actual, pos) => colPosByActual.set(actual, pos))

  const tglRowPos = findMarkerRowPosition(aoa, "TGL")
  const hariRowPos = findMarkerRowPosition(aoa, "HARI")
  const itemRowPos = findMarkerRowPosition(aoa, "ITEM")

  if (tglRowPos !== null) {
    const dateColPositions = aoa[tglRowPos]
      .map((value, index) => ({ value, index }))
      .filter((entry) => entry.value instanceof Date)
      .map((entry) => entry.index)

    const grandColPos = findAggregateColumnPosition(aoa, tglRowPos, hariRowPos)

    if (grandColPos !== null && dateColPositions.length > 0) {
      for (let rowPos = 0; rowPos < aoa.length; rowPos += 1) {
        if (rowPos === tglRowPos || rowPos === hariRowPos || rowPos === itemRowPos) {
          continue
        }

        const sum = dateColPositions.reduce((acc, colPos) => {
          const numeric = toRoundedNumeric(aoa[rowPos]?.[colPos] ?? null)
          return acc + (numeric ?? 0)
        }, 0)

        aoa[rowPos][grandColPos] = sum
      }
    }
  }

  return {
    aoa,
    rowPosByActual,
    colPosByActual,
  }
}

function getDisplayValue(
  preview: SanitizedSheetPreview,
  tableModel: PreviewTableModel | null,
  actualRow: number,
  actualCol: number
) {
  if (!tableModel) {
    return getPreviewCellDisplay(preview.worksheet, actualRow, actualCol)
  }

  const rowPos = tableModel.rowPosByActual.get(actualRow)
  const colPos = tableModel.colPosByActual.get(actualCol)
  if (rowPos === undefined || colPos === undefined) {
    return getPreviewCellDisplay(preview.worksheet, actualRow, actualCol)
  }

  const value = tableModel.aoa[rowPos]?.[colPos] ?? null
  return formatCsvCellValue(value)
}

function findMarkerRowPosition(aoa: CellValue[][], marker: string) {
  const target = marker.trim().toUpperCase()
  for (let rowPos = 0; rowPos < aoa.length; rowPos += 1) {
    const row = aoa[rowPos] ?? []
    const found = row.slice(0, Math.min(8, row.length)).some((value) => {
      return typeof value === "string" && value.trim().toUpperCase() === target
    })
    if (found) {
      return rowPos
    }
  }
  return null
}

function findAggregateColumnPosition(
  aoa: CellValue[][],
  tglRowPos: number,
  hariRowPos: number | null
) {
  const tglRow = aoa[tglRowPos] ?? []
  const grandPos = tglRow.findIndex(
    (value) => typeof value === "string" && value.trim().toUpperCase() === "GRAND"
  )
  if (grandPos >= 0) {
    return grandPos
  }

  if (hariRowPos !== null) {
    const hariRow = aoa[hariRowPos] ?? []
    const totalPos = hariRow.findIndex(
      (value) => typeof value === "string" && value.trim().toUpperCase() === "TOTAL"
    )
    if (totalPos >= 0) {
      return totalPos
    }
  }

  return null
}

function toRoundedNumeric(value: CellValue) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Number.isInteger(value) ? value : Math.round(value)
  }

  if (typeof value === "string") {
    const normalized = value.trim().replaceAll(",", "")
    if (!normalized) {
      return null
    }
    const parsed = Number(normalized)
    if (Number.isFinite(parsed)) {
      return Number.isInteger(parsed) ? parsed : Math.round(parsed)
    }
  }

  return null
}

function formatCsvCellValue(value: string | number | boolean | Date | null) {
  if (value === null || value === undefined) {
    return ""
  }

  if (value instanceof Date) {
    return formatDateJakarta(value)
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    return value.toLocaleString('en-US')
  }

  return String(value)
}

function downloadTextFile(filename: string, payload: string, mimeType: string) {
  const blob = new Blob([payload], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")

  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  URL.revokeObjectURL(url)
}

function buildExportBaseFilename(originalFileName: string, sheetName: string) {
  const sourceName = originalFileName.replace(/\.xlsx$/i, "") || "rencana-produksi"
  return sanitizeFileName(`${sourceName}__${sheetName}__sanitized`)
}

function sanitizeFileName(value: string) {
  return value.replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").trim()
}

function sanitizeSheetNameForExcel(sheetName: string) {
  const safe = sheetName.replace(/[\[\]:*?/\\]/g, "-").trim() || "Sheet1"
  return safe.length <= 31 ? safe : safe.slice(0, 31)
}

function pxToWch(px: number) {
  return Math.max(6, Math.ceil(px / 7))
}
