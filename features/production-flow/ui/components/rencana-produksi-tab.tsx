"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import * as XLSX from "xlsx-js-style"
import { AlertCircle, Database, FileSpreadsheet, Loader2 } from "lucide-react"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { saveLhpInputFgLatest } from "@/features/production-flow/data/lhp-input-fg-firestore"
import { saveEepePershiftMonthlyLatest } from "@/features/production-flow/data/eepe-pershift-monthly-firestore"
import {
  extractUniqueItems,
  saveLhpInputFgItems,
  saveRpWaferItems,
} from "@/features/production-flow/data/production-items-firestore"
import { saveRpWaferLatest, serializeAoa } from "@/features/production-flow/data/rp-wafer-firestore"
import { saveBpRekapBsLatest } from "@/features/production-flow/data/bp-rekap-bs-firestore"
import {
  extractEepePershiftActualTotals,
  parseEepeDateKeyFromFilename,
  type EepeDayRecord,
} from "@/features/production-flow/model/presets/eepe-pershift-actual-extractor"
import {
  buildEepeMonthlyPivotPreview,
  DEFAULT_EEPE_WEEKLY_OPTIONS,
  type EepeWeekMode,
  type EepeWeeklyOptions,
} from "@/features/production-flow/model/presets/eepe-monthly-pivot"
import { buildEepePreviewTableModel, normalizeEepeWorkbookStrict } from "@/features/production-flow/model/presets/eepe-preset"
import {
  buildBpRekapBsPreviewTableModel,
  buildPivotPreviewFromBpRekapBs,
  DEFAULT_BP_WEEKLY_OPTIONS,
  type BpWeekMode,
  type BpWeeklyOptions,
} from "@/features/production-flow/model/presets/bp-rekap-bs-preset"
import {
  DEFAULT_LHP_WEEKLY_OPTIONS,
  buildPivotPreviewFromInputFgRows,
  extractInputFgRows,
  listMonthOptions,
  pickDominantMonth,
  type LhpInputFgRow,
  type LhpWeekMode,
  type LhpWeeklyOptions,
} from "@/features/production-flow/model/presets/lhp-input-fg-extractor"
import {
  applyPresetPostFilter,
  detectPreset,
  type MonthlyPlanPresetId,
  type MonthlyPlanPresetMode,
} from "@/features/production-flow/model/presets/preset-registry"
import {
  DEFAULT_RP_WAFER_WEEKLY_OPTIONS,
  getRpWaferMonthSelection,
  type RpWaferWeekMode,
  type RpWaferWeeklyOptions,
} from "@/features/production-flow/model/presets/rp-wafer-preset"
import {
  DEFAULT_SANITIZER_OPTIONS,
  sanitizeWorkbookForPreview,
  type SanitizedSheetPreview,
  type SanitizerOptions,
} from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { VirtualizedGrid } from "@/features/production-flow/ui/components/virtualized-grid"
import { RencanaProduksiUploadPane } from "@/features/production-flow/ui/components/rencana-produksi-upload-pane"
import {
  buildExportBaseFilename,
  buildAoAFromPreview,
  buildRoundedAoAWithDateSum,
  buildSanitizedCsv,
  buildSheetWidthKey,
  buildYearMonthOptionsFromMonthKey,
  computeAutoFitColumnWidths,
  downloadTextFile,
  parseCustomEndDaysInput,
  parseMonthKeyFromFilename,
  pxToWch,
  sanitizeSheetNameForExcel,
  toMonthKey,
} from "@/features/production-flow/ui/lib/dashboard-utils"
import { useAuth } from "@/lib/firebase/auth-context"

type LoadStatus = "idle" | "reading" | "ready" | "error"
type SubTab = "upload" | "preview"
type Density = "compact" | "comfortable"
type HeaderMode = "excel" | "sequential"

interface EepeFileSummary {
  fileName: string
  dateKey?: string
  monthKey?: string
  status: "ok" | "skipped" | "duplicate"
  reason?: string
}

interface RencanaProduksiTabProps {
  projectId: string
  activeLineNumbers: Set<number>
  activeLineLabels: string[]
}

export function RencanaProduksiTab({ projectId, activeLineNumbers, activeLineLabels }: RencanaProduksiTabProps) {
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
  const [eepeFiles, setEepeFiles] = useState<File[]>([])
  const [eepeFileSummaries, setEepeFileSummaries] = useState<EepeFileSummary[]>([])
  const [eepeRecords, setEepeRecords] = useState<EepeDayRecord[]>([])
  const [eepeMonthOptions, setEepeMonthOptions] = useState<string[]>([])
  const [eepeSelectedMonth, setEepeSelectedMonth] = useState("")
  const [eepeWeekMode, setEepeWeekMode] = useState<EepeWeekMode>(DEFAULT_EEPE_WEEKLY_OPTIONS.mode)
  const [eepeCustomEndDaysInput, setEepeCustomEndDaysInput] = useState("8,15,22")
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
        allowedLines: activeLineNumbers.size > 0 ? activeLineNumbers : undefined,
      }
    }

    return {
      mode: "auto",
      customEndDays: [],
      monthKey: rpSelectedMonth || undefined,
      allowedLines: activeLineNumbers.size > 0 ? activeLineNumbers : undefined,
    }
  }, [rpWeekMode, rpCustomEndDaysInput, rpSelectedMonth, activeLineNumbers])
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
  const eepeWeeklyOptions = useMemo<EepeWeeklyOptions>(() => {
    if (eepeWeekMode === "custom") {
      return {
        mode: "custom",
        customEndDays: parseCustomEndDaysInput(eepeCustomEndDaysInput),
      }
    }

    return {
      mode: "auto",
      customEndDays: [],
    }
  }, [eepeWeekMode, eepeCustomEndDaysInput])
  const isEepeMonthlyPivot = activePreset === "eepe" && eepeRecords.length > 0
  const tablePreviewModel = useMemo(() => {
    if (!active) {
      return null
    }

    if (activePreset === "eepe") {
      return isEepeMonthlyPivot ? buildAoAFromPreview(active) : buildEepePreviewTableModel(active)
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
      const rows = await extractInputFgRows(wb, {
        allowedLines: activeLineNumbers.size > 0 ? activeLineNumbers : undefined,
      })
      const monthOptions = listMonthOptions(rows)
      const dominantMonth = pickDominantMonth(rows)
      const selectedMonth = dominantMonth || monthOptions[0] || ""

      setLhpRows(rows)
      setLhpMonthOptions(monthOptions)
      setLhpSelectedMonth(selectedMonth)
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

  const applyEepePreview = useCallback((records: EepeDayRecord[], monthKey: string) => {
    const preview = buildEepeMonthlyPivotPreview(records, monthKey, eepeWeeklyOptions)
    setPreviews({ [preview.sheetName]: preview })
    setOrder([preview.sheetName])
    setSheet(preview.sheetName)
    setStatus("ready")
    setTab("preview")
    setFileName(`EEPE_${monthKey}`)
  }, [eepeWeeklyOptions])

  const runEepeExtraction = async (
    payloads: Array<{ file: File; workbook?: XLSX.WorkBook }>
  ) => {
    setStatus("reading")
    setError(null)
    setEepeFiles(payloads.map((payload) => payload.file))
    setWorkbook(null)
    setLhpRows([])
    setLhpMonthOptions([])
    setLhpSelectedMonth("")
    setBpMonthOptions([])
    setBpSelectedMonth("")
    setRpMonthOptions([])
    setRpSelectedMonth("")

    const summaries: EepeFileSummary[] = []
    const recordsByDate = new Map<string, EepeDayRecord>()
    const summaryIndexByDate = new Map<string, number>()

    for (const payload of payloads) {
      const file = payload.file
      if (!file.name.toLowerCase().endsWith(".xlsx")) {
        summaries.push({ fileName: file.name, status: "skipped", reason: "File harus berformat .xlsx" })
        continue
      }

      const dateKey = parseEepeDateKeyFromFilename(file.name)
      if (!dateKey) {
        summaries.push({ fileName: file.name, status: "skipped", reason: "Tanggal tidak ditemukan di nama file" })
        continue
      }

      const workbook = payload.workbook ?? XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true, cellStyles: true })
      const extracted = extractEepePershiftActualTotals(workbook, dateKey)
      if (!extracted) {
        summaries.push({ fileName: file.name, status: "skipped", reason: "Data PERSHIFT actual tidak ditemukan" })
        continue
      }

      if (recordsByDate.has(dateKey)) {
        const prevIndex = summaryIndexByDate.get(dateKey)
        if (prevIndex !== undefined) {
          summaries[prevIndex] = {
            ...summaries[prevIndex],
            status: "duplicate",
            reason: "Tanggal duplikat, pakai file terakhir",
          }
        }
      }

      recordsByDate.set(dateKey, extracted.record)
      summaryIndexByDate.set(dateKey, summaries.length)
      summaries.push({ fileName: file.name, dateKey, monthKey: dateKey.slice(0, 7), status: "ok" })
    }

    const records = Array.from(recordsByDate.values()).sort((a, b) => a.dateKey.localeCompare(b.dateKey))
    const monthOptions = Array.from(new Set(records.map((record) => record.dateKey.slice(0, 7)))).sort()
    const selectedMonth =
      monthOptions.includes(eepeSelectedMonth) ? eepeSelectedMonth : monthOptions[0] ?? ""

    setEepeRecords(records)
    setEepeMonthOptions(monthOptions)
    setEepeSelectedMonth(selectedMonth)
    setEepeFileSummaries(summaries)
    setDetectedPreset("eepe")
    setColumnWidthsByKey({})
    setJumpRowInput("1")
    setJumpColInput("1")

    if (records.length === 0) {
      setStatus("error")
      setError("Tidak ada data EEPE PERSHIFT yang valid")
      return
    }

    applyEepePreview(records, selectedMonth)
  }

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
    const fileList = files ? Array.from(files) : []
    if (fileList.length === 0) {
      return
    }

    if (fileList.length > 1 && presetMode !== "eepe" && presetMode !== "auto") {
      setStatus("error")
      setError("Multi upload hanya tersedia untuk preset EEPE")
      return
    }

    if (fileList.length > 1 && (presetMode === "eepe" || presetMode === "auto")) {
      await runEepeExtraction(fileList.map((file) => ({ file })))
      return
    }

    const file = fileList[0]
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

      if (resolvedPreset === "eepe") {
        await runEepeExtraction([{ file, workbook: rawWorkbook }])
        return
      }

      setEepeFiles([])
      setEepeFileSummaries([])
      setEepeRecords([])
      setEepeMonthOptions([])
      setEepeSelectedMonth("")

      const wb = rawWorkbook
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
    if (activePreset === "eepe" && eepeRecords.length > 0) {
      applyEepePreview(eepeRecords, eepeSelectedMonth)
      return
    }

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
    setEepeFiles([]); setEepeFileSummaries([]); setEepeRecords([]); setEepeMonthOptions([]); setEepeSelectedMonth("")
    setEepeWeekMode(DEFAULT_EEPE_WEEKLY_OPTIONS.mode); setEepeCustomEndDaysInput("8,15,22")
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

  useEffect(() => {
    if (activePreset !== "eepe" || eepeRecords.length === 0 || !eepeSelectedMonth) {
      return
    }

    applyEepePreview(eepeRecords, eepeSelectedMonth)
  }, [activePreset, applyEepePreview, eepeRecords, eepeSelectedMonth])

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

        <RencanaProduksiUploadPane
        inputRef={inputRef}
        dragActive={dragActive}
        setDragActive={setDragActive}
        handleFiles={handleFiles}
        clear={clear}
        status={status}
        canPreview={canPreview}
        setTab={setTab}
        presetMode={presetMode}
        setPresetMode={setPresetMode}
        detectedPreset={detectedPreset}
        fileName={fileName}
        error={error}
        activePreset={activePreset}
        lhpSelectedMonth={lhpSelectedMonth}
        setLhpSelectedMonth={setLhpSelectedMonth}
        lhpMonthOptions={lhpMonthOptions}
        isExtractingLhp={isExtractingLhp}
          lhpWeekMode={lhpWeekMode}
          setLhpWeekMode={setLhpWeekMode}
          lhpCustomEndDaysInput={lhpCustomEndDaysInput}
          setLhpCustomEndDaysInput={setLhpCustomEndDaysInput}
          eepeFiles={eepeFiles}
          eepeFileSummaries={eepeFileSummaries}
          eepeSelectedMonth={eepeSelectedMonth}
          setEepeSelectedMonth={setEepeSelectedMonth}
          eepeMonthOptions={eepeMonthOptions}
          eepeWeekMode={eepeWeekMode}
          setEepeWeekMode={setEepeWeekMode}
          eepeCustomEndDaysInput={eepeCustomEndDaysInput}
          setEepeCustomEndDaysInput={setEepeCustomEndDaysInput}
          bpSelectedMonth={bpSelectedMonth}
          setBpSelectedMonth={setBpSelectedMonth}
          bpMonthOptions={bpMonthOptions}
        bpWeekMode={bpWeekMode}
        setBpWeekMode={setBpWeekMode}
        bpCustomEndDaysInput={bpCustomEndDaysInput}
        setBpCustomEndDaysInput={setBpCustomEndDaysInput}
        rpSelectedMonth={rpSelectedMonth}
        setRpSelectedMonth={setRpSelectedMonth}
        rpMonthOptions={rpMonthOptions}
        rpWeekMode={rpWeekMode}
        setRpWeekMode={setRpWeekMode}
        rpCustomEndDaysInput={rpCustomEndDaysInput}
        setRpCustomEndDaysInput={setRpCustomEndDaysInput}
        options={options}
        setOptions={setOptions}
        resanitize={resanitize}
        hasWorkbook={Boolean(workbook)}
        activeLineLabels={activeLineLabels}
      />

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
                  ) : activePreset === "eepe" ? (
                    <div className="space-y-1"><Label>Month</Label><Select value={eepeSelectedMonth || undefined} onValueChange={setEepeSelectedMonth}><SelectTrigger><SelectValue placeholder="Select month" /></SelectTrigger><SelectContent>{eepeMonthOptions.map((month) => <SelectItem key={month} value={month}>{month}</SelectItem>)}</SelectContent></Select></div>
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
                  ) : activePreset === "eepe" ? (
                    <>
                      <div className="space-y-1"><Label>EEPE Week</Label><Select value={eepeWeekMode} onValueChange={(value) => setEepeWeekMode(value as EepeWeekMode)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="auto">Auto (Mon-Sun)</SelectItem><SelectItem value="custom">Custom (End Days)</SelectItem></SelectContent></Select></div>
                      <div className="space-y-1"><Label htmlFor="eepe-custom-end-days-preview">Custom End Days</Label><Input id="eepe-custom-end-days-preview" value={eepeCustomEndDaysInput} onChange={(event) => setEepeCustomEndDaysInput(event.target.value)} placeholder="8,15,22" disabled={eepeWeekMode !== "custom"} /></div>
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
                  {activePreset === "eepe" && isEepeMonthlyPivot && tablePreviewModel ? (
                    <Button
                      type="button"
                      variant="default"
                      onClick={async () => {
                        if (!user || !tablePreviewModel) return
                        setIsSavingToDb(true)
                        const { error } = await saveEepePershiftMonthlyLatest(projectId, {
                          aoa: serializeAoa(tablePreviewModel.aoa as unknown[][]),
                          metadata: {
                            fileName: fileName,
                            presetId: activePreset,
                            monthKey: eepeSelectedMonth || null,
                            weekMode: eepeWeekMode,
                            customEndDays: eepeWeekMode === "custom" ? parseCustomEndDaysInput(eepeCustomEndDaysInput) : [],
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
                          toast.success("Data EEPE berhasil disimpan ke database")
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
                  {activePreset === "bp-rekap-bs" && tablePreviewModel ? (
                    <Button
                      type="button"
                      variant="default"
                      onClick={async () => {
                        if (!user || !tablePreviewModel) return
                        setIsSavingToDb(true)
                        const { error } = await saveBpRekapBsLatest(projectId, {
                          aoa: serializeAoa(tablePreviewModel.aoa as unknown[][]),
                          metadata: {
                            fileName: fileName,
                            presetId: activePreset,
                            monthKey: bpSelectedMonth || null,
                            weekMode: bpWeekMode,
                            customEndDays: bpWeekMode === "custom" ? parseCustomEndDaysInput(bpCustomEndDaysInput) : [],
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
                          toast.success("Data BP Rekap BS berhasil disimpan ke database")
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

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium text-foreground">{value.toLocaleString("id-ID")}</dd>
    </>
  )
}
