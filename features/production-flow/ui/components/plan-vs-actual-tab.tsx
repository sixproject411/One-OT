"use client"

import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react"
import * as XLSX from "xlsx-js-style"
import { AlertCircle, ArrowLeftRight, Check, FileSpreadsheet, Link2, Loader2, Palette } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import {
  DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG,
  savePlanVsActualTableConfig,
  subscribePlanVsActualTableConfig,
  type PlanVsActualTableConfig,
} from "@/features/production-flow/data/plan-vs-actual-table-config-firestore"
import {
  subscribeLhpInputFgByMonth,
  type LhpInputFgSavedDocument,
} from "@/features/production-flow/data/lhp-input-fg-firestore"
import { buildPlanVsActualAoaDualPlan } from "@/features/production-flow/data/plan-vs-actual-builder"
import {
  subscribeItemMappingsByLine,
  type ItemMappingByLine,
} from "@/features/production-flow/data/item-mapping-by-line-firestore"
import {
  DEFAULT_PVA_STYLE_CONFIG,
  savePvaStyleConfig,
  subscribePvaStyleConfig,
  type PvaCellStyleConfig,
  type PvaRowStyleConfig,
  type PvaStyleConfig,
} from "@/features/production-flow/data/pva-percent-style-firestore"
import { subscribeRpWaferByMonth, type RpWaferSavedDocument } from "@/features/production-flow/data/rp-wafer-firestore"
import { subscribeRpWaferAwalByMonth, type RpWaferAwalSavedDocument } from "@/features/production-flow/data/rp-wafer-awal-firestore"
import { type SanitizedSheetPreview } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { PlanVsActualCharts } from "@/features/production-flow/ui/components/plan-vs-actual-charts"
import { PlanVsActualPareto } from "@/features/production-flow/ui/components/plan-vs-actual-pareto"
import { VirtualizedGrid } from "@/features/production-flow/ui/components/virtualized-grid"
import {
  buildDateFormattedAoA,
  buildSanitizedCsv,
  computeAutoFitColumnWidths,
  downloadTextFile,
  type CellValue,
  type Density,
  type HeaderMode,
  type PreviewTableModel,
} from "@/features/production-flow/ui/lib/dashboard-utils"
import {
  DATE_DISPLAY_MODE_OPTIONS,
  type DateDisplayMode,
} from "@/features/production-flow/ui/lib/date-display"
import { useAuth } from "@/lib/firebase/auth-context"

function parsePercentValue(raw: CellValue): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw
  if (typeof raw !== "string") return null
  const normalized = raw.replace("%", "").trim()
  if (!normalized) return null
  const parsed = Number.parseFloat(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

function isPeriodLabel(label: string): boolean {
  return /^P\d+$/i.test(label.trim())
}

type PvaRowTint = "none" | "header-light" | "header-medium" | "total" | "subtotal"
type PvaCellTint = "none" | "period" | "ytd" | "grand" | "pct-bad" | "pct-good"

type PvaRowStyleKey = keyof PvaRowStyleConfig
type PvaCellStyleKey = keyof PvaCellStyleConfig

interface PvaStyleItem<T extends string> {
  key: T
  label: string
}

const ROW_STYLE_ITEMS: PvaStyleItem<PvaRowStyleKey>[] = [
  { key: "headerLight", label: "Header Row 1-2" },
  { key: "headerMedium", label: "Header Row 3" },
  { key: "subtotal", label: "Subtotal (TOTAL LINE)" },
  { key: "total", label: "Grand Total (TOTAL)" },
]

const CELL_STYLE_ITEMS: PvaStyleItem<PvaCellStyleKey>[] = [
  { key: "period", label: "Period (P1/P2/...)" },
  { key: "ytd", label: "YTD" },
  { key: "grand", label: "GRAND" },
  { key: "pctGood", label: "% GOOD (>= 100)" },
  { key: "pctBad", label: "% BAD (< 100)" },
]

const HEX6_REGEX = /^#[0-9a-fA-F]{6}$/

function isValidHex6(value: string): boolean {
  return HEX6_REGEX.test(value.trim())
}

function rgbChannelToHex(channel: number): string {
  return Math.max(0, Math.min(255, channel)).toString(16).padStart(2, "0")
}

function normalizeColorInputToHex(input: string): string | null {
  const value = input.trim()
  if (!value) return null

  if (/^#[0-9a-fA-F]{3}$/.test(value)) {
    const short = value.slice(1)
    const expanded = `#${short[0]}${short[0]}${short[1]}${short[1]}${short[2]}${short[2]}`.toUpperCase()
    return expanded
  }

  if (isValidHex6(value)) {
    return value.toUpperCase()
  }

  const rgbMatch = value.match(/^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i)
  const commaMatch = value.match(/^(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})$/)
  const channels = rgbMatch ?? commaMatch
  if (!channels) return null

  const r = Number(channels[1])
  const g = Number(channels[2])
  const b = Number(channels[3])
  if (![r, g, b].every((n) => Number.isFinite(n) && n >= 0 && n <= 255)) return null

  return `#${rgbChannelToHex(r)}${rgbChannelToHex(g)}${rgbChannelToHex(b)}`.toUpperCase()
}

function hexToExcelRgb(hex: string): string {
  return hex.replace("#", "").toUpperCase()
}

function hexToRgba(hex: string, alpha: number): string {
  const normalized = normalizeColorInputToHex(hex)
  if (!normalized) return `rgba(220,252,231,${alpha})`
  const r = Number.parseInt(normalized.slice(1, 3), 16)
  const g = Number.parseInt(normalized.slice(3, 5), 16)
  const b = Number.parseInt(normalized.slice(5, 7), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function configToDraft(config: PvaStyleConfig): PvaStyleConfig {
  return {
    row: {
      headerLight: { ...config.row.headerLight },
      headerMedium: { ...config.row.headerMedium },
      subtotal: { ...config.row.subtotal },
      total: { ...config.row.total },
    },
    cell: {
      period: { ...config.cell.period },
      ytd: { ...config.cell.ytd },
      grand: { ...config.cell.grand },
      pctGood: { ...config.cell.pctGood },
      pctBad: { ...config.cell.pctBad },
    },
  }
}

function toColorInputHex(value: string, fallback: string): string {
  const normalized = normalizeColorInputToHex(value)
  if (normalized) return normalized
  return normalizeColorInputToHex(fallback) ?? "#000000"
}

function getPvaMetaCount(hideAwalMeta: boolean, hideUpdateMeta: boolean, hideLhpMeta: boolean): number {
  return 1 + (hideAwalMeta ? 0 : 2) + (hideUpdateMeta ? 0 : 2) + (hideLhpMeta ? 0 : 2)
}

function buildPlanVsActualTableConfigSignature(config: PlanVsActualTableConfig): string {
  return JSON.stringify(config)
}

function getPvaRowTint(displayAoa: CellValue[][] | null, rowIndex: number): PvaRowTint {
  if (rowIndex <= 1) return "header-light"
  if (rowIndex === 2) return "header-medium"
  const firstValue = String(displayAoa?.[rowIndex]?.[0] ?? "")
  if (firstValue === "TOTAL") return "total"
  if (firstValue.startsWith("TOTAL LINE")) return "subtotal"
  return "none"
}

function getPvaCellTint(displayAoa: CellValue[][] | null, rowIndex: number, colIndex: number, metaCount: number): PvaCellTint {
  if (!displayAoa || colIndex < metaCount) return "none"

  if (rowIndex <= 2) {
    const tgl = String(displayAoa[0]?.[colIndex] ?? "").trim()
    if (isPeriodLabel(tgl)) return "period"
    if (tgl.startsWith("YTD")) return "ytd"
    if (tgl === "GRAND") return "grand"
    return "none"
  }

  const label = String(displayAoa[2]?.[colIndex] ?? "")
  if (label !== "% Awal" && label !== "% Update") return "none"
  const num = parsePercentValue(displayAoa[rowIndex]?.[colIndex] ?? "")
  if (num === null) return "none"
  return num >= 100 ? "pct-good" : "pct-bad"
}

function getPvaRowTintClass(tint: PvaRowTint): string {
  switch (tint) {
    case "header-light":
      return "[background-color:var(--pva-row-header-light-bg)] [color:var(--pva-row-header-light-text)]"
    case "header-medium":
      return "[background-color:var(--pva-row-header-medium-bg)] [color:var(--pva-row-header-medium-text)] font-medium"
    case "total":
      return "[background-color:var(--pva-row-total-bg)] [color:var(--pva-row-total-text)] font-semibold"
    case "subtotal":
      return "[background-color:var(--pva-row-subtotal-bg)] [color:var(--pva-row-subtotal-text)] font-medium"
    default:
      return ""
  }
}

function getPvaCellTintClass(tint: PvaCellTint): string {
  switch (tint) {
    case "period":
      return "[background-color:var(--pva-cell-period-bg)] [color:var(--pva-cell-period-text)]"
    case "ytd":
      return "[background-color:var(--pva-cell-ytd-bg)] [color:var(--pva-cell-ytd-text)]"
    case "grand":
      return "[background-color:var(--pva-cell-grand-bg)] [color:var(--pva-cell-grand-text)]"
    case "pct-bad":
      return "[background-color:var(--pva-pct-bad-bg)] [color:var(--pva-pct-bad-text)]"
    case "pct-good":
      return "[background-color:var(--pva-pct-good-bg)] [color:var(--pva-pct-good-text)]"
    default:
      return ""
  }
}

function rowPassesCrossPairingFilter(
  row: CellValue[],
  hideAwalMeta: boolean,
  hideUpdateMeta: boolean,
  hideLhpMeta: boolean,
): boolean {
  const hasAwal = String(row[1] ?? "") !== "—"
  const hasUpdate = String(row[3] ?? "") !== "—"
  const hasLhp = String(row[5] ?? "") !== "—"

  const showAwal = !hideAwalMeta
  const showUpdate = !hideUpdateMeta
  const showLhp = !hideLhpMeta

  return (showAwal && hasAwal) || (showUpdate && hasUpdate) || (showLhp && hasLhp)
}

export function PlanVsActualTab({ projectId, reportMonthKey }: { projectId: string; reportMonthKey: string }) {
  const { user, userProfile } = useAuth()
  const [rpUpdateData, setRpUpdateData] = useState<RpWaferSavedDocument | null>(null)
  const [rpAwalData, setRpAwalData] = useState<RpWaferAwalSavedDocument | null>(null)
  const [lhpData, setLhpData] = useState<LhpInputFgSavedDocument | null>(null)
  const [rpUpdateSnapshotKey, setRpUpdateSnapshotKey] = useState("")
  const [rpAwalSnapshotKey, setRpAwalSnapshotKey] = useState("")
  const [lhpSnapshotKey, setLhpSnapshotKey] = useState("")
  const [mappings, setMappings] = useState<ItemMappingByLine[]>([])
  const [mappingsSnapshotKey, setMappingsSnapshotKey] = useState("")

  const [density, setDensity] = useState<Density>("compact")
  const [headerMode, setHeaderMode] = useState<HeaderMode>("excel")
  const [dateDisplayMode, setDateDisplayMode] = useState<DateDisplayMode>("full")
  const [jumpRowInput, setJumpRowInput] = useState("")
  const [jumpColInput, setJumpColInput] = useState("")
  const [columnWidths, setColumnWidths] = useState<number[]>([])
  const [isAutoFitting, setIsAutoFitting] = useState(false)
  const [isExportingCsv, setIsExportingCsv] = useState(false)
  const [isExportingExcel, setIsExportingExcel] = useState(false)
  const [hideAwalMeta, setHideAwalMeta] = useState(false)
  const [hideUpdateMeta, setHideUpdateMeta] = useState(false)
  const [hideLhpMeta, setHideLhpMeta] = useState(false)
  const [cutoffDay, setCutoffDay] = useState<number | null>(null)
  const [selectedChartLine, setSelectedChartLine] = useState("")
  const [isPvaStyleOpen, setIsPvaStyleOpen] = useState(false)
  const [isSavingPvaStyle, setIsSavingPvaStyle] = useState(false)
  const [pvaStyleConfig, setPvaStyleConfig] = useState<PvaStyleConfig>(DEFAULT_PVA_STYLE_CONFIG)
  const [pvaStyleSnapshotKey, setPvaStyleSnapshotKey] = useState("")
  const [pvaStyleDraft, setPvaStyleDraft] = useState<PvaStyleConfig>(
    configToDraft(DEFAULT_PVA_STYLE_CONFIG),
  )
  const tableConfigSkipSaveRef = useRef(false)
  const tableConfigLastAppliedSignatureRef = useRef<string | null>(null)
  const tableConfigLastSavedSignatureRef = useRef<string | null>(null)
  const tableConfigSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [tableConfigSnapshotKey, setTableConfigSnapshotKey] = useState("")

  const activeMonthSnapshotKey = reportMonthKey ? `${projectId}:${reportMonthKey}` : ""
  const activeMappingsSnapshotKey = projectId
  const activePvaStyleSnapshotKey = projectId
  const activeTableConfigSnapshotKey = activeMonthSnapshotKey

  const persistedTableConfig = useMemo<PlanVsActualTableConfig>(() => ({
    density,
    headerMode,
    dateDisplayMode,
    hideAwalMeta,
    hideUpdateMeta,
    hideLhpMeta,
    cutoffDay,
  }), [cutoffDay, dateDisplayMode, density, headerMode, hideAwalMeta, hideLhpMeta, hideUpdateMeta])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeRpWaferByMonth(
      projectId,
      reportMonthKey,
      (data) => { setRpUpdateData(data); setRpUpdateSnapshotKey(snapshotKey) },
      () => { setRpUpdateData(null); setRpUpdateSnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeRpWaferAwalByMonth(
      projectId,
      reportMonthKey,
      (data) => { setRpAwalData(data); setRpAwalSnapshotKey(snapshotKey) },
      () => { setRpAwalData(null); setRpAwalSnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeLhpInputFgByMonth(
      projectId,
      reportMonthKey,
      (data) => { setLhpData(data); setLhpSnapshotKey(snapshotKey) },
      () => { setLhpData(null); setLhpSnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    const unsub = subscribeItemMappingsByLine(projectId, (data) => {
      setMappings(data)
      setMappingsSnapshotKey(projectId)
    })
    return unsub
  }, [projectId])

  useEffect(() => {
    const unsub = subscribePvaStyleConfig(projectId, (config) => {
      setPvaStyleConfig(config)
      setPvaStyleSnapshotKey(projectId)
    })
    return unsub
  }, [projectId])

  useEffect(() => {
    if (!reportMonthKey) {
      setTableConfigSnapshotKey("")
      tableConfigLastAppliedSignatureRef.current = buildPlanVsActualTableConfigSignature(
        DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG,
      )
      tableConfigLastSavedSignatureRef.current = null
      return () => {}
    }

    const snapshotKey = `${projectId}:${reportMonthKey}`
    const unsub = subscribePlanVsActualTableConfig(
      projectId,
      reportMonthKey,
      (doc) => {
        const nextConfig = doc?.config ?? DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG
        const nextSignature = buildPlanVsActualTableConfigSignature(nextConfig)
        if (tableConfigLastAppliedSignatureRef.current === nextSignature) {
          setTableConfigSnapshotKey(snapshotKey)
          if (!doc?.metadata.hasPendingWrites) {
            tableConfigLastSavedSignatureRef.current = nextSignature
          }
          return
        }

        tableConfigSkipSaveRef.current = true
        tableConfigLastAppliedSignatureRef.current = nextSignature
        if (!doc?.metadata.hasPendingWrites) {
          tableConfigLastSavedSignatureRef.current = nextSignature
        }

        setDensity(nextConfig.density)
        setHeaderMode(nextConfig.headerMode)
        setDateDisplayMode(nextConfig.dateDisplayMode)
        setHideAwalMeta(nextConfig.hideAwalMeta)
        setHideUpdateMeta(nextConfig.hideUpdateMeta)
        setHideLhpMeta(nextConfig.hideLhpMeta)
        setCutoffDay(nextConfig.cutoffDay)
        setTableConfigSnapshotKey(snapshotKey)
      },
      () => {
        tableConfigSkipSaveRef.current = true
        tableConfigLastAppliedSignatureRef.current = buildPlanVsActualTableConfigSignature(
          DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG,
        )
        tableConfigLastSavedSignatureRef.current = null
        setDensity(DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.density)
        setHeaderMode(DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.headerMode)
        setDateDisplayMode(DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.dateDisplayMode)
        setHideAwalMeta(DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.hideAwalMeta)
        setHideUpdateMeta(DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.hideUpdateMeta)
        setHideLhpMeta(DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.hideLhpMeta)
        setCutoffDay(DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.cutoffDay)
        setTableConfigSnapshotKey(snapshotKey)
      },
    )

    return () => {
      unsub()
    }
  }, [projectId, reportMonthKey])

  const scopedRpUpdateData = rpUpdateSnapshotKey === activeMonthSnapshotKey ? rpUpdateData : null
  const scopedRpAwalData = rpAwalSnapshotKey === activeMonthSnapshotKey ? rpAwalData : null
  const scopedLhpData = lhpSnapshotKey === activeMonthSnapshotKey ? lhpData : null
  const scopedMappings = useMemo(
    () => (mappingsSnapshotKey === activeMappingsSnapshotKey ? mappings : []),
    [activeMappingsSnapshotKey, mappings, mappingsSnapshotKey],
  )
  const scopedPvaStyle = useMemo(
    () => (pvaStyleSnapshotKey === activePvaStyleSnapshotKey ? pvaStyleConfig : DEFAULT_PVA_STYLE_CONFIG),
    [activePvaStyleSnapshotKey, pvaStyleConfig, pvaStyleSnapshotKey],
  )

  useEffect(() => {
    setPvaStyleDraft(configToDraft(scopedPvaStyle))
  }, [scopedPvaStyle])

  useEffect(() => {
    if (tableConfigSnapshotKey !== activeTableConfigSnapshotKey) return

    const nextSignature = buildPlanVsActualTableConfigSignature(persistedTableConfig)

    if (tableConfigSkipSaveRef.current) {
      tableConfigSkipSaveRef.current = false
      tableConfigLastAppliedSignatureRef.current = nextSignature
      return
    }

    if (!user || !reportMonthKey) {
      tableConfigLastAppliedSignatureRef.current = nextSignature
      return
    }

    if (tableConfigLastSavedSignatureRef.current === nextSignature) {
      tableConfigLastAppliedSignatureRef.current = nextSignature
      return
    }

    if (tableConfigSaveTimerRef.current) {
      clearTimeout(tableConfigSaveTimerRef.current)
    }

    tableConfigSaveTimerRef.current = setTimeout(() => {
      void savePlanVsActualTableConfig(projectId, {
        monthKey: reportMonthKey,
        config: persistedTableConfig,
        updatedBy: {
          uid: user.uid,
          fullName: userProfile?.fullName ?? user.displayName ?? user.email ?? undefined,
        },
      }).then((result) => {
        if (result.error) {
          toast.error("Gagal menyimpan config table PvA", {
            description: result.error,
          })
          return
        }
        tableConfigLastSavedSignatureRef.current = nextSignature
      })
    }, 600)

    tableConfigLastAppliedSignatureRef.current = nextSignature

    return () => {
      if (tableConfigSaveTimerRef.current) {
        clearTimeout(tableConfigSaveTimerRef.current)
        tableConfigSaveTimerRef.current = null
      }
    }
  }, [
    activeTableConfigSnapshotKey,
    persistedTableConfig,
    projectId,
    reportMonthKey,
    tableConfigSnapshotKey,
    user,
    userProfile?.fullName,
  ])

  const pvaStyleCssVars = useMemo<CSSProperties>(
    () => ({
      "--pva-row-header-light-bg": hexToRgba(scopedPvaStyle.row.headerLight.bg, 1),
      "--pva-row-header-light-text": scopedPvaStyle.row.headerLight.text,
      "--pva-row-header-medium-bg": hexToRgba(scopedPvaStyle.row.headerMedium.bg, 1),
      "--pva-row-header-medium-text": scopedPvaStyle.row.headerMedium.text,
      "--pva-row-subtotal-bg": hexToRgba(scopedPvaStyle.row.subtotal.bg, 1),
      "--pva-row-subtotal-text": scopedPvaStyle.row.subtotal.text,
      "--pva-row-total-bg": hexToRgba(scopedPvaStyle.row.total.bg, 1),
      "--pva-row-total-text": scopedPvaStyle.row.total.text,
      "--pva-cell-period-bg": hexToRgba(scopedPvaStyle.cell.period.bg, 0.7),
      "--pva-cell-period-text": scopedPvaStyle.cell.period.text,
      "--pva-cell-ytd-bg": hexToRgba(scopedPvaStyle.cell.ytd.bg, 0.7),
      "--pva-cell-ytd-text": scopedPvaStyle.cell.ytd.text,
      "--pva-cell-grand-bg": hexToRgba(scopedPvaStyle.cell.grand.bg, 0.7),
      "--pva-cell-grand-text": scopedPvaStyle.cell.grand.text,
      "--pva-pct-good-bg": hexToRgba(scopedPvaStyle.cell.pctGood.bg, 0.7),
      "--pva-pct-good-text": scopedPvaStyle.cell.pctGood.text,
      "--pva-pct-bad-bg": hexToRgba(scopedPvaStyle.cell.pctBad.bg, 0.7),
      "--pva-pct-bad-text": scopedPvaStyle.cell.pctBad.text,
    }) as CSSProperties,
    [scopedPvaStyle],
  )

  const rpUpdateLoading = Boolean(activeMonthSnapshotKey) && rpUpdateSnapshotKey !== activeMonthSnapshotKey
  const rpAwalLoading = Boolean(activeMonthSnapshotKey) && rpAwalSnapshotKey !== activeMonthSnapshotKey
  const lhpLoading = Boolean(activeMonthSnapshotKey) && lhpSnapshotKey !== activeMonthSnapshotKey
  const mappingsLoading = mappingsSnapshotKey !== activeMappingsSnapshotKey

  const mergedAoa = useMemo(() => {
    if (!scopedLhpData && !scopedRpAwalData && !scopedRpUpdateData) return null
    const result = buildPlanVsActualAoaDualPlan(
      scopedRpAwalData?.aoa ?? [],
      scopedRpUpdateData?.aoa ?? [],
      scopedLhpData?.aoa ?? [],
      scopedMappings,
      cutoffDay ?? undefined,
      reportMonthKey,
    )
    return result.length > 0 ? result : null
  }, [cutoffDay, reportMonthKey, scopedLhpData, scopedMappings, scopedRpAwalData, scopedRpUpdateData])

  // Apply hide-meta filters:
  // 1) Keep rows that still have at least one visible entity (Awal/Update/LHP)
  // 2) Hide selected meta columns
  const filteredAoa = useMemo(() => {
    if (!mergedAoa || mergedAoa.length === 0) return null

    // Step 1: keep headers, apply cross pairing filter to data rows
    const headers = mergedAoa.slice(0, 3)
    const dataRows = mergedAoa
      .slice(3)
      .filter((row) => rowPassesCrossPairingFilter(row, hideAwalMeta, hideUpdateMeta, hideLhpMeta))

    const rowFiltered = [...headers, ...dataRows]

    // Step 2: Determine which columns to hide
    const hideCols = new Set<number>()
    if (hideAwalMeta) { hideCols.add(1); hideCols.add(2) }
    if (hideUpdateMeta) { hideCols.add(3); hideCols.add(4) }
    if (hideLhpMeta) { hideCols.add(5); hideCols.add(6) }

    if (hideCols.size === 0) return rowFiltered

    // Remove hidden columns from every row
    return rowFiltered.map((row) =>
      row.filter((_, colIdx) => !hideCols.has(colIdx))
    )
  }, [mergedAoa, hideAwalMeta, hideLhpMeta, hideUpdateMeta])

  // Build displayAoa: filteredAoa + subtotal rows per LINE + TOTAL row
  const displayAoa = useMemo(() => {
    if (!filteredAoa || filteredAoa.length <= 3) return filteredAoa

    const colCount = filteredAoa[0]?.length ?? 0
    const headerRow2 = filteredAoa[2] ?? []
    const dataRows = filteredAoa.slice(3)

    // Determine meta col count (LINE + visible item cols)
    const metaCount = 1 + (hideAwalMeta ? 0 : 2) + (hideUpdateMeta ? 0 : 2) + (hideLhpMeta ? 0 : 2)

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
          if (lbl === '% Awal' || lbl === '% Update') continue
          const val = r[c]
          if (val == null || val === '') continue
          const n = typeof val === 'number' ? val : Number(val)
          if (!isNaN(n)) { sums[c] += n; hasVal[c] = true }
        }
      }

      for (let c = metaCount; c < colCount; c++) {
        const lbl = String(headerRow2[c] ?? '')
        if (lbl === '% Awal') {
          const totalAwal = sums[c - 3] ?? 0
          const totalActual = sums[c - 1] ?? 0
          row[c] = totalAwal === 0 || (!hasVal[c - 3] && !hasVal[c - 1]) ? '' : `${(totalActual / totalAwal) * 100}%`
        } else if (lbl === '% Update') {
          const totalUpdate = sums[c - 3] ?? 0
          const totalActual = sums[c - 2] ?? 0
          row[c] = totalUpdate === 0 || (!hasVal[c - 3] && !hasVal[c - 2]) ? '' : `${(totalActual / totalUpdate) * 100}%`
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
  }, [filteredAoa, hideAwalMeta, hideLhpMeta, hideUpdateMeta])

  // Reset column widths when hide-meta toggles or cutoff change
  useEffect(() => {
    setColumnWidths([])
  }, [hideAwalMeta, hideLhpMeta, hideUpdateMeta, cutoffDay])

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

  const availableChartLines = useMemo(() => {
    if (!displayAoa || displayAoa.length <= 3) return []

    const lines = new Set<string>()
    for (const row of displayAoa.slice(3)) {
      const line = String(row[0] ?? "").trim()
      if (!line) continue
      if (line === "TOTAL" || line.startsWith("TOTAL LINE")) continue
      lines.add(line)
    }

    return Array.from(lines).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" })
    )
  }, [displayAoa])

  useEffect(() => {
    if (availableChartLines.length === 0) {
      if (selectedChartLine !== "") setSelectedChartLine("")
      return
    }

    if (!selectedChartLine || !availableChartLines.includes(selectedChartLine)) {
      setSelectedChartLine(availableChartLines[0])
    }
  }, [availableChartLines, selectedChartLine])

  // Auto-fit on mount
  useEffect(() => {
    if (!pvaTableModel || !pvaPreview || columnWidths.length > 0) return
    let cancelled = false
    setIsAutoFitting(true)
    computeAutoFitColumnWidths(pvaPreview, pvaTableModel, density, () => {}, headerMode, dateDisplayMode).then((widths) => {
      if (!cancelled) {
        setColumnWidths(widths)
        setIsAutoFitting(false)
      }
    })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateDisplayMode, pvaTableModel, pvaPreview])

  // Stats
  const rpAwalItemCount = rpAwalData ? rpAwalData.aoa.length - 3 : 0
  const rpUpdateItemCount = rpUpdateData ? rpUpdateData.aoa.length - 3 : 0
  const lhpItemCount = lhpData ? lhpData.aoa.length - 3 : 0
  const matchedCount = mappings.filter((m) => (m.rpItemNo || m.rpAwalItemNo) && m.lhpItemNo).length

  async function handleAutoFit() {
    if (!pvaTableModel || !pvaPreview) return
    setIsAutoFitting(true)
    const widths = await computeAutoFitColumnWidths(pvaPreview, pvaTableModel, density, () => {}, headerMode, dateDisplayMode)
    setColumnWidths(widths)
    setIsAutoFitting(false)
  }

  function updatePvaStyleDraftRow(key: PvaRowStyleKey, field: "bg" | "text", value: string) {
    setPvaStyleDraft((prev) => ({
      ...prev,
      row: {
        ...prev.row,
        [key]: {
          ...prev.row[key],
          [field]: value,
        },
      },
    }))
  }

  function updatePvaStyleDraftCell(key: PvaCellStyleKey, field: "bg" | "text", value: string) {
    setPvaStyleDraft((prev) => ({
      ...prev,
      cell: {
        ...prev.cell,
        [key]: {
          ...prev.cell[key],
          [field]: value,
        },
      },
    }))
  }

  function resetPvaStyleDraft() {
    setPvaStyleDraft(configToDraft(DEFAULT_PVA_STYLE_CONFIG))
  }

  function normalizePvaStyleDraft(draft: PvaStyleConfig): PvaStyleConfig | null {
    const next = configToDraft(draft)

    for (const item of ROW_STYLE_ITEMS) {
      const bg = normalizeColorInputToHex(next.row[item.key].bg)
      const text = normalizeColorInputToHex(next.row[item.key].text)
      if (!bg || !text) return null
      next.row[item.key] = { bg, text }
    }

    for (const item of CELL_STYLE_ITEMS) {
      const bg = normalizeColorInputToHex(next.cell[item.key].bg)
      const text = normalizeColorInputToHex(next.cell[item.key].text)
      if (!bg || !text) return null
      next.cell[item.key] = { bg, text }
    }

    return next
  }

  async function handleSavePvaStyle() {
    const config = normalizePvaStyleDraft(pvaStyleDraft)
    if (!config) {
      toast.error("Format warna tidak valid. Gunakan HEX (#RRGGBB) atau RGB (rgb(r,g,b)).")
      return
    }

    setIsSavingPvaStyle(true)
    const { error } = await savePvaStyleConfig(projectId, config)
    setIsSavingPvaStyle(false)

    if (error) {
      toast.error(error)
      return
    }

    setPvaStyleDraft(configToDraft(config))
    toast.success("Style PvA berhasil disimpan.")
    setIsPvaStyleOpen(false)
  }

  async function handleExportCsv() {
    if (!pvaTableModel) return
    setIsExportingCsv(true)
    try {
      const csv = buildSanitizedCsv(pvaTableModel.aoa, dateDisplayMode)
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
      const exportAoa = buildDateFormattedAoA(displayAoa, dateDisplayMode)
      const ws = XLSX.utils.aoa_to_sheet(exportAoa)

      const rows = exportAoa.length
      const cols = exportAoa[0]?.length ?? 0
      const metaCount = getPvaMetaCount(hideAwalMeta, hideUpdateMeta, hideLhpMeta)

      // ── Style constants ──
      const border = {
        top:    { style: "thin" as const, color: { rgb: "B0B0B0" } },
        bottom: { style: "thin" as const, color: { rgb: "B0B0B0" } },
        left:   { style: "thin" as const, color: { rgb: "B0B0B0" } },
        right:  { style: "thin" as const, color: { rgb: "B0B0B0" } },
      }
      const headerFont   = { bold: true, sz: 10, color: { rgb: "1E3A5F" } }
      const centerAlign   = { horizontal: "center" as const, vertical: "center" as const, wrapText: true }
      const fillHeaderL   = { fgColor: { rgb: hexToExcelRgb(scopedPvaStyle.row.headerLight.bg) } }
      const fillHeaderM   = { fgColor: { rgb: hexToExcelRgb(scopedPvaStyle.row.headerMedium.bg) } }
      const fillSubtotal  = { fgColor: { rgb: hexToExcelRgb(scopedPvaStyle.row.subtotal.bg) } }
      const fillTotal     = { fgColor: { rgb: hexToExcelRgb(scopedPvaStyle.row.total.bg) } }
      const fillPeriod    = { fgColor: { rgb: hexToExcelRgb(scopedPvaStyle.cell.period.bg) } }
      const fillYtd       = { fgColor: { rgb: hexToExcelRgb(scopedPvaStyle.cell.ytd.bg) } }
      const fillGrand     = { fgColor: { rgb: hexToExcelRgb(scopedPvaStyle.cell.grand.bg) } }
      const fillPctBad    = { fgColor: { rgb: hexToExcelRgb(scopedPvaStyle.cell.pctBad.bg) } }
      const fillPctGood   = { fgColor: { rgb: hexToExcelRgb(scopedPvaStyle.cell.pctGood.bg) } }
      const fontHeaderLRgb = hexToExcelRgb(scopedPvaStyle.row.headerLight.text)
      const fontHeaderMRgb = hexToExcelRgb(scopedPvaStyle.row.headerMedium.text)
      const fontSubtotalRgb = hexToExcelRgb(scopedPvaStyle.row.subtotal.text)
      const fontTotalRgb = hexToExcelRgb(scopedPvaStyle.row.total.text)
      const fontPeriodRgb = hexToExcelRgb(scopedPvaStyle.cell.period.text)
      const fontYtdRgb = hexToExcelRgb(scopedPvaStyle.cell.ytd.text)
      const fontGrandRgb = hexToExcelRgb(scopedPvaStyle.cell.grand.text)
      const fontPctBadRgb = hexToExcelRgb(scopedPvaStyle.cell.pctBad.text)
      const fontPctGoodRgb = hexToExcelRgb(scopedPvaStyle.cell.pctGood.text)

      // ── Apply cell styling ──
      for (let r = 0; r < rows; r++) {
        const rowTint = getPvaRowTint(displayAoa, r)

        for (let c = 0; c < cols; c++) {
          const ref = XLSX.utils.encode_cell({ r, c })
          if (!ws[ref]) ws[ref] = { t: "s", v: "" }

          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const s: Record<string, any> = { border }

          // ── Row-level styling ──
          if (rowTint === "header-light") {
            s.fill = fillHeaderL
            s.font = { ...headerFont, color: { rgb: fontHeaderLRgb } }
            s.alignment = centerAlign
          } else if (rowTint === "header-medium") {
            s.fill = fillHeaderM
            s.font = { ...headerFont, color: { rgb: fontHeaderMRgb } }
            s.alignment = centerAlign
          } else if (rowTint === "total") {
            s.fill = fillTotal
            s.font = { bold: true, sz: 10, color: { rgb: fontTotalRgb } }
          } else if (rowTint === "subtotal") {
            s.fill = fillSubtotal
            s.font = { bold: true, sz: 10, color: { rgb: fontSubtotalRgb } }
          }

          const cellTint = getPvaCellTint(displayAoa, r, c, metaCount)
          if (cellTint !== "none") {
            if (cellTint === "period") {
              s.fill = fillPeriod
              s.font = { ...(s.font ?? {}), color: { rgb: fontPeriodRgb } }
            } else if (cellTint === "ytd") {
              s.fill = fillYtd
              s.font = { ...(s.font ?? {}), color: { rgb: fontYtdRgb } }
            } else if (cellTint === "grand") {
              s.fill = fillGrand
              s.font = { ...(s.font ?? {}), color: { rgb: fontGrandRgb } }
            }
            else if (cellTint === "pct-bad") {
              s.fill = fillPctBad
              s.font = { ...(s.font ?? {}), color: { rgb: fontPctBadRgb } }
            } else if (cellTint === "pct-good") {
              s.fill = fillPctGood
              s.font = { ...(s.font ?? {}), color: { rgb: fontPctGoodRgb } }
            }

            if (r <= 2) {
              s.font = rowTint === "header-medium"
                ? { ...headerFont, color: { rgb: fontHeaderMRgb } }
                : { ...headerFont, color: { rgb: fontHeaderLRgb } }
              s.alignment = centerAlign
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
          const len = String(exportAoa[r]?.[c] ?? "").length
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

  const isLoading = rpUpdateLoading || rpAwalLoading || lhpLoading || mappingsLoading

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

  if (!rpAwalData && !rpUpdateData && !lhpData) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16 sm:py-20">
          <div className="flex flex-col items-center gap-4 text-center">
            <ArrowLeftRight className="h-12 w-12 text-muted-foreground/50" />
            <div className="space-y-1.5">
              <p className="text-base font-medium text-muted-foreground">Data belum lengkap</p>
                <p className="max-w-sm text-sm text-muted-foreground/70">Simpan data <strong>RP Awal</strong>, <strong>RP Update</strong>, dan <strong>LHP Input FG</strong> di tab &ldquo;Input&rdquo; → &ldquo;Rekap Data&rdquo; terlebih dahulu untuk melihat perbandingan Plan vs Actual.</p>
                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  {rpAwalData ? (
                    <Badge variant="outline" className="gap-1 border-emerald-500/40 bg-emerald-50 text-xs text-emerald-700"><Check className="h-3 w-3" />RP Awal</Badge>
                  ) : (
                    <Badge variant="outline" className="gap-1 text-xs text-muted-foreground"><AlertCircle className="h-3 w-3" />RP Awal belum ada</Badge>
                  )}
                  {rpUpdateData ? (
                    <Badge variant="outline" className="gap-1 border-emerald-500/40 bg-emerald-50 text-xs text-emerald-700"><Check className="h-3 w-3" />RP Update</Badge>
                  ) : (
                    <Badge variant="outline" className="gap-1 text-xs text-muted-foreground"><AlertCircle className="h-3 w-3" />RP Update belum ada</Badge>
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
          <Badge variant="secondary" className="text-[10px] sm:text-xs">{rpAwalItemCount} item RP Awal</Badge>
          <Badge variant="secondary" className="text-[10px] sm:text-xs">{rpUpdateItemCount} item RP Update</Badge>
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

          <Select value={dateDisplayMode} onValueChange={(value) => setDateDisplayMode(value as DateDisplayMode)}>
            <SelectTrigger className="h-7 w-auto gap-1 px-2 text-[10px] sm:h-8 sm:px-3 sm:text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DATE_DISPLAY_MODE_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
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
                id="hide-awal-meta"
                checked={hideAwalMeta}
                onCheckedChange={setHideAwalMeta}
                className="scale-75 sm:scale-90"
              />
              <Label htmlFor="hide-awal-meta" className="cursor-pointer text-[10px] leading-none sm:text-xs">
                <span className="sm:hidden">Awal</span>
                <span className="hidden sm:inline">Hide Awal</span>
              </Label>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2">
              <Switch
                id="hide-update-meta"
                checked={hideUpdateMeta}
                onCheckedChange={setHideUpdateMeta}
                className="scale-75 sm:scale-90"
              />
              <Label htmlFor="hide-update-meta" className="cursor-pointer text-[10px] leading-none sm:text-xs">
                <span className="sm:hidden">Upd</span>
                <span className="hidden sm:inline">Hide Update</span>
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

          <Popover open={isPvaStyleOpen} onOpenChange={setIsPvaStyleOpen}>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="h-7 gap-1 px-2 text-[10px] sm:h-8 sm:px-3 sm:text-xs">
                <Palette className="h-3 w-3" />
                <span className="hidden sm:inline">Style PvA</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[min(96vw,760px)] max-h-[82vh] space-y-3 overflow-y-auto p-3">
              <div className="space-y-1">
                <p className="text-sm font-semibold">Pengaturan Warna PvA</p>
                <p className="text-xs text-muted-foreground">Mendukung HEX (#RRGGBB) atau RGB (rgb(r,g,b)).</p>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold tracking-wide text-muted-foreground">Header & Total</p>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {ROW_STYLE_ITEMS.map((item) => (
                    <div key={item.key} className="space-y-2 rounded-md border p-2.5">
                      <p className="text-xs font-medium">{item.label}</p>
                      <div className="space-y-1">
                        <Label className="text-[11px] text-muted-foreground">Background</Label>
                        <div className="flex items-center gap-2">
                          <Input
                            type="color"
                            value={toColorInputHex(pvaStyleDraft.row[item.key].bg, scopedPvaStyle.row[item.key].bg)}
                            onChange={(e) => updatePvaStyleDraftRow(item.key, "bg", e.target.value)}
                            className="h-8 w-10 shrink-0 p-1"
                          />
                          <Input
                            value={pvaStyleDraft.row[item.key].bg}
                            onChange={(e) => updatePvaStyleDraftRow(item.key, "bg", e.target.value)}
                            placeholder={DEFAULT_PVA_STYLE_CONFIG.row[item.key].bg}
                            className="h-8 text-xs"
                          />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px] text-muted-foreground">Font</Label>
                        <div className="flex items-center gap-2">
                          <Input
                            type="color"
                            value={toColorInputHex(pvaStyleDraft.row[item.key].text, scopedPvaStyle.row[item.key].text)}
                            onChange={(e) => updatePvaStyleDraftRow(item.key, "text", e.target.value)}
                            className="h-8 w-10 shrink-0 p-1"
                          />
                          <Input
                            value={pvaStyleDraft.row[item.key].text}
                            onChange={(e) => updatePvaStyleDraftRow(item.key, "text", e.target.value)}
                            placeholder={DEFAULT_PVA_STYLE_CONFIG.row[item.key].text}
                            className="h-8 text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold tracking-wide text-muted-foreground">Period, YTD, GRAND, Persentase</p>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {CELL_STYLE_ITEMS.map((item) => (
                    <div key={item.key} className="space-y-2 rounded-md border p-2.5">
                      <p className="text-xs font-medium">{item.label}</p>
                      <div className="space-y-1">
                        <Label className="text-[11px] text-muted-foreground">Background</Label>
                        <div className="flex items-center gap-2">
                          <Input
                            type="color"
                            value={toColorInputHex(pvaStyleDraft.cell[item.key].bg, scopedPvaStyle.cell[item.key].bg)}
                            onChange={(e) => updatePvaStyleDraftCell(item.key, "bg", e.target.value)}
                            className="h-8 w-10 shrink-0 p-1"
                          />
                          <Input
                            value={pvaStyleDraft.cell[item.key].bg}
                            onChange={(e) => updatePvaStyleDraftCell(item.key, "bg", e.target.value)}
                            placeholder={DEFAULT_PVA_STYLE_CONFIG.cell[item.key].bg}
                            className="h-8 text-xs"
                          />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px] text-muted-foreground">Font</Label>
                        <div className="flex items-center gap-2">
                          <Input
                            type="color"
                            value={toColorInputHex(pvaStyleDraft.cell[item.key].text, scopedPvaStyle.cell[item.key].text)}
                            onChange={(e) => updatePvaStyleDraftCell(item.key, "text", e.target.value)}
                            className="h-8 w-10 shrink-0 p-1"
                          />
                          <Input
                            value={pvaStyleDraft.cell[item.key].text}
                            onChange={(e) => updatePvaStyleDraftCell(item.key, "text", e.target.value)}
                            placeholder={DEFAULT_PVA_STYLE_CONFIG.cell[item.key].text}
                            className="h-8 text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="outline" size="sm" onClick={resetPvaStyleDraft} className="h-8 text-xs">
                  Default
                </Button>
                <Button size="sm" onClick={handleSavePvaStyle} disabled={isSavingPvaStyle} className="h-8 text-xs">
                  {isSavingPvaStyle ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : null}
                  Simpan
                </Button>
              </div>
            </PopoverContent>
          </Popover>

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
        <div style={pvaStyleCssVars}>
          <VirtualizedGrid
            preview={pvaPreview}
            density={density}
            jumpRowInput={jumpRowInput}
            jumpColInput={jumpColInput}
            headerMode={headerMode}
            dateDisplayMode={dateDisplayMode}
            columnWidths={columnWidths}
            tableModel={pvaTableModel}
            getRowClassName={(rowIndex) => getPvaRowTintClass(getPvaRowTint(displayAoa, rowIndex))}
            getCellClassName={(rowIndex, colIndex) => {
              const metaCount = getPvaMetaCount(hideAwalMeta, hideUpdateMeta, hideLhpMeta)
              return getPvaCellTintClass(getPvaCellTint(displayAoa, rowIndex, colIndex, metaCount))
            }}
          />
        </div>

        <div className="mt-3 sm:mt-4">
          {displayAoa && mergedAoa && selectedChartLine ? (
            <>
              <PlanVsActualCharts
                displayAoa={displayAoa}
                mergedAoa={mergedAoa}
                hideAwalMeta={hideAwalMeta}
                hideUpdateMeta={hideUpdateMeta}
                hideLhpMeta={hideLhpMeta}
                availableLines={availableChartLines}
                selectedLine={selectedChartLine}
                onSelectedLineChange={setSelectedChartLine}
              />
              <PlanVsActualPareto
                mergedAoa={mergedAoa}
                selectedLine={selectedChartLine}
                hideAwalMeta={hideAwalMeta}
                hideUpdateMeta={hideUpdateMeta}
                hideLhpMeta={hideLhpMeta}
              />
            </>
          ) : null}
        </div>
      </CardContent>
    </Card>
  )
}
