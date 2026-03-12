"use client"

import { type CSSProperties, useEffect, useMemo, useState } from "react"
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
  subscribeLhpInputFgByMonth,
  type LhpInputFgSavedDocument,
} from "@/features/production-flow/data/lhp-input-fg-firestore"
import { buildPlanVsActualAoaDualPlan } from "@/features/production-flow/data/plan-vs-actual-builder"
import {
  subscribeItemMappingsByLine,
  type ItemMappingByLine,
} from "@/features/production-flow/data/item-mapping-by-line-firestore"
import {
  DEFAULT_PVA_PERCENT_STYLE_CONFIG,
  savePvaPercentStyleConfig,
  subscribePvaPercentStyleConfig,
  type PvaPercentStyleConfig,
} from "@/features/production-flow/data/pva-percent-style-firestore"
import { subscribeRpWaferByMonth, type RpWaferSavedDocument } from "@/features/production-flow/data/rp-wafer-firestore"
import { subscribeRpWaferAwalByMonth, type RpWaferAwalSavedDocument } from "@/features/production-flow/data/rp-wafer-awal-firestore"
import { type SanitizedSheetPreview } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { PlanVsActualCharts } from "@/features/production-flow/ui/components/plan-vs-actual-charts"
import { PlanVsActualPareto } from "@/features/production-flow/ui/components/plan-vs-actual-pareto"
import { VirtualizedGrid } from "@/features/production-flow/ui/components/virtualized-grid"
import {
  buildSanitizedCsv,
  computeAutoFitColumnWidths,
  downloadTextFile,
  type CellValue,
  type Density,
  type HeaderMode,
  type PreviewTableModel,
} from "@/features/production-flow/ui/lib/dashboard-utils"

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

interface PvaPercentStyleDraft {
  goodBg: string
  goodText: string
  badBg: string
  badText: string
}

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

function configToDraft(config: PvaPercentStyleConfig): PvaPercentStyleDraft {
  return {
    goodBg: config.good.bg,
    goodText: config.good.text,
    badBg: config.bad.bg,
    badText: config.bad.text,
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
      return "bg-primary/5"
    case "header-medium":
      return "bg-primary/10 font-medium"
    case "total":
      return "bg-blue-200 dark:bg-blue-900/60 font-semibold"
    case "subtotal":
      return "bg-blue-100 dark:bg-blue-900/40 font-medium"
    default:
      return ""
  }
}

function getPvaCellTintClass(tint: PvaCellTint): string {
  switch (tint) {
    case "period":
      return "bg-blue-50/70 dark:bg-blue-950/20"
    case "ytd":
      return "bg-green-50/70 dark:bg-green-950/20"
    case "grand":
      return "bg-amber-50/70 dark:bg-amber-950/20"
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
  const [isPercentStyleOpen, setIsPercentStyleOpen] = useState(false)
  const [isSavingPercentStyle, setIsSavingPercentStyle] = useState(false)
  const [percentStyleConfig, setPercentStyleConfig] = useState<PvaPercentStyleConfig>(DEFAULT_PVA_PERCENT_STYLE_CONFIG)
  const [percentStyleSnapshotKey, setPercentStyleSnapshotKey] = useState("")
  const [percentStyleDraft, setPercentStyleDraft] = useState<PvaPercentStyleDraft>(
    configToDraft(DEFAULT_PVA_PERCENT_STYLE_CONFIG),
  )

  const activeMonthSnapshotKey = reportMonthKey ? `${projectId}:${reportMonthKey}` : ""
  const activeMappingsSnapshotKey = projectId
  const activePercentStyleSnapshotKey = projectId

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
    const unsub = subscribePvaPercentStyleConfig(projectId, (config) => {
      setPercentStyleConfig(config)
      setPercentStyleSnapshotKey(projectId)
    })
    return unsub
  }, [projectId])

  const scopedRpUpdateData = rpUpdateSnapshotKey === activeMonthSnapshotKey ? rpUpdateData : null
  const scopedRpAwalData = rpAwalSnapshotKey === activeMonthSnapshotKey ? rpAwalData : null
  const scopedLhpData = lhpSnapshotKey === activeMonthSnapshotKey ? lhpData : null
  const scopedMappings = useMemo(
    () => (mappingsSnapshotKey === activeMappingsSnapshotKey ? mappings : []),
    [activeMappingsSnapshotKey, mappings, mappingsSnapshotKey],
  )
  const scopedPercentStyle = useMemo(
    () => (percentStyleSnapshotKey === activePercentStyleSnapshotKey ? percentStyleConfig : DEFAULT_PVA_PERCENT_STYLE_CONFIG),
    [activePercentStyleSnapshotKey, percentStyleConfig, percentStyleSnapshotKey],
  )

  useEffect(() => {
    setPercentStyleDraft(configToDraft(scopedPercentStyle))
  }, [scopedPercentStyle])

  const pvaPercentCssVars = useMemo<CSSProperties>(
    () => ({
      "--pva-pct-good-bg": hexToRgba(scopedPercentStyle.good.bg, 0.7),
      "--pva-pct-good-text": scopedPercentStyle.good.text,
      "--pva-pct-bad-bg": hexToRgba(scopedPercentStyle.bad.bg, 0.7),
      "--pva-pct-bad-text": scopedPercentStyle.bad.text,
    }) as CSSProperties,
    [scopedPercentStyle.bad.bg, scopedPercentStyle.bad.text, scopedPercentStyle.good.bg, scopedPercentStyle.good.text],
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
  const rpAwalItemCount = rpAwalData ? rpAwalData.aoa.length - 3 : 0
  const rpUpdateItemCount = rpUpdateData ? rpUpdateData.aoa.length - 3 : 0
  const lhpItemCount = lhpData ? lhpData.aoa.length - 3 : 0
  const matchedCount = mappings.filter((m) => (m.rpItemNo || m.rpAwalItemNo) && m.lhpItemNo).length

  async function handleAutoFit() {
    if (!pvaTableModel || !pvaPreview) return
    setIsAutoFitting(true)
    const widths = await computeAutoFitColumnWidths(pvaPreview, pvaTableModel, density, () => {}, headerMode)
    setColumnWidths(widths)
    setIsAutoFitting(false)
  }

  function updatePercentStyleDraft(field: keyof PvaPercentStyleDraft, value: string) {
    setPercentStyleDraft((prev) => ({ ...prev, [field]: value }))
  }

  function resetPercentStyleDraft() {
    setPercentStyleDraft(configToDraft(DEFAULT_PVA_PERCENT_STYLE_CONFIG))
  }

  async function handleSavePercentStyle() {
    const goodBg = normalizeColorInputToHex(percentStyleDraft.goodBg)
    const goodText = normalizeColorInputToHex(percentStyleDraft.goodText)
    const badBg = normalizeColorInputToHex(percentStyleDraft.badBg)
    const badText = normalizeColorInputToHex(percentStyleDraft.badText)

    if (!goodBg || !goodText || !badBg || !badText) {
      toast.error("Format warna tidak valid. Gunakan HEX (#RRGGBB) atau RGB (rgb(r,g,b)).")
      return
    }

    const config: PvaPercentStyleConfig = {
      good: { bg: goodBg, text: goodText },
      bad: { bg: badBg, text: badText },
    }

    setIsSavingPercentStyle(true)
    const { error } = await savePvaPercentStyleConfig(projectId, config)
    setIsSavingPercentStyle(false)

    if (error) {
      toast.error(error)
      return
    }

    setPercentStyleDraft(configToDraft(config))
    toast.success("Warna persentase PvA berhasil disimpan.")
    setIsPercentStyleOpen(false)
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
      const fillHeaderL   = { fgColor: { rgb: "EBF5FF" } }   // header row 0-1 (primary/5 approximation)
      const fillHeaderM   = { fgColor: { rgb: "DBEAFE" } }   // header row 2
      const fillSubtotal  = { fgColor: { rgb: "DBEAFE" } }   // blue-100 subtotal
      const fillTotal     = { fgColor: { rgb: "BFDBFE" } }   // blue-200 grand total
      const fillPeriod    = { fgColor: { rgb: "EFF6FF" } }   // P1+ header
      const fillYtd       = { fgColor: { rgb: "F0FDF4" } }   // YTD header
      const fillGrand     = { fgColor: { rgb: "FFFBEB" } }   // GRAND header
      const fillPctBad    = { fgColor: { rgb: hexToExcelRgb(scopedPercentStyle.bad.bg) } }   // % < 100
      const fillPctGood   = { fgColor: { rgb: hexToExcelRgb(scopedPercentStyle.good.bg) } }  // % >= 100
      const fontPctBadRgb = hexToExcelRgb(scopedPercentStyle.bad.text)
      const fontPctGoodRgb = hexToExcelRgb(scopedPercentStyle.good.text)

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
            s.font = headerFont
            s.alignment = centerAlign
          } else if (rowTint === "header-medium") {
            s.fill = fillHeaderM
            s.font = headerFont
            s.alignment = centerAlign
          } else if (rowTint === "total") {
            s.fill = fillTotal
            s.font = { bold: true, sz: 10 }
          } else if (rowTint === "subtotal") {
            s.fill = fillSubtotal
            s.font = { bold: true, sz: 10 }
          }

          const cellTint = getPvaCellTint(displayAoa, r, c, metaCount)
          if (cellTint !== "none") {
            if (cellTint === "period") s.fill = fillPeriod
            else if (cellTint === "ytd") s.fill = fillYtd
            else if (cellTint === "grand") s.fill = fillGrand
            else if (cellTint === "pct-bad") {
              s.fill = fillPctBad
              s.font = { ...(s.font ?? {}), color: { rgb: fontPctBadRgb } }
            } else if (cellTint === "pct-good") {
              s.fill = fillPctGood
              s.font = { ...(s.font ?? {}), color: { rgb: fontPctGoodRgb } }
            }

            if (r <= 2) {
              s.font = headerFont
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

          <Popover open={isPercentStyleOpen} onOpenChange={setIsPercentStyleOpen}>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="h-7 gap-1 px-2 text-[10px] sm:h-8 sm:px-3 sm:text-xs">
                <Palette className="h-3 w-3" />
                <span className="hidden sm:inline">Warna %</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[min(96vw,440px)] space-y-3 p-3">
              <div className="space-y-1">
                <p className="text-sm font-semibold">Warna Persentase PvA</p>
                <p className="text-xs text-muted-foreground">Mendukung HEX (#RRGGBB) atau RGB (rgb(r,g,b)).</p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-2 rounded-md border p-2.5">
                  <p className="text-xs font-medium text-emerald-700">GOOD (&gt;= 100)</p>
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">Background</Label>
                    <div className="flex items-center gap-2">
                      <Input
                        type="color"
                        value={toColorInputHex(percentStyleDraft.goodBg, scopedPercentStyle.good.bg)}
                        onChange={(e) => updatePercentStyleDraft("goodBg", e.target.value)}
                        className="h-8 w-10 shrink-0 p-1"
                      />
                      <Input
                        value={percentStyleDraft.goodBg}
                        onChange={(e) => updatePercentStyleDraft("goodBg", e.target.value)}
                        placeholder="#DCFCE7"
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">Font</Label>
                    <div className="flex items-center gap-2">
                      <Input
                        type="color"
                        value={toColorInputHex(percentStyleDraft.goodText, scopedPercentStyle.good.text)}
                        onChange={(e) => updatePercentStyleDraft("goodText", e.target.value)}
                        className="h-8 w-10 shrink-0 p-1"
                      />
                      <Input
                        value={percentStyleDraft.goodText}
                        onChange={(e) => updatePercentStyleDraft("goodText", e.target.value)}
                        placeholder="#15803D"
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-2 rounded-md border p-2.5">
                  <p className="text-xs font-medium text-red-700">BAD (&lt; 100)</p>
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">Background</Label>
                    <div className="flex items-center gap-2">
                      <Input
                        type="color"
                        value={toColorInputHex(percentStyleDraft.badBg, scopedPercentStyle.bad.bg)}
                        onChange={(e) => updatePercentStyleDraft("badBg", e.target.value)}
                        className="h-8 w-10 shrink-0 p-1"
                      />
                      <Input
                        value={percentStyleDraft.badBg}
                        onChange={(e) => updatePercentStyleDraft("badBg", e.target.value)}
                        placeholder="#FEE2E2"
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">Font</Label>
                    <div className="flex items-center gap-2">
                      <Input
                        type="color"
                        value={toColorInputHex(percentStyleDraft.badText, scopedPercentStyle.bad.text)}
                        onChange={(e) => updatePercentStyleDraft("badText", e.target.value)}
                        className="h-8 w-10 shrink-0 p-1"
                      />
                      <Input
                        value={percentStyleDraft.badText}
                        onChange={(e) => updatePercentStyleDraft("badText", e.target.value)}
                        placeholder="#B91C1C"
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="outline" size="sm" onClick={resetPercentStyleDraft} className="h-8 text-xs">
                  Default
                </Button>
                <Button size="sm" onClick={handleSavePercentStyle} disabled={isSavingPercentStyle} className="h-8 text-xs">
                  {isSavingPercentStyle ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : null}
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
        <div style={pvaPercentCssVars}>
          <VirtualizedGrid
            preview={pvaPreview}
            density={density}
            jumpRowInput={jumpRowInput}
            jumpColInput={jumpColInput}
            headerMode={headerMode}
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
