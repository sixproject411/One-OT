"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import * as XLSX from "xlsx-js-style"

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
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
import { RencanaProduksiPreviewPane } from "@/features/production-flow/ui/components/rencana-produksi-preview-pane"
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
import type { CellValue } from "@/features/production-flow/ui/lib/dashboard-utils"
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

  const handleExportCsv = async (aoaOverride?: CellValue[][]) => {
    if (!active || !sheet || isExportingCsv || !tablePreviewModel) {
      return
    }

    setIsExportingCsv(true)
    try {
      const csv = buildSanitizedCsv(aoaOverride ?? tablePreviewModel.aoa)
      const filename = buildExportBaseFilename(fileName, sheet)
      downloadTextFile(`${filename}.csv`, `\uFEFF${csv}`, "text/csv;charset=utf-8")
    } finally {
      setIsExportingCsv(false)
    }
  }

  const handleExportExcel = async (aoaOverride?: CellValue[][]) => {
    if (!active || !sheet || isExportingExcel || !tablePreviewModel) {
      return
    }

    setIsExportingExcel(true)
    try {
      const worksheet = XLSX.utils.aoa_to_sheet(aoaOverride ?? tablePreviewModel.aoa)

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

      <RencanaProduksiPreviewPane
        projectId={projectId}
        status={status}
        canPreview={canPreview}
        active={active}
        activePreset={activePreset}
        isEepeMonthlyPivot={isEepeMonthlyPivot}
        tablePreviewModel={tablePreviewModel}
        fileName={fileName}
        user={user}
        userProfile={userProfile}
        sheet={sheet}
        setSheet={setSheet}
        order={order}
        density={density}
        setDensity={setDensity}
        headerMode={headerMode}
        setHeaderMode={setHeaderMode}
        jumpRowInput={jumpRowInput}
        setJumpRowInput={setJumpRowInput}
        jumpColInput={jumpColInput}
        setJumpColInput={setJumpColInput}
        lhpSelectedMonth={lhpSelectedMonth}
        setLhpSelectedMonth={setLhpSelectedMonth}
        lhpMonthOptions={lhpMonthOptions}
        lhpWeekMode={lhpWeekMode}
        setLhpWeekMode={setLhpWeekMode}
        lhpCustomEndDaysInput={lhpCustomEndDaysInput}
        setLhpCustomEndDaysInput={setLhpCustomEndDaysInput}
        bpSelectedMonth={bpSelectedMonth}
        setBpSelectedMonth={setBpSelectedMonth}
        bpMonthOptions={bpMonthOptions}
        bpWeekMode={bpWeekMode}
        setBpWeekMode={setBpWeekMode}
        bpCustomEndDaysInput={bpCustomEndDaysInput}
        setBpCustomEndDaysInput={setBpCustomEndDaysInput}
        eepeSelectedMonth={eepeSelectedMonth}
        setEepeSelectedMonth={setEepeSelectedMonth}
        eepeMonthOptions={eepeMonthOptions}
        eepeWeekMode={eepeWeekMode}
        setEepeWeekMode={setEepeWeekMode}
        eepeCustomEndDaysInput={eepeCustomEndDaysInput}
        setEepeCustomEndDaysInput={setEepeCustomEndDaysInput}
        rpSelectedMonth={rpSelectedMonth}
        setRpSelectedMonth={setRpSelectedMonth}
        rpMonthOptions={rpMonthOptions}
        rpWeekMode={rpWeekMode}
        setRpWeekMode={setRpWeekMode}
        rpCustomEndDaysInput={rpCustomEndDaysInput}
        setRpCustomEndDaysInput={setRpCustomEndDaysInput}
        handleAutoFitColumns={handleAutoFitColumns}
        handleResetColumnWidths={handleResetColumnWidths}
        handleExportCsv={handleExportCsv}
        handleExportExcel={handleExportExcel}
        isAutoFitting={isAutoFitting}
        autoFitProgress={autoFitProgress}
        columnWidths={columnWidthsByKey[widthKey]}
        isExportingCsv={isExportingCsv}
        isExportingExcel={isExportingExcel}
        isSavingToDb={isSavingToDb}
        setIsSavingToDb={setIsSavingToDb}
      />
    </Tabs>
  )
}
