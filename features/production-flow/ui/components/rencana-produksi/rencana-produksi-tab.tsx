"use client"

import { type Dispatch, type SetStateAction, useCallback, useEffect, useMemo, useRef, useState } from "react"
import * as XLSX from "xlsx-js-style"
import { toast } from "sonner"

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { saveBpRekapBsByMonth } from "@/features/production-flow/data/bp-bs/bp-rekap-bs-firestore"
import { saveEstimasiBsByMonth } from "@/features/production-flow/data/estimasi-bs/estimasi-bs-firestore"
import { saveDowntimeByMonth } from "@/features/production-flow/data/downtime/downtime-firestore"
import { saveDtOvenByMonth } from "@/features/production-flow/data/downtime-oven/dt-oven-firestore"
import { saveEepePerGramasiMonthlyByMonth } from "@/features/production-flow/data/eepe/eepe-per-gramasi-monthly-firestore"
import { saveEepeManualMonthlyByMonth } from "@/features/production-flow/data/eepe/eepe-manual-monthly-firestore"
import { saveEepeManualPpicPershiftMonthlyByMonth } from "@/features/production-flow/data/eepe/eepe-manual-ppic-pershift-monthly-firestore"
import { saveEepeManualPershiftMonthlyByMonth } from "@/features/production-flow/data/eepe/eepe-manual-pershift-monthly-firestore"
import { saveEepePershiftMonthlyByMonth } from "@/features/production-flow/data/eepe/eepe-pershift-monthly-firestore"
import { saveLhpInputFgByMonth } from "@/features/production-flow/data/lhp/lhp-input-fg-firestore"
import { saveLhpCodingGrByMonth } from "@/features/production-flow/data/lhp/lhp-coding-gr-firestore"
import { saveLhpInputFgPershiftByMonth } from "@/features/production-flow/data/lhp/lhp-input-fg-pershift-firestore"
import { saveAttendanceByMonth } from "@/features/production-flow/data/attendance/attendance-firestore"
import { saveAttendanceManualByMonth } from "@/features/production-flow/data/attendance/attendance-manual-firestore"
import { saveEmployeeDatabaseByMonth } from "@/features/production-flow/data/master/employee-database-firestore"
import { saveMppRencanaByMonth } from "@/features/production-flow/data/mpp/mpp-rencana-firestore"
import { saveMppRealByMonth } from "@/features/production-flow/data/mpp/mpp-real-firestore"
import { saveMppTkByMonth } from "@/features/production-flow/data/mpp/mpp-tk-firestore"
import { saveOeeEntryByMonth } from "@/features/production-flow/data/oee/oee-entry-firestore"
import { saveOeeCapacityByMonth } from "@/features/production-flow/data/oee/oee-capacity-firestore"
import { saveOeeReportByMonth } from "@/features/production-flow/data/oee/oee-report-firestore"
import { saveOeeMasterCapacityByMonth } from "@/features/production-flow/data/oee/oee-master-capacity-firestore"
import {
  extractUniqueItems,
  saveLhpInputFgItems,
  saveRpWaferAwalItems,
  saveRpWaferItems,
} from "@/features/production-flow/data/master/production-items-firestore"
import { saveRpWaferAwalByMonth } from "@/features/production-flow/data/rp-wafer/rp-wafer-awal-firestore"
import { saveRpWaferByMonth, serializeAoa } from "@/features/production-flow/data/rp-wafer/rp-wafer-firestore"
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
import { buildMppMonthlyPivot, extractMppMonthlyRows, type MppExtractResult } from "@/features/production-flow/model/presets/mpp-preset"
import { buildMppTkMonthlyPivot, extractMppTkMonthlyRows } from "@/features/production-flow/model/presets/mpp-tk-preset"
import { buildEepePreviewTableModel } from "@/features/production-flow/model/presets/eepe-preset"
import {
  buildBpRekapBsPreviewTableModel,
  buildPivotPreviewFromBpRekapBs,
  type BpWeeklyOptions,
} from "@/features/production-flow/model/presets/bp-rekap-bs-preset"
import { buildEstimasiBsAoA } from "@/features/production-flow/model/presets/estimasi-bs-preset"
import {
  buildPivotPreviewFromInputFgPershiftRows,
  buildPivotPreviewFromInputFgRows,
  buildAoAFromLhpCodingGrRows,
  extractLhpCodingGrRows,
  extractInputFgPershiftRows,
  extractInputFgRows,
  listMonthOptions,
  type LhpInputFgPershiftRow,
  type LhpInputFgRow,
  type LhpWeeklyOptions,
} from "@/features/production-flow/model/presets/lhp-input-fg-extractor"
import {
  formatLhpInputFgDebugInfo,
  inspectLhpInputFgWorkbook,
} from "@/features/production-flow/model/presets/lhp-input-fg-preset"
import {
  applyPresetPostFilter,
  detectPreset,
  isSlotPresetWorkbook,
  type MonthlyPlanPresetId,
  type MonthlyPlanPresetMode,
} from "@/features/production-flow/model/presets/preset-registry"
import {
  buildAttendanceAoAFromWorksheet,
  deriveMonthKeyFromAttendanceAoA,
  ATTENDANCE_SHEET_NAME,
} from "@/features/production-flow/model/presets/attendance-preset"
import { findSheet } from "@/features/production-flow/model/xlsx-sheet-utils"
import {
  buildAttendanceManualAoA,
  buildAttendanceManualPreview,
} from "@/features/production-flow/model/presets/attendance-manual-preset"
import {
  buildEmployeeDatabaseAoA,
  buildEmployeeDatabasePreview,
} from "@/features/production-flow/model/presets/employee-database-preset"
import { findCapacitySheetName } from "@/features/production-flow/model/presets/oee-entry-preset"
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
import { buildDtOvenAoA, hasDtOvenSheet, parseDtOvenSheet } from "@/features/production-flow/model/presets/dt-oven-utils"
import { RencanaProduksiPreviewPane } from "@/features/production-flow/ui/components/rencana-produksi/rencana-produksi-preview-pane"
import { RencanaProduksiUploadPane } from "@/features/production-flow/ui/components/rencana-produksi/rencana-produksi-upload-pane"
import {
  DEFAULT_BUNDLE_SLOT_GROUPING_CONFIG,
  DEFAULT_GROUP_ID,
  saveBundleSlotGroupingConfig,
  subscribeBundleSlotGroupingConfig,
  type BundleSlotGroup,
  type BundleSlotGroupingConfig,
} from "@/features/production-flow/data/config/bundle-slot-grouping-config-firestore"
import {
  useWeekGroupingConfig,
} from "@/features/production-flow/ui/hooks/use-week-grouping-config"
import {
  DEFAULT_PRESET_VISIBILITY_CONFIG,
  savePresetVisibilityConfig,
  subscribePresetVisibilityConfig,
  type PresetVisibilityConfig,
} from "@/features/production-flow/data/config/preset-visibility-config-firestore"
import {
  DEFAULT_PRODUCTION_FLOW_BUNDLE_SLOT_CONFIGS,
  ORDERED_PRESET_IDS,
  hasMonthlyDataRows,
  resolveUploadPolicy,
  type ProductionFlowBundleSlotId,
  type ProductionFlowPresetId,
} from "@/features/production-flow/input/config"
import { BundleSlotGroupingSettings } from "@/features/production-flow/ui/components/shared/bundle-slot-grouping-settings"
import { PresetVisibilitySettings } from "@/features/production-flow/ui/components/shared/preset-visibility-settings"
import { WeekGroupingSettings } from "@/features/production-flow/ui/components/shared/week-grouping-settings"
import {
  buildExportBaseFilename,
  buildAoAFromPreview,
  buildDateFormattedAoA,
  buildOeeEntryAoAFromPreview,
  buildOeeCapacityAoAFromPreview,
  buildOeeReportAoAFromPreview,
  buildOeeMasterCapacityAoAFromPreview,
  buildRoundedAoAWithDateSum,
  buildSanitizedCsv,
  buildSheetWidthKey,
  computeAutoFitColumnWidths,
  deriveSingleMonthKeyFromOeeReportAoA,
  downloadTextFile,
  parseMonthKeyFromFilename,
  pxToWch,
  sanitizeSheetNameForExcel,
  toMonthKey,
} from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import type { CellValue } from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import type { DateDisplayMode } from "@/features/production-flow/ui/lib/shared/date-display"
import { useAuth } from "@/lib/firebase/auth-context"

type LoadStatus = "idle" | "reading" | "ready" | "error"
type SubTab = "upload" | "preview" | "settings"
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
  reportMonth: string
  setReportMonth: Dispatch<SetStateAction<string>>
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

function buildReportMonthOptions(baseDate: Date): string[] {
  const baseYear = baseDate.getFullYear()
  const months: string[] = []

  for (let year = baseYear - 1; year <= baseYear + 1; year += 1) {
    for (let month = 1; month <= 12; month += 1) {
      months.push(`${year}-${String(month).padStart(2, "0")}`)
    }
  }

  return months
}

function buildLhpPresetMismatchMessage(workbook: XLSX.WorkBook, detected: MonthlyPlanPresetId): string {
  return [`Preset terdeteksi ${detected}, bukan LHP Input FG`, formatLhpInputFgDebugInfo(inspectLhpInputFgWorkbook(workbook))].join("\n")
}

function generateGroupId(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `group-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function buildMppActionableError(message: string, monthKey: string): string {
  return [
    `Validasi parser MPP gagal: ${message}`,
    `Periksa marker sumber di kolom B (harus REAL/RENCANA), pastikan struktur baris/rentang tanggal valid untuk bulan ${monthKey}, dan ingat row 2 (P1..P5) boleh berupa metadata; lalu upload ulang file.`,
  ].join("\n")
}

export function RencanaProduksiTab({ projectId, activeLineNumbers, activeLineLabels, reportMonth, setReportMonth }: RencanaProduksiTabProps) {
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
  const reportMonthOptions = useMemo(() => buildReportMonthOptions(new Date()), [])
  const [weekGroupingMonth, setWeekGroupingMonth] = useState(reportMonth)
  const weekGrouping = useWeekGroupingConfig(projectId, weekGroupingMonth)
  const [presetVisibilityConfig, setPresetVisibilityConfig] = useState<PresetVisibilityConfig>(DEFAULT_PRESET_VISIBILITY_CONFIG)
  const [presetVisibilityDraft, setPresetVisibilityDraft] = useState<Set<ProductionFlowPresetId>>(
    () => new Set(DEFAULT_PRESET_VISIBILITY_CONFIG.enabledPresets),
  )
  const [isSavingPresetVisibility, setIsSavingPresetVisibility] = useState(false)
  const [bundleSlotGroupingConfig, setBundleSlotGroupingConfig] = useState<BundleSlotGroupingConfig>(
    DEFAULT_BUNDLE_SLOT_GROUPING_CONFIG,
  )
  const [bundleSlotGroupingDraft, setBundleSlotGroupingDraft] = useState<BundleSlotGroup[]>(
    DEFAULT_BUNDLE_SLOT_GROUPING_CONFIG.groups,
  )
  const [isSavingBundleSlotGrouping, setIsSavingBundleSlotGrouping] = useState(false)
  const [eepeFiles, setEepeFiles] = useState<File[]>([])
  const [eepeFileSummaries, setEepeFileSummaries] = useState<EepeFileSummary[]>([])
  const [eepeRecords, setEepeRecords] = useState<EepeDayRecord[]>([])
  const [eepePerGramasiRecords, setEepePerGramasiRecords] = useState<EepeDayRecord[]>([])
  const [eepePerGramasiSheetNames, setEepePerGramasiSheetNames] = useState<string[]>([])
  const [eepePerGramasiFileSummaries, setEepePerGramasiFileSummaries] = useState<EepePerGramasiFileSummary[]>([])
  const weekGroupingConfig = weekGrouping.config
  const weekGroupingDraftMode = weekGrouping.draftMode
  const weekGroupingDraftInput = weekGrouping.draftInput
  const isSavingWeekGroupingConfig = weekGrouping.isSaving
  const isWeekGroupingDirty = weekGrouping.isDirty
  const globalCustomEndDays = weekGrouping.customEndDays
  const [eepeManualFiles, setEepeManualFiles] = useState<File[]>([])
  const [eepeManualFileSummaries, setEepeManualFileSummaries] = useState<EepeManualFileSummary[]>([])
  const [eepeManualRecords, setEepeManualRecords] = useState<EepeDayRecord[]>([])
  const [eepeManualPershiftRecords, setEepeManualPershiftRecords] = useState<EepeDayRecord[]>([])
  const [eepeManualPpicPershiftRecords, setEepeManualPpicPershiftRecords] = useState<EepeManualPpicDayRecord[]>([])
  const [eepeManualDisplayMode, setEepeManualDisplayMode] = useState<EepeManualDisplayMode>("detail")
  const [rpPlanSource, setRpPlanSource] = useState<RpPlanSource>("update")
  const [rpAppliedBuildSignature, setRpAppliedBuildSignature] = useState("")
  const [mppExtractionResult, setMppExtractionResult] = useState<MppExtractResult | null>(null)

  // Downtime state
  const [downtimeSheetOptions, setDowntimeSheetOptions] = useState<DowntimeSheetName[]>([])
  const [downtimeSelectedSheet, setDowntimeSelectedSheet] = useState<DowntimeSheetName | "">("")
  const [downtimeSheetsData, setDowntimeSheetsData] = useState<DowntimeSheetData[]>([])

  const active = previews[sheet]
  const canPreview = status === "ready" && Boolean(active)
  const activePreset = presetMode === "auto" ? detectedPreset : presetMode
  const capacityPreview = useMemo(() => {
    const capKey = Object.keys(previews).find((k) => k.trim().toUpperCase() === "CAPACITY")
    return capKey ? previews[capKey] : undefined
  }, [previews])
  const isPresetVisibilityDirty = useMemo(() => {
    const saved = new Set(presetVisibilityConfig.enabledPresets)
    if (saved.size !== presetVisibilityDraft.size) return true
    for (const id of presetVisibilityDraft) {
      if (!saved.has(id)) return true
    }
    return false
  }, [presetVisibilityConfig.enabledPresets, presetVisibilityDraft])
  const bundleSlotGroupingDraftSignature = useMemo(
    () => JSON.stringify(bundleSlotGroupingDraft),
    [bundleSlotGroupingDraft],
  )
  const bundleSlotGroupingSavedSignature = useMemo(
    () => JSON.stringify(bundleSlotGroupingConfig.groups),
    [bundleSlotGroupingConfig.groups],
  )
  const isBundleSlotGroupingDirty = bundleSlotGroupingDraftSignature !== bundleSlotGroupingSavedSignature
  const resolveVerifiedMonth = useCallback((detectedMonthsInput: string[], presetLabel: string) => {
    if (!reportMonth) {
      throw new Error("Pilih bulan verifikasi terlebih dahulu")
    }

    const detectedMonths = Array.from(new Set(detectedMonthsInput.filter(Boolean))).sort()
    if (detectedMonths.length === 0) {
      throw new Error(`Month ${presetLabel} tidak ditemukan`)
    }

    if (detectedMonths.length > 1) {
      throw new Error(`${presetLabel} harus hanya berisi satu bulan. Terdeteksi: ${detectedMonths.join(", ")}`)
    }

    const [detectedMonth] = detectedMonths
    if (detectedMonth !== reportMonth) {
      throw new Error(`${presetLabel} terdeteksi untuk bulan ${detectedMonth}, tidak cocok dengan bulan verifikasi ${reportMonth}`)
    }

    return reportMonth
  }, [reportMonth])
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
    return `${rpPlanSource}::${reportMonth}::${weekGroupingDraftMode}::${customEndDays}`
  }, [globalCustomEndDays, reportMonth, rpPlanSource, weekGroupingDraftMode])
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
        monthKey: reportMonth || undefined,
        allowedLines: activeLineNumbers.size > 0 ? activeLineNumbers : undefined,
      }
    }

    return {
      mode: "auto",
      customEndDays: [],
      monthKey: reportMonth || undefined,
      allowedLines: activeLineNumbers.size > 0 ? activeLineNumbers : undefined,
    }
  }, [activeLineNumbers, globalCustomEndDays, reportMonth, weekGroupingDraftMode])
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

    if (activePreset === "attendance-manual") {
      return buildAoAFromPreview(active)
    }

    if (activePreset === "oee-entry") {
      return buildOeeEntryAoAFromPreview(active)
    }

    if (activePreset === "oee-report") {
      return buildOeeReportAoAFromPreview(active)
    }

    if (activePreset === "mpp") {
      return buildAoAFromPreview(active)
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
    if (lhpPershiftRows.length === 0 || !reportMonth) {
      return null
    }

    const preview = buildLhpPershiftPreview(lhpPershiftRows, reportMonth)
    return {
      preview,
      aoa: buildAoAFromPreview(preview).aoa,
    }
  }, [buildLhpPershiftPreview, lhpPershiftRows, reportMonth])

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

      if (rows.length === 0) {
        throw new Error(`Gagal extract Input FG.\n${formatLhpInputFgDebugInfo(inspectLhpInputFgWorkbook(wb))}`)
      }

      const monthKey = resolveVerifiedMonth(listMonthOptions(rows), "LHP Input FG")

      setLhpRows(rows)
      setLhpPershiftRows(pershiftRows)
      setColumnWidthsByKey({})
      setJumpRowInput("1")
      setJumpColInput("1")

      applyLhpPreview(rows, monthKey)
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

  const runAttendanceManualExtraction = useCallback(async (wb: XLSX.WorkBook) => {
    if (!reportMonth) {
      throw new Error("Pilih bulan verifikasi terlebih dahulu")
    }

    const preview = buildAttendanceManualPreview(wb, reportMonth)
    const aoa = buildAoAFromPreview(preview).aoa
    if (!hasMonthlyDataRows("attendance-manual", aoa)) {
      throw new Error(`Tidak ada data Attendance Manual untuk bulan ${reportMonth}`)
    }

    setPreviews({ [preview.sheetName]: preview })
    setOrder([preview.sheetName])
    setSheet(preview.sheetName)
    setStatus("ready")
    setTab("preview")
    setDetectedPreset("attendance-manual")
    setRpAppliedBuildSignature("")
  }, [reportMonth])

  const applyMppPreview = useCallback((extracted: MppExtractResult) => {
    const rencanaRows = extracted.datasets["MPP Rencana"]
    const realRows = extracted.datasets["MPP Real"]

    const rencanaPivot = buildMppMonthlyPivot(rencanaRows, {
      monthKey: extracted.monthKey,
      datasetName: "MPP Rencana",
      weeklyOptions: {
        mode: weekGroupingDraftMode,
        customEndDays: weekGroupingDraftMode === "custom" ? globalCustomEndDays : [],
      },
    })
    const realPivot = buildMppMonthlyPivot(realRows, {
      monthKey: extracted.monthKey,
      datasetName: "MPP Real",
      weeklyOptions: {
        mode: weekGroupingDraftMode,
        customEndDays: weekGroupingDraftMode === "custom" ? globalCustomEndDays : [],
      },
    })

    const buildSanitized = (pivot: typeof rencanaPivot): SanitizedSheetPreview => ({
      sheetName: pivot.datasetName,
      worksheet: pivot.worksheet,
      visibleRows: Array.from({ length: pivot.rowCount }, (_, i) => i),
      visibleCols: Array.from({ length: pivot.colCount }, (_, i) => i),
      report: {
        sheetName: pivot.datasetName,
        sourceMaxRow: pivot.rowCount,
        sourceMaxCol: pivot.colCount,
        effectiveMaxRow: pivot.rowCount,
        hiddenRowsSkipped: 0,
        hiddenColsSkipped: 0,
        rowsWritten: pivot.rowCount,
        colsWritten: pivot.colCount,
        emptyRowsDropped: 0,
        errorCellsBlanked: 0,
        cellsWrittenNonEmpty: pivot.rowCount * pivot.colCount,
        formulaCellsWithoutCachedValue: 0,
      },
    })

    const previewsBySheet: Record<string, SanitizedSheetPreview> = {
      "MPP Rencana": buildSanitized(rencanaPivot),
      "MPP Real": buildSanitized(realPivot),
    }

    setPreviews(previewsBySheet)
    setOrder(["MPP Rencana", "MPP Real"])
    setSheet((prev) => (prev === "MPP Real" ? "MPP Real" : "MPP Rencana"))
    setStatus("ready")
    setTab("preview")
  }, [globalCustomEndDays, weekGroupingDraftMode])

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
    if (eepeManualPershiftRecords.length === 0 || !reportMonth) {
      return null
    }

    const preview = buildEepeManualPershiftPreview(eepeManualPershiftRecords, reportMonth)
    return {
      preview,
      aoa: buildAoAFromPreview(preview).aoa,
    }
  }, [buildEepeManualPershiftPreview, eepeManualPershiftRecords, reportMonth])

  const eepeManualPpicPershiftTableData = useMemo(() => {
    if (eepeManualPpicPershiftRecords.length === 0 || !reportMonth) {
      return null
    }

    const preview = buildEepeManualPpicPershiftPreview(
      eepeManualPpicPershiftRecords,
      reportMonth,
      eepeManualWeeklyOptions,
    )

    return {
      preview,
      aoa: buildAoAFromPreview(preview).aoa,
    }
  }, [eepeManualPpicPershiftRecords, eepeManualWeeklyOptions, reportMonth])

  const runEepeExtraction = async (
    payloads: Array<{ file: File; workbook?: XLSX.WorkBook }>
  ) => {
    setStatus("reading")
    setError(null)
    setEepeFiles(payloads.map((payload) => payload.file))
    setEepeManualFiles([])
    setEepePerGramasiRecords([])
    setEepePerGramasiSheetNames([])
    setEepePerGramasiFileSummaries([])
    setWorkbook(null)
    setLhpRows([])
    setLhpPershiftRows([])
    setEepeManualFileSummaries([])
    setEepeManualRecords([])
    setEepeManualPershiftRecords([])
    setEepeManualPpicPershiftRecords([])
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
    const monthKey = resolveVerifiedMonth(
      Array.from(new Set(records.map((record) => record.dateKey.slice(0, 7)))).sort(),
      "EEPE",
    )

    setEepeRecords(records)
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

    applyEepePreview(records, monthKey)
    setRpAppliedBuildSignature("")
  }

  const runEepePerGramasiExtraction = async (wb: XLSX.WorkBook, sourceFileName: string) => {
    setStatus("reading")
    setError(null)
    setEepeFiles([])
    setEepeFileSummaries([])
    setEepeRecords([])
    setEepePerGramasiRecords([])
    setEepePerGramasiSheetNames([])
    setEepePerGramasiFileSummaries([])
    setEepeManualFiles([])
    setEepeManualFileSummaries([])
    setEepeManualRecords([])
    setEepeManualPershiftRecords([])
    setEepeManualPpicPershiftRecords([])

    try {
      const extracted: EepePerGramasiExtractionResult = extractEepePerGramasiWorkbook(wb)
      if (extracted.records.length === 0 || extracted.monthOptions.length === 0) {
        throw new Error("Data EEPE Per Gramasi tidak ditemukan di sheet Gramasi Pershift")
      }

      const monthKey = resolveVerifiedMonth(extracted.monthOptions, "EEPE Per Gramasi")

      setWorkbook(wb)
      setEepePerGramasiRecords(extracted.records)
      setEepePerGramasiSheetNames(extracted.sheetNames)
      setEepePerGramasiFileSummaries([
        {
          fileName: sourceFileName,
          monthKey,
          status: "ok",
        },
      ])
      setColumnWidthsByKey({})
      setJumpRowInput("1")
      setJumpColInput("1")
      applyEepePerGramasiPreview(extracted.records, monthKey)
      setDetectedPreset("eepe-per-gramasi")
      setRpAppliedBuildSignature("")
    } catch (extractError) {
      setEepePerGramasiRecords([])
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
    const monthKey = resolveVerifiedMonth(built.monthOptions, "EEPE Manual")

    setEepeManualRecords(records)
    setEepeManualPershiftRecords(pershiftBuilt.records)
    setEepeManualPpicPershiftRecords(ppicBuilt.records)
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

    applyEepeManualPreview(records, monthKey)
    setRpAppliedBuildSignature("")
  }

  const runBpRekapBsExtraction = async (wb: XLSX.WorkBook) => {
    setStatus("reading")
    setError(null)

    try {
      const monthKey = resolveVerifiedMonth([parseMonthKeyFromFilename(fileName) ?? ""], "BP REKAP_BS")
      setColumnWidthsByKey({})
      setJumpRowInput("1")
      setJumpColInput("1")

      applyBpPreview(wb, monthKey)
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
      if (!isSlotPresetWorkbook(workbookForRun, "rp-wafer")) {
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
      const ignoredSheetNames = workbookForRun.SheetNames.filter((name) => name !== sheetName)
      const ignoredSheetsNote = ignoredSheetNames.length > 0
        ? ` Sheet diabaikan: ${ignoredSheetNames.join(", ")}.`
        : ""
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
        message: `${slotConfig.label} tersimpan ke ${slotConfig.saveTargetLabel}${ignoredSheetsNote}`,
      }
    }

    if (slotId === "lhp-oracle") {
      const file = slotState.files[0]
      const workbookForRun = await readWorkbookFile(file)
      const detected = detectPreset(workbookForRun)
      if (!isSlotPresetWorkbook(workbookForRun, "lhp-input-fg")) {
        throw new Error(buildLhpPresetMismatchMessage(workbookForRun, detected))
      }
      const [rows, pershiftRows] = await Promise.all([
        extractInputFgRows(workbookForRun, {
          allowedLines: activeLineNumbers.size > 0 ? activeLineNumbers : undefined,
        }),
        extractInputFgPershiftRows(workbookForRun, {
          allowedLines: activeLineNumbers.size > 0 ? activeLineNumbers : undefined,
        }),
      ])
      const codingGrRows = await extractLhpCodingGrRows(workbookForRun)
      const monthOptions = listMonthOptions(rows)
      const monthKey = resolveVerifiedMonth(monthOptions, "LHP Input FG")
      const preview = buildPivotPreviewFromInputFgRows(rows, monthKey, lhpWeeklyOptions)
      const aoa = buildRoundedAoAWithDateSum(preview).aoa
      const pershiftPreview = buildLhpPershiftPreview(pershiftRows, monthKey)
      const pershiftAoa = buildAoAFromPreview(pershiftPreview).aoa
      const codingGrAoa = buildAoAFromLhpCodingGrRows(codingGrRows)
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

      if (codingGrRows.length > 0) {
        const codingGrSaveResult = await saveLhpCodingGrByMonth(projectId, monthKey, {
          aoa: codingGrAoa,
          metadata: {
            fileName: file.name,
            presetId: "lhp-input-fg",
            monthKey,
            sheetName: "coding gr",
            rowCount: codingGrAoa.length,
            colCount: codingGrAoa[0]?.length ?? 0,
          },
          savedBy,
        })
        if (codingGrSaveResult.error) {
          throw new Error(codingGrSaveResult.error)
        }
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
        message: `${slotConfig.label}, LHP Input FG Pershift, dan Coding GR tersimpan ke Rekap Data`,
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
      const monthKey = resolveVerifiedMonth(
        Array.from(new Set(records.map((record) => record.dateKey.slice(0, 7)))).sort(),
        "EEPE",
      )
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
      const monthKey = resolveVerifiedMonth(built.monthOptions, "EEPE Manual")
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
      const monthKey = resolveVerifiedMonth([parseMonthKeyFromFilename(file.name) ?? ""], "BP REKAP_BS")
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

    if (slotId === "estimasi-bs") {
      const file = slotState.files[0]
      const workbookForRun = await readWorkbookFile(file)
      const detected = detectPreset(workbookForRun)
      if (detected !== "estimasi-bs") {
        throw new Error(`Preset terdeteksi ${detected}, bukan Estimasi BS`)
      }
      const monthKey = resolveVerifiedMonth([parseMonthKeyFromFilename(file.name) ?? ""], "Estimasi BS")
      const aoa = buildEstimasiBsAoA(workbookForRun)
      if (!aoa) {
        throw new Error("Data Estimasi BS tidak ditemukan")
      }
      if (!hasMonthlyDataRows("estimasi-bs", aoa)) {
        throw new Error("Tidak ada data Estimasi BS untuk bulan terdeteksi")
      }
      const saveResult = await saveEstimasiBsByMonth(projectId, monthKey, {
        aoa: serializeAoa(aoa as unknown[][]),
        metadata: {
          fileName: file.name,
          presetId: "estimasi-bs",
          monthKey,
          sheetName: "Estimasi BS ISI",
          rowCount: aoa.length,
          colCount: aoa[0]?.length ?? 0,
        },
        savedBy,
      })
      if (saveResult.error) {
        throw new Error(saveResult.error)
      }
      return {
        detectedPreset: "estimasi-bs",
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

      const monthKey = resolveVerifiedMonth(extracted.monthOptions, "EEPE Per Gramasi")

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
      if (expectedPreset === "oee-entry" && !isSlotPresetWorkbook(workbookForRun, expectedPreset)) {
        throw new Error(`Preset terdeteksi ${detected}, bukan ${expectedPreset}`)
      }
      if (expectedPreset === "oee-report" && detected !== expectedPreset) {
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
      const verifiedMonth = resolveVerifiedMonth([monthKey ?? ""], slotConfig.label)
      const saveResult =
        expectedPreset === "oee-entry"
          ? await saveOeeEntryByMonth(projectId, verifiedMonth, {
              aoa: serializeAoa(aoa as unknown[][]),
              metadata: {
                fileName: file.name,
                presetId: expectedPreset,
                monthKey: verifiedMonth,
                weekMode: "auto",
                customEndDays: [],
                sheetName,
                rowCount: aoa.length,
                colCount: aoa[0]?.length ?? 0,
              },
              savedBy,
            })
          : await saveOeeReportByMonth(projectId, verifiedMonth, {
              aoa: serializeAoa(aoa as unknown[][]),
              metadata: {
                fileName: file.name,
                presetId: expectedPreset,
                monthKey: verifiedMonth,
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
      // For oee-entry: also save Capacity sheet if present — non-blocking
      if (expectedPreset === "oee-entry") {
        const capacitySheetName = findCapacitySheetName(workbookForRun)
        if (capacitySheetName) {
          const capPreview = postFiltered.previewsBySheet[capacitySheetName]
          if (capPreview) {
            const capAoa = buildOeeCapacityAoAFromPreview(capPreview).aoa
            const capResult = await saveOeeCapacityByMonth(projectId, verifiedMonth, {
              aoa: serializeAoa(capAoa as unknown[][]),
              metadata: {
                fileName: file.name,
                presetId: "oee-entry",
                monthKey: verifiedMonth,
                sheetName: capacitySheetName,
                rowCount: capAoa.length,
                colCount: capAoa[0]?.length ?? 0,
              },
              savedBy,
            })
            if (capResult.error) {
              console.error("saveOeeCapacityByMonth bundle error:", capResult.error)
            }
          }
        }
      }
      return {
        detectedPreset: expectedPreset,
        monthKey: verifiedMonth,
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
      const monthKey = resolveVerifiedMonth([parseMonthFromFilename(file.name) ?? ""], "Downtime")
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
      const dtOvenAoa = hasDtOvenSheet(workbookForRun)
        ? buildDtOvenAoA(parseDtOvenSheet(workbookForRun))
        : null
      if (dtOvenAoa) {
        const { error } = await saveDtOvenByMonth(projectId, monthKey, {
          aoa: dtOvenAoa,
          metadata: {
            fileName: file.name,
            presetId: "downtime",
            monthKey,
            sheetName: "DT Oven",
            rowCount: dtOvenAoa.length,
            colCount: dtOvenAoa[0]?.length ?? 0,
          },
          savedBy,
        })
        if (error) throw new Error(`DT Oven: ${error}`)
      }
      return {
        detectedPreset: "downtime",
        monthKey,
        savedCount: sheetsWithData.length + (dtOvenAoa ? 1 : 0),
        sheetCount: sheetsWithData.length,
        message: `${slotConfig.label} tersimpan untuk ${sheetsWithData.length} sheet${dtOvenAoa ? " + Downtime Oven" : ""}`,
      }
    }

    if (slotId === "oee-master-capacity") {
      const file = slotState.files[0]
      const workbookForRun = await readWorkbookFile(file)
      const expectedPreset = "oee-master-capacity"
      const detected = detectPreset(workbookForRun)
      if (detected !== expectedPreset) {
        throw new Error(`Preset terdeteksi ${detected}, bukan ${expectedPreset}`)
      }
      const options = { sanitizerOptions: DEFAULT_SANITIZER_OPTIONS }
      const sanitized = sanitizeWorkbookForPreview(workbookForRun, options.sanitizerOptions)
      const postFiltered = applyPresetPostFilter({
        workbook: workbookForRun,
        previewsBySheet: sanitized.previewsBySheet,
        defaultSheetName: sanitized.defaultSheetName,
        mode: expectedPreset,
      })
      const sheetName = postFiltered.defaultSheetName || workbookForRun.SheetNames[0] || "KAPASITAS WF"
      const preview = postFiltered.previewsBySheet[sheetName]
      if (!preview) {
        throw new Error(`Preview ${expectedPreset} tidak ditemukan`)
      }
      const aoa = buildOeeMasterCapacityAoAFromPreview(preview).aoa
      if (!hasMonthlyDataRows(expectedPreset, aoa)) {
        throw new Error(`Tidak ada data ${slotConfig.label} untuk disimpan`)
      }
      if (!reportMonth) {
        throw new Error("Pilih bulan terlebih dahulu")
      }
      const saveResult = await saveOeeMasterCapacityByMonth(projectId, reportMonth, {
        aoa: serializeAoa(aoa as unknown[][]),
        metadata: {
          fileName: file.name,
          presetId: expectedPreset,
          monthKey: reportMonth,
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
        monthKey: reportMonth,
        rowCount: aoa.length,
        colCount: aoa[0]?.length ?? 0,
        savedCount: 1,
        message: `${slotConfig.label} tersimpan ke ${slotConfig.saveTargetLabel}`,
      }
    }

    if (slotId === "attendance") {
      let firstMonthKey: string | null = null
      const detectedMonths: string[] = []
      let mergedAoa: (string | number | null)[][] | null = null

      for (const file of slotState.files) {
        const workbookForRun = await readWorkbookFile(file)
        const detected = detectPreset(workbookForRun)
        if (detected !== "attendance") {
          continue
        }
        const ws = findSheet(workbookForRun, ATTENDANCE_SHEET_NAME)
        if (!ws) continue
        const aoa = buildAttendanceAoAFromWorksheet(ws)
        if (aoa.length <= 1) continue
        const monthKey = deriveMonthKeyFromAttendanceAoA(aoa) ?? reportMonth
        if (!firstMonthKey) firstMonthKey = monthKey

        detectedMonths.push(monthKey)

        if (!mergedAoa) {
          mergedAoa = aoa
          continue
        }

        mergedAoa.push(...aoa.slice(1))
      }

      if (!mergedAoa || mergedAoa.length <= 1) {
        throw new Error("Tidak ada file Attendance yang valid untuk disimpan")
      }

      const verifiedMonth = resolveVerifiedMonth(detectedMonths, "Attendance")
      const saveResult = await saveAttendanceByMonth(projectId, verifiedMonth, {
        aoa: serializeAoa(mergedAoa as unknown[][]),
        metadata: {
          fileName: slotState.files.map((file) => file.name).join(", "),
          presetId: "attendance",
          monthKey: verifiedMonth,
          weekMode: "auto",
          customEndDays: [],
          sheetName: ATTENDANCE_SHEET_NAME,
          rowCount: mergedAoa.length,
          colCount: mergedAoa[0]?.length ?? 0,
        },
        savedBy,
      })
      if (saveResult.error) {
        throw new Error(saveResult.error)
      }

      return {
        detectedPreset: "attendance",
        monthKey: verifiedMonth ?? firstMonthKey ?? reportMonth,
        rowCount: mergedAoa.length,
        colCount: mergedAoa[0]?.length ?? 0,
        savedCount: mergedAoa.length - 1,
        message: `${slotState.files.length} file Attendance digabung dan tersimpan ke ${slotConfig.saveTargetLabel}`,
      }
    }

    if (slotId === "attendance-manual") {
      if (!reportMonth) {
        throw new Error("Pilih bulan verifikasi terlebih dahulu")
      }
      const file = slotState.files[0]
      if (!file) {
        throw new Error("Tidak ada file Attendance Manual dipilih")
      }
      const workbookForRun = await readWorkbookFile(file)
      const detected = detectPreset(workbookForRun)
      if (detected !== "attendance-manual") {
        throw new Error(`Preset terdeteksi ${detected}, bukan attendance-manual`)
      }
      const aoa = buildAttendanceManualAoA(workbookForRun, reportMonth)
      if (!hasMonthlyDataRows("attendance-manual", aoa)) {
        throw new Error(`Tidak ada data Attendance Manual untuk bulan ${reportMonth}`)
      }
      const sheetName = `ATTENDANCE_MANUAL_${reportMonth}`
      const saveResult = await saveAttendanceManualByMonth(projectId, reportMonth, {
        aoa: serializeAoa(aoa as unknown[][]),
        metadata: {
          fileName: file.name,
          presetId: "attendance-manual",
          monthKey: reportMonth,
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
        detectedPreset: "attendance-manual",
        monthKey: reportMonth,
        rowCount: aoa.length,
        colCount: aoa[0]?.length ?? 0,
        savedCount: aoa.length - 1,
        message: `Attendance Manual tersimpan ke ${slotConfig.saveTargetLabel}`,
      }
    }

    if (slotId === "employee-database") {
      const fileWorkbooks = await Promise.all(
        slotState.files.map(async (file) => ({
          workbook: await readWorkbookFile(file),
          fileName: file.name,
        })),
      )

      const aoa = buildEmployeeDatabaseAoA(fileWorkbooks)
      if (!hasMonthlyDataRows("employee-database", aoa)) {
        throw new Error("Tidak ada data Employee Database yang valid")
      }

      const monthKey = reportMonth || toMonthKey(new Date())
      const sheetName = "EMPLOYEE_DATABASE"
      const saveResult = await saveEmployeeDatabaseByMonth(projectId, monthKey, {
        aoa: serializeAoa(aoa as unknown[][]),
        metadata: {
          fileName: slotState.files.map((f) => f.name).join(", "),
          presetId: "employee-database",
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
        detectedPreset: "employee-database",
        monthKey,
        rowCount: aoa.length,
        colCount: aoa[0]?.length ?? 0,
        savedCount: aoa.length - 1,
        message: `Employee Database tersimpan ke ${slotConfig.saveTargetLabel}`,
      }
    }

    if (slotId === "mpp-tk") {
      const file = slotState.files[0]
      if (!file) {
        throw new Error("Tidak ada file MPP TK dipilih")
      }

      const workbookForRun = await readWorkbookFile(file)
      const detected = detectPreset(workbookForRun)
      if (detected !== "mpp-tk") {
        throw new Error(`Preset terdeteksi ${detected}, bukan mpp-tk`)
      }

      const monthKey = resolveVerifiedMonth([parseMonthFromFilename(file.name) ?? ""], "MPP TK")
      const extracted = extractMppTkMonthlyRows(workbookForRun, monthKey)
      const pivot = buildMppTkMonthlyPivot(extracted)

      if (!hasMonthlyDataRows("mpp-tk", pivot.aoa)) {
        throw new Error(`Tidak ada data MPP TK untuk bulan ${monthKey}`)
      }

      const saveResult = await saveMppTkByMonth(projectId, monthKey, {
        aoa: serializeAoa(pivot.aoa as unknown[][]),
        metadata: {
          fileName: file.name,
          presetId: "mpp-tk",
          monthKey,
          weekMode: "auto",
          customEndDays: [],
          sheetName: extracted.sheetNames.join(", "),
          rowCount: pivot.rowCount,
          colCount: pivot.colCount,
        },
        savedBy,
      })

      if (saveResult.error) {
        throw new Error(saveResult.error)
      }

      return {
        detectedPreset: "mpp-tk",
        monthKey,
        rowCount: pivot.rowCount,
        colCount: pivot.colCount,
        savedCount: pivot.rowCount - 3,
        message: `MPP TK tersimpan ke ${slotConfig.saveTargetLabel}`,
      }
    }

    if (slotId === "mpp") {
      if (!reportMonth) {
        throw new Error("Pilih bulan verifikasi terlebih dahulu")
      }

      const file = slotState.files[0]
      if (!file) {
        throw new Error("Tidak ada file MPP dipilih")
      }

      const workbookForRun = await readWorkbookFile(file)
      const detected = detectPreset(workbookForRun)
      if (detected !== "mpp") {
        throw new Error(`Preset terdeteksi ${detected}, bukan mpp`)
      }

      let extracted: MppExtractResult | null = null
      try {
        extracted = extractMppMonthlyRows(workbookForRun, reportMonth)
      } catch (mppError) {
        throw new Error(buildMppActionableError(mppError instanceof Error ? mppError.message : "Gagal mengekstrak data MPP", reportMonth))
      }

      if (!extracted || extracted.rows.length === 0) {
        throw new Error(`Data MPP tidak ditemukan untuk bulan ${reportMonth}`)
      }

      if (extracted.monthKey !== reportMonth) {
        throw new Error(`Month MPP terdeteksi ${extracted.monthKey}, tidak cocok dengan bulan verifikasi ${reportMonth}`)
      }

      const rencanaRows = extracted.datasets["MPP Rencana"]
      const realRows = extracted.datasets["MPP Real"]
      const rencanaPivot = buildMppMonthlyPivot(rencanaRows, {
        monthKey: extracted.monthKey,
        datasetName: "MPP Rencana",
        weeklyOptions: {
          mode: weekMode,
          customEndDays: weekCustomEndDays,
        },
      })
      const realPivot = buildMppMonthlyPivot(realRows, {
        monthKey: extracted.monthKey,
        datasetName: "MPP Real",
        weeklyOptions: {
          mode: weekMode,
          customEndDays: weekCustomEndDays,
        },
      })

      const rencanaResult = await saveMppRencanaByMonth(projectId, extracted.monthKey, {
        aoa: serializeAoa(rencanaPivot.aoa as unknown[][]),
        metadata: {
          fileName: file.name,
          presetId: "mpp",
          monthKey: extracted.monthKey,
          weekMode,
          customEndDays: weekCustomEndDays,
          sheetName: extracted.sheetName,
          rowCount: rencanaPivot.rowCount,
          colCount: rencanaPivot.colCount,
        },
        savedBy,
      })

      const realResult = await saveMppRealByMonth(projectId, extracted.monthKey, {
        aoa: serializeAoa(realPivot.aoa as unknown[][]),
        metadata: {
          fileName: file.name,
          presetId: "mpp",
          monthKey: extracted.monthKey,
          weekMode,
          customEndDays: weekCustomEndDays,
          sheetName: extracted.sheetName,
          rowCount: realPivot.rowCount,
          colCount: realPivot.colCount,
        },
        savedBy,
      })

      if (rencanaResult.error && realResult.error) {
        throw new Error(`Gagal menyimpan MPP Rencana dan MPP Real: ${rencanaResult.error} | ${realResult.error}`)
      }

      if (rencanaResult.error) {
        throw new Error(`MPP Real berhasil disimpan, tetapi gagal menyimpan MPP Rencana: ${rencanaResult.error}`)
      }

      if (realResult.error) {
        throw new Error(`MPP Rencana berhasil disimpan, tetapi gagal menyimpan MPP Real: ${realResult.error}`)
      }

      return {
        detectedPreset: "mpp",
        monthKey: extracted.monthKey,
        rowCount: rencanaPivot.rowCount + realPivot.rowCount,
        colCount: rencanaPivot.colCount,
        savedCount: rencanaPivot.rowCount + realPivot.rowCount,
        message: `MPP tersimpan ke ${slotConfig.saveTargetLabel} sebagai MPP Rencana dan MPP Real`,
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
    reportMonth,
    resolveVerifiedMonth,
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
    setEepeFileSummaries([])
    setEepeRecords([])
    setEepePerGramasiRecords([])
    setEepePerGramasiSheetNames([])
    setEepePerGramasiFileSummaries([])
    setEepeManualFiles([])
    setEepeManualFileSummaries([])
    setEepeManualRecords([])
    setEepeManualPershiftRecords([])
    setEepeManualPpicPershiftRecords([])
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
      const monthKey = resolveVerifiedMonth(eepeRecords.map((record) => record.dateKey.slice(0, 7)), "EEPE")
      applyEepePreview(eepeRecords, monthKey)
      return
    }

    if (activePreset === "eepe" && eepeFiles.length > 0) {
      void runEepeExtraction(eepeFiles.map((file) => ({ file })))
      return
    }

    if (activePreset === "eepe-per-gramasi" && eepePerGramasiRecords.length > 0 && workbook) {
      const monthKey = resolveVerifiedMonth(eepePerGramasiRecords.map((record) => record.dateKey.slice(0, 7)), "EEPE Per Gramasi")
      applyEepePerGramasiPreview(eepePerGramasiRecords, monthKey)
      return
    }

    if (activePreset === "eepe-per-gramasi" && workbook) {
      void runEepePerGramasiExtraction(workbook, fileName || pendingFiles[0]?.name || "EEPE Per Gramasi")
      return
    }

    if (activePreset === "eepe-manual" && eepeManualRecords.length > 0) {
      const monthKey = resolveVerifiedMonth(eepeManualRecords.map((record) => record.dateKey.slice(0, 7)), "EEPE Manual")
      applyEepeManualPreview(eepeManualRecords, monthKey)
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
      if (presetMode === "auto" && autoPresetFromSource === "none") {
        const lhpDebug = inspectLhpInputFgWorkbook(sourceWorkbook)
        if (lhpDebug.sheetName) {
          throw new Error(formatLhpInputFgDebugInfo(lhpDebug))
        }
      }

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
        await runBpRekapBsExtraction(workbookForRun)
        return
      }

      if (resolvedPreset === "attendance-manual") {
        await runAttendanceManualExtraction(workbookForRun)
        return
      }

      if (resolvedPreset === "employee-database") {
        const fileWorkbooks = pendingFiles.length > 0
          ? await Promise.all(pendingFiles.map(async (file) => ({
              workbook: workbook ? workbook : XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true, cellStyles: true }),
              fileName: file.name,
            })))
          : workbook
            ? [{ workbook, fileName: fileName || "employee-database" }]
            : []

        if (fileWorkbooks.length === 0) {
          setStatus("error")
          setError("Tidak ada file Employee Database")
          return
        }

        const preview = buildEmployeeDatabasePreview(fileWorkbooks)
        const aoa = buildAoAFromPreview(preview).aoa
        if (!hasMonthlyDataRows("employee-database", aoa)) {
          setStatus("error")
          setError("Tidak ada data Employee Database yang valid")
          return
        }

        setPreviews({ [preview.sheetName]: preview })
        setOrder([preview.sheetName])
        setSheet(preview.sheetName)
        setStatus("ready")
        setTab("preview")
        setDetectedPreset("employee-database")
        setRpAppliedBuildSignature("")
        return
      }

      if (resolvedPreset === "mpp") {
        const selectedMonth = reportMonth || undefined
        if (!selectedMonth) {
          throw new Error("Pilih bulan verifikasi terlebih dahulu")
        }

        let extracted: MppExtractResult | null = null
        try {
          extracted = extractMppMonthlyRows(workbookForRun, selectedMonth)
        } catch (mppError) {
          throw new Error(buildMppActionableError(mppError instanceof Error ? mppError.message : "Gagal mengekstrak data MPP", selectedMonth))
        }

        if (!extracted || extracted.rows.length === 0) {
          throw new Error(`Data MPP tidak ditemukan untuk bulan ${selectedMonth}`)
        }

        if (extracted.monthKey !== selectedMonth) {
          throw new Error(`Month MPP terdeteksi ${extracted.monthKey}, tidak cocok dengan bulan verifikasi ${selectedMonth}`)
        }

        setReportMonth(extracted.monthKey)

        setMppExtractionResult(extracted)
        setWorkbook(workbookForRun)
        setDetectedPreset("mpp")
        setColumnWidthsByKey({})
        setJumpRowInput("1")
        setJumpColInput("1")
        setRpAppliedBuildSignature("")
        return
      }

      setStatus("reading"); setError(null)
      const sanitized = sanitizeWorkbookForPreview(workbookForRun, options)
      const rpMonthSelection = getRpWaferMonthSelection(
        workbookForRun,
        sanitized.previewsBySheet,
        sanitized.defaultSheetName
      )
      const verifiedRpMonth = resolveVerifiedMonth(rpMonthSelection.monthOptions, "RP Wafer")

      const postFiltered = applyPresetPostFilter({
        workbook: workbookForRun,
        previewsBySheet: sanitized.previewsBySheet,
        defaultSheetName: sanitized.defaultSheetName,
        mode: presetMode,
        rpWaferWeeklyOptions: {
          ...rpWaferWeeklyOptions,
          monthKey: verifiedRpMonth,
        },
      })
      setWorkbook(workbookForRun)
      setOrder(Object.keys(postFiltered.previewsBySheet).sort((left, right) => {
        return workbookForRun.SheetNames.indexOf(left) - workbookForRun.SheetNames.indexOf(right)
      }))
      setPreviews(postFiltered.previewsBySheet)
      setSheet((prev) => (prev && postFiltered.previewsBySheet[prev] ? prev : postFiltered.defaultSheetName || workbookForRun.SheetNames[0] || ""))
      setDetectedPreset(postFiltered.detectedPreset)
      setMppExtractionResult(null)
      setColumnWidthsByKey({})
      setJumpRowInput("1")
      setJumpColInput("1")
      setStatus("ready")
      setTab("preview")
      if (postFiltered.detectedPreset === "rp-wafer") {
        const appliedCustomEndDays = weekGroupingDraftMode === "custom" ? globalCustomEndDays.join(",") : ""
        setRpAppliedBuildSignature(`${rpPlanSource}::${verifiedRpMonth}::${weekGroupingDraftMode}::${appliedCustomEndDays}`)
      } else {
        setRpAppliedBuildSignature("")
      }
      if (postFiltered.detectedPreset === "downtime" && workbookForRun) {
        const availableSheets = getAvailableDowntimeSheets(workbookForRun)
        const downtimeData = extractAllDowntimeData(workbookForRun, fileName)
        if (downtimeData.length > 0) {
          resolveVerifiedMonth(downtimeData.map((data) => data.monthKey), "Downtime")
          setDowntimeSelectedSheet(downtimeData[0].sheetName)
          setDowntimeSheetOptions(availableSheets)
          setDowntimeSheetsData(downtimeData)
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
    setLhpRows([]); setLhpPershiftRows([])
    setEepeFiles([]); setEepeFileSummaries([]); setEepeRecords([])
    setEepePerGramasiRecords([]); setEepePerGramasiSheetNames([]); setEepePerGramasiFileSummaries([])
    setEepeManualFiles([]); setEepeManualFileSummaries([]); setEepeManualRecords([]); setEepeManualPershiftRecords([]); setEepeManualPpicPershiftRecords([])
    setEepeManualPpicPershiftRecords([])
    setEepeManualDisplayMode("detail")
    setRpPlanSource("update")
    setRpAppliedBuildSignature("")
    setMppExtractionResult(null)
    setDowntimeSheetOptions([])
    setDowntimeSelectedSheet("")
    setDowntimeSheetsData([])
    setDetectedPreset("none")
    if (inputRef.current) inputRef.current.value = ""
  }

  useEffect(() => {
    const unsubscribe = subscribePresetVisibilityConfig(
      projectId,
      (config) => {
        setPresetVisibilityConfig(config)
        setPresetVisibilityDraft(new Set(config.enabledPresets))
      },
      () => {
        toast.error("Gagal memuat konfigurasi preset visibility")
      },
    )
    return unsubscribe
  }, [projectId])

  useEffect(() => {
    const unsubscribe = subscribeBundleSlotGroupingConfig(
      projectId,
      (config) => {
        setBundleSlotGroupingConfig(config)
        setBundleSlotGroupingDraft(config.groups)
      },
      () => {
        toast.error("Gagal memuat konfigurasi grouping bundle slot")
      },
    )
    return unsubscribe
  }, [projectId])

  const handleTogglePreset = useCallback((presetId: ProductionFlowPresetId) => {
    setPresetVisibilityDraft((prev) => {
      const next = new Set(prev)
      if (next.has(presetId)) {
        next.delete(presetId)
      } else {
        next.add(presetId)
      }
      return next
    })
  }, [])

  const handleSelectAllPresets = useCallback(() => {
    setPresetVisibilityDraft(new Set(ORDERED_PRESET_IDS))
  }, [])

  const handleDeselectAllPresets = useCallback(() => {
    setPresetVisibilityDraft(new Set())
  }, [])

  const handleResetPresetVisibility = useCallback(() => {
    setPresetVisibilityDraft(new Set(presetVisibilityConfig.enabledPresets))
  }, [presetVisibilityConfig.enabledPresets])

  const handleSavePresetVisibility = useCallback(async () => {
    if (!user) {
      toast.error("Login diperlukan untuk menyimpan konfigurasi preset visibility")
      return
    }

    setIsSavingPresetVisibility(true)
    const result = await savePresetVisibilityConfig(projectId, {
      enabledPresets: Array.from(presetVisibilityDraft),
      updatedBy: {
        uid: user.uid,
        fullName: userProfile?.fullName ?? undefined,
      },
    })
    setIsSavingPresetVisibility(false)

    if (result.error) {
      toast.error(result.error)
      return
    }

    toast.success("Konfigurasi preset berhasil disimpan")
  }, [projectId, presetVisibilityDraft, user, userProfile?.fullName])

  const handleCreateBundleSlotGroup = useCallback(() => {
    setBundleSlotGroupingDraft((prev) => [
      ...prev,
      {
        id: generateGroupId(),
        name: `Grup ${prev.length}`,
        slotIds: [],
      },
    ])
  }, [])

  const handleRenameBundleSlotGroup = useCallback((groupId: string, name: string) => {
    setBundleSlotGroupingDraft((prev) =>
      prev.map((group) =>
        group.id === groupId
          ? {
              ...group,
              name,
            }
          : group,
      ),
    )
  }, [])

  const handleDeleteBundleSlotGroup = useCallback((groupId: string) => {
    if (groupId === DEFAULT_GROUP_ID) {
      return
    }

    setBundleSlotGroupingDraft((prev) => {
      const groupToDelete = prev.find((group) => group.id === groupId)
      if (!groupToDelete) {
        return prev
      }

      return prev.map((group) => {
        if (group.id === groupId) {
          return null
        }

        if (group.id === DEFAULT_GROUP_ID) {
          return {
            ...group,
            slotIds: [...group.slotIds, ...groupToDelete.slotIds],
          }
        }

        return group
      }).filter((group): group is BundleSlotGroup => group !== null)
    })
  }, [])

  const handleMoveBundleSlotToGroup = useCallback((slotId: ProductionFlowBundleSlotId, targetGroupId: string) => {
    setBundleSlotGroupingDraft((prev) => {
      if (!prev.some((group) => group.id === targetGroupId)) {
        return prev
      }

      return prev.map((group) => {
        const withoutSlot = group.slotIds.filter((currentSlotId) => currentSlotId !== slotId)

        if (group.id === targetGroupId) {
          return {
            ...group,
            slotIds: [...withoutSlot, slotId],
          }
        }

        return {
          ...group,
          slotIds: withoutSlot,
        }
      })
    })
  }, [])

  const handleResetBundleSlotGrouping = useCallback(() => {
    setBundleSlotGroupingDraft(bundleSlotGroupingConfig.groups)
  }, [bundleSlotGroupingConfig.groups])

  const handleSaveBundleSlotGrouping = useCallback(async () => {
    if (!user) {
      toast.error("Login diperlukan untuk menyimpan konfigurasi grouping bundle slot")
      return
    }

    setIsSavingBundleSlotGrouping(true)
    const result = await saveBundleSlotGroupingConfig(projectId, {
      groups: bundleSlotGroupingDraft,
      updatedBy: {
        uid: user.uid,
        fullName: userProfile?.fullName ?? undefined,
      },
    })
    setIsSavingBundleSlotGrouping(false)

    if (result.error) {
      toast.error(result.error)
      return
    }

    toast.success("Konfigurasi grouping bundle slot berhasil disimpan")
  }, [bundleSlotGroupingDraft, projectId, user, userProfile?.fullName])

  useEffect(() => {
    if (uploadMode === "bundle" && tab === "preview") {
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

    const monthKey = resolveVerifiedMonth(listMonthOptions(lhpRows), "LHP Input FG")
    applyLhpPreview(lhpRows, monthKey)
  }, [activePreset, applyLhpPreview, lhpRows, resolveVerifiedMonth])

  useEffect(() => {
    if (activePreset !== "bp-rekap-bs" || !workbook) {
      return
    }

    const monthKey = resolveVerifiedMonth([parseMonthKeyFromFilename(fileName) ?? ""], "BP REKAP_BS")
    applyBpPreview(workbook, monthKey)
  }, [activePreset, applyBpPreview, fileName, resolveVerifiedMonth, workbook])

  useEffect(() => {
    if (activePreset !== "mpp" || !mppExtractionResult) {
      return
    }

    applyMppPreview(mppExtractionResult)
  }, [activePreset, applyMppPreview, mppExtractionResult])

  useEffect(() => {
    if (activePreset !== "eepe" || eepeRecords.length === 0) {
      return
    }

    const monthKey = resolveVerifiedMonth(eepeRecords.map((record) => record.dateKey.slice(0, 7)), "EEPE")
    applyEepePreview(eepeRecords, monthKey)
  }, [activePreset, applyEepePreview, eepeRecords, resolveVerifiedMonth])

  useEffect(() => {
    if (activePreset !== "eepe-manual" || eepeManualRecords.length === 0) {
      return
    }

    const monthKey = resolveVerifiedMonth(eepeManualRecords.map((record) => record.dateKey.slice(0, 7)), "EEPE Manual")
    applyEepeManualPreview(eepeManualRecords, monthKey)
  }, [activePreset, applyEepeManualPreview, eepeManualDisplayMode, eepeManualRecords, resolveVerifiedMonth])

  useEffect(() => {
    if (activePreset !== "eepe-per-gramasi" || eepePerGramasiRecords.length === 0) {
      return
    }

    const monthKey = resolveVerifiedMonth(eepePerGramasiRecords.map((record) => record.dateKey.slice(0, 7)), "EEPE Per Gramasi")
    applyEepePerGramasiPreview(eepePerGramasiRecords, monthKey)
  }, [activePreset, applyEepePerGramasiPreview, eepePerGramasiRecords, resolveVerifiedMonth])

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
        <TabsTrigger value="settings">Settings</TabsTrigger>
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
        bundleSlotGroupingDraft={bundleSlotGroupingDraft}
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
        isExtractingLhp={isExtractingLhp}
        reportMonth={reportMonth}
        setReportMonth={setReportMonth}
        reportMonthOptions={reportMonthOptions}
        eepeFiles={eepeFiles}
        eepeFileSummaries={eepeFileSummaries}
        eepePerGramasiSheetNames={eepePerGramasiSheetNames}
        eepePerGramasiFileSummaries={eepePerGramasiFileSummaries}
        eepeManualFiles={eepeManualFiles}
        eepeManualFileSummaries={eepeManualFileSummaries}
        eepeManualDisplayMode={eepeManualDisplayMode}
        setEepeManualDisplayMode={setEepeManualDisplayMode}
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
        enabledPresets={presetVisibilityDraft}
      />

      <div className="space-y-4">
        <PresetVisibilitySettings
          draftEnabledPresets={presetVisibilityDraft}
          onToggle={handleTogglePreset}
          onSelectAll={handleSelectAllPresets}
          onDeselectAll={handleDeselectAllPresets}
          onSave={handleSavePresetVisibility}
          onReset={handleResetPresetVisibility}
          isSaving={isSavingPresetVisibility}
          isDirty={isPresetVisibilityDirty}
          updatedAt={presetVisibilityConfig.updatedAt}
          updatedBy={presetVisibilityConfig.updatedBy}
          user={user}
        />

      <WeekGroupingSettings
        reportMonthOptions={reportMonthOptions}
        weekGroupingMonth={weekGroupingMonth}
        onWeekGroupingMonthChange={setWeekGroupingMonth}
        weekGroupingMode={weekGroupingDraftMode}
        setWeekGroupingMode={weekGrouping.setDraftMode}
        weekGroupingCustomEndDaysInput={weekGroupingDraftInput}
        setWeekGroupingCustomEndDaysInput={weekGrouping.setDraftInput}
        weekGroupingUpdatedAt={weekGroupingConfig.updatedAt}
        weekGroupingUpdatedByName={weekGroupingConfig.updatedBy?.fullName ?? null}
        isSavingWeekGroupingConfig={isSavingWeekGroupingConfig}
        isWeekGroupingDirty={isWeekGroupingDirty}
        saveWeekGroupingConfig={() => {
          void weekGrouping.save()
        }}
        resetWeekGroupingConfig={weekGrouping.reset}
      />

        <BundleSlotGroupingSettings
          draftGroups={bundleSlotGroupingDraft}
          onCreateGroup={handleCreateBundleSlotGroup}
          onDeleteGroup={handleDeleteBundleSlotGroup}
          onRenameGroup={handleRenameBundleSlotGroup}
          onMoveSlot={handleMoveBundleSlotToGroup}
          onSave={handleSaveBundleSlotGrouping}
          onReset={handleResetBundleSlotGrouping}
          isSaving={isSavingBundleSlotGrouping}
          isDirty={isBundleSlotGroupingDirty}
          updatedAt={bundleSlotGroupingConfig.updatedAt}
          updatedBy={bundleSlotGroupingConfig.updatedBy}
          user={user}
        />
      </div>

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
          reportMonth={reportMonth}
          workbook={workbook}
          lhpPershiftTableData={lhpPershiftTableData}
          eepeManualDisplayMode={eepeManualDisplayMode}
          eepeManualPershiftTableData={eepeManualPershiftTableData}
          eepeManualPpicPershiftTableData={eepeManualPpicPershiftTableData}
          setEepeManualDisplayMode={setEepeManualDisplayMode}
          rpPlanSource={rpPlanSource}
          rpNeedsResanitize={rpNeedsResanitize}
          mppExtractionResult={mppExtractionResult}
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
          capacityPreview={capacityPreview}
        />
      ) : null}
    </Tabs>
  )
}
