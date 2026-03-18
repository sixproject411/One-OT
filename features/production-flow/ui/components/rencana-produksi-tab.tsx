"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import * as XLSX from "xlsx-js-style"
import { toast } from "sonner"

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  extractEepePershiftActualTotals,
  parseEepeDateKeyFromFilename,
  type EepeDayRecord,
} from "@/features/production-flow/model/presets/eepe-pershift-actual-extractor"
import {
  buildEepeManualRecords,
  extractEepeManualRekapByDay,
  parseEepeManualMetaFromFilename,
} from "@/features/production-flow/model/presets/eepe-manual-rekap-extractor"
import {
  buildEepeMonthlyPivotPreview,
  type EepeWeeklyOptions,
} from "@/features/production-flow/model/presets/eepe-monthly-pivot"
import { buildEepePreviewTableModel } from "@/features/production-flow/model/presets/eepe-preset"
import {
  buildBpRekapBsPreviewTableModel,
  buildPivotPreviewFromBpRekapBs,
  type BpWeeklyOptions,
} from "@/features/production-flow/model/presets/bp-rekap-bs-preset"
import {
  extractInputFgValuesSnapshot,
  buildPivotPreviewFromInputFgRows,
  extractInputFgRows,
  listMonthOptions,
  pickDominantMonth,
  type LhpInputFgRow,
  type LhpInputFgValuesSnapshot,
  type LhpWeeklyOptions,
} from "@/features/production-flow/model/presets/lhp-input-fg-extractor"
import {
  applyPresetPostFilter,
  detectPreset,
  type MonthlyPlanPresetId,
  type MonthlyPlanPresetMode,
} from "@/features/production-flow/model/presets/preset-registry"
import {
  getRpWaferMonthSelection,
  type RpWaferWeeklyOptions,
} from "@/features/production-flow/model/presets/rp-wafer-preset"
import {
  DEFAULT_SANITIZER_OPTIONS,
  sanitizeWorkbookForPreview,
  type SanitizedSheetPreview,
  type SanitizerOptions,
} from "@/features/production-flow/model/xlsx-preview-sanitizer"
import {
  extractAllDowntimeData,
  getAvailableDowntimeSheets,
  type DowntimeSheetData,
  type DowntimeSheetName,
} from "@/features/production-flow/model/presets/downtime-utils"
import { RencanaProduksiPreviewPane } from "@/features/production-flow/ui/components/rencana-produksi-preview-pane"
import { RencanaProduksiUploadPane } from "@/features/production-flow/ui/components/rencana-produksi-upload-pane"
import {
  DEFAULT_PRODUCTION_FLOW_WEEK_GROUPING_CONFIG,
  saveProductionFlowWeekGroupingConfig,
  subscribeProductionFlowWeekGroupingConfig,
  type GlobalWeekGroupingMode,
  type ProductionFlowWeekGroupingConfig,
} from "@/features/production-flow/data/week-grouping-config-firestore"
import { DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG } from "@/features/production-flow/input/config"
import {
  buildExportBaseFilename,
  buildAoAFromPreview,
  buildOeeEntryAoAFromPreview,
  buildOeeReportAoAFromPreview,
  buildDateFormattedAoA,
  buildRoundedAoAWithDateSum,
  buildSanitizedCsv,
  buildSheetWidthKey,
  computeAutoFitColumnWidths,
  downloadTextFile,
  parseCustomEndDaysInput,
  parseMonthKeyFromFilename,
  pxToWch,
  sanitizeSheetNameForExcel,
  toMonthKey,
} from "@/features/production-flow/ui/lib/dashboard-utils"
import type { CellValue } from "@/features/production-flow/ui/lib/dashboard-utils"
import type { DateDisplayMode } from "@/features/production-flow/ui/lib/date-display"
import { useAuth } from "@/lib/firebase/auth-context"

type LoadStatus = "idle" | "reading" | "ready" | "error"
type SubTab = "upload" | "preview"
type Density = "compact" | "comfortable"
type HeaderMode = "excel" | "sequential"
type RpPlanSource = "update" | "awal"
type EepeManualDisplayMode = "detail" | "total"

interface EepeFileSummary {
  fileName: string
  dateKey?: string
  monthKey?: string
  status: "ok" | "skipped" | "duplicate"
  reason?: string
}

interface EepeManualFileSummary {
  fileName: string
  lineLabel?: string
  rasa?: string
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
  const [pendingFiles, setPendingFiles] = useState<File[]>([])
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
  const [dateDisplayMode, setDateDisplayMode] = useState<DateDisplayMode>("full")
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
  const [lhpInputFgValuesSnapshot, setLhpInputFgValuesSnapshot] = useState<LhpInputFgValuesSnapshot | null>(null)
  const [lhpMonthOptions, setLhpMonthOptions] = useState<string[]>([])
  const [lhpSelectedMonth, setLhpSelectedMonth] = useState("")
  const [weekGroupingConfig, setWeekGroupingConfig] = useState<ProductionFlowWeekGroupingConfig>(DEFAULT_PRODUCTION_FLOW_WEEK_GROUPING_CONFIG)
  const [weekGroupingDraftMode, setWeekGroupingDraftMode] = useState<GlobalWeekGroupingMode>(DEFAULT_PRODUCTION_FLOW_WEEK_GROUPING_CONFIG.mode)
  const [weekGroupingDraftInput, setWeekGroupingDraftInput] = useState(DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.customEndDaysInputDefault)
  const [isSavingWeekGroupingConfig, setIsSavingWeekGroupingConfig] = useState(false)
  const [eepeFiles, setEepeFiles] = useState<File[]>([])
  const [eepeFileSummaries, setEepeFileSummaries] = useState<EepeFileSummary[]>([])
  const [eepeRecords, setEepeRecords] = useState<EepeDayRecord[]>([])
  const [eepeMonthOptions, setEepeMonthOptions] = useState<string[]>([])
  const [eepeSelectedMonth, setEepeSelectedMonth] = useState("")
  const [eepeManualFiles, setEepeManualFiles] = useState<File[]>([])
  const [eepeManualFileSummaries, setEepeManualFileSummaries] = useState<EepeManualFileSummary[]>([])
  const [eepeManualRecords, setEepeManualRecords] = useState<EepeDayRecord[]>([])
  const [eepeManualMonthOptions, setEepeManualMonthOptions] = useState<string[]>([])
  const [eepeManualSelectedMonth, setEepeManualSelectedMonth] = useState("")
  const [eepeManualDisplayMode, setEepeManualDisplayMode] = useState<EepeManualDisplayMode>("detail")
  const [bpMonthOptions, setBpMonthOptions] = useState<string[]>([])
  const [bpSelectedMonth, setBpSelectedMonth] = useState("")
  const [rpMonthOptions, setRpMonthOptions] = useState<string[]>([])
  const [rpSelectedMonth, setRpSelectedMonth] = useState("")
  const [rpPlanSource, setRpPlanSource] = useState<RpPlanSource>("update")
  const [rpAppliedBuildSignature, setRpAppliedBuildSignature] = useState("")

  // Downtime state
  const [_downtimeMonthOptions, setDowntimeMonthOptions] = useState<string[]>([])
  const [_downtimeSelectedMonth, setDowntimeSelectedMonth] = useState("")
  const [downtimeSheetOptions, setDowntimeSheetOptions] = useState<DowntimeSheetName[]>([])
  const [downtimeSelectedSheet, setDowntimeSelectedSheet] = useState<DowntimeSheetName | "">("")
  const [_downtimeFileName, setDowntimeFileName] = useState("")
  const [downtimeSheetsData, setDowntimeSheetsData] = useState<DowntimeSheetData[]>([])

  const active = previews[sheet]
  const canPreview = status === "ready" && Boolean(active)
  const activePreset = presetMode === "auto" ? detectedPreset : presetMode
  const normalizedWeekGroupingSignature = useMemo(() => {
    const customEndDays = weekGroupingDraftMode === "custom" ? parseCustomEndDaysInput(weekGroupingDraftInput).join(",") : ""
    return `${weekGroupingDraftMode}::${customEndDays}`
  }, [weekGroupingDraftInput, weekGroupingDraftMode])
  const savedWeekGroupingSignature = useMemo(() => {
    const customEndDays = weekGroupingConfig.mode === "custom" ? weekGroupingConfig.customEndDays.join(",") : ""
    return `${weekGroupingConfig.mode}::${customEndDays}`
  }, [weekGroupingConfig.customEndDays, weekGroupingConfig.mode])
  const isWeekGroupingDirty = normalizedWeekGroupingSignature !== savedWeekGroupingSignature
  const globalCustomEndDays = useMemo(() => {
    return weekGroupingDraftMode === "custom" ? parseCustomEndDaysInput(weekGroupingDraftInput) : []
  }, [weekGroupingDraftInput, weekGroupingDraftMode])
  const resolveMonthSelection = useCallback((monthOptionsInput: string[], autoMonth: string, previousMonth: string) => {
    const monthOptions = monthOptionsInput.length > 0 ? monthOptionsInput : [autoMonth]
    const selectedMonth = monthOptions.includes(previousMonth)
      ? previousMonth
      : monthOptions.includes(autoMonth)
        ? autoMonth
        : monthOptions[0] ?? autoMonth

    return {
      monthOptions,
      selectedMonth,
    }
  }, [])
  const rpBuildSignature = useMemo(() => {
    const customEndDays = weekGroupingDraftMode === "custom" ? globalCustomEndDays.join(",") : ""
    return `${rpPlanSource}::${rpSelectedMonth}::${weekGroupingDraftMode}::${customEndDays}`
  }, [globalCustomEndDays, rpPlanSource, rpSelectedMonth, weekGroupingDraftMode])
  const rpNeedsResanitize = useMemo(() => {
    if (activePreset !== "rp-wafer") return false
    if (!workbook || status !== "ready") return false
    return rpBuildSignature !== rpAppliedBuildSignature
  }, [activePreset, rpAppliedBuildSignature, rpBuildSignature, status, workbook])
  const rpWaferWeeklyOptions = useMemo<RpWaferWeeklyOptions>(() => {
    if (weekGroupingDraftMode === "custom") {
      return {
        mode: "custom",
        customEndDays: globalCustomEndDays,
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
  }, [activeLineNumbers, globalCustomEndDays, rpSelectedMonth, weekGroupingDraftMode])
  const lhpWeeklyOptions = useMemo<LhpWeeklyOptions>(() => {
    if (weekGroupingDraftMode === "custom") {
      return {
        mode: "custom",
        customEndDays: globalCustomEndDays,
      }
    }

    return {
      mode: "auto",
      customEndDays: [],
    }
  }, [globalCustomEndDays, weekGroupingDraftMode])
  const bpWeeklyOptions = useMemo<BpWeeklyOptions>(() => {
    if (weekGroupingDraftMode === "custom") {
      return {
        mode: "custom",
        customEndDays: globalCustomEndDays,
      }
    }

    return {
      mode: "auto",
      customEndDays: [],
    }
  }, [globalCustomEndDays, weekGroupingDraftMode])
  const eepeWeeklyOptions = useMemo<EepeWeeklyOptions>(() => {
    if (weekGroupingDraftMode === "custom") {
      return {
        mode: "custom",
        customEndDays: globalCustomEndDays,
      }
    }

    return {
      mode: "auto",
      customEndDays: [],
    }
  }, [globalCustomEndDays, weekGroupingDraftMode])
  const eepeManualWeeklyOptions = useMemo<EepeWeeklyOptions>(() => {
    if (weekGroupingDraftMode === "custom") {
      return {
        mode: "custom",
        customEndDays: globalCustomEndDays,
      }
    }

    return {
      mode: "auto",
      customEndDays: [],
    }
  }, [globalCustomEndDays, weekGroupingDraftMode])
  const isEepeMonthlyPivot = activePreset === "eepe" && eepeRecords.length > 0
  const isEepeManualMonthlyPivot = activePreset === "eepe-manual" && eepeManualRecords.length > 0
  const tablePreviewModel = useMemo(() => {
    if (!active) {
      return null
    }

    if (activePreset === "eepe") {
      return isEepeMonthlyPivot ? buildAoAFromPreview(active) : buildEepePreviewTableModel(active)
    }

    if (activePreset === "eepe-manual") {
      return isEepeManualMonthlyPivot ? buildAoAFromPreview(active) : buildEepePreviewTableModel(active)
    }

    if (activePreset === "bp-rekap-bs") {
      return buildBpRekapBsPreviewTableModel(active)
    }

    if (activePreset === "oee-entry") {
      return buildOeeEntryAoAFromPreview(active)
    }

    if (activePreset === "oee-report") {
      return buildOeeReportAoAFromPreview(active)
    }

    return buildRoundedAoAWithDateSum(active)
  }, [active, activePreset, isEepeManualMonthlyPivot, isEepeMonthlyPivot])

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
      const [rows, inputFgValuesSnapshot] = await Promise.all([
        extractInputFgRows(wb, {
          allowedLines: activeLineNumbers.size > 0 ? activeLineNumbers : undefined,
        }),
        extractInputFgValuesSnapshot(wb),
      ])
      const detectedMonthOptions = listMonthOptions(rows)
      const dominantMonth = pickDominantMonth(rows)
      const autoMonth = dominantMonth || detectedMonthOptions[0] || toMonthKey(new Date())
      const { monthOptions, selectedMonth } = resolveMonthSelection(detectedMonthOptions, autoMonth, lhpSelectedMonth)

      setLhpRows(rows)
      setLhpInputFgValuesSnapshot(inputFgValuesSnapshot)
      setLhpMonthOptions(monthOptions)
      setLhpSelectedMonth(selectedMonth)
      setBpMonthOptions([])
      setBpSelectedMonth("")
      setColumnWidthsByKey({})
      setJumpRowInput("1")
      setJumpColInput("1")

      applyLhpPreview(rows, selectedMonth)
      setDetectedPreset("lhp-input-fg")
      setRpAppliedBuildSignature("")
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

  const applyEepeManualPreview = useCallback((records: EepeDayRecord[], monthKey: string) => {
    const effectiveRecords =
      eepeManualDisplayMode === "total"
        ? records.map((record) => ({
            ...record,
            lineOrder: record.lineOrder.filter((lineLabel) => !lineLabel.includes("-")),
          }))
        : records

    const preview = buildEepeMonthlyPivotPreview(effectiveRecords, monthKey, eepeManualWeeklyOptions, {
      sheetName: "EEPE_MANUAL_MONTHLY",
      rowHeaderLabels:
        eepeManualDisplayMode === "total"
          ? ["LINE", "METRIC"]
          : ["LINE", "RASA", "METRIC"],
      buildRowHeaderCells: (lineLabel) => {
        if (eepeManualDisplayMode === "total") {
          return [lineLabel]
        }

        const [line, rasa] = lineLabel.includes("-") ? lineLabel.split("-", 2) : [lineLabel, "TOTAL"]
        return [line, rasa]
      },
    })
    setPreviews({ [preview.sheetName]: preview })
    setOrder([preview.sheetName])
    setSheet(preview.sheetName)
    setStatus("ready")
    setTab("preview")
    setFileName(`EEPE_MANUAL_${monthKey}`)
  }, [eepeManualDisplayMode, eepeManualWeeklyOptions])

  const runEepeExtraction = async (
    payloads: Array<{ file: File; workbook?: XLSX.WorkBook }>
  ) => {
    setStatus("reading")
    setError(null)
    setEepeFiles(payloads.map((payload) => payload.file))
    setEepeManualFiles([])
    setWorkbook(null)
    setLhpRows([])
    setLhpInputFgValuesSnapshot(null)
    setLhpMonthOptions([])
    setLhpSelectedMonth("")
    setBpMonthOptions([])
    setBpSelectedMonth("")
    setRpMonthOptions([])
    setRpSelectedMonth("")
    setEepeManualFileSummaries([])
    setEepeManualRecords([])
    setEepeManualMonthOptions([])
    setEepeManualSelectedMonth("")
    setEepeManualDisplayMode("detail")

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
    const detectedMonthOptions = Array.from(new Set(records.map((record) => record.dateKey.slice(0, 7)))).sort()
    const autoMonth = detectedMonthOptions.includes(eepeSelectedMonth)
      ? eepeSelectedMonth
      : detectedMonthOptions[0] ?? toMonthKey(new Date())
    const { monthOptions, selectedMonth } = resolveMonthSelection(detectedMonthOptions, autoMonth, eepeSelectedMonth)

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
    setRpAppliedBuildSignature("")
  }

  const runEepeManualExtraction = async (
    payloads: Array<{ file: File; workbook?: XLSX.WorkBook }>,
  ) => {
    setStatus("reading")
    setError(null)
    setEepeManualFiles(payloads.map((payload) => payload.file))
    setEepeFiles([])
    setWorkbook(null)
    setLhpRows([])
    setLhpInputFgValuesSnapshot(null)
    setLhpMonthOptions([])
    setLhpSelectedMonth("")
    setBpMonthOptions([])
    setBpSelectedMonth("")
    setRpMonthOptions([])
    setRpSelectedMonth("")

    const summaries: EepeManualFileSummary[] = []
    const entries: Array<{
      lineLabel: string
      rasa: string
      monthKey: string
      extracted: NonNullable<ReturnType<typeof extractEepeManualRekapByDay>>
    }> = []
    const summaryIndexByLineRasaMonth = new Map<string, number>()

    for (const payload of payloads) {
      const file = payload.file
      const lowerName = file.name.toLowerCase()
      if (!lowerName.endsWith(".xls") && !lowerName.endsWith(".xlsx")) {
        summaries.push({ fileName: file.name, status: "skipped", reason: "File harus berformat .xls/.xlsx" })
        continue
      }

      const meta = parseEepeManualMetaFromFilename(file.name)
      if (!meta) {
        summaries.push({ fileName: file.name, status: "skipped", reason: "Format nama file tidak valid (contoh L19022026CH.xls)" })
        continue
      }

      const workbook =
        payload.workbook ??
        XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true, cellStyles: true })

      const extracted = extractEepeManualRekapByDay(workbook, meta.monthKey, options)
      if (!extracted) {
        summaries.push({ fileName: file.name, lineLabel: meta.lineLabel, rasa: meta.rasa, monthKey: meta.monthKey, status: "skipped", reason: "Data REKAP tidak ditemukan" })
        continue
      }

      const duplicateKey = `${meta.lineLabel}-${meta.rasa}-${meta.monthKey}`
      if (summaryIndexByLineRasaMonth.has(duplicateKey)) {
        const prevIndex = summaryIndexByLineRasaMonth.get(duplicateKey)
        if (prevIndex !== undefined) {
          summaries[prevIndex] = {
            ...summaries[prevIndex],
            status: "duplicate",
            reason: "Line-rasa duplikat, pakai file terakhir",
          }
        }
        for (let idx = entries.length - 1; idx >= 0; idx -= 1) {
          const entry = entries[idx]
          if (
            entry.lineLabel === meta.lineLabel &&
            entry.rasa === meta.rasa &&
            entry.monthKey === meta.monthKey
          ) {
            entries.splice(idx, 1)
            break
          }
        }
      }

      entries.push({
        lineLabel: meta.lineLabel,
        rasa: meta.rasa,
        monthKey: meta.monthKey,
        extracted,
      })
      summaryIndexByLineRasaMonth.set(duplicateKey, summaries.length)
      summaries.push({
        fileName: file.name,
        lineLabel: meta.lineLabel,
        rasa: meta.rasa,
        monthKey: meta.monthKey,
        status: "ok",
      })
    }

    const built = buildEepeManualRecords({ entries })
    const records = built.records
    const autoMonth = built.monthOptions.includes(eepeManualSelectedMonth)
      ? eepeManualSelectedMonth
      : built.monthOptions[0] ?? toMonthKey(new Date())
    const { monthOptions, selectedMonth } = resolveMonthSelection(built.monthOptions, autoMonth, eepeManualSelectedMonth)

    setEepeManualRecords(records)
    setEepeManualMonthOptions(monthOptions)
    setEepeManualSelectedMonth(selectedMonth)
    setEepeManualFileSummaries(summaries)
    setDetectedPreset("eepe-manual")
    setColumnWidthsByKey({})
    setJumpRowInput("1")
    setJumpColInput("1")

    if (records.length === 0) {
      setStatus("error")
      setError("Tidak ada data EEPE Manual REKAP yang valid")
      return
    }

    applyEepeManualPreview(records, selectedMonth)
    setRpAppliedBuildSignature("")
  }

  const runBpRekapBsExtraction = async (wb: XLSX.WorkBook, preferredMonth?: string) => {
    setStatus("reading")
    setError(null)

    try {
      const autoMonth = parseMonthKeyFromFilename(fileName) ?? toMonthKey(new Date())
      const { monthOptions, selectedMonth } = resolveMonthSelection([autoMonth], autoMonth, preferredMonth ?? bpSelectedMonth)

      setBpMonthOptions(monthOptions)
      setBpSelectedMonth(selectedMonth)
      setColumnWidthsByKey({})
      setJumpRowInput("1")
      setJumpColInput("1")

      applyBpPreview(wb, selectedMonth)
      setDetectedPreset("bp-rekap-bs")
      setRpAppliedBuildSignature("")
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

    if (fileList.length > 1 && presetMode !== "eepe" && presetMode !== "eepe-manual" && presetMode !== "auto") {
      setStatus("error")
      setError("Multi upload hanya tersedia untuk preset EEPE dan EEPE Manual")
      return
    }

    const allowsXls = presetMode === "eepe-manual" || presetMode === "oee-report" || presetMode === "auto"
    for (const file of fileList) {
      const lowerName = file.name.toLowerCase()
      const isXlsx = lowerName.endsWith(".xlsx")
      const isXls = lowerName.endsWith(".xls")
      if (!isXlsx && !(allowsXls && isXls)) {
        setStatus("error")
        setError(allowsXls ? "File harus berformat .xls/.xlsx" : "File harus berformat .xlsx")
        return
      }
    }

    setError(null)
    setStatus("idle")
    setTab("upload")
    setPendingFiles(fileList)
    setWorkbook(null)
    setOrder([])
    setPreviews({})
    setSheet("")
    setColumnWidthsByKey({})
    setJumpRowInput("1")
    setJumpColInput("1")
    setLhpRows([])
    setLhpInputFgValuesSnapshot(null)
    setLhpMonthOptions([])
    setLhpSelectedMonth("")
    setBpMonthOptions([])
    setBpSelectedMonth("")
    setEepeFileSummaries([])
    setEepeRecords([])
    setEepeMonthOptions([])
    setEepeSelectedMonth("")
    setEepeManualFiles([])
    setEepeManualFileSummaries([])
    setEepeManualRecords([])
    setEepeManualMonthOptions([])
    setEepeManualSelectedMonth("")
    setEepeManualDisplayMode("detail")
    setRpAppliedBuildSignature("")

    const isLikelyEepeManualBatch = fileList.every((file) => parseEepeManualMetaFromFilename(file.name) !== null)
    const isEepeManualCandidate =
      fileList.length > 1 && (presetMode === "eepe-manual" || (presetMode === "auto" && isLikelyEepeManualBatch))
    const isEepeCandidate =
      fileList.length > 1 && (presetMode === "eepe" || (presetMode === "auto" && !isLikelyEepeManualBatch))

    if (isEepeManualCandidate) {
      setEepeManualFiles(fileList)
      setFileName(fileList.length === 1 ? fileList[0].name : `${fileList.length} file EEPE Manual dipilih`)
      setDetectedPreset(presetMode === "eepe-manual" ? "eepe-manual" : "none")
      return
    }

    if (isEepeCandidate) {
      setEepeFiles(fileList)
      setFileName(fileList.length === 1 ? fileList[0].name : `${fileList.length} file EEPE dipilih`)
      setDetectedPreset(presetMode === "eepe" ? "eepe" : "none")
      return
    }

    setEepeFiles([])
    setEepeManualFiles([])

    const file = fileList[0]
    setFileName(file.name)

    try {
      const buffer = await file.arrayBuffer()
      const rawWorkbook = XLSX.read(buffer, { type: "array", cellDates: true, cellStyles: true })
      setWorkbook(rawWorkbook)
      setDetectedPreset(detectPreset(rawWorkbook))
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

    if (activePreset === "eepe" && eepeFiles.length > 0) {
      void runEepeExtraction(eepeFiles.map((file) => ({ file })))
      return
    }

    if (activePreset === "eepe-manual" && eepeManualRecords.length > 0) {
      applyEepeManualPreview(eepeManualRecords, eepeManualSelectedMonth)
      return
    }

    if (activePreset === "eepe-manual" && eepeManualFiles.length > 0) {
      void runEepeManualExtraction(eepeManualFiles.map((file) => ({ file })))
      return
    }

    const processWorkbook = async () => {
      let sourceWorkbook = workbook
      if (!sourceWorkbook) {
        const firstFile = pendingFiles[0]
        if (!firstFile) return
        const buffer = await firstFile.arrayBuffer()
        sourceWorkbook = XLSX.read(buffer, { type: "array", cellDates: true, cellStyles: true })
        setWorkbook(sourceWorkbook)
      }

      const autoPresetFromSource = detectPreset(sourceWorkbook)
    const resolvedPreset: MonthlyPlanPresetId =
      presetMode === "auto"
        ? autoPresetFromSource
        : presetMode === "none"
          ? "none"
          : presetMode

      if (resolvedPreset === "eepe") {
        if (eepeFiles.length > 0) {
          await runEepeExtraction(eepeFiles.map((file) => ({ file })))
        } else if (pendingFiles.length > 0) {
          await runEepeExtraction([{ file: pendingFiles[0], workbook: sourceWorkbook }])
        }
        return
      }

      if (resolvedPreset === "eepe-manual") {
        if (eepeManualFiles.length > 0) {
          await runEepeManualExtraction(eepeManualFiles.map((file) => ({ file })))
        } else if (pendingFiles.length > 0) {
          await runEepeManualExtraction([{ file: pendingFiles[0], workbook: sourceWorkbook }])
        }
        return
      }

      const workbookForRun = sourceWorkbook

      if (resolvedPreset === "lhp-input-fg") {
        await runLhpExtraction(workbookForRun)
        return
      }

      if (resolvedPreset === "bp-rekap-bs") {
        await runBpRekapBsExtraction(workbookForRun, bpSelectedMonth)
        return
      }

      setStatus("reading"); setError(null)
      const sanitized = sanitizeWorkbookForPreview(workbookForRun, options)
      const rpMonthSelection = getRpWaferMonthSelection(
        workbookForRun,
        sanitized.previewsBySheet,
        sanitized.defaultSheetName
      )
      const autoRpMonth = rpMonthSelection.dominantMonth ?? rpMonthSelection.monthOptions[0] ?? toMonthKey(new Date())
      const { monthOptions: nextRpMonthOptions, selectedMonth: nextRpSelectedMonth } =
        resolveMonthSelection(rpMonthSelection.monthOptions, autoRpMonth, rpSelectedMonth)

      setRpMonthOptions(nextRpMonthOptions)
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
      setOrder(Object.keys(postFiltered.previewsBySheet).sort((left, right) => {
        return workbookForRun.SheetNames.indexOf(left) - workbookForRun.SheetNames.indexOf(right)
      }))
      setPreviews(postFiltered.previewsBySheet)
      setSheet((prev) => (prev && postFiltered.previewsBySheet[prev] ? prev : postFiltered.defaultSheetName || workbookForRun.SheetNames[0] || ""))
      setDetectedPreset(postFiltered.detectedPreset)
      setColumnWidthsByKey({})
      setJumpRowInput("1")
      setJumpColInput("1")
      setStatus("ready")
      setTab("preview")
      if (postFiltered.detectedPreset === "rp-wafer") {
        const appliedCustomEndDays = weekGroupingDraftMode === "custom" ? globalCustomEndDays.join(",") : ""
        setRpAppliedBuildSignature(`${rpPlanSource}::${nextRpSelectedMonth}::${weekGroupingDraftMode}::${appliedCustomEndDays}`)
      } else {
        setRpAppliedBuildSignature("")
      }
      if (postFiltered.detectedPreset === "downtime" && workbookForRun) {
        const availableSheets = getAvailableDowntimeSheets(workbookForRun)
        const downtimeData = extractAllDowntimeData(workbookForRun, fileName)
        if (downtimeData.length > 0) {
          const monthOptions = [...new Set(downtimeData.map(d => d.monthKey))].sort()
          setDowntimeMonthOptions(monthOptions)
          setDowntimeSelectedMonth(monthOptions[0] ?? "")
          setDowntimeSelectedSheet(downtimeData[0].sheetName)
          setDowntimeSheetOptions(availableSheets)
          setDowntimeSheetsData(downtimeData)
          setDowntimeFileName(fileName)
        } else {
          setDowntimeSheetsData([])
        }
      }
    }

    processWorkbook().catch((e) => {
      setStatus("error")
      setError(e instanceof Error ? e.message : "Gagal sanitize data")
    })
  }

  const clear = () => {
    setWorkbook(null); setOrder([]); setPreviews({}); setSheet(""); setStatus("idle"); setError(null); setFileName(""); setTab("upload")
    setPendingFiles([])
    setColumnWidthsByKey({}); setIsAutoFitting(false); setAutoFitProgress(null)
    setLhpRows([]); setLhpInputFgValuesSnapshot(null); setLhpMonthOptions([]); setLhpSelectedMonth("")
    setEepeFiles([]); setEepeFileSummaries([]); setEepeRecords([]); setEepeMonthOptions([]); setEepeSelectedMonth("")
    setEepeManualFiles([]); setEepeManualFileSummaries([]); setEepeManualRecords([]); setEepeManualMonthOptions([]); setEepeManualSelectedMonth("")
    setEepeManualDisplayMode("detail")
    setBpMonthOptions([]); setBpSelectedMonth("")
    setRpMonthOptions([]); setRpSelectedMonth("")
    setRpPlanSource("update")
    setRpAppliedBuildSignature("")
    setDowntimeMonthOptions([])
    setDowntimeSelectedMonth("")
    setDowntimeSheetOptions([])
    setDowntimeSelectedSheet("")
    setDowntimeFileName("")
    setDowntimeSheetsData([])
    setDetectedPreset("none")
    if (inputRef.current) inputRef.current.value = ""
  }

  useEffect(() => {
    const unsubscribe = subscribeProductionFlowWeekGroupingConfig(
      projectId,
      (config) => {
        setWeekGroupingConfig(config)
        setWeekGroupingDraftMode(config.mode)
        setWeekGroupingDraftInput(config.mode === "custom" ? config.customEndDays.join(",") : DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.customEndDaysInputDefault)
      },
      () => {
        toast.error("Gagal memuat konfigurasi week grouping")
      }
    )

    return unsubscribe
  }, [projectId])

  const handleResetWeekGroupingDraft = useCallback(() => {
    setWeekGroupingDraftMode(weekGroupingConfig.mode)
    setWeekGroupingDraftInput(
      weekGroupingConfig.mode === "custom"
        ? weekGroupingConfig.customEndDays.join(",")
        : DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.customEndDaysInputDefault
    )
  }, [weekGroupingConfig.customEndDays, weekGroupingConfig.mode])

  const handleSaveWeekGroupingConfig = useCallback(async () => {
    if (!user) {
      toast.error("Login diperlukan untuk menyimpan konfigurasi week grouping")
      return
    }

    setIsSavingWeekGroupingConfig(true)
    const result = await saveProductionFlowWeekGroupingConfig(projectId, {
      mode: weekGroupingDraftMode,
      customEndDays: globalCustomEndDays,
      updatedBy: {
        uid: user.uid,
        fullName: userProfile?.fullName ?? undefined,
      },
    })
    setIsSavingWeekGroupingConfig(false)

    if (result.error) {
      toast.error(result.error)
      return
    }

    toast.success("Konfigurasi week grouping berhasil disimpan")
  }, [globalCustomEndDays, projectId, user, userProfile?.fullName, weekGroupingDraftMode])

  useEffect(() => {
    if (activePreset !== "downtime" || !downtimeSelectedSheet) {
      return
    }

    setSheet(downtimeSelectedSheet)
    setJumpRowInput("1")
    setJumpColInput("1")
  }, [activePreset, downtimeSelectedSheet, setSheet])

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

  useEffect(() => {
    if (activePreset !== "eepe-manual" || eepeManualRecords.length === 0 || !eepeManualSelectedMonth) {
      return
    }

    applyEepeManualPreview(eepeManualRecords, eepeManualSelectedMonth)
  }, [activePreset, applyEepeManualPreview, eepeManualDisplayMode, eepeManualRecords, eepeManualSelectedMonth])

  const handleAutoFitColumns = useCallback(async () => {
    if (!active || !sheet || isAutoFitting) {
      return
    }

    setIsAutoFitting(true)
    setAutoFitProgress({ processed: 0, total: active.visibleRows.length })

    try {
      const widths = await computeAutoFitColumnWidths(active, tablePreviewModel, density, (processed, total) => {
        setAutoFitProgress({ processed, total })
      }, headerMode, dateDisplayMode)

      setColumnWidthsByKey((prev) => ({
        ...prev,
        [buildSheetWidthKey(sheet, headerMode)]: widths,
      }))
    } finally {
      setIsAutoFitting(false)
    }
  }, [active, dateDisplayMode, density, headerMode, isAutoFitting, sheet, tablePreviewModel])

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
      const csv = buildSanitizedCsv(aoaOverride ?? tablePreviewModel.aoa, dateDisplayMode)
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
      const worksheet = XLSX.utils.aoa_to_sheet(buildDateFormattedAoA(aoaOverride ?? tablePreviewModel.aoa, dateDisplayMode))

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
        weekGroupingMode={weekGroupingDraftMode}
        setWeekGroupingMode={setWeekGroupingDraftMode}
        weekGroupingCustomEndDaysInput={weekGroupingDraftInput}
        setWeekGroupingCustomEndDaysInput={setWeekGroupingDraftInput}
        weekGroupingUpdatedAt={weekGroupingConfig.updatedAt}
        weekGroupingUpdatedByName={weekGroupingConfig.updatedBy?.fullName ?? null}
        isSavingWeekGroupingConfig={isSavingWeekGroupingConfig}
        isWeekGroupingDirty={isWeekGroupingDirty}
        saveWeekGroupingConfig={handleSaveWeekGroupingConfig}
        resetWeekGroupingConfig={handleResetWeekGroupingDraft}
          eepeFiles={eepeFiles}
          eepeFileSummaries={eepeFileSummaries}
          eepeSelectedMonth={eepeSelectedMonth}
          setEepeSelectedMonth={setEepeSelectedMonth}
          eepeMonthOptions={eepeMonthOptions}
          eepeManualFiles={eepeManualFiles}
          eepeManualFileSummaries={eepeManualFileSummaries}
          eepeManualSelectedMonth={eepeManualSelectedMonth}
          setEepeManualSelectedMonth={setEepeManualSelectedMonth}
          eepeManualMonthOptions={eepeManualMonthOptions}
          eepeManualDisplayMode={eepeManualDisplayMode}
          setEepeManualDisplayMode={setEepeManualDisplayMode}
          bpSelectedMonth={bpSelectedMonth}
          setBpSelectedMonth={setBpSelectedMonth}
          bpMonthOptions={bpMonthOptions}
        rpSelectedMonth={rpSelectedMonth}
        setRpSelectedMonth={setRpSelectedMonth}
        rpMonthOptions={rpMonthOptions}
        rpPlanSource={rpPlanSource}
        setRpPlanSource={setRpPlanSource}
        options={options}
        setOptions={setOptions}
        resanitize={resanitize}
        hasWorkbook={Boolean(workbook)}
        activeLineLabels={activeLineLabels}
        downtimeSelectedSheet={downtimeSelectedSheet}
        setDowntimeSelectedSheet={setDowntimeSelectedSheet}
        downtimeSheetOptions={downtimeSheetOptions}
      />

      <RencanaProduksiPreviewPane
        projectId={projectId}
        status={status}
        canPreview={canPreview}
        active={active}
        activePreset={activePreset}
        isEepeMonthlyPivot={isEepeMonthlyPivot}
        isEepeManualMonthlyPivot={isEepeManualMonthlyPivot}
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
        dateDisplayMode={dateDisplayMode}
        setDateDisplayMode={setDateDisplayMode}
        jumpRowInput={jumpRowInput}
        setJumpRowInput={setJumpRowInput}
        jumpColInput={jumpColInput}
        setJumpColInput={setJumpColInput}
        weekGroupingMode={weekGroupingDraftMode}
        weekGroupingCustomEndDaysInput={weekGroupingDraftInput}
        weekGroupingCustomEndDays={globalCustomEndDays}
        weekGroupingUpdatedAt={weekGroupingConfig.updatedAt}
        weekGroupingUpdatedByName={weekGroupingConfig.updatedBy?.fullName ?? null}
        isWeekGroupingDirty={isWeekGroupingDirty}
        lhpSelectedMonth={lhpSelectedMonth}
        setLhpSelectedMonth={setLhpSelectedMonth}
        lhpMonthOptions={lhpMonthOptions}
        lhpInputFgValuesSnapshot={lhpInputFgValuesSnapshot}
        bpSelectedMonth={bpSelectedMonth}
        setBpSelectedMonth={setBpSelectedMonth}
        bpMonthOptions={bpMonthOptions}
        eepeSelectedMonth={eepeSelectedMonth}
        setEepeSelectedMonth={setEepeSelectedMonth}
        eepeMonthOptions={eepeMonthOptions}
        eepeManualSelectedMonth={eepeManualSelectedMonth}
        setEepeManualSelectedMonth={setEepeManualSelectedMonth}
        eepeManualMonthOptions={eepeManualMonthOptions}
        eepeManualDisplayMode={eepeManualDisplayMode}
        setEepeManualDisplayMode={setEepeManualDisplayMode}
        rpSelectedMonth={rpSelectedMonth}
        setRpSelectedMonth={setRpSelectedMonth}
        rpMonthOptions={rpMonthOptions}
        rpPlanSource={rpPlanSource}
        rpNeedsResanitize={rpNeedsResanitize}
        downtimeSheetsData={downtimeSheetsData}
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
