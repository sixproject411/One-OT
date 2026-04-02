"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import * as XLSX from "xlsx-js-style"
import { toast } from "sonner"

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { saveBpRekapBsByMonth } from "@/features/production-flow/data/bp-rekap-bs-firestore"
import { saveDowntimeByMonth } from "@/features/production-flow/data/downtime-firestore"
import { saveEepePerGramasiMonthlyByMonth } from "@/features/production-flow/data/eepe-per-gramasi-monthly-firestore"
import { saveEepeManualMonthlyByMonth } from "@/features/production-flow/data/eepe-manual-monthly-firestore"
import { saveEepeManualPpicPershiftMonthlyByMonth } from "@/features/production-flow/data/eepe-manual-ppic-pershift-monthly-firestore"
import { saveEepeManualPershiftMonthlyByMonth } from "@/features/production-flow/data/eepe-manual-pershift-monthly-firestore"
import { saveEepePershiftMonthlyByMonth } from "@/features/production-flow/data/eepe-pershift-monthly-firestore"
import { saveLhpInputFgByMonth } from "@/features/production-flow/data/lhp-input-fg-firestore"
import { saveLhpInputFgPershiftByMonth } from "@/features/production-flow/data/lhp-input-fg-pershift-firestore"
import { saveOeeEntryByMonth } from "@/features/production-flow/data/oee-entry-firestore"
import { saveOeeReportByMonth } from "@/features/production-flow/data/oee-report-firestore"
import {
  extractUniqueItems,
  saveLhpInputFgItems,
  saveRpWaferAwalItems,
  saveRpWaferItems,
} from "@/features/production-flow/data/production-items-firestore"
import { saveRpWaferAwalByMonth } from "@/features/production-flow/data/rp-wafer-awal-firestore"
import { saveRpWaferByMonth, serializeAoa } from "@/features/production-flow/data/rp-wafer-firestore"
import {
  extractEepePerGramasiWorkbook,
  type EepePerGramasiExtractionResult,
} from "@/features/production-flow/model/presets/eepe-per-gramasi-extractor"
import {
  EEPE_ACTUAL_METRICS,
  extractEepePershiftActualTotals,
  parseEepeDateKeyFromFilename,
  type EepeDayRecord,
} from "@/features/production-flow/model/presets/eepe-pershift-actual-extractor"
import {
  buildEepeManualPpicPershiftPreview,
  buildEepeManualPpicPershiftRecords,
  buildEepeManualPershiftRecords,
  extractEepeManualBCombined,
  type EepeManualBShiftExtractResult,
  type EepeManualBPpicExtractResult,
  type EepeManualPpicDayRecord,
} from "@/features/production-flow/model/presets/eepe-manual-b-pershift-extractor"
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
  buildPivotPreviewFromInputFgPershiftRows,
  buildPivotPreviewFromInputFgRows,
  extractInputFgPershiftRows,
  extractInputFgRows,
  listMonthOptions,
  pickDominantMonth,
  type LhpInputFgPershiftRow,
  type LhpInputFgRow,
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
  buildDowntimeAoA,
  getAvailableDowntimeSheets,
  parseMonthFromFilename,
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
import {
  DEFAULT_PRODUCTION_FLOW_BUNDLE_SLOT_CONFIGS,
  DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG,
  hasMonthlyDataRows,
  resolveUploadPolicy,
  type ProductionFlowBundleSlotId,
} from "@/features/production-flow/input/config"
import {
  buildExportBaseFilename,
  buildAoAFromPreview,
  buildDateFormattedAoA,
  buildOeeEntryAoAFromPreview,
  buildOeeReportAoAFromPreview,
  buildRoundedAoAWithDateSum,
  buildSanitizedCsv,
  buildSheetWidthKey,
  computeAutoFitColumnWidths,
  deriveSingleMonthKeyFromOeeReportAoA,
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
type UploadMode = "single" | "bundle"
type BundleSlotStatus = "idle" | "ready" | "saving" | "success" | "error"

interface BundleSlotSummary {
  monthKey?: string
  rowCount?: number
  colCount?: number
  savedCount?: number
  sheetCount?: number
  detectedPreset?: MonthlyPlanPresetId
  message: string
}

interface BundleSlotState {
  files: File[]
  status: BundleSlotStatus
  error: string | null
  summary: BundleSlotSummary | null
}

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

interface EepePerGramasiFileSummary {
  fileName: string
  monthKey?: string
  status: "ok" | "skipped"
  reason?: string
}

const EEPE_PER_GRAMASI_FIXED_METRICS = [...EEPE_ACTUAL_METRICS.slice(0, 12), "TOTAL BS"] as const

interface RencanaProduksiTabProps {
  projectId: string
  activeLineNumbers: Set<number>
  activeLineLabels: string[]
}

const initialBundleSlotsState = (): Record<ProductionFlowBundleSlotId, BundleSlotState> =>
  Object.fromEntries(
    DEFAULT_PRODUCTION_FLOW_BUNDLE_SLOT_CONFIGS.map((slot) => [
      slot.id,
      {
        files: [],
        status: "idle",
        error: null,
        summary: null,
      } satisfies BundleSlotState,
    ]),
  ) as unknown as Record<ProductionFlowBundleSlotId, BundleSlotState>

export function RencanaProduksiTab({ projectId, activeLineNumbers, activeLineLabels }: RencanaProduksiTabProps) {
  const { user, userProfile } = useAuth()
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [uploadMode, setUploadMode] = useState<UploadMode>("single")
  const [bundleSlots, setBundleSlots] = useState<Record<ProductionFlowBundleSlotId, BundleSlotState>>(() => initialBundleSlotsState())
  const [bundleProgress, setBundleProgress] = useState<{ processed: number; total: number } | null>(null)
  const [isSavingBundle, setIsSavingBundle] = useState(false)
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
  const [lhpPershiftRows, setLhpPershiftRows] = useState<LhpInputFgPershiftRow[]>([])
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
  const [eepePerGramasiRecords, setEepePerGramasiRecords] = useState<EepeDayRecord[]>([])
  const [eepePerGramasiMonthOptions, setEepePerGramasiMonthOptions] = useState<string[]>([])
  const [eepePerGramasiSelectedMonth, setEepePerGramasiSelectedMonth] = useState("")
  const [eepePerGramasiSheetNames, setEepePerGramasiSheetNames] = useState<string[]>([])
  const [eepePerGramasiFileSummaries, setEepePerGramasiFileSummaries] = useState<EepePerGramasiFileSummary[]>([])
  const [eepeManualFiles, setEepeManualFiles] = useState<File[]>([])
  const [eepeManualFileSummaries, setEepeManualFileSummaries] = useState<EepeManualFileSummary[]>([])
  const [eepeManualRecords, setEepeManualRecords] = useState<EepeDayRecord[]>([])
  const [eepeManualPershiftRecords, setEepeManualPershiftRecords] = useState<EepeDayRecord[]>([])
  const [eepeManualPpicPershiftRecords, setEepeManualPpicPershiftRecords] = useState<EepeManualPpicDayRecord[]>([])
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
  const bundleFilledSlotIds = useMemo(
    () => DEFAULT_PRODUCTION_FLOW_BUNDLE_SLOT_CONFIGS.filter((slot) => bundleSlots[slot.id].files.length > 0).map((slot) => slot.id),
    [bundleSlots],
  )
  const bundleStatusCounts = useMemo(
    () =>
      Object.values(bundleSlots).reduce(
        (counts, slot) => {
          counts[slot.status] += 1
          return counts
        },
        { idle: 0, ready: 0, saving: 0, success: 0, error: 0 } as Record<BundleSlotStatus, number>,
      ),
    [bundleSlots],
  )
  const updateBundleSlot = useCallback((slotId: ProductionFlowBundleSlotId, updater: (slot: BundleSlotState) => BundleSlotState) => {
    setBundleSlots((prev) => ({
      ...prev,
      [slotId]: updater(prev[slotId]),
    }))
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
  const isEepePerGramasiMonthlyPivot = activePreset === "eepe-per-gramasi" && eepePerGramasiRecords.length > 0
  const isEepeManualMonthlyPivot = activePreset === "eepe-manual" && eepeManualRecords.length > 0
  const tablePreviewModel = useMemo(() => {
    if (!active) {
      return null
    }

    if (activePreset === "eepe") {
      return isEepeMonthlyPivot ? buildAoAFromPreview(active) : buildEepePreviewTableModel(active)
    }

    if (activePreset === "eepe-per-gramasi") {
      return isEepePerGramasiMonthlyPivot ? buildAoAFromPreview(active) : buildEepePreviewTableModel(active)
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
  }, [active, activePreset, isEepeManualMonthlyPivot, isEepeMonthlyPivot, isEepePerGramasiMonthlyPivot])

  const applyLhpPreview = useCallback((rows: LhpInputFgRow[], monthKey: string) => {
    const preview = buildPivotPreviewFromInputFgRows(rows, monthKey, lhpWeeklyOptions)
    setPreviews({ [preview.sheetName]: preview })
    setOrder([preview.sheetName])
    setSheet(preview.sheetName)
    setStatus("ready")
    setTab("preview")
  }, [lhpWeeklyOptions])

  const buildLhpPershiftPreview = useCallback((rows: LhpInputFgPershiftRow[], monthKey: string) => {
    return buildPivotPreviewFromInputFgPershiftRows(rows, monthKey, lhpWeeklyOptions)
  }, [lhpWeeklyOptions])

  const lhpPershiftTableData = useMemo(() => {
    if (lhpPershiftRows.length === 0 || !lhpSelectedMonth) {
      return null
    }

    const preview = buildLhpPershiftPreview(lhpPershiftRows, lhpSelectedMonth)
    return {
      preview,
      aoa: buildAoAFromPreview(preview).aoa,
    }
  }, [buildLhpPershiftPreview, lhpPershiftRows, lhpSelectedMonth])

  const runLhpExtraction = async (wb: XLSX.WorkBook) => {
    setIsExtractingLhp(true)
    setStatus("reading")
    setError(null)

    try {
      const [rows, pershiftRows] = await Promise.all([
        extractInputFgRows(wb, {
          allowedLines: activeLineNumbers.size > 0 ? activeLineNumbers : undefined,
        }),
        extractInputFgPershiftRows(wb, {
          allowedLines: activeLineNumbers.size > 0 ? activeLineNumbers : undefined,
        }),
      ])
      const detectedMonthOptions = listMonthOptions(rows)
      const dominantMonth = pickDominantMonth(rows)
      const autoMonth = dominantMonth || detectedMonthOptions[0] || toMonthKey(new Date())
      const { monthOptions, selectedMonth } = resolveMonthSelection(detectedMonthOptions, autoMonth, lhpSelectedMonth)

      setLhpRows(rows)
      setLhpPershiftRows(pershiftRows)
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

  const applyEepePerGramasiPreview = useCallback((records: EepeDayRecord[], monthKey: string) => {
    const preview = buildEepeMonthlyPivotPreview(records, monthKey, eepeWeeklyOptions, {
      sheetName: "EEPE_PER_GRAMASI_MONTHLY",
      rowHeaderLabels: ["LINE", "RASA", "GRAMASI", "SHIFT", "METRIC"],
      includeMetricsWithoutValues: EEPE_PER_GRAMASI_FIXED_METRICS,
      buildRowHeaderCells: (lineLabel) => {
        const [line = "", rasa = "", gramasi = "", shift = ""] = lineLabel.split("|")
        return [line, rasa, gramasi, shift]
      },
    })
    setPreviews({ [preview.sheetName]: preview })
    setOrder([preview.sheetName])
    setSheet(preview.sheetName)
    setStatus("ready")
    setTab("preview")
    setFileName(`EEPE_PER_GRAMASI_${monthKey}`)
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

  const buildEepeManualPershiftPreview = useCallback((records: EepeDayRecord[], monthKey: string) => {
    return buildEepeMonthlyPivotPreview(records, monthKey, eepeManualWeeklyOptions, {
      sheetName: "EEPE_MANUAL_PERSHIFT_MONTHLY",
      rowHeaderLabels: ["LINE", "RASA", "SHIFT", "METRIC"],
      buildRowHeaderCells: (lineLabel) => {
        const [line = "", rasa = "", shift = ""] = lineLabel.split("|")
        return [line, rasa, shift]
      },
    })
  }, [eepeManualWeeklyOptions])

  const eepeManualPershiftTableData = useMemo(() => {
    if (eepeManualPershiftRecords.length === 0 || !eepeManualSelectedMonth) {
      return null
    }

    const preview = buildEepeManualPershiftPreview(eepeManualPershiftRecords, eepeManualSelectedMonth)
    return {
      preview,
      aoa: buildAoAFromPreview(preview).aoa,
    }
  }, [buildEepeManualPershiftPreview, eepeManualPershiftRecords, eepeManualSelectedMonth])

  const eepeManualPpicPershiftTableData = useMemo(() => {
    if (eepeManualPpicPershiftRecords.length === 0 || !eepeManualSelectedMonth) {
      return null
    }

    const preview = buildEepeManualPpicPershiftPreview(
      eepeManualPpicPershiftRecords,
      eepeManualSelectedMonth,
      eepeManualWeeklyOptions,
    )

    return {
      preview,
      aoa: buildAoAFromPreview(preview).aoa,
    }
  }, [eepeManualPpicPershiftRecords, eepeManualSelectedMonth, eepeManualWeeklyOptions])

  const runEepeExtraction = async (
    payloads: Array<{ file: File; workbook?: XLSX.WorkBook }>
  ) => {
    setStatus("reading")
    setError(null)
    setEepeFiles(payloads.map((payload) => payload.file))
    setEepeManualFiles([])
    setEepePerGramasiRecords([])
    setEepePerGramasiMonthOptions([])
    setEepePerGramasiSelectedMonth("")
    setEepePerGramasiSheetNames([])
    setEepePerGramasiFileSummaries([])
    setWorkbook(null)
    setLhpRows([])
    setLhpPershiftRows([])
    setLhpMonthOptions([])
    setLhpSelectedMonth("")
    setBpMonthOptions([])
    setBpSelectedMonth("")
    setRpMonthOptions([])
    setRpSelectedMonth("")
    setEepeManualFileSummaries([])
    setEepeManualRecords([])
    setEepeManualPershiftRecords([])
    setEepeManualPpicPershiftRecords([])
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

  const runEepePerGramasiExtraction = async (wb: XLSX.WorkBook, sourceFileName: string) => {
    setStatus("reading")
    setError(null)
    setEepeFiles([])
    setEepeFileSummaries([])
    setEepeRecords([])
    setEepeMonthOptions([])
    setEepeSelectedMonth("")
    setEepePerGramasiRecords([])
    setEepePerGramasiMonthOptions([])
    setEepePerGramasiSelectedMonth("")
    setEepePerGramasiSheetNames([])
    setEepePerGramasiFileSummaries([])
    setEepeManualFiles([])
    setEepeManualFileSummaries([])
    setEepeManualRecords([])
    setEepeManualPershiftRecords([])
    setEepeManualPpicPershiftRecords([])
    setEepeManualMonthOptions([])
    setEepeManualSelectedMonth("")

    try {
      const extracted: EepePerGramasiExtractionResult = extractEepePerGramasiWorkbook(wb)
      if (extracted.records.length === 0 || extracted.monthOptions.length === 0) {
        throw new Error("Data EEPE Per Gramasi tidak ditemukan di sheet Gramasi Pershift")
      }

      const autoMonth = extracted.monthOptions.includes(eepePerGramasiSelectedMonth)
        ? eepePerGramasiSelectedMonth
        : extracted.monthOptions[0] ?? toMonthKey(new Date())
      const { monthOptions, selectedMonth } = resolveMonthSelection(
        extracted.monthOptions,
        autoMonth,
        eepePerGramasiSelectedMonth,
      )

      setWorkbook(wb)
      setEepePerGramasiRecords(extracted.records)
      setEepePerGramasiMonthOptions(monthOptions)
      setEepePerGramasiSelectedMonth(selectedMonth)
      setEepePerGramasiSheetNames(extracted.sheetNames)
      setEepePerGramasiFileSummaries([
        {
          fileName: sourceFileName,
          monthKey: selectedMonth,
          status: "ok",
        },
      ])
      setColumnWidthsByKey({})
      setJumpRowInput("1")
      setJumpColInput("1")
      applyEepePerGramasiPreview(extracted.records, selectedMonth)
      setDetectedPreset("eepe-per-gramasi")
      setRpAppliedBuildSignature("")
    } catch (extractError) {
      setEepePerGramasiRecords([])
      setEepePerGramasiMonthOptions([])
      setEepePerGramasiSelectedMonth("")
      setEepePerGramasiSheetNames([])
      setEepePerGramasiFileSummaries([
        {
          fileName: sourceFileName,
          status: "skipped",
          reason: extractError instanceof Error ? extractError.message : "Gagal extract EEPE Per Gramasi",
        },
      ])
      setStatus("error")
      setError(extractError instanceof Error ? extractError.message : "Gagal extract EEPE Per Gramasi")
    }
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
    setLhpPershiftRows([])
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
    const pershiftEntries: Array<{
      lineLabel: string
      rasa: string
      monthKey: string
      extracted: EepeManualBShiftExtractResult
    }> = []
    const ppicEntries: Array<{
      lineLabel: string
      rasa: string
      monthKey: string
      extracted: EepeManualBPpicExtractResult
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
      const { pershift: pershiftExtracted, ppic: ppicExtracted } = extractEepeManualBCombined(workbook, meta.monthKey)
      if (!extracted || !pershiftExtracted || !ppicExtracted) {
        const missingSources = [
          extracted ? null : "REKAP",
          pershiftExtracted ? null : "sheet B",
          ppicExtracted ? null : "PENYERAHAN PRO_PPIC",
        ].filter(Boolean)
        summaries.push({
          fileName: file.name,
          lineLabel: meta.lineLabel,
          rasa: meta.rasa,
          monthKey: meta.monthKey,
          status: "skipped",
          reason: `Data ${missingSources.join(" dan ")} tidak ditemukan`,
        })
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
        for (let idx = pershiftEntries.length - 1; idx >= 0; idx -= 1) {
          const entry = pershiftEntries[idx]
          if (
            entry.lineLabel === meta.lineLabel &&
            entry.rasa === meta.rasa &&
            entry.monthKey === meta.monthKey
          ) {
            pershiftEntries.splice(idx, 1)
            break
          }
        }
        for (let idx = ppicEntries.length - 1; idx >= 0; idx -= 1) {
          const entry = ppicEntries[idx]
          if (
            entry.lineLabel === meta.lineLabel &&
            entry.rasa === meta.rasa &&
            entry.monthKey === meta.monthKey
          ) {
            ppicEntries.splice(idx, 1)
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
      pershiftEntries.push({
        lineLabel: meta.lineLabel,
        rasa: meta.rasa,
        monthKey: meta.monthKey,
        extracted: pershiftExtracted,
      })
      ppicEntries.push({
        lineLabel: meta.lineLabel,
        rasa: meta.rasa,
        monthKey: meta.monthKey,
        extracted: ppicExtracted,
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
    const pershiftBuilt = buildEepeManualPershiftRecords({ entries: pershiftEntries })
    const ppicBuilt = buildEepeManualPpicPershiftRecords({ entries: ppicEntries })
    const records = built.records
    const autoMonth = built.monthOptions.includes(eepeManualSelectedMonth)
      ? eepeManualSelectedMonth
      : built.monthOptions[0] ?? toMonthKey(new Date())
    const { monthOptions, selectedMonth } = resolveMonthSelection(built.monthOptions, autoMonth, eepeManualSelectedMonth)

    setEepeManualRecords(records)
    setEepeManualPershiftRecords(pershiftBuilt.records)
    setEepeManualPpicPershiftRecords(ppicBuilt.records)
    setEepeManualMonthOptions(monthOptions)
    setEepeManualSelectedMonth(selectedMonth)
    setEepeManualFileSummaries(summaries)
    setDetectedPreset("eepe-manual")
    setColumnWidthsByKey({})
    setJumpRowInput("1")
    setJumpColInput("1")

    if (records.length === 0 || pershiftBuilt.records.length === 0 || ppicBuilt.records.length === 0) {
      setStatus("error")
      setError("Tidak ada data EEPE Manual REKAP / Pershift / PPIC yang valid")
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

  const readWorkbookFile = useCallback(async (file: File) => {
    const buffer = await file.arrayBuffer()
    return XLSX.read(buffer, { type: "array", cellDates: true, cellStyles: true })
  }, [])

  const clearBundleSlot = useCallback((slotId: ProductionFlowBundleSlotId) => {
    updateBundleSlot(slotId, () => ({
      files: [],
      status: "idle",
      error: null,
      summary: null,
    }))
  }, [updateBundleSlot])

  const clearBundleAll = useCallback(() => {
    setBundleSlots(initialBundleSlotsState())
    setBundleProgress(null)
  }, [])

  const handleBundleSlotFiles = useCallback((slotId: ProductionFlowBundleSlotId, files: FileList | null) => {
    const nextFiles = files ? Array.from(files) : []
    const slotConfig = DEFAULT_PRODUCTION_FLOW_BUNDLE_SLOT_CONFIGS.find((slot) => slot.id === slotId)
    if (!slotConfig) {
      return
    }

    if (nextFiles.length === 0) {
      clearBundleSlot(slotId)
      return
    }

    const uploadPolicy = resolveUploadPolicy(slotConfig.uploadModeKey)
    if (!uploadPolicy.multiple && nextFiles.length > 1) {
      updateBundleSlot(slotId, () => ({
        files: [],
        status: "error",
        error: `${slotConfig.label} hanya menerima satu file`,
        summary: null,
      }))
      return
    }

    const allowsXls = uploadPolicy.accept.includes(".xls")
    for (const file of nextFiles) {
      const lowerName = file.name.toLowerCase()
      if (!lowerName.endsWith(".xlsx") && !(allowsXls && lowerName.endsWith(".xls"))) {
        updateBundleSlot(slotId, () => ({
          files: [],
          status: "error",
          error: allowsXls ? "File harus berformat .xls/.xlsx" : "File harus berformat .xlsx",
          summary: null,
        }))
        return
      }
    }

    updateBundleSlot(slotId, () => ({
      files: nextFiles,
      status: "ready",
      error: null,
      summary: {
        detectedPreset: slotConfig.expectedPreset,
        message: `${nextFiles.length} file siap diproses ke ${slotConfig.saveTargetLabel}`,
      },
    }))
  }, [clearBundleSlot, updateBundleSlot])

  const processAndSaveBundleSlot = useCallback(async (slotId: ProductionFlowBundleSlotId): Promise<BundleSlotSummary> => {
    const slotState = bundleSlots[slotId]
    const slotConfig = DEFAULT_PRODUCTION_FLOW_BUNDLE_SLOT_CONFIGS.find((slot) => slot.id === slotId)
    if (!slotConfig) {
      throw new Error("Konfigurasi slot tidak ditemukan")
    }
    if (!user) {
      throw new Error("Login diperlukan untuk menyimpan bundle upload")
    }
    if (slotState.files.length === 0) {
      throw new Error(`Belum ada file untuk ${slotConfig.label}`)
    }

    const savedBy = {
      uid: user.uid,
      fullName: userProfile?.fullName ?? undefined,
    }
    const weekMode = weekGroupingDraftMode
    const weekCustomEndDays = weekMode === "custom" ? globalCustomEndDays : []

    if (slotId === "rp-wafer-awal" || slotId === "rp-wafer-update") {
      const file = slotState.files[0]
      const workbookForRun = await readWorkbookFile(file)
      const detected = detectPreset(workbookForRun)
      if (detected !== "rp-wafer") {
        throw new Error(`Preset terdeteksi ${detected}, bukan RP Wafer`)
      }
      const sanitized = sanitizeWorkbookForPreview(workbookForRun, options)
      const monthSelection = getRpWaferMonthSelection(workbookForRun, sanitized.previewsBySheet, sanitized.defaultSheetName)
      const monthKey = monthSelection.dominantMonth ?? monthSelection.monthOptions[0] ?? toMonthKey(new Date())
      const postFiltered = applyPresetPostFilter({
        workbook: workbookForRun,
        previewsBySheet: sanitized.previewsBySheet,
        defaultSheetName: sanitized.defaultSheetName,
        mode: "rp-wafer",
        rpWaferWeeklyOptions: {
          ...rpWaferWeeklyOptions,
          monthKey,
        },
      })
      const sheetName = postFiltered.defaultSheetName || workbookForRun.SheetNames[0] || "RP_WAFER"
      const preview = postFiltered.previewsBySheet[sheetName]
      if (!preview) {
        throw new Error("Preview RP Wafer tidak ditemukan")
      }
      const aoa = buildRoundedAoAWithDateSum(preview).aoa
      if (!hasMonthlyDataRows("rp-wafer", aoa)) {
        throw new Error("Tidak ada data RP untuk bulan terdeteksi")
      }
      const serializedAoa = serializeAoa(aoa as unknown[][])
      const payload = {
        aoa: serializedAoa,
        metadata: {
          fileName: file.name,
          presetId: "rp-wafer" as const,
          monthKey,
          weekMode,
          customEndDays: weekCustomEndDays,
          sheetName,
          rowCount: aoa.length,
          colCount: aoa[0]?.length ?? 0,
        },
        savedBy,
      }
      const saveResult =
        slotId === "rp-wafer-awal"
          ? await saveRpWaferAwalByMonth(projectId, monthKey, payload)
          : await saveRpWaferByMonth(projectId, monthKey, payload)
      if (saveResult.error) {
        throw new Error(saveResult.error)
      }

      const items = extractUniqueItems(serializedAoa)
      const itemResult =
        slotId === "rp-wafer-awal"
          ? await saveRpWaferAwalItems(projectId, {
              items,
              metadata: { presetId: "rp-wafer", fileName: file.name, monthKey, itemCount: items.length },
              savedBy,
            })
          : await saveRpWaferItems(projectId, {
              items,
              metadata: { presetId: "rp-wafer", fileName: file.name, monthKey, itemCount: items.length },
              savedBy,
            })
      if (itemResult.error) {
        throw new Error(itemResult.error)
      }

      return {
        detectedPreset: "rp-wafer",
        monthKey,
        rowCount: aoa.length,
        colCount: aoa[0]?.length ?? 0,
        savedCount: 1,
        message: `${slotConfig.label} tersimpan ke ${slotConfig.saveTargetLabel}`,
      }
    }

    if (slotId === "lhp-oracle") {
      const file = slotState.files[0]
      const workbookForRun = await readWorkbookFile(file)
      const detected = detectPreset(workbookForRun)
      if (detected !== "lhp-input-fg") {
        throw new Error(`Preset terdeteksi ${detected}, bukan LHP Input FG`)
      }
      const [rows, pershiftRows] = await Promise.all([
        extractInputFgRows(workbookForRun, {
          allowedLines: activeLineNumbers.size > 0 ? activeLineNumbers : undefined,
        }),
        extractInputFgPershiftRows(workbookForRun, {
          allowedLines: activeLineNumbers.size > 0 ? activeLineNumbers : undefined,
        }),
      ])
      const monthOptions = listMonthOptions(rows)
      const monthKey = pickDominantMonth(rows) || monthOptions[0] || toMonthKey(new Date())
      const preview = buildPivotPreviewFromInputFgRows(rows, monthKey, lhpWeeklyOptions)
      const aoa = buildRoundedAoAWithDateSum(preview).aoa
      const pershiftPreview = buildLhpPershiftPreview(pershiftRows, monthKey)
      const pershiftAoa = buildAoAFromPreview(pershiftPreview).aoa
      if (!hasMonthlyDataRows("lhp-input-fg", aoa)) {
        throw new Error("Tidak ada data LHP untuk bulan terdeteksi")
      }
      if (!hasMonthlyDataRows("lhp-input-fg", pershiftAoa)) {
        throw new Error("Tidak ada data LHP Pershift untuk bulan terdeteksi")
      }
      const serializedAoa = serializeAoa(aoa as unknown[][])
      const saveResult = await saveLhpInputFgByMonth(projectId, monthKey, {
        aoa: serializedAoa,
        metadata: {
          fileName: file.name,
          presetId: "lhp-input-fg",
          monthKey,
          weekMode,
          customEndDays: weekCustomEndDays,
          sheetName: preview.sheetName,
          rowCount: aoa.length,
          colCount: aoa[0]?.length ?? 0,
        },
        savedBy,
      })
      if (saveResult.error) {
        throw new Error(saveResult.error)
      }
      const pershiftSaveResult = await saveLhpInputFgPershiftByMonth(projectId, monthKey, {
        aoa: serializeAoa(pershiftAoa as unknown[][]),
        metadata: {
          fileName: file.name,
          presetId: "lhp-input-fg",
          monthKey,
          weekMode,
          customEndDays: weekCustomEndDays,
          sheetName: pershiftPreview.sheetName,
          rowCount: pershiftAoa.length,
          colCount: pershiftAoa[0]?.length ?? 0,
        },
        savedBy,
      })
      if (pershiftSaveResult.error) {
        throw new Error(pershiftSaveResult.error)
      }

      const items = extractUniqueItems(serializedAoa)
      const itemResult = await saveLhpInputFgItems(projectId, {
        items,
        metadata: { presetId: "lhp-input-fg", fileName: file.name, monthKey, itemCount: items.length },
        savedBy,
      })
      if (itemResult.error) {
        throw new Error(itemResult.error)
      }

      return {
        detectedPreset: "lhp-input-fg",
        monthKey,
        rowCount: aoa.length,
        colCount: aoa[0]?.length ?? 0,
        savedCount: 1,
        message: `${slotConfig.label} dan LHP Input FG Pershift tersimpan ke Rekap Data`,
      }
    }

    if (slotId === "eepe") {
      const summaries: EepeFileSummary[] = []
      const recordsByDate = new Map<string, EepeDayRecord>()
      const summaryIndexByDate = new Map<string, number>()

      for (const file of slotState.files) {
        const dateKey = parseEepeDateKeyFromFilename(file.name)
        if (!dateKey) {
          summaries.push({ fileName: file.name, status: "skipped", reason: "Tanggal tidak ditemukan di nama file" })
          continue
        }
        const workbookForRun = await readWorkbookFile(file)
        const extracted = extractEepePershiftActualTotals(workbookForRun, dateKey)
        if (!extracted) {
          summaries.push({ fileName: file.name, status: "skipped", reason: "Data PERSHIFT actual tidak ditemukan" })
          continue
        }
        if (recordsByDate.has(dateKey)) {
          const previousIndex = summaryIndexByDate.get(dateKey)
          if (previousIndex !== undefined) {
            summaries[previousIndex] = {
              ...summaries[previousIndex],
              status: "duplicate",
              reason: "Tanggal duplikat, pakai file terakhir",
            }
          }
        }
        recordsByDate.set(dateKey, extracted.record)
        summaryIndexByDate.set(dateKey, summaries.length)
        summaries.push({ fileName: file.name, dateKey, monthKey: dateKey.slice(0, 7), status: "ok" })
      }

      const records = Array.from(recordsByDate.values()).sort((left, right) => left.dateKey.localeCompare(right.dateKey))
      const monthKey = Array.from(new Set(records.map((record) => record.dateKey.slice(0, 7)))).sort()[0] ?? toMonthKey(new Date())
      const preview = buildEepeMonthlyPivotPreview(records, monthKey, eepeWeeklyOptions)
      const aoa = buildAoAFromPreview(preview).aoa
      if (!hasMonthlyDataRows("eepe", aoa)) {
        throw new Error("Tidak ada data EEPE valid yang bisa disimpan")
      }
      const saveResult = await saveEepePershiftMonthlyByMonth(projectId, monthKey, {
        aoa: serializeAoa(aoa as unknown[][]),
        metadata: {
          fileName: `${slotState.files.length} file EEPE`,
          presetId: "eepe",
          monthKey,
          weekMode,
          customEndDays: weekCustomEndDays,
          sheetName: preview.sheetName,
          rowCount: aoa.length,
          colCount: aoa[0]?.length ?? 0,
        },
        savedBy,
      })
      if (saveResult.error) {
        throw new Error(saveResult.error)
      }
      return {
        detectedPreset: "eepe",
        monthKey,
        rowCount: aoa.length,
        colCount: aoa[0]?.length ?? 0,
        savedCount: summaries.filter((summary) => summary.status === "ok").length,
        message: `${slotConfig.label} tersimpan dari ${slotState.files.length} file`,
      }
    }

    if (slotId === "eepe-manual") {
      const entries: Array<{
        lineLabel: string
        rasa: string
        monthKey: string
        extracted: NonNullable<ReturnType<typeof extractEepeManualRekapByDay>>
      }> = []
      const pershiftEntries: Array<{
        lineLabel: string
        rasa: string
        monthKey: string
        extracted: EepeManualBShiftExtractResult
      }> = []
      const ppicEntries: Array<{
        lineLabel: string
        rasa: string
        monthKey: string
        extracted: EepeManualBPpicExtractResult
      }> = []
      const seen = new Set<string>()

      for (const file of slotState.files) {
        const meta = parseEepeManualMetaFromFilename(file.name)
        if (!meta) {
          continue
        }
        const workbookForRun = await readWorkbookFile(file)
        const extracted = extractEepeManualRekapByDay(workbookForRun, meta.monthKey, options)
        const { pershift: pershiftExtracted, ppic: ppicExtracted } = extractEepeManualBCombined(workbookForRun, meta.monthKey)
        if (!extracted || !pershiftExtracted || !ppicExtracted) {
          continue
        }
        const duplicateKey = `${meta.lineLabel}-${meta.rasa}-${meta.monthKey}`
        if (seen.has(duplicateKey)) {
          for (let index = entries.length - 1; index >= 0; index -= 1) {
            const entry = entries[index]
            if (`${entry.lineLabel}-${entry.rasa}-${entry.monthKey}` === duplicateKey) {
              entries.splice(index, 1)
              break
            }
          }
          for (let index = pershiftEntries.length - 1; index >= 0; index -= 1) {
            const entry = pershiftEntries[index]
            if (`${entry.lineLabel}-${entry.rasa}-${entry.monthKey}` === duplicateKey) {
              pershiftEntries.splice(index, 1)
              break
            }
          }
          for (let index = ppicEntries.length - 1; index >= 0; index -= 1) {
            const entry = ppicEntries[index]
            if (`${entry.lineLabel}-${entry.rasa}-${entry.monthKey}` === duplicateKey) {
              ppicEntries.splice(index, 1)
              break
            }
          }
        }
        seen.add(duplicateKey)
        entries.push({
          lineLabel: meta.lineLabel,
          rasa: meta.rasa,
          monthKey: meta.monthKey,
          extracted,
        })
        pershiftEntries.push({
          lineLabel: meta.lineLabel,
          rasa: meta.rasa,
          monthKey: meta.monthKey,
          extracted: pershiftExtracted,
        })
        ppicEntries.push({
          lineLabel: meta.lineLabel,
          rasa: meta.rasa,
          monthKey: meta.monthKey,
          extracted: ppicExtracted,
        })
      }

      const built = buildEepeManualRecords({ entries })
      const pershiftBuilt = buildEepeManualPershiftRecords({ entries: pershiftEntries })
      const ppicBuilt = buildEepeManualPpicPershiftRecords({ entries: ppicEntries })
      const monthKey = built.monthOptions[0] ?? toMonthKey(new Date())
      const effectiveRecords =
        eepeManualDisplayMode === "total"
          ? built.records.map((record) => ({
              ...record,
              lineOrder: record.lineOrder.filter((lineLabel) => !lineLabel.includes("-")),
            }))
          : built.records
      const preview = buildEepeMonthlyPivotPreview(effectiveRecords, monthKey, eepeManualWeeklyOptions, {
        sheetName: "EEPE_MANUAL_MONTHLY",
        rowHeaderLabels: eepeManualDisplayMode === "total" ? ["LINE", "METRIC"] : ["LINE", "RASA", "METRIC"],
        buildRowHeaderCells: (lineLabel) => {
          if (eepeManualDisplayMode === "total") {
            return [lineLabel]
          }

          const [line, rasa] = lineLabel.includes("-") ? lineLabel.split("-", 2) : [lineLabel, "TOTAL"]
          return [line, rasa]
        },
      })
      const aoa = buildAoAFromPreview(preview).aoa
      if (!hasMonthlyDataRows("eepe-manual", aoa)) {
        throw new Error("Tidak ada data EEPE Manual valid yang bisa disimpan")
      }
      const pershiftPreview = buildEepeManualPershiftPreview(pershiftBuilt.records, monthKey)
      const pershiftAoa = buildAoAFromPreview(pershiftPreview).aoa
      const ppicPreview = buildEepeManualPpicPershiftPreview(ppicBuilt.records, monthKey, eepeManualWeeklyOptions)
      const ppicAoa = buildAoAFromPreview(ppicPreview).aoa
      if (!hasMonthlyDataRows("eepe-manual", pershiftAoa)) {
        throw new Error("Tidak ada data EEPE Manual Pershift valid yang bisa disimpan")
      }
      if (!hasMonthlyDataRows("eepe-manual", ppicAoa)) {
        throw new Error("Tidak ada data EEPE Pershift PPIC valid yang bisa disimpan")
      }
      const saveResult = await saveEepeManualMonthlyByMonth(projectId, monthKey, {
        aoa: serializeAoa(aoa as unknown[][]),
        metadata: {
          fileName: `${slotState.files.length} file EEPE Manual`,
          presetId: "eepe-manual",
          monthKey,
          weekMode,
          customEndDays: weekCustomEndDays,
          sheetName: preview.sheetName,
          rowCount: aoa.length,
          colCount: aoa[0]?.length ?? 0,
        },
        savedBy,
      })
      if (saveResult.error) {
        throw new Error(saveResult.error)
      }
      const pershiftSaveResult = await saveEepeManualPershiftMonthlyByMonth(projectId, monthKey, {
        aoa: serializeAoa(pershiftAoa as unknown[][]),
        metadata: {
          fileName: `${slotState.files.length} file EEPE Manual`,
          presetId: "eepe-manual",
          monthKey,
          weekMode,
          customEndDays: weekCustomEndDays,
          sheetName: pershiftPreview.sheetName,
          rowCount: pershiftAoa.length,
          colCount: pershiftAoa[0]?.length ?? 0,
        },
        savedBy,
      })
      if (pershiftSaveResult.error) {
        throw new Error(pershiftSaveResult.error)
      }
      const ppicSaveResult = await saveEepeManualPpicPershiftMonthlyByMonth(projectId, monthKey, {
        aoa: serializeAoa(ppicAoa as unknown[][]),
        metadata: {
          fileName: `${slotState.files.length} file EEPE Manual`,
          presetId: "eepe-manual",
          monthKey,
          weekMode,
          customEndDays: weekCustomEndDays,
          sheetName: ppicPreview.sheetName,
          rowCount: ppicAoa.length,
          colCount: ppicAoa[0]?.length ?? 0,
        },
        savedBy,
      })
      if (ppicSaveResult.error) {
        throw new Error(ppicSaveResult.error)
      }
      return {
        detectedPreset: "eepe-manual",
        monthKey,
        rowCount: ppicAoa.length,
        colCount: ppicAoa[0]?.length ?? 0,
        savedCount: entries.length,
        message: `${slotConfig.label}, EEPE Manual (Pershift), dan EEPE Pershift PPIC tersimpan dalam mode ${eepeManualDisplayMode}`,
      }
    }

    if (slotId === "bp-rekap-bs") {
      const file = slotState.files[0]
      const workbookForRun = await readWorkbookFile(file)
      const detected = detectPreset(workbookForRun)
      if (detected !== "bp-rekap-bs") {
        throw new Error(`Preset terdeteksi ${detected}, bukan BP Rekap BS`)
      }
      const monthKey = parseMonthKeyFromFilename(file.name) ?? toMonthKey(new Date())
      const preview = buildPivotPreviewFromBpRekapBs(workbookForRun, monthKey, bpWeeklyOptions)
      if (!preview) {
        throw new Error("Preview BP Rekap BS tidak ditemukan")
      }
      const aoa = buildBpRekapBsPreviewTableModel(preview).aoa
      if (!hasMonthlyDataRows("bp-rekap-bs", aoa)) {
        throw new Error("Tidak ada data BP Rekap BS untuk bulan terdeteksi")
      }
      const saveResult = await saveBpRekapBsByMonth(projectId, monthKey, {
        aoa: serializeAoa(aoa as unknown[][]),
        metadata: {
          fileName: file.name,
          presetId: "bp-rekap-bs",
          monthKey,
          weekMode,
          customEndDays: weekCustomEndDays,
          sheetName: preview.sheetName,
          rowCount: aoa.length,
          colCount: aoa[0]?.length ?? 0,
        },
        savedBy,
      })
      if (saveResult.error) {
        throw new Error(saveResult.error)
      }
      return {
        detectedPreset: "bp-rekap-bs",
        monthKey,
        rowCount: aoa.length,
        colCount: aoa[0]?.length ?? 0,
        savedCount: 1,
        message: `${slotConfig.label} tersimpan ke ${slotConfig.saveTargetLabel}`,
      }
    }

    if (slotId === "eepe-per-gramasi") {
      const file = slotState.files[0]
      const workbookForRun = await readWorkbookFile(file)
      const detected = detectPreset(workbookForRun)
      if (detected !== "eepe-per-gramasi") {
        throw new Error(`Preset terdeteksi ${detected}, bukan EEPE Per Gramasi`)
      }

      const extracted = extractEepePerGramasiWorkbook(workbookForRun)
      if (extracted.records.length === 0 || extracted.monthOptions.length === 0) {
        throw new Error("Data EEPE Per Gramasi tidak ditemukan")
      }

      const monthKey = extracted.monthOptions[0]
      if (!monthKey) {
        throw new Error("Month EEPE Per Gramasi tidak ditemukan")
      }

      const preview = buildEepeMonthlyPivotPreview(extracted.records, monthKey, eepeWeeklyOptions, {
        sheetName: "EEPE_PER_GRAMASI_MONTHLY",
        rowHeaderLabels: ["LINE", "RASA", "GRAMASI", "SHIFT", "METRIC"],
        includeMetricsWithoutValues: EEPE_PER_GRAMASI_FIXED_METRICS,
        buildRowHeaderCells: (lineLabel) => {
          const [line = "", rasa = "", gramasi = "", shift = ""] = lineLabel.split("|")
          return [line, rasa, gramasi, shift]
        },
      })
      const aoa = buildAoAFromPreview(preview).aoa
      if (!hasMonthlyDataRows("eepe-per-gramasi", aoa)) {
        throw new Error("Tidak ada data EEPE Per Gramasi untuk bulan terdeteksi")
      }

      const saveResult = await saveEepePerGramasiMonthlyByMonth(projectId, monthKey, {
        aoa: serializeAoa(aoa as unknown[][]),
        metadata: {
          fileName: file.name,
          presetId: "eepe-per-gramasi",
          monthKey,
          weekMode,
          customEndDays: weekCustomEndDays,
          sheetName: preview.sheetName,
          rowCount: aoa.length,
          colCount: aoa[0]?.length ?? 0,
        },
        savedBy,
      })
      if (saveResult.error) {
        throw new Error(saveResult.error)
      }

      return {
        detectedPreset: "eepe-per-gramasi",
        monthKey,
        rowCount: aoa.length,
        colCount: aoa[0]?.length ?? 0,
        savedCount: 1,
        sheetCount: extracted.sheetNames.length,
        message: `${slotConfig.label} tersimpan ke ${slotConfig.saveTargetLabel}`,
      }
    }

    if (slotId === "oee-entry" || slotId === "oee-report") {
      const file = slotState.files[0]
      const workbookForRun = await readWorkbookFile(file)
      const expectedPreset = slotId === "oee-entry" ? "oee-entry" : "oee-report"
      const detected = detectPreset(workbookForRun)
      if (detected !== expectedPreset) {
        throw new Error(`Preset terdeteksi ${detected}, bukan ${expectedPreset}`)
      }
      const sanitized = sanitizeWorkbookForPreview(workbookForRun, options)
      const postFiltered = applyPresetPostFilter({
        workbook: workbookForRun,
        previewsBySheet: sanitized.previewsBySheet,
        defaultSheetName: sanitized.defaultSheetName,
        mode: expectedPreset,
      })
      const sheetName = postFiltered.defaultSheetName || workbookForRun.SheetNames[0] || expectedPreset.toUpperCase()
      const preview = postFiltered.previewsBySheet[sheetName]
      if (!preview) {
        throw new Error(`Preview ${expectedPreset} tidak ditemukan`)
      }
      const aoa =
        expectedPreset === "oee-entry" ? buildOeeEntryAoAFromPreview(preview).aoa : buildOeeReportAoAFromPreview(preview).aoa
      if (!hasMonthlyDataRows(expectedPreset, aoa)) {
        throw new Error(`Tidak ada data ${slotConfig.label} untuk disimpan`)
      }
      const monthKey =
        expectedPreset === "oee-entry"
          ? parseMonthKeyFromFilename(file.name)
          : deriveSingleMonthKeyFromOeeReportAoA(aoa).monthKey
      if (!monthKey) {
        throw new Error(`Month ${slotConfig.label} tidak ditemukan`)
      }
      const saveResult =
        expectedPreset === "oee-entry"
          ? await saveOeeEntryByMonth(projectId, monthKey, {
              aoa: serializeAoa(aoa as unknown[][]),
              metadata: {
                fileName: file.name,
                presetId: expectedPreset,
                monthKey,
                weekMode: "auto",
                customEndDays: [],
                sheetName,
                rowCount: aoa.length,
                colCount: aoa[0]?.length ?? 0,
              },
              savedBy,
            })
          : await saveOeeReportByMonth(projectId, monthKey, {
              aoa: serializeAoa(aoa as unknown[][]),
              metadata: {
                fileName: file.name,
                presetId: expectedPreset,
                monthKey,
                weekMode: "auto",
                customEndDays: [],
                sheetName,
                rowCount: aoa.length,
                colCount: aoa[0]?.length ?? 0,
              },
              savedBy,
            })
      if (saveResult.error) {
        throw new Error(saveResult.error)
      }
      return {
        detectedPreset: expectedPreset,
        monthKey,
        rowCount: aoa.length,
        colCount: aoa[0]?.length ?? 0,
        savedCount: 1,
        message: `${slotConfig.label} tersimpan ke ${slotConfig.saveTargetLabel}`,
      }
    }

    if (slotId === "downtime") {
      const file = slotState.files[0]
      const workbookForRun = await readWorkbookFile(file)
      const detected = detectPreset(workbookForRun)
      if (detected !== "downtime") {
        throw new Error(`Preset terdeteksi ${detected}, bukan downtime`)
      }
      const monthKey = parseMonthFromFilename(file.name)
      if (!monthKey) {
        throw new Error("Month downtime tidak ditemukan dari nama file")
      }
      const downtimeData = extractAllDowntimeData(workbookForRun, file.name)
      const sheetsWithData = downtimeData
        .map((sheetData) => ({
          sheetName: sheetData.sheetName,
          aoa: buildDowntimeAoA(sheetData.records),
        }))
        .filter(({ aoa }) => hasMonthlyDataRows("downtime", aoa))
      if (sheetsWithData.length === 0) {
        throw new Error("Semua sheet downtime kosong")
      }
      const results = await Promise.all(
        sheetsWithData.map(({ sheetName, aoa }) =>
          saveDowntimeByMonth(projectId, monthKey, {
            aoa: serializeAoa(aoa as unknown[][]),
            metadata: {
              fileName: file.name,
              presetId: "downtime",
              monthKey,
              weekMode: "auto",
              sheetName,
              rowCount: aoa.length,
              colCount: aoa[0]?.length ?? 0,
            },
            savedBy,
          }).then((result) => ({ sheetName, result })),
        ),
      )
      const failedSheets = results.filter(({ result }) => result.error)
      if (failedSheets.length > 0) {
        throw new Error(failedSheets.map(({ sheetName, result }) => `${sheetName}: ${result.error}`).join(" | "))
      }
      return {
        detectedPreset: "downtime",
        monthKey,
        savedCount: sheetsWithData.length,
        sheetCount: sheetsWithData.length,
        message: `${slotConfig.label} tersimpan untuk ${sheetsWithData.length} sheet`,
      }
    }

    throw new Error("Slot bundle belum didukung")
  }, [
    activeLineNumbers,
    bpWeeklyOptions,
    buildEepeManualPershiftPreview,
    buildLhpPershiftPreview,
    bundleSlots,
    eepeManualDisplayMode,
    eepeManualWeeklyOptions,
    eepeWeeklyOptions,
    globalCustomEndDays,
    lhpWeeklyOptions,
    options,
    projectId,
    readWorkbookFile,
    rpWaferWeeklyOptions,
    user,
    userProfile?.fullName,
    weekGroupingDraftMode,
  ])

  const handleSaveBundle = useCallback(async () => {
    if (bundleFilledSlotIds.length === 0) {
      toast.error("Pilih minimal satu file bundle untuk diproses")
      return
    }

    setIsSavingBundle(true)
    setBundleProgress({ processed: 0, total: bundleFilledSlotIds.length })

    let successCount = 0
    let errorCount = 0

    for (const [index, slotId] of bundleFilledSlotIds.entries()) {
      updateBundleSlot(slotId, (slot) => ({
        ...slot,
        status: "saving",
        error: null,
      }))

      try {
        const summary = await processAndSaveBundleSlot(slotId)
        successCount += 1
        updateBundleSlot(slotId, (slot) => ({
          ...slot,
          status: "success",
          error: null,
          summary,
        }))
      } catch (bundleError) {
        errorCount += 1
        updateBundleSlot(slotId, (slot) => ({
          ...slot,
          status: "error",
          error: bundleError instanceof Error ? bundleError.message : "Gagal memproses bundle slot",
        }))
      } finally {
        setBundleProgress({ processed: index + 1, total: bundleFilledSlotIds.length })
      }
    }

    setIsSavingBundle(false)

    if (successCount > 0) {
      toast.success("Bundle upload selesai diproses", {
        description: `${successCount} slot berhasil${errorCount > 0 ? `, ${errorCount} slot gagal` : ""}`,
      })
    } else {
      toast.error("Bundle upload gagal diproses")
    }
  }, [bundleFilledSlotIds, processAndSaveBundleSlot, updateBundleSlot])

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
    setLhpPershiftRows([])
    setLhpMonthOptions([])
    setLhpSelectedMonth("")
    setBpMonthOptions([])
    setBpSelectedMonth("")
    setEepeFileSummaries([])
    setEepeRecords([])
    setEepeMonthOptions([])
    setEepeSelectedMonth("")
    setEepePerGramasiRecords([])
    setEepePerGramasiMonthOptions([])
    setEepePerGramasiSelectedMonth("")
    setEepePerGramasiSheetNames([])
    setEepePerGramasiFileSummaries([])
    setEepeManualFiles([])
    setEepeManualFileSummaries([])
    setEepeManualRecords([])
    setEepeManualPershiftRecords([])
    setEepeManualPpicPershiftRecords([])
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
    setEepePerGramasiRecords([])
    setEepePerGramasiMonthOptions([])
    setEepePerGramasiSelectedMonth("")
    setEepePerGramasiSheetNames([])
    setEepePerGramasiFileSummaries([])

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

    if (activePreset === "eepe-per-gramasi" && eepePerGramasiRecords.length > 0 && workbook) {
      applyEepePerGramasiPreview(eepePerGramasiRecords, eepePerGramasiSelectedMonth)
      return
    }

    if (activePreset === "eepe-per-gramasi" && workbook) {
      void runEepePerGramasiExtraction(workbook, fileName || pendingFiles[0]?.name || "EEPE Per Gramasi")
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

      if (resolvedPreset === "eepe-per-gramasi") {
        await runEepePerGramasiExtraction(sourceWorkbook, pendingFiles[0]?.name ?? fileName)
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
    setLhpRows([]); setLhpPershiftRows([]); setLhpMonthOptions([]); setLhpSelectedMonth("")
    setEepeFiles([]); setEepeFileSummaries([]); setEepeRecords([]); setEepeMonthOptions([]); setEepeSelectedMonth("")
    setEepePerGramasiRecords([]); setEepePerGramasiMonthOptions([]); setEepePerGramasiSelectedMonth(""); setEepePerGramasiSheetNames([]); setEepePerGramasiFileSummaries([])
    setEepeManualFiles([]); setEepeManualFileSummaries([]); setEepeManualRecords([]); setEepeManualPershiftRecords([]); setEepeManualPpicPershiftRecords([]); setEepeManualMonthOptions([]); setEepeManualSelectedMonth("")
    setEepeManualPpicPershiftRecords([])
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
    if (uploadMode === "bundle" && tab !== "upload") {
      setTab("upload")
    }
  }, [tab, uploadMode])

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

  useEffect(() => {
    if (activePreset !== "eepe-per-gramasi" || eepePerGramasiRecords.length === 0 || !eepePerGramasiSelectedMonth) {
      return
    }

    applyEepePerGramasiPreview(eepePerGramasiRecords, eepePerGramasiSelectedMonth)
  }, [activePreset, applyEepePerGramasiPreview, eepePerGramasiRecords, eepePerGramasiSelectedMonth])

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
        {uploadMode === "single" ? <TabsTrigger value="preview">Preview</TabsTrigger> : null}
      </TabsList>

      <RencanaProduksiUploadPane
        uploadMode={uploadMode}
        setUploadMode={setUploadMode}
        inputRef={inputRef}
        dragActive={dragActive}
        setDragActive={setDragActive}
        handleFiles={handleFiles}
        clear={clear}
        bundleSlots={bundleSlots}
        bundleProgress={bundleProgress}
        bundleFilledCount={bundleFilledSlotIds.length}
        bundleStatusCounts={bundleStatusCounts}
        isSavingBundle={isSavingBundle}
        handleBundleSlotFiles={handleBundleSlotFiles}
        clearBundleSlot={clearBundleSlot}
        clearBundleAll={clearBundleAll}
        handleSaveBundle={handleSaveBundle}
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
          eepePerGramasiSelectedMonth={eepePerGramasiSelectedMonth}
          setEepePerGramasiSelectedMonth={setEepePerGramasiSelectedMonth}
          eepePerGramasiMonthOptions={eepePerGramasiMonthOptions}
          eepePerGramasiSheetNames={eepePerGramasiSheetNames}
          eepePerGramasiFileSummaries={eepePerGramasiFileSummaries}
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

      {uploadMode === "single" ? (
        <RencanaProduksiPreviewPane
          projectId={projectId}
          status={status}
          canPreview={canPreview}
          active={active}
          activePreset={activePreset}
          isEepeMonthlyPivot={isEepeMonthlyPivot}
          isEepePerGramasiMonthlyPivot={isEepePerGramasiMonthlyPivot}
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
          lhpPershiftTableData={lhpPershiftTableData}
          bpSelectedMonth={bpSelectedMonth}
          setBpSelectedMonth={setBpSelectedMonth}
          bpMonthOptions={bpMonthOptions}
          eepeSelectedMonth={eepeSelectedMonth}
          setEepeSelectedMonth={setEepeSelectedMonth}
          eepeMonthOptions={eepeMonthOptions}
          eepePerGramasiSelectedMonth={eepePerGramasiSelectedMonth}
          setEepePerGramasiSelectedMonth={setEepePerGramasiSelectedMonth}
          eepePerGramasiMonthOptions={eepePerGramasiMonthOptions}
          eepeManualSelectedMonth={eepeManualSelectedMonth}
          setEepeManualSelectedMonth={setEepeManualSelectedMonth}
          eepeManualMonthOptions={eepeManualMonthOptions}
          eepeManualDisplayMode={eepeManualDisplayMode}
          eepeManualPershiftTableData={eepeManualPershiftTableData}
          eepeManualPpicPershiftTableData={eepeManualPpicPershiftTableData}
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
      ) : null}
    </Tabs>
  )
}
