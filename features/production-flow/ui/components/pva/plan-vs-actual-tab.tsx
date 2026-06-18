"use client"

import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react"
import type { Alignment, Borders, Fill, Font } from "exceljs"
import {
  AlertCircle,
  ArrowLeftRight,
  Check,
  FileSpreadsheet,
  Link2,
  Loader2,
  Palette,
  Settings2,
  SlidersHorizontal,
} from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG,
  savePlanVsActualTableConfig,
  subscribePlanVsActualTableConfig,
  type PlanVsActualDecimalPlacesByView,
  type PlanVsActualTableConfig,
  type PlanVsActualTableConfigView,
} from "@/features/production-flow/data/config/plan-vs-actual-table-config-firestore"
import {
  subscribeLhpInputFgByMonth,
  type LhpInputFgSavedDocument,
} from "@/features/production-flow/data/lhp/lhp-input-fg-firestore"
import {
  subscribeLhpCodingGrByMonth,
  type LhpCodingGrSavedDocument,
} from "@/features/production-flow/data/lhp/lhp-coding-gr-firestore"
import { buildPlanVsActualAoaDualPlan } from "@/features/production-flow/data/pva/plan-vs-actual-builder"
import { buildPlanVsActualClusterAoa } from "@/features/production-flow/data/pva/plan-vs-actual-cluster-builder"
import { buildPlanVsActualGramasiAoa } from "@/features/production-flow/data/pva/plan-vs-actual-gramasi-builder"
import {
  subscribeItemMappingGroups,
  type ItemMappingByLine,
} from "@/features/production-flow/data/item-mapping/item-mapping-by-line-firestore"
import {
  subscribeItemMappingClusters,
  type ItemMappingCluster,
} from "@/features/production-flow/data/item-mapping/item-mapping-cluster-firestore"
import {
  DEFAULT_PVA_STYLE_CONFIG,
  savePvaStyleConfig,
  subscribePvaStyleConfig,
  type PvaCellStyleConfig,
  type PvaRowStyleConfig,
  type PvaStyleConfig,
} from "@/features/production-flow/data/config/pva-percent-style-firestore"
import {
  DEFAULT_PVA_GRAMASI_CONFIG,
  savePvaGramasiConfig,
  subscribePvaGramasiConfig,
  type PvaGramasiConfig,
} from "@/features/production-flow/data/config/pva-gramasi-config-firestore"
import { subscribeRpWaferByMonth, type RpWaferSavedDocument } from "@/features/production-flow/data/rp-wafer/rp-wafer-firestore"
import { subscribeRpWaferAwalByMonth, type RpWaferAwalSavedDocument } from "@/features/production-flow/data/rp-wafer/rp-wafer-awal-firestore"
import type { PvaVariantMappingConfig } from "@/features/production-flow/input/config"
import { type SanitizedSheetPreview } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { VirtualizedGrid } from "@/features/production-flow/ui/components/shared/virtualized-grid"
import {
  buildDateFormattedAoA,
  buildSanitizedCsv,
  computeAutoFitColumnWidths,
  downloadTextFile,
  type CellValue,
  type Density,
  type HeaderMode,
  type PreviewTableModel,
} from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import {
  DATE_DISPLAY_MODE_OPTIONS,
  type DateDisplayMode,
} from "@/features/production-flow/ui/lib/shared/date-display"
import { buildPlanVsActualDisplayModel } from "@/features/production-flow/ui/lib/pva/plan-vs-actual-display"
import { PlanVsActualVisualization } from "@/features/production-flow/ui/components/pva/plan-vs-actual-visualization"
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

function buildNumericExcelExportAoa(
  displayAoa: CellValue[][],
  dateDisplayMode: DateDisplayMode,
  metaCount: number,
): CellValue[][] {
  const formattedAoa = buildDateFormattedAoA(displayAoa, dateDisplayMode)

  return formattedAoa.map((row, rowIndex) =>
    row.map((cell, colIndex) => {
      if (rowIndex < 3 || colIndex < metaCount) {
        return cell
      }

      const headerLabel = String(formattedAoa[2]?.[colIndex] ?? "").trim()
      if (headerLabel === "% Awal" || headerLabel === "% Update") {
        const parsedPercent = parsePercentValue(cell)
        return parsedPercent === null ? cell : parsedPercent / 100
      }

      if (typeof cell === "string") {
        const trimmed = cell.trim()
        if (!trimmed || trimmed === "—") {
          return cell
        }

        const parsedNumber = Number(trimmed.replaceAll(",", ""))
        return Number.isFinite(parsedNumber) ? parsedNumber : cell
      }

      return cell
    }),
  )
}

function buildPvaPreview(sheetName: string, aoa: CellValue[][] | null): SanitizedSheetPreview | null {
  if (!aoa || aoa.length === 0) return null

  const maxRow = aoa.length
  const maxCol = aoa[0]?.length ?? 0

  return {
    sheetName,
    worksheet: {},
    visibleRows: Array.from({ length: maxRow }, (_, i) => i),
    visibleCols: Array.from({ length: maxCol }, (_, i) => i),
    report: {
      sheetName,
      sourceMaxRow: maxRow,
      sourceMaxCol: maxCol,
      effectiveMaxRow: maxRow,
      hiddenRowsSkipped: 0,
      hiddenColsSkipped: 0,
      rowsWritten: maxRow,
      colsWritten: maxCol,
      emptyRowsDropped: 0,
      errorCellsBlanked: 0,
      cellsWrittenNonEmpty: aoa.reduce((sum, row) => sum + row.filter((c) => c !== null && c !== "").length, 0),
      formulaCellsWithoutCachedValue: 0,
    },
  }
}

function buildPvaTableModel(aoa: CellValue[][] | null): PreviewTableModel | null {
  if (!aoa || aoa.length === 0) return null

  return {
    aoa: aoa as CellValue[][],
    rowPosByActual: new Map(aoa.map((_, i) => [i, i])),
    colPosByActual: new Map((aoa[0] ?? []).map((_, i) => [i, i])),
  }
}

function buildCombinedExportAoa(
  kartonAoa: CellValue[][] | null,
  beratAoa: CellValue[][] | null,
  metaCount: number,
  beratLabelSuffix = "Kg",
): CellValue[][] | null {
  if (!kartonAoa || !beratAoa || kartonAoa.length === 0 || beratAoa.length === 0) return null

  const headers = kartonAoa.slice(0, 3).map((row) => [...row])
  const combinedRows: CellValue[][] = []
  const maxRows = Math.max(kartonAoa.length, beratAoa.length)

  for (let rowIndex = 3; rowIndex < maxRows; rowIndex += 1) {
    const kartonRow = kartonAoa[rowIndex]
    const beratRow = beratAoa[rowIndex]

    if (kartonRow) {
      const labeledKartonRow = [...kartonRow]
      const firstLabel = String(labeledKartonRow[0] ?? "").trim()
      if (firstLabel) {
        labeledKartonRow[0] = `${firstLabel} (Ctn)`
      }

      for (let colIndex = 1; colIndex < Math.min(metaCount, labeledKartonRow.length); colIndex += 1) {
        const headerLabel = String(headers[2]?.[colIndex] ?? "").trim().toUpperCase()
        const value = String(labeledKartonRow[colIndex] ?? "").trim()
        if (!value || value === "—") continue
        if (headerLabel.includes("ITEM") && !headerLabel.includes("NO")) {
          labeledKartonRow[colIndex] = `${value} (Ctn)`
        }
      }

      combinedRows.push(labeledKartonRow)
    }

    if (!beratRow) continue

    const labeledBeratRow = [...beratRow]
    const firstLabel = String(labeledBeratRow[0] ?? "").trim()
    if (firstLabel) {
      labeledBeratRow[0] = `${firstLabel} (${beratLabelSuffix})`
    }

    for (let colIndex = 1; colIndex < Math.min(metaCount, labeledBeratRow.length); colIndex += 1) {
      const headerLabel = String(headers[2]?.[colIndex] ?? "").trim().toUpperCase()
      const value = String(labeledBeratRow[colIndex] ?? "").trim()
      if (!value || value === "—") continue
      if (headerLabel.includes("ITEM") && !headerLabel.includes("NO")) {
          labeledBeratRow[colIndex] = `${value} (${beratLabelSuffix})`
      }
    }

    combinedRows.push(labeledBeratRow)
  }

  return [...headers, ...combinedRows]
}

function buildTonFromBeratAoa(beratAoa: CellValue[][] | null, metaCount: number): CellValue[][] | null {
  if (!beratAoa || beratAoa.length === 0) return null

  return beratAoa.map((row, rowIndex) =>
    row.map((cell, colIndex) => {
      if (rowIndex === 2 && colIndex >= metaCount && typeof cell === "string") {
        return cell.replace("(Kg)", "(Ton)")
      }

      if (rowIndex < 3 || colIndex < metaCount) {
        return cell
      }

      const headerLabel = String(beratAoa[2]?.[colIndex] ?? "").trim().toUpperCase()
      if (headerLabel === "% AWAL" || headerLabel === "% UPDATE") {
        return cell
      }

      if (typeof cell === "number" && Number.isFinite(cell)) {
        return cell / 1000
      }

      if (typeof cell === "string") {
        const trimmed = cell.trim()
        if (!trimmed || trimmed === "—" || trimmed === CHECK_CODING_LABEL) {
          return cell
        }

        const parsed = Number(trimmed.replaceAll(",", ""))
        return Number.isFinite(parsed) ? parsed / 1000 : cell
      }

      return cell
    }),
  )
}

function hexToExcelArgb(hex: string): string {
  return `FF${hexToExcelRgb(hex)}`
}

function downloadBlobFile(fileName: string, blob: Blob): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = fileName
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

type PvaRowTint = "none" | "header-light" | "header-medium" | "total" | "subtotal"
type PvaCellTint = "none" | "period" | "ytd" | "grand" | "pct-bad" | "pct-good"
type PvaViewTab = PlanVsActualTableConfigView

const CHECK_CODING_LABEL = "Check Coding"
const PVA_TAB_LABELS: Record<PvaViewTab, string> = {
  pva: "PvA Utama",
  cluster: "PvA Cluster",
  gramasi: "PvA Gramasi",
  berat: "PvA Berat",
}

type PvaRowStyleKey = keyof PvaRowStyleConfig
type PvaCellStyleKey = keyof PvaCellStyleConfig
type ExportDecimalConfig = {
  decimalPlaces: number
  percentDecimalPlaces: number
}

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

function buildPlanVsActualTableConfigSignature(config: PlanVsActualTableConfig): string {
  return JSON.stringify(config)
}

function formatExportNumber(value: number, decimalPlaces: number): string {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimalPlaces,
    maximumFractionDigits: decimalPlaces,
  }).format(value)
}

function buildFormattedCsvExportAoa({
  displayAoa,
  dateDisplayMode,
  metaCount,
  decimalPlaces,
  percentDecimalPlaces,
  resolveDecimalConfig,
}: {
  displayAoa: CellValue[][]
  dateDisplayMode: DateDisplayMode
  metaCount: number
  decimalPlaces: number
  percentDecimalPlaces: number
  resolveDecimalConfig?: (rowIndex: number, row: CellValue[]) => ExportDecimalConfig
}): CellValue[][] {
  const formattedAoa = buildDateFormattedAoA(displayAoa, dateDisplayMode)

  return formattedAoa.map((row, rowIndex) =>
    row.map((cell, colIndex) => {
      if (rowIndex < 3 || colIndex < metaCount) {
        return cell
      }

      const config = resolveDecimalConfig?.(rowIndex, row) ?? {
        decimalPlaces,
        percentDecimalPlaces,
      }
      const headerLabel = String(formattedAoa[2]?.[colIndex] ?? "").trim()
      const isPercent = headerLabel === "% Awal" || headerLabel === "% Update"

      if (isPercent) {
        const parsedPercent = parsePercentValue(cell)
        return parsedPercent === null ? cell : `${parsedPercent.toFixed(config.percentDecimalPlaces)}%`
      }

      const numericValue = toFiniteNumber(cell)
      return numericValue === null ? cell : formatExportNumber(numericValue, config.decimalPlaces)
    }),
  )
}

function parseAllowedGramasisInput(input: string): string[] {
  const tokens = input
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)

  const normalized = tokens
    .map((item) => {
      const match = item.match(/^(\d+)\s*(?:g|gr)$/i)
      if (!match) return null
      return `${Number.parseInt(match[1], 10)} g`
    })
    .filter((item): item is string => Boolean(item))

  return Array.from(new Set(normalized))
}

function parseVariantMappingKeywordsInput(input: string): string[] {
  const keywords = input
    .split("/")
    .map((item) => item.trim())
    .filter(Boolean)
  return Array.from(new Set(keywords))
}

function getPvaRowTint(displayAoa: CellValue[][] | null, rowIndex: number): PvaRowTint {
  if (rowIndex <= 1) return "header-light"
  if (rowIndex === 2) return "header-medium"
  const firstValue = String(displayAoa?.[rowIndex]?.[0] ?? "")
  if (firstValue.startsWith("TOTAL LINE")) return "subtotal"
  if (firstValue.startsWith("TOTAL")) return "total"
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

function buildVisibleDisplayCols(
  displayAoa: CellValue[][] | null,
  metaCount: number,
  hideDailyAwalColumns: boolean,
  hideDailyUpdateColumns: boolean,
  hideDailyActualColumns: boolean,
  hideDailyPctAwalColumns: boolean,
  hideDailyPctUpdateColumns: boolean,
  hidePeriodColumns: boolean,
  hideYtdColumns: boolean,
  hideGrandColumns: boolean,
): number[] {
  if (!displayAoa || displayAoa.length === 0) return []

  const maxCol = displayAoa[0]?.length ?? 0
  return Array.from({ length: maxCol }, (_, colIndex) => colIndex).filter((colIndex) => {
    const columnKind = getPvaDisplayColumnKind(displayAoa, colIndex, metaCount)
    if (columnKind === "daily" && colIndex >= metaCount) {
      const detailLabel = String(displayAoa[2]?.[colIndex] ?? "")
        .trim()
        .toUpperCase()
        .replace(/\s*\(KG\)\s*$/i, "")
      if (detailLabel === "AWAL" && hideDailyAwalColumns) return false
      if (detailLabel === "UPDATE" && hideDailyUpdateColumns) return false
      if (detailLabel === "ACTUAL" && hideDailyActualColumns) return false
      if (detailLabel === "% AWAL" && hideDailyPctAwalColumns) return false
      if (detailLabel === "% UPDATE" && hideDailyPctUpdateColumns) return false
    }
    if (columnKind === "period" && hidePeriodColumns) return false
    if (columnKind === "ytd" && hideYtdColumns) return false
    if (columnKind === "grand" && hideGrandColumns) return false
    return true
  })
}

function buildFilteredDisplayAoa(displayAoa: CellValue[][] | null, visibleCols: number[]): CellValue[][] | null {
  if (!displayAoa || displayAoa.length === 0) return null
  return displayAoa.map((row) => visibleCols.map((colIndex) => row[colIndex] ?? null))
}

function normalizeCodingLookupKey(value: CellValue): string {
  return String(value ?? "")
    .trim()
    .replace(/\s*\(\+\d+\)\s*$/i, "")
    .replace(/\s+/g, " ")
    .toUpperCase()
}

function normalizeGroupDisplayKey(value: CellValue): string {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase()
}

function normalizePlanVsActualLineCode(value: CellValue): string {
  const normalized = String(value ?? "").trim().toUpperCase()
  const match = normalized.match(/LINE\s*0*(\d{1,2})/) ?? normalized.match(/^0*(\d{1,2})$/)
  if (!match) return normalized || "ZZZ"
  return String(Number(match[1])).padStart(2, "0")
}

function toFiniteNumber(value: CellValue): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null
  }

  if (typeof value !== "string") {
    return null
  }

  const trimmed = value.trim()
  if (!trimmed || trimmed === "—") {
    return null
  }

  const normalized = trimmed.replaceAll(",", "")
  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

function hasLhpMetaValue(row: CellValue[]): boolean {
  const actualItemNo = String(row[5] ?? "").trim()
  return actualItemNo !== "" && actualItemNo !== "—"
}

function buildCodingGrLookup(aoa: (string | number | null)[][] | null | undefined): Map<string, number> {
  const lookup = new Map<string, number>()
  if (!aoa || aoa.length <= 1) return lookup

  for (const row of aoa.slice(1)) {
    const kgCtn = row[4]
    if (typeof kgCtn !== "number" || !Number.isFinite(kgCtn)) continue

    const namaBarangToBe = normalizeCodingLookupKey(row[0] ?? "")

    if (namaBarangToBe) lookup.set(namaBarangToBe, kgCtn)
  }

  return lookup
}

function buildActualGroupItemNosLookup(mappings: ItemMappingByLine[]): Map<string, string[]> {
  const lookup = new Map<string, string[]>()

  for (const mapping of mappings) {
    const lineCode = normalizePlanVsActualLineCode(mapping.lineCode || mapping.lhpLines?.[0] || mapping.rpLines?.[0] || "")
    const itemNos = mapping.lhpItemNos.filter(Boolean)
    if (itemNos.length === 0) continue

    const firstNo = itemNos[0]
    const displayNo = itemNos.length > 1 ? `${firstNo} (+${itemNos.length - 1})` : firstNo
    lookup.set(`${lineCode}|${normalizeGroupDisplayKey(displayNo)}`, itemNos.map((itemNo) => normalizeCodingLookupKey(itemNo)))
  }

  return lookup
}

function buildLhpSourceRowLookup(aoa: CellValue[][] | null): Map<string, CellValue[]> {
  const lookup = new Map<string, CellValue[]>()
  if (!aoa || aoa.length <= 3) return lookup

  for (const row of aoa.slice(3)) {
    const lineCode = normalizePlanVsActualLineCode(row[0])
    const itemNo = normalizeCodingLookupKey(row[1])
    if (!lineCode || !itemNo) continue
    lookup.set(`${lineCode}|${itemNo}`, row)
  }

  return lookup
}

function resolveBeratRowActualItemNos(
  row: CellValue[],
  actualGroupItemNosLookup: Map<string, string[]>,
): string[] {
  const lineCode = normalizePlanVsActualLineCode(row[0])
  const actualDisplayNo = normalizeGroupDisplayKey(row[5])
  const groupedItemNos = actualGroupItemNosLookup.get(`${lineCode}|${actualDisplayNo}`)
  if (groupedItemNos && groupedItemNos.length > 0) return groupedItemNos

  const fallback = normalizeCodingLookupKey(row[5])
  return fallback ? [fallback] : []
}

function buildBeratRowFactor(
  row: CellValue[],
  codingGrLookup: Map<string, number>,
  actualGroupItemNosLookup: Map<string, string[]>,
  lhpSourceRowLookup: Map<string, CellValue[]>,
): { rowFactor: number | null; missingCoding: boolean } {
  const itemNos = resolveBeratRowActualItemNos(row, actualGroupItemNosLookup)
  if (itemNos.length === 0) {
    return { rowFactor: null, missingCoding: true }
  }

  const lineCode = normalizePlanVsActualLineCode(row[0])
  const rowFactorNumeratorDenominator = itemNos.reduce(
    (acc, itemNo) => {
      const kgCtn = codingGrLookup.get(itemNo)
      if (kgCtn == null || !Number.isFinite(kgCtn)) {
        acc.missingCoding = true
        return acc
      }

      const sourceRow = lhpSourceRowLookup.get(`${lineCode}|${itemNo}`)
      if (!sourceRow) return acc

      const grandQty = toFiniteNumber(sourceRow[sourceRow.length - 1])
      if (grandQty !== null) {
        acc.numerator += grandQty * kgCtn
        acc.denominator += grandQty
      }

      return acc
    },
    { numerator: 0, denominator: 0, missingCoding: false },
  )

  if (rowFactorNumeratorDenominator.missingCoding) {
    return { rowFactor: null, missingCoding: true }
  }

  const rowFactor =
    rowFactorNumeratorDenominator.denominator > 0
      ? rowFactorNumeratorDenominator.numerator / rowFactorNumeratorDenominator.denominator
      : null

  return { rowFactor, missingCoding: false }
}

function buildBeratMergedAoa(
  mergedAoa: CellValue[][] | null,
  codingGrLookup: Map<string, number>,
  lhpAoa: CellValue[][] | null,
  mappings: ItemMappingByLine[],
): CellValue[][] | null {
  if (!mergedAoa || mergedAoa.length === 0) return null

  const headers = mergedAoa.slice(0, 3).map((row) => [...row])
  const labelRow = headers[2]
  if (labelRow) {
    for (let colIndex = 7; colIndex < labelRow.length; colIndex += 1) {
      const label = String(labelRow[colIndex] ?? "").trim()
      if (label === "Awal" || label === "Update" || label === "Actual") {
        labelRow[colIndex] = `${label} (Kg)`
      }
    }
  }
  const dataRows = mergedAoa.slice(3).filter(hasLhpMetaValue)
  const actualGroupItemNosLookup = buildActualGroupItemNosLookup(mappings)
  const lhpSourceRowLookup = buildLhpSourceRowLookup(lhpAoa)

  if (dataRows.length === 0) return headers

  const convertedRows = dataRows.map((row) => {
    const nextRow = [...row]
    const { rowFactor, missingCoding } = buildBeratRowFactor(row, codingGrLookup, actualGroupItemNosLookup, lhpSourceRowLookup)

    if (missingCoding || rowFactor === null || !Number.isFinite(rowFactor)) {
      for (let colIndex = 7; colIndex < nextRow.length; colIndex += 1) {
        nextRow[colIndex] = CHECK_CODING_LABEL
      }
      return nextRow
    }

    for (let colIndex = 7; colIndex < nextRow.length; colIndex += 1) {
      const value = nextRow[colIndex]
      const detailLabel = String(mergedAoa[2]?.[colIndex] ?? "").trim().toUpperCase()

      if (detailLabel === "AWAL" || detailLabel === "UPDATE" || detailLabel === "ACTUAL") {
        const numericValue = toFiniteNumber(value)
        if (numericValue !== null) {
          nextRow[colIndex] = numericValue * rowFactor
        }
      }
    }

    return nextRow
  })

  return [...headers, ...convertedRows]
}

async function exportPvaExcelFile({
  displayAoa,
  dateDisplayMode,
  metaCount,
  fileName,
  scopedPvaStyle,
  decimalPlaces,
  percentDecimalPlaces,
  resolveDecimalConfig,
}: {
  displayAoa: CellValue[][]
  dateDisplayMode: DateDisplayMode
  metaCount: number
  fileName: string
  scopedPvaStyle: PvaStyleConfig
  decimalPlaces: number
  percentDecimalPlaces: number
  resolveDecimalConfig?: (rowIndex: number, row: CellValue[]) => ExportDecimalConfig
}): Promise<void> {
  const ExcelJS = await import("exceljs")
  const wb = new ExcelJS.Workbook()
  const exportAoa = buildNumericExcelExportAoa(displayAoa, dateDisplayMode, metaCount)
  const ws = wb.addWorksheet("Plan vs Actual", {
    views: [
      {
        state: "frozen",
        xSplit: 3,
        ySplit: 3,
        topLeftCell: "D4",
        activeCell: "D4",
      },
    ],
  })

  const rows = exportAoa.length
  const cols = exportAoa[0]?.length ?? 0
  const border: Partial<Borders> = {
    top: { style: "thin", color: { argb: "FFB0B0B0" } },
    bottom: { style: "thin", color: { argb: "FFB0B0B0" } },
    left: { style: "thin", color: { argb: "FFB0B0B0" } },
    right: { style: "thin", color: { argb: "FFB0B0B0" } },
  }
  const centerAlign: Partial<Alignment> = { horizontal: "center", vertical: "middle", wrapText: true }
  const headerFont: Partial<Font> = { bold: true, size: 10, color: { argb: "FF1E3A5F" } }
  const fillHeaderL: Fill = { type: "pattern", pattern: "solid", fgColor: { argb: hexToExcelArgb(scopedPvaStyle.row.headerLight.bg) } }
  const fillHeaderM: Fill = { type: "pattern", pattern: "solid", fgColor: { argb: hexToExcelArgb(scopedPvaStyle.row.headerMedium.bg) } }
  const fillSubtotal: Fill = { type: "pattern", pattern: "solid", fgColor: { argb: hexToExcelArgb(scopedPvaStyle.row.subtotal.bg) } }
  const fillTotal: Fill = { type: "pattern", pattern: "solid", fgColor: { argb: hexToExcelArgb(scopedPvaStyle.row.total.bg) } }
  const fillPeriod: Fill = { type: "pattern", pattern: "solid", fgColor: { argb: hexToExcelArgb(scopedPvaStyle.cell.period.bg) } }
  const fillYtd: Fill = { type: "pattern", pattern: "solid", fgColor: { argb: hexToExcelArgb(scopedPvaStyle.cell.ytd.bg) } }
  const fillGrand: Fill = { type: "pattern", pattern: "solid", fgColor: { argb: hexToExcelArgb(scopedPvaStyle.cell.grand.bg) } }
  const fillPctBad: Fill = { type: "pattern", pattern: "solid", fgColor: { argb: hexToExcelArgb(scopedPvaStyle.cell.pctBad.bg) } }
  const fillPctGood: Fill = { type: "pattern", pattern: "solid", fgColor: { argb: hexToExcelArgb(scopedPvaStyle.cell.pctGood.bg) } }
  const fontHeaderLArgb = hexToExcelArgb(scopedPvaStyle.row.headerLight.text)
  const fontHeaderMArgb = hexToExcelArgb(scopedPvaStyle.row.headerMedium.text)
  const fontSubtotalArgb = hexToExcelArgb(scopedPvaStyle.row.subtotal.text)
  const fontTotalArgb = hexToExcelArgb(scopedPvaStyle.row.total.text)
  const fontPeriodArgb = hexToExcelArgb(scopedPvaStyle.cell.period.text)
  const fontYtdArgb = hexToExcelArgb(scopedPvaStyle.cell.ytd.text)
  const fontGrandArgb = hexToExcelArgb(scopedPvaStyle.cell.grand.text)
  const fontPctBadArgb = hexToExcelArgb(scopedPvaStyle.cell.pctBad.text)
  const fontPctGoodArgb = hexToExcelArgb(scopedPvaStyle.cell.pctGood.text)

  for (let r = 0; r < rows; r += 1) {
    ws.getRow(r + 1).height = 15
    const rowTint = getPvaRowTint(displayAoa, r)

    for (let c = 0; c < cols; c += 1) {
      const cell = ws.getCell(r + 1, c + 1)
      const value = exportAoa[r]?.[c]

      cell.value = value === null || value === undefined ? null : (value as string | number | boolean | Date)
      cell.border = border
      cell.alignment = centerAlign

      if (rowTint === "header-light") {
        cell.fill = fillHeaderL
        cell.font = { ...headerFont, color: { argb: fontHeaderLArgb } }
      } else if (rowTint === "header-medium") {
        cell.fill = fillHeaderM
        cell.font = { ...headerFont, color: { argb: fontHeaderMArgb } }
      } else if (rowTint === "total") {
        cell.fill = fillTotal
        cell.font = { bold: true, size: 10, color: { argb: fontTotalArgb } }
      } else if (rowTint === "subtotal") {
        cell.fill = fillSubtotal
        cell.font = { bold: true, size: 10, color: { argb: fontSubtotalArgb } }
      }

      const cellTint = getPvaCellTint(displayAoa, r, c, metaCount)
      if (cellTint === "period") {
        cell.fill = fillPeriod
        cell.font = { ...(cell.font ?? {}), color: { argb: fontPeriodArgb } }
      } else if (cellTint === "ytd") {
        cell.fill = fillYtd
        cell.font = { ...(cell.font ?? {}), color: { argb: fontYtdArgb } }
      } else if (cellTint === "grand") {
        cell.fill = fillGrand
        cell.font = { ...(cell.font ?? {}), color: { argb: fontGrandArgb } }
      } else if (cellTint === "pct-bad") {
        cell.fill = fillPctBad
        cell.font = { ...(cell.font ?? {}), color: { argb: fontPctBadArgb } }
      } else if (cellTint === "pct-good") {
        cell.fill = fillPctGood
        cell.font = { ...(cell.font ?? {}), color: { argb: fontPctGoodArgb } }
      }

      const headerLabel = String(exportAoa[2]?.[c] ?? "").trim()
      if (typeof value === "number") {
        const isPercent = headerLabel === "% Awal" || headerLabel === "% Update"
        const decimalConfig = resolveDecimalConfig?.(r, displayAoa[r] ?? []) ?? {
          decimalPlaces,
          percentDecimalPlaces,
        }
        const dp = isPercent ? decimalConfig.percentDecimalPlaces : decimalConfig.decimalPlaces
        if (dp === 0) {
          cell.numFmt = isPercent ? "[$-en-US]0%" : "[$-en-US]#,##0"
        } else {
          cell.numFmt = isPercent ? `[$-en-US]0.${"0".repeat(dp)}%` : `[$-en-US]#,##0.${"0".repeat(dp)}`
        }
      }
    }
  }

  for (let c = 0; c < cols; c += 1) {
    const headerLabel = String(exportAoa[2]?.[c] ?? "").trim().toUpperCase()
    const topHeaderLabel = String(exportAoa[0]?.[c] ?? "").trim().toUpperCase()
    const secondHeaderLabel = String(exportAoa[1]?.[c] ?? "").trim().toUpperCase()

    if (topHeaderLabel === "TGL" || secondHeaderLabel === "HARI" || headerLabel === "LINE") {
      ws.getColumn(c + 1).width = 12
      continue
    }

    if (headerLabel === "ACTUAL ITEM NO" || headerLabel === "AWAL ITEM NO" || headerLabel === "UPDATE ITEM NO" || headerLabel === "ACTUAL GRAMASI" || headerLabel === "AWAL GRAMASI" || headerLabel === "UPDATE GRAMASI") {
      ws.getColumn(c + 1).width = 18
      continue
    }

    if (headerLabel === "ACTUAL ITEM" || headerLabel === "AWAL ITEM" || headerLabel === "UPDATE ITEM") {
      ws.getColumn(c + 1).width = 50
      continue
    }

    if (c >= metaCount) {
      ws.getColumn(c + 1).width = 10
      continue
    }

    let max = 8
    for (let r = 0; r < rows; r += 1) {
      const len = String(exportAoa[r]?.[c] ?? "").length
      if (len + 2 > max) max = len + 2
    }
    ws.getColumn(c + 1).width = Math.min(max, 40)
  }

  for (const headerRowIndex of [0, 1] as const) {
    let startCol = metaCount

    while (startCol < cols) {
      const currentValue = String(exportAoa[headerRowIndex]?.[startCol] ?? "").trim()
      let endCol = startCol

      while (endCol + 1 < cols && String(exportAoa[headerRowIndex]?.[endCol + 1] ?? "").trim() === currentValue) {
        endCol += 1
      }

      if (currentValue && endCol > startCol) {
        ws.mergeCells(headerRowIndex + 1, startCol + 1, headerRowIndex + 1, endCol + 1)
      }

      startCol = endCol + 1
    }
  }

  const buffer = await wb.xlsx.writeBuffer()
  downloadBlobFile(
    fileName,
    new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  )
}

type PvaDisplayColumnKind = "daily" | "period" | "ytd" | "grand"

function getPvaDisplayColumnKind(
  displayAoa: CellValue[][] | null,
  colIndex: number,
  metaCount: number,
): PvaDisplayColumnKind {
  if (!displayAoa || colIndex < metaCount) return "daily"

  const topLabel = String(displayAoa[0]?.[colIndex] ?? "").trim().toUpperCase()
  if (topLabel === "GRAND") return "grand"
  if (topLabel.startsWith("YTD")) return "ytd"
  if (isPeriodLabel(topLabel)) return "period"
  return "daily"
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

export function PlanVsActualTab({ projectId, reportMonthKey }: { projectId: string; reportMonthKey: string }) {
  const { user, userProfile } = useAuth()
  const [rpUpdateData, setRpUpdateData] = useState<RpWaferSavedDocument | null>(null)
  const [rpAwalData, setRpAwalData] = useState<RpWaferAwalSavedDocument | null>(null)
  const [lhpData, setLhpData] = useState<LhpInputFgSavedDocument | null>(null)
  const [codingGrData, setCodingGrData] = useState<LhpCodingGrSavedDocument | null>(null)
  const [rpUpdateSnapshotKey, setRpUpdateSnapshotKey] = useState("")
  const [rpAwalSnapshotKey, setRpAwalSnapshotKey] = useState("")
  const [lhpSnapshotKey, setLhpSnapshotKey] = useState("")
  const [codingGrSnapshotKey, setCodingGrSnapshotKey] = useState("")
  const [mappings, setMappings] = useState<ItemMappingByLine[]>([])
  const [mappingsSnapshotKey, setMappingsSnapshotKey] = useState("")
  const [clusters, setClusters] = useState<ItemMappingCluster[]>([])
  const [clustersSnapshotKey, setClustersSnapshotKey] = useState("")

  const [density, setDensity] = useState<Density>("compact")
  const [headerMode, setHeaderMode] = useState<HeaderMode>("excel")
  const [dateDisplayMode, setDateDisplayMode] = useState<DateDisplayMode>("full")
  const [jumpRowInput, setJumpRowInput] = useState("")
  const [jumpColInput, setJumpColInput] = useState("")
  const [columnWidths, setColumnWidths] = useState<number[]>([])
  const [isAutoFitting, setIsAutoFitting] = useState(false)
  const [isExportingCsv, setIsExportingCsv] = useState(false)
  const [isExportingExcel, setIsExportingExcel] = useState(false)
  const [isExportingCombinedCsv, setIsExportingCombinedCsv] = useState(false)
  const [isExportingCombinedExcel, setIsExportingCombinedExcel] = useState(false)
  const [isExportingCombinedTonCsv, setIsExportingCombinedTonCsv] = useState(false)
  const [isExportingCombinedTonExcel, setIsExportingCombinedTonExcel] = useState(false)
  const [isExportingTonCsv, setIsExportingTonCsv] = useState(false)
  const [isExportingTonExcel, setIsExportingTonExcel] = useState(false)
  const [isExportingClusterCsv, setIsExportingClusterCsv] = useState(false)
  const [isExportingClusterExcel, setIsExportingClusterExcel] = useState(false)
  const [hideAwalMeta, setHideAwalMeta] = useState(false)
  const [hideUpdateMeta, setHideUpdateMeta] = useState(false)
  const [hideLhpMeta, setHideLhpMeta] = useState(false)
  const [hideDailyAwalColumns, setHideDailyAwalColumns] = useState(false)
  const [hideDailyUpdateColumns, setHideDailyUpdateColumns] = useState(false)
  const [hideDailyActualColumns, setHideDailyActualColumns] = useState(false)
  const [hideDailyPctAwalColumns, setHideDailyPctAwalColumns] = useState(false)
  const [hideDailyPctUpdateColumns, setHideDailyPctUpdateColumns] = useState(false)
  const [hidePeriodColumns, setHidePeriodColumns] = useState(false)
  const [hideYtdColumns, setHideYtdColumns] = useState(false)
  const [hideGrandColumns, setHideGrandColumns] = useState(false)
  const [cutoffDay, setCutoffDay] = useState<number | null>(null)
  const [decimalPlacesByView, setDecimalPlacesByView] = useState<PlanVsActualDecimalPlacesByView>(
    DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.decimalPlacesByView,
  )
  const [percentDecimalPlacesByView, setPercentDecimalPlacesByView] = useState<PlanVsActualDecimalPlacesByView>(
    DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.percentDecimalPlacesByView,
  )
  const [isExportingGramasiCsv, setIsExportingGramasiCsv] = useState(false)
  const [isExportingGramasiExcel, setIsExportingGramasiExcel] = useState(false)
  const [isExportingBeratCsv, setIsExportingBeratCsv] = useState(false)
  const [isExportingBeratExcel, setIsExportingBeratExcel] = useState(false)
  const [gramasiConfig, setGramasiConfig] = useState<PvaGramasiConfig>(DEFAULT_PVA_GRAMASI_CONFIG)
  const [gramasiConfigSnapshotKey, setGramasiConfigSnapshotKey] = useState("")
  const [allowedGramasisInput, setAllowedGramasisInput] = useState(DEFAULT_PVA_GRAMASI_CONFIG.allowedGramasis.join(", "))
  const [variantMappingsDraft, setVariantMappingsDraft] = useState<PvaVariantMappingConfig[]>(
    DEFAULT_PVA_GRAMASI_CONFIG.variantMappings,
  )
  const [isSavingGramasiConfig, setIsSavingGramasiConfig] = useState(false)
  const [isPvaStyleOpen, setIsPvaStyleOpen] = useState(false)
  const [isGramasiConfigOpen, setIsGramasiConfigOpen] = useState(false)
  const [isSavingPvaStyle, setIsSavingPvaStyle] = useState(false)
  const [pvaStyleConfig, setPvaStyleConfig] = useState<PvaStyleConfig>(DEFAULT_PVA_STYLE_CONFIG)
  const [pvaStyleSnapshotKey, setPvaStyleSnapshotKey] = useState("")
  const [activeTab, setActiveTab] = useState<PvaViewTab>("pva")
  const [pvaStyleDraft, setPvaStyleDraft] = useState<PvaStyleConfig>(
    configToDraft(DEFAULT_PVA_STYLE_CONFIG),
  )
  const tableConfigSkipSaveRef = useRef(false)
  const tableConfigLastAppliedSignatureRef = useRef<string | null>(null)
  const tableConfigLastSavedSignatureRef = useRef<string | null>(null)
  const tableConfigSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [tableConfigSnapshotKey, setTableConfigSnapshotKey] = useState("")

  const activeMonthSnapshotKey = reportMonthKey ? `${projectId}:${reportMonthKey}` : ""
  const activeMappingsSnapshotKey = reportMonthKey ? `${projectId}:${reportMonthKey}` : ""
  const activePvaStyleSnapshotKey = projectId
  const activeTableConfigSnapshotKey = activeMonthSnapshotKey

  const persistedTableConfig = useMemo<PlanVsActualTableConfig>(() => ({
    density,
    headerMode,
    dateDisplayMode,
    hideAwalMeta,
    hideUpdateMeta,
    hideLhpMeta,
    hideDailyAwalColumns,
    hideDailyUpdateColumns,
    hideDailyActualColumns,
    hideDailyPctAwalColumns,
    hideDailyPctUpdateColumns,
    hidePeriodColumns,
    hideYtdColumns,
    hideGrandColumns,
    cutoffDay,
    decimalPlaces: decimalPlacesByView.pva,
    percentDecimalPlaces: percentDecimalPlacesByView.pva,
    decimalPlacesByView,
    percentDecimalPlacesByView,
  }), [
    cutoffDay,
    dateDisplayMode,
    decimalPlacesByView,
    density,
    headerMode,
    hideAwalMeta,
    hideDailyActualColumns,
    hideDailyAwalColumns,
    hideDailyUpdateColumns,
    hideDailyPctAwalColumns,
    hideDailyPctUpdateColumns,
    hideGrandColumns,
    hideLhpMeta,
    hidePeriodColumns,
    hideUpdateMeta,
    hideYtdColumns,
    percentDecimalPlacesByView,
  ])

  const pvaDecimalConfig = useMemo<ExportDecimalConfig>(
    () => ({
      decimalPlaces: decimalPlacesByView.pva,
      percentDecimalPlaces: percentDecimalPlacesByView.pva,
    }),
    [decimalPlacesByView.pva, percentDecimalPlacesByView.pva],
  )

  const clusterDecimalConfig = useMemo<ExportDecimalConfig>(
    () => ({
      decimalPlaces: decimalPlacesByView.cluster,
      percentDecimalPlaces: percentDecimalPlacesByView.cluster,
    }),
    [decimalPlacesByView.cluster, percentDecimalPlacesByView.cluster],
  )

  const gramasiDecimalConfig = useMemo<ExportDecimalConfig>(
    () => ({
      decimalPlaces: decimalPlacesByView.gramasi,
      percentDecimalPlaces: percentDecimalPlacesByView.gramasi,
    }),
    [decimalPlacesByView.gramasi, percentDecimalPlacesByView.gramasi],
  )

  const beratDecimalConfig = useMemo<ExportDecimalConfig>(
    () => ({
      decimalPlaces: decimalPlacesByView.berat,
      percentDecimalPlaces: percentDecimalPlacesByView.berat,
    }),
    [decimalPlacesByView.berat, percentDecimalPlacesByView.berat],
  )

  const activeDecimalPlaces = decimalPlacesByView[activeTab]
  const activePercentDecimalPlaces = percentDecimalPlacesByView[activeTab]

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

    const unsub = subscribeLhpCodingGrByMonth(
      projectId,
      reportMonthKey,
      (data) => { setCodingGrData(data); setCodingGrSnapshotKey(snapshotKey) },
      () => { setCodingGrData(null); setCodingGrSnapshotKey(snapshotKey) },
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
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`
    const unsub = subscribeItemMappingGroups(projectId, reportMonthKey, (data) => {
      setMappings(data)
      setMappingsSnapshotKey(snapshotKey)
    })
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) {
      setClusters([])
      setClustersSnapshotKey("")
      return () => {}
    }
    const snapshotKey = `${projectId}:${reportMonthKey}`
    const unsub = subscribeItemMappingClusters(projectId, reportMonthKey, (data) => {
      setClusters(data)
      setClustersSnapshotKey(snapshotKey)
    })
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    const unsub = subscribePvaStyleConfig(projectId, (config) => {
      setPvaStyleConfig(config)
      setPvaStyleSnapshotKey(projectId)
    })
    return unsub
  }, [projectId])

  useEffect(() => {
    const unsub = subscribePvaGramasiConfig(projectId, (doc) => {
      const nextConfig = doc?.config ?? DEFAULT_PVA_GRAMASI_CONFIG
      setGramasiConfig(nextConfig)
      setAllowedGramasisInput(nextConfig.allowedGramasis.join(", "))
      setVariantMappingsDraft(nextConfig.variantMappings)
      setGramasiConfigSnapshotKey(projectId)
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
        setHideDailyAwalColumns(nextConfig.hideDailyAwalColumns)
        setHideDailyUpdateColumns(nextConfig.hideDailyUpdateColumns)
        setHideDailyActualColumns(nextConfig.hideDailyActualColumns)
        setHideDailyPctAwalColumns(nextConfig.hideDailyPctAwalColumns)
        setHideDailyPctUpdateColumns(nextConfig.hideDailyPctUpdateColumns)
        setHidePeriodColumns(nextConfig.hidePeriodColumns)
        setHideYtdColumns(nextConfig.hideYtdColumns)
        setHideGrandColumns(nextConfig.hideGrandColumns)
        setCutoffDay(nextConfig.cutoffDay)
        setDecimalPlacesByView(nextConfig.decimalPlacesByView)
        setPercentDecimalPlacesByView(nextConfig.percentDecimalPlacesByView)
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
        setHideDailyAwalColumns(DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.hideDailyAwalColumns)
        setHideDailyUpdateColumns(DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.hideDailyUpdateColumns)
        setHideDailyActualColumns(DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.hideDailyActualColumns)
        setHideDailyPctAwalColumns(DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.hideDailyPctAwalColumns)
        setHideDailyPctUpdateColumns(DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.hideDailyPctUpdateColumns)
        setHidePeriodColumns(DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.hidePeriodColumns)
        setHideYtdColumns(DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.hideYtdColumns)
        setHideGrandColumns(DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.hideGrandColumns)
        setCutoffDay(DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.cutoffDay)
        setDecimalPlacesByView(DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.decimalPlacesByView)
        setPercentDecimalPlacesByView(DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG.percentDecimalPlacesByView)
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
  const scopedCodingGrData = codingGrSnapshotKey === activeMonthSnapshotKey ? codingGrData : null
  const scopedMappings = useMemo(
    () => (mappingsSnapshotKey === activeMappingsSnapshotKey ? mappings : []),
    [activeMappingsSnapshotKey, mappings, mappingsSnapshotKey],
  )
  const scopedClusters = useMemo(
    () => (clustersSnapshotKey === activeMappingsSnapshotKey ? clusters : []),
    [activeMappingsSnapshotKey, clusters, clustersSnapshotKey],
  )
  const scopedPvaStyle = useMemo(
    () => (pvaStyleSnapshotKey === activePvaStyleSnapshotKey ? pvaStyleConfig : DEFAULT_PVA_STYLE_CONFIG),
    [activePvaStyleSnapshotKey, pvaStyleConfig, pvaStyleSnapshotKey],
  )
  const codingGrLookup = useMemo(
    () => buildCodingGrLookup(scopedCodingGrData?.aoa),
    [scopedCodingGrData?.aoa],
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
  const clustersLoading = clustersSnapshotKey !== activeMappingsSnapshotKey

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

  const clusterMergedAoa = useMemo(() => {
    return buildPlanVsActualClusterAoa(mergedAoa, scopedMappings, scopedClusters, {
      hideAwalMeta,
      hideUpdateMeta,
      hideLhpMeta,
    })
  }, [hideAwalMeta, hideLhpMeta, hideUpdateMeta, mergedAoa, scopedClusters, scopedMappings])

  const gramasiMergedAoa = useMemo(() => {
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

  const beratMergedAoa = useMemo(
    () => buildBeratMergedAoa(mergedAoa, codingGrLookup, scopedLhpData?.aoa ?? null, scopedMappings),
    [codingGrLookup, mergedAoa, scopedLhpData?.aoa, scopedMappings],
  )

  const pvaDisplayModel = useMemo(
    () =>
      buildPlanVsActualDisplayModel(mergedAoa, {
        hideAwalMeta,
        hideUpdateMeta,
        hideLhpMeta,
      }),
    [hideAwalMeta, hideLhpMeta, hideUpdateMeta, mergedAoa],
  )

  const displayAoa = pvaDisplayModel.displayAoa

  const pvaClusterDisplayModel = useMemo(
    () =>
      buildPlanVsActualDisplayModel(clusterMergedAoa, {
        hideAwalMeta,
        hideUpdateMeta,
        hideLhpMeta,
      }),
    [clusterMergedAoa, hideAwalMeta, hideLhpMeta, hideUpdateMeta],
  )

  const clusterDisplayAoa = pvaClusterDisplayModel.displayAoa

  const gramasiSourceAoa = useMemo(
    () =>
      buildPlanVsActualGramasiAoa(gramasiMergedAoa, {
        hideAwalMeta,
        hideUpdateMeta,
        hideLhpMeta,
        allowedGramasis: gramasiConfig.allowedGramasis,
        variantMappings: gramasiConfig.variantMappings,
      }),
    [gramasiConfig.allowedGramasis, gramasiConfig.variantMappings, gramasiMergedAoa, hideAwalMeta, hideLhpMeta, hideUpdateMeta],
  )

  const gramasiDisplayModel = useMemo(
    () =>
      buildPlanVsActualDisplayModel(gramasiSourceAoa, {
        hideAwalMeta,
        hideUpdateMeta,
        hideLhpMeta,
      }),
    [gramasiSourceAoa, hideAwalMeta, hideLhpMeta, hideUpdateMeta],
  )

  const gramasiDisplayAoa = gramasiDisplayModel.displayAoa

  const beratDisplayModel = useMemo(
    () =>
      buildPlanVsActualDisplayModel(beratMergedAoa, {
        hideAwalMeta,
        hideUpdateMeta,
        hideLhpMeta,
      }),
    [beratMergedAoa, hideAwalMeta, hideLhpMeta, hideUpdateMeta],
  )

  const beratDisplayAoa = beratDisplayModel.displayAoa

  // Reset column widths when hide-meta toggles or cutoff change
  useEffect(() => {
    setColumnWidths([])
  }, [
    hideAwalMeta,
    hideDailyActualColumns,
    hideDailyAwalColumns,
    hideDailyPctAwalColumns,
    hideDailyPctUpdateColumns,
    hideDailyUpdateColumns,
    hideGrandColumns,
    hideLhpMeta,
    hidePeriodColumns,
    hideUpdateMeta,
    hideYtdColumns,
    cutoffDay,
    gramasiConfig,
  ])

  const metaCount = useMemo(
    () => pvaDisplayModel.metaCount,
    [pvaDisplayModel.metaCount],
  )

  const gramasiMetaCount = useMemo(
    () => gramasiDisplayModel.metaCount,
    [gramasiDisplayModel.metaCount],
  )

  const beratMetaCount = useMemo(
    () => beratDisplayModel.metaCount,
    [beratDisplayModel.metaCount],
  )

  const visibleDisplayCols = useMemo(
    () => buildVisibleDisplayCols(
      displayAoa,
      metaCount,
      hideDailyAwalColumns,
      hideDailyUpdateColumns,
      hideDailyActualColumns,
      hideDailyPctAwalColumns,
      hideDailyPctUpdateColumns,
      hidePeriodColumns,
      hideYtdColumns,
      hideGrandColumns,
    ),
    [
      displayAoa,
      hideDailyActualColumns,
      hideDailyAwalColumns,
      hideDailyPctAwalColumns,
      hideDailyPctUpdateColumns,
      hideDailyUpdateColumns,
      hideGrandColumns,
      hidePeriodColumns,
      hideYtdColumns,
      metaCount,
    ],
  )

  const filteredDisplayAoa = useMemo(
    () => buildFilteredDisplayAoa(displayAoa, visibleDisplayCols),
    [displayAoa, visibleDisplayCols],
  )

  const clusterVisibleDisplayCols = useMemo(
    () => buildVisibleDisplayCols(
      clusterDisplayAoa,
      metaCount,
      hideDailyAwalColumns,
      hideDailyUpdateColumns,
      hideDailyActualColumns,
      hideDailyPctAwalColumns,
      hideDailyPctUpdateColumns,
      hidePeriodColumns,
      hideYtdColumns,
      hideGrandColumns,
    ),
    [
      clusterDisplayAoa,
      hideDailyActualColumns,
      hideDailyAwalColumns,
      hideDailyPctAwalColumns,
      hideDailyPctUpdateColumns,
      hideDailyUpdateColumns,
      hideGrandColumns,
      hidePeriodColumns,
      hideYtdColumns,
      metaCount,
    ],
  )

  const clusterFilteredDisplayAoa = useMemo(
    () => buildFilteredDisplayAoa(clusterDisplayAoa, clusterVisibleDisplayCols),
    [clusterDisplayAoa, clusterVisibleDisplayCols],
  )

  const gramasiVisibleDisplayCols = useMemo(
    () => buildVisibleDisplayCols(
      gramasiDisplayAoa,
      gramasiMetaCount,
      hideDailyAwalColumns,
      hideDailyUpdateColumns,
      hideDailyActualColumns,
      hideDailyPctAwalColumns,
      hideDailyPctUpdateColumns,
      hidePeriodColumns,
      hideYtdColumns,
      hideGrandColumns,
    ),
    [
      gramasiDisplayAoa,
      gramasiMetaCount,
      hideDailyActualColumns,
      hideDailyAwalColumns,
      hideDailyPctAwalColumns,
      hideDailyPctUpdateColumns,
      hideDailyUpdateColumns,
      hideGrandColumns,
      hidePeriodColumns,
      hideYtdColumns,
    ],
  )

  const gramasiFilteredDisplayAoa = useMemo(
    () => buildFilteredDisplayAoa(gramasiDisplayAoa, gramasiVisibleDisplayCols),
    [gramasiDisplayAoa, gramasiVisibleDisplayCols],
  )

  const beratVisibleDisplayCols = useMemo(
    () => buildVisibleDisplayCols(
      beratDisplayAoa,
      beratMetaCount,
      hideDailyAwalColumns,
      hideDailyUpdateColumns,
      hideDailyActualColumns,
      hideDailyPctAwalColumns,
      hideDailyPctUpdateColumns,
      hidePeriodColumns,
      hideYtdColumns,
      hideGrandColumns,
    ),
    [
      beratDisplayAoa,
      beratMetaCount,
      hideDailyActualColumns,
      hideDailyAwalColumns,
      hideDailyPctAwalColumns,
      hideDailyPctUpdateColumns,
      hideDailyUpdateColumns,
      hideGrandColumns,
      hidePeriodColumns,
      hideYtdColumns,
    ],
  )

  const beratFilteredDisplayAoa = useMemo(
    () => buildFilteredDisplayAoa(beratDisplayAoa, beratVisibleDisplayCols),
    [beratDisplayAoa, beratVisibleDisplayCols],
  )

  const pvaPreview = useMemo((): SanitizedSheetPreview | null => {
    return buildPvaPreview("Plan vs Actual", filteredDisplayAoa)
  }, [filteredDisplayAoa])

  const pvaClusterPreview = useMemo((): SanitizedSheetPreview | null => {
    return buildPvaPreview("Plan vs Actual Cluster", clusterFilteredDisplayAoa)
  }, [clusterFilteredDisplayAoa])

  const gramasiPreview = useMemo((): SanitizedSheetPreview | null => {
    return buildPvaPreview("Plan vs Actual Gramasi", gramasiFilteredDisplayAoa)
  }, [gramasiFilteredDisplayAoa])

  const beratPreview = useMemo((): SanitizedSheetPreview | null => {
    return buildPvaPreview("Plan vs Actual Berat", beratFilteredDisplayAoa)
  }, [beratFilteredDisplayAoa])

  const pvaTableModel = useMemo((): PreviewTableModel | null => {
    return buildPvaTableModel(filteredDisplayAoa)
  }, [filteredDisplayAoa])

  const pvaClusterTableModel = useMemo((): PreviewTableModel | null => {
    return buildPvaTableModel(clusterFilteredDisplayAoa)
  }, [clusterFilteredDisplayAoa])

  const gramasiTableModel = useMemo((): PreviewTableModel | null => {
    return buildPvaTableModel(gramasiFilteredDisplayAoa)
  }, [gramasiFilteredDisplayAoa])

  const beratTableModel = useMemo((): PreviewTableModel | null => {
    return buildPvaTableModel(beratFilteredDisplayAoa)
  }, [beratFilteredDisplayAoa])

  const pvaRowClassName = useCallback(
    (rowIndex: number) => getPvaRowTintClass(getPvaRowTint(filteredDisplayAoa, rowIndex)),
    [filteredDisplayAoa],
  )

  const pvaCellClassName = useCallback(
    (rowIndex: number, colIndex: number) =>
      getPvaCellTintClass(getPvaCellTint(filteredDisplayAoa, rowIndex, colIndex, metaCount)),
    [filteredDisplayAoa, metaCount],
  )

  const pvaClusterRowClassName = useCallback(
    (rowIndex: number) => getPvaRowTintClass(getPvaRowTint(clusterFilteredDisplayAoa, rowIndex)),
    [clusterFilteredDisplayAoa],
  )

  const pvaClusterCellClassName = useCallback(
    (rowIndex: number, colIndex: number) =>
      getPvaCellTintClass(getPvaCellTint(clusterFilteredDisplayAoa, rowIndex, colIndex, metaCount)),
    [clusterFilteredDisplayAoa, metaCount],
  )

  const gramasiRowClassName = useCallback(
    (rowIndex: number) => getPvaRowTintClass(getPvaRowTint(gramasiFilteredDisplayAoa, rowIndex)),
    [gramasiFilteredDisplayAoa],
  )

  const gramasiCellClassName = useCallback(
    (rowIndex: number, colIndex: number) =>
      getPvaCellTintClass(getPvaCellTint(gramasiFilteredDisplayAoa, rowIndex, colIndex, gramasiMetaCount)),
    [gramasiFilteredDisplayAoa, gramasiMetaCount],
  )

  const beratRowClassName = useCallback(
    (rowIndex: number) => getPvaRowTintClass(getPvaRowTint(beratFilteredDisplayAoa, rowIndex)),
    [beratFilteredDisplayAoa],
  )

  const beratCellClassName = useCallback(
    (rowIndex: number, colIndex: number) =>
      getPvaCellTintClass(getPvaCellTint(beratFilteredDisplayAoa, rowIndex, colIndex, beratMetaCount)),
    [beratFilteredDisplayAoa, beratMetaCount],
  )

  // Stats
  const rpAwalItemCount = rpAwalData ? rpAwalData.aoa.length - 3 : 0
  const rpUpdateItemCount = rpUpdateData ? rpUpdateData.aoa.length - 3 : 0
  const lhpItemCount = lhpData ? lhpData.aoa.length - 3 : 0
  const matchedCount = mappings.filter((m) => (m.rpItemNo || m.rpAwalItemNo) && m.lhpItemNo).length

  async function handleAutoFit() {
    setIsAutoFitting(true)
    try {
      const target =
        activeTab === "cluster"
          ? { preview: pvaClusterPreview, tableModel: pvaClusterTableModel }
          : activeTab === "gramasi"
            ? { preview: gramasiPreview, tableModel: gramasiTableModel }
            : activeTab === "berat"
              ? { preview: beratPreview, tableModel: beratTableModel }
            : { preview: pvaPreview, tableModel: pvaTableModel }

      if (!target.preview || !target.tableModel) return

      const widths = await computeAutoFitColumnWidths(
        target.preview,
        target.tableModel,
        density,
        () => {},
        headerMode,
        dateDisplayMode,
      )
      setColumnWidths(widths)
    } finally {
      setIsAutoFitting(false)
    }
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
      const csv = buildSanitizedCsv(
        buildFormattedCsvExportAoa({
          displayAoa: pvaTableModel.aoa,
          dateDisplayMode,
          metaCount,
          ...pvaDecimalConfig,
        }),
        dateDisplayMode,
      )
      downloadTextFile("plan-vs-actual.csv", "\uFEFF" + csv, "text/csv;charset=utf-8")
    } finally {
      setIsExportingCsv(false)
    }
  }

  async function handleExportExcel() {
    if (!filteredDisplayAoa) return
    setIsExportingExcel(true)
    try {
      await exportPvaExcelFile({
        displayAoa: filteredDisplayAoa,
        dateDisplayMode,
        metaCount,
        fileName: "plan-vs-actual.xlsx",
        scopedPvaStyle,
        ...pvaDecimalConfig,
      })
    } finally {
      setIsExportingExcel(false)
    }
  }

  async function handleExportCombinedCsv() {
    const combinedAoa = buildCombinedExportAoa(filteredDisplayAoa, beratFilteredDisplayAoa, metaCount)
    if (!combinedAoa) return

    setIsExportingCombinedCsv(true)
    try {
      const csv = buildSanitizedCsv(
        buildFormattedCsvExportAoa({
          displayAoa: combinedAoa,
          dateDisplayMode,
          metaCount,
          ...pvaDecimalConfig,
          resolveDecimalConfig: (rowIndex, row) => {
            const firstLabel = String(row[0] ?? "").trim().toUpperCase()
            return rowIndex >= 3 && firstLabel.endsWith("(KG)") ? beratDecimalConfig : pvaDecimalConfig
          },
        }),
        dateDisplayMode,
      )
      downloadTextFile("plan-vs-actual-combined.csv", "\uFEFF" + csv, "text/csv;charset=utf-8")
    } finally {
      setIsExportingCombinedCsv(false)
    }
  }

  async function handleExportCombinedExcel() {
    const combinedAoa = buildCombinedExportAoa(filteredDisplayAoa, beratFilteredDisplayAoa, metaCount)
    if (!combinedAoa) return

    setIsExportingCombinedExcel(true)
    try {
      await exportPvaExcelFile({
        displayAoa: combinedAoa,
        dateDisplayMode,
        metaCount,
        fileName: "plan-vs-actual-combined.xlsx",
        scopedPvaStyle,
        ...pvaDecimalConfig,
        resolveDecimalConfig: (rowIndex, row) => {
          const firstLabel = String(row[0] ?? "").trim().toUpperCase()
          return rowIndex >= 3 && firstLabel.endsWith("(KG)") ? beratDecimalConfig : pvaDecimalConfig
        },
      })
    } finally {
      setIsExportingCombinedExcel(false)
    }
  }

  async function handleExportCombinedTonCsv() {
    const tonAoa = buildTonFromBeratAoa(beratFilteredDisplayAoa, beratMetaCount)
    const combinedAoa = buildCombinedExportAoa(filteredDisplayAoa, tonAoa, metaCount, "Ton")
    if (!combinedAoa) return

    setIsExportingCombinedTonCsv(true)
    try {
      const csv = buildSanitizedCsv(
        buildFormattedCsvExportAoa({
          displayAoa: combinedAoa,
          dateDisplayMode,
          metaCount,
          ...pvaDecimalConfig,
          resolveDecimalConfig: (rowIndex, row) => {
            const firstLabel = String(row[0] ?? "").trim().toUpperCase()
            return rowIndex >= 3 && firstLabel.endsWith("(TON)") ? beratDecimalConfig : pvaDecimalConfig
          },
        }),
        dateDisplayMode,
      )
      downloadTextFile("plan-vs-actual-combined-ton.csv", "\uFEFF" + csv, "text/csv;charset=utf-8")
    } finally {
      setIsExportingCombinedTonCsv(false)
    }
  }

  async function handleExportCombinedTonExcel() {
    const tonAoa = buildTonFromBeratAoa(beratFilteredDisplayAoa, beratMetaCount)
    const combinedAoa = buildCombinedExportAoa(filteredDisplayAoa, tonAoa, metaCount, "Ton")
    if (!combinedAoa) return

    setIsExportingCombinedTonExcel(true)
    try {
      await exportPvaExcelFile({
        displayAoa: combinedAoa,
        dateDisplayMode,
        metaCount,
        fileName: "plan-vs-actual-combined-ton.xlsx",
        scopedPvaStyle,
        ...pvaDecimalConfig,
        resolveDecimalConfig: (rowIndex, row) => {
          const firstLabel = String(row[0] ?? "").trim().toUpperCase()
          return rowIndex >= 3 && firstLabel.endsWith("(TON)") ? beratDecimalConfig : pvaDecimalConfig
        },
      })
    } finally {
      setIsExportingCombinedTonExcel(false)
    }
  }

  async function handleExportClusterCsv() {
    if (!pvaClusterTableModel) return
    setIsExportingClusterCsv(true)
    try {
      const csv = buildSanitizedCsv(
        buildFormattedCsvExportAoa({
          displayAoa: pvaClusterTableModel.aoa,
          dateDisplayMode,
          metaCount,
          ...clusterDecimalConfig,
        }),
        dateDisplayMode,
      )
      downloadTextFile("plan-vs-actual-cluster.csv", "\uFEFF" + csv, "text/csv;charset=utf-8")
    } finally {
      setIsExportingClusterCsv(false)
    }
  }

  async function handleExportClusterExcel() {
    if (!clusterFilteredDisplayAoa) return
    setIsExportingClusterExcel(true)
    try {
      await exportPvaExcelFile({
        displayAoa: clusterFilteredDisplayAoa,
        dateDisplayMode,
        metaCount,
        fileName: "plan-vs-actual-cluster.xlsx",
        scopedPvaStyle,
        ...clusterDecimalConfig,
      })
    } finally {
      setIsExportingClusterExcel(false)
    }
  }

  async function handleExportGramasiCsv() {
    if (!gramasiTableModel) return
    setIsExportingGramasiCsv(true)
    try {
      const csv = buildSanitizedCsv(
        buildFormattedCsvExportAoa({
          displayAoa: gramasiTableModel.aoa,
          dateDisplayMode,
          metaCount: gramasiMetaCount,
          ...gramasiDecimalConfig,
        }),
        dateDisplayMode,
      )
      downloadTextFile("plan-vs-actual-gramasi.csv", "\uFEFF" + csv, "text/csv;charset=utf-8")
    } finally {
      setIsExportingGramasiCsv(false)
    }
  }

  async function handleExportGramasiExcel() {
    if (!gramasiFilteredDisplayAoa) return
    setIsExportingGramasiExcel(true)
    try {
      await exportPvaExcelFile({
        displayAoa: gramasiFilteredDisplayAoa,
        dateDisplayMode,
        metaCount: gramasiMetaCount,
        fileName: "plan-vs-actual-gramasi.xlsx",
        scopedPvaStyle,
        ...gramasiDecimalConfig,
      })
    } finally {
      setIsExportingGramasiExcel(false)
    }
  }

  async function handleExportBeratCsv() {
    if (!beratTableModel) return
    setIsExportingBeratCsv(true)
    try {
      const csv = buildSanitizedCsv(
        buildFormattedCsvExportAoa({
          displayAoa: beratTableModel.aoa,
          dateDisplayMode,
          metaCount: beratMetaCount,
          ...beratDecimalConfig,
        }),
        dateDisplayMode,
      )
      downloadTextFile("plan-vs-actual-berat.csv", "\uFEFF" + csv, "text/csv;charset=utf-8")
    } finally {
      setIsExportingBeratCsv(false)
    }
  }

  async function handleExportBeratExcel() {
    if (!beratFilteredDisplayAoa) return
    setIsExportingBeratExcel(true)
    try {
      await exportPvaExcelFile({
        displayAoa: beratFilteredDisplayAoa,
        dateDisplayMode,
        metaCount: beratMetaCount,
        fileName: "plan-vs-actual-berat.xlsx",
        scopedPvaStyle,
        ...beratDecimalConfig,
      })
    } finally {
      setIsExportingBeratExcel(false)
    }
  }

  async function handleExportTonCsv() {
    const tonAoa = buildTonFromBeratAoa(beratFilteredDisplayAoa, beratMetaCount)
    if (!tonAoa) return

    setIsExportingTonCsv(true)
    try {
      const csv = buildSanitizedCsv(
        buildFormattedCsvExportAoa({
          displayAoa: tonAoa,
          dateDisplayMode,
          metaCount: beratMetaCount,
          ...beratDecimalConfig,
        }),
        dateDisplayMode,
      )
      downloadTextFile("plan-vs-actual-ton.csv", "\uFEFF" + csv, "text/csv;charset=utf-8")
    } finally {
      setIsExportingTonCsv(false)
    }
  }

  async function handleExportTonExcel() {
    const tonAoa = buildTonFromBeratAoa(beratFilteredDisplayAoa, beratMetaCount)
    if (!tonAoa) return

    setIsExportingTonExcel(true)
    try {
      await exportPvaExcelFile({
        displayAoa: tonAoa,
        dateDisplayMode,
        metaCount: beratMetaCount,
        fileName: "plan-vs-actual-ton.xlsx",
        scopedPvaStyle,
        ...beratDecimalConfig,
      })
    } finally {
      setIsExportingTonExcel(false)
    }
  }

  async function handleSaveGramasiConfig() {
    if (!user) {
      toast.error("User tidak valid.")
      return
    }

    const allowedGramasis = parseAllowedGramasisInput(allowedGramasisInput)
    if (allowedGramasis.length === 0) {
      toast.error("Isi minimal 1 gramasi valid. Contoh: 4 g, 15 g")
      return
    }

    const variantMappings = variantMappingsDraft
      .map((item) => ({
        name: item.name.trim(),
        keywords: parseVariantMappingKeywordsInput(item.keywords.join("/")),
      }))
      .filter((item) => item.name && item.keywords.length > 0)

    if (variantMappings.length === 0) {
      toast.error("Isi minimal 1 variant dengan keyword valid.")
      return
    }

    setIsSavingGramasiConfig(true)
    const { error } = await savePvaGramasiConfig(projectId, {
      config: { allowedGramasis, variantMappings },
      updatedBy: {
        uid: user.uid,
        fullName: userProfile?.fullName ?? user.displayName ?? undefined,
      },
    })
    setIsSavingGramasiConfig(false)

    if (error) {
      toast.error(error)
      return
    }

    toast.success("Konfigurasi Gramasi berhasil disimpan.")
  }

  const isLoading = rpUpdateLoading || rpAwalLoading || lhpLoading || mappingsLoading || clustersLoading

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
        <div className="space-y-2">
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
            <Button
              variant="outline"
              size="sm"
              onClick={handleAutoFit}
              disabled={isAutoFitting}
              className="h-7 gap-1 px-2 text-[10px] sm:h-8 sm:px-3 sm:text-xs"
            >
              {isAutoFitting ? <Loader2 className="h-3 w-3 animate-spin" /> : <ArrowLeftRight className="h-3 w-3" />}
              <span className="hidden sm:inline">Auto-Fit</span>
            </Button>

            <div className="flex-1" />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="h-7 gap-1 px-2 text-[10px] sm:h-8 sm:px-3 sm:text-xs">
                  <SlidersHorizontal className="h-3 w-3" />
                  <span className="hidden sm:inline">Columns</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>Meta Columns</DropdownMenuLabel>
                <DropdownMenuCheckboxItem
                  checked={!hideAwalMeta}
                  onCheckedChange={(value) => setHideAwalMeta(!value)}
                  onSelect={(event) => event.preventDefault()}
                >
                  Awal
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={!hideUpdateMeta}
                  onCheckedChange={(value) => setHideUpdateMeta(!value)}
                  onSelect={(event) => event.preventDefault()}
                >
                  Update
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={!hideLhpMeta}
                  onCheckedChange={(value) => setHideLhpMeta(!value)}
                  onSelect={(event) => event.preventDefault()}
                >
                  LHP
                </DropdownMenuCheckboxItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>Daily Columns</DropdownMenuLabel>
                <DropdownMenuCheckboxItem
                  checked={!hideDailyAwalColumns}
                  onCheckedChange={(value) => setHideDailyAwalColumns(!value)}
                  onSelect={(event) => event.preventDefault()}
                >
                  Awal
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={!hideDailyUpdateColumns}
                  onCheckedChange={(value) => setHideDailyUpdateColumns(!value)}
                  onSelect={(event) => event.preventDefault()}
                >
                  Update
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={!hideDailyActualColumns}
                  onCheckedChange={(value) => setHideDailyActualColumns(!value)}
                  onSelect={(event) => event.preventDefault()}
                >
                  Actual
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={!hideDailyPctAwalColumns}
                  onCheckedChange={(value) => setHideDailyPctAwalColumns(!value)}
                  onSelect={(event) => event.preventDefault()}
                >
                  % Awal
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={!hideDailyPctUpdateColumns}
                  onCheckedChange={(value) => setHideDailyPctUpdateColumns(!value)}
                  onSelect={(event) => event.preventDefault()}
                >
                  % Update
                </DropdownMenuCheckboxItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={(event) => {
                    event.preventDefault()
                    setHideDailyAwalColumns(false)
                    setHideDailyUpdateColumns(false)
                    setHideDailyActualColumns(false)
                    setHideDailyPctAwalColumns(false)
                    setHideDailyPctUpdateColumns(false)
                  }}
                >
                  Reset Daily Columns
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>Period Groups</DropdownMenuLabel>
                <DropdownMenuCheckboxItem
                  checked={!hidePeriodColumns}
                  onCheckedChange={(value) => setHidePeriodColumns(!value)}
                  onSelect={(event) => event.preventDefault()}
                >
                  Period
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={!hideYtdColumns}
                  onCheckedChange={(value) => setHideYtdColumns(!value)}
                  onSelect={(event) => event.preventDefault()}
                >
                  YTD
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={!hideGrandColumns}
                  onCheckedChange={(value) => setHideGrandColumns(!value)}
                  onSelect={(event) => event.preventDefault()}
                >
                  GRAND
                </DropdownMenuCheckboxItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="h-7 gap-1 px-2 text-[10px] sm:h-8 sm:px-3 sm:text-xs">
                  <Settings2 className="h-3 w-3" />
                  <span className="hidden sm:inline">Settings</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-[min(92vw,360px)]">
                <DropdownMenuLabel>Filters</DropdownMenuLabel>
                <DropdownMenuItem className="flex flex-col items-start gap-2" onSelect={(event) => event.preventDefault()}>
                  <Label htmlFor="cutoff-day" className="text-xs text-muted-foreground">Cut-Off s/d tgl</Label>
                  <Input
                    id="cutoff-day"
                    type="number"
                    min={1}
                    max={31}
                    placeholder="—"
                    value={cutoffDay ?? ""}
                    onChange={(e) => {
                      const val = e.target.value
                      if (val === "") {
                        setCutoffDay(null)
                        return
                      }
                      const n = parseInt(val, 10)
                      if (!isNaN(n) && n >= 1 && n <= 31) setCutoffDay(n)
                    }}
                    className="h-8 w-24 px-2 text-xs"
                  />
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>Decimals</DropdownMenuLabel>
                <DropdownMenuItem className="flex flex-col items-start gap-3" onSelect={(event) => event.preventDefault()}>
                  <div className="text-[11px] font-medium text-foreground sm:text-xs">
                    {PVA_TAB_LABELS[activeTab]}
                  </div>
                  <div className="flex items-center gap-2">
                    <Label htmlFor="decimal-places" className="w-20 text-xs text-muted-foreground">
                      Decimal
                    </Label>
                    <Select
                      value={String(activeDecimalPlaces)}
                      onValueChange={(v) =>
                        setDecimalPlacesByView((prev) => ({
                          ...prev,
                          [activeTab]: Math.max(0, Math.min(6, parseInt(v, 10))),
                        }))
                      }
                    >
                      <SelectTrigger id="decimal-places" className="h-8 w-16 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="0">0</SelectItem>
                        <SelectItem value="1">1</SelectItem>
                        <SelectItem value="2">2</SelectItem>
                        <SelectItem value="3">3</SelectItem>
                        <SelectItem value="4">4</SelectItem>
                        <SelectItem value="5">5</SelectItem>
                        <SelectItem value="6">6</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-center gap-2">
                    <Label htmlFor="percent-decimal-places" className="w-20 text-xs text-muted-foreground">
                      % Decimal
                    </Label>
                    <Select
                      value={String(activePercentDecimalPlaces)}
                      onValueChange={(v) =>
                        setPercentDecimalPlacesByView((prev) => ({
                          ...prev,
                          [activeTab]: Math.max(0, Math.min(6, parseInt(v, 10))),
                        }))
                      }
                    >
                      <SelectTrigger id="percent-decimal-places" className="h-8 w-16 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="0">0</SelectItem>
                        <SelectItem value="1">1</SelectItem>
                        <SelectItem value="2">2</SelectItem>
                        <SelectItem value="3">3</SelectItem>
                        <SelectItem value="4">4</SelectItem>
                        <SelectItem value="5">5</SelectItem>
                        <SelectItem value="6">6</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>Navigation</DropdownMenuLabel>
                <DropdownMenuItem className="flex flex-col items-start gap-2" onSelect={(event) => event.preventDefault()}>
                  <div className="flex items-center gap-2">
                    <Label className="w-20 text-xs text-muted-foreground">Jump Row</Label>
                    <Input
                      type="number"
                      min={1}
                      placeholder="Row"
                      value={jumpRowInput}
                      onChange={(e) => setJumpRowInput(e.target.value)}
                      className="h-8 w-20 px-2 text-xs"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <Label className="w-20 text-xs text-muted-foreground">Jump Col</Label>
                    <Input
                      type="number"
                      min={1}
                      placeholder="Col"
                      value={jumpColInput}
                      onChange={(e) => setJumpColInput(e.target.value)}
                      className="h-8 w-20 px-2 text-xs"
                    />
                  </div>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>Appearance</DropdownMenuLabel>
                <DropdownMenuItem onSelect={(event) => event.preventDefault()} className="flex items-center gap-2">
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
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="h-7 gap-1 px-2 text-[10px] sm:h-8 sm:px-3 sm:text-xs">
                  <FileSpreadsheet className="h-3 w-3" />
                  <span className="hidden sm:inline">Export</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem
                  onSelect={() => {
                    void handleExportCsv()
                  }}
                  disabled={isExportingCsv}
                >
                  CSV
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    void handleExportExcel()
                  }}
                  disabled={isExportingExcel}
                >
                  PvA Excel
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    void handleExportCombinedCsv()
                  }}
                  disabled={isExportingCombinedCsv}
                >
                  Combined CSV
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    void handleExportCombinedExcel()
                  }}
                  disabled={isExportingCombinedExcel}
                >
                  Combined Excel
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    void handleExportCombinedTonCsv()
                  }}
                  disabled={isExportingCombinedTonCsv}
                >
                  Combined Ton CSV
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    void handleExportCombinedTonExcel()
                  }}
                  disabled={isExportingCombinedTonExcel}
                >
                  Combined Ton Excel
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => {
                    void handleExportClusterCsv()
                  }}
                  disabled={isExportingClusterCsv}
                >
                  Cluster CSV
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    void handleExportClusterExcel()
                  }}
                  disabled={isExportingClusterExcel}
                >
                  Cluster Excel
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => {
                    void handleExportGramasiCsv()
                  }}
                  disabled={isExportingGramasiCsv}
                >
                  Gramasi CSV
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    void handleExportGramasiExcel()
                  }}
                  disabled={isExportingGramasiExcel}
                >
                  Gramasi Excel
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => {
                    void handleExportBeratCsv()
                  }}
                  disabled={isExportingBeratCsv}
                >
                  Berat CSV
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    void handleExportBeratExcel()
                  }}
                  disabled={isExportingBeratExcel}
                >
                  Berat Excel
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => {
                    void handleExportTonCsv()
                  }}
                  disabled={isExportingTonCsv}
                >
                  Ton CSV
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    void handleExportTonExcel()
                  }}
                  disabled={isExportingTonExcel}
                >
                  Ton Excel
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as PvaViewTab)} className="gap-3 sm:gap-4">
          <TabsList className="h-auto w-full justify-start overflow-x-auto rounded-xl border border-border/60 bg-muted/40 p-1">
            <TabsTrigger value="pva" className="px-3 py-1.5 text-[10px] sm:text-xs">Plan vs Actual</TabsTrigger>
            <TabsTrigger value="cluster" className="px-3 py-1.5 text-[10px] sm:text-xs">PvA Cluster</TabsTrigger>
            <TabsTrigger value="gramasi" className="px-3 py-1.5 text-[10px] sm:text-xs">PvA per Gramasi</TabsTrigger>
            <TabsTrigger value="berat" className="px-3 py-1.5 text-[10px] sm:text-xs">PvA Berat</TabsTrigger>
          </TabsList>

          <TabsContent value="pva" className="mt-0">
            <div className="space-y-3 sm:space-y-4">
              <PlanVsActualVisualization
                title="Visualisasi Plan vs Actual"
                description="Grouped bar chart untuk membandingkan Actual terhadap Plan Awal, Plan Update, atau keduanya dari data yang sedang tampil."
                displayAoa={filteredDisplayAoa ?? []}
                metaCount={metaCount}
              />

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
                  getRowClassName={pvaRowClassName}
                  getCellClassName={pvaCellClassName}
                  centerAlignAllContent
                  decimalPlaces={pvaDecimalConfig.decimalPlaces}
                  percentDecimalPlaces={pvaDecimalConfig.percentDecimalPlaces}
                />
              </div>
            </div>
          </TabsContent>

          <TabsContent value="cluster" className="mt-0">
            <div className="space-y-2 rounded-lg border border-border/60 bg-muted/10 p-3 sm:space-y-3 sm:p-4">
              <div className="space-y-1">
                <p className="text-sm font-semibold">PvA Cluster</p>
                <p className="text-[11px] text-muted-foreground sm:text-xs">
                  Tabel Plan vs Actual teragregasi per cluster. Group yang belum masuk cluster tidak ditampilkan.
                </p>
              </div>

              <PlanVsActualVisualization
                title="Visualisasi PvA Cluster"
                description="Grouped bar chart dengan selector perbandingan plan yang mengikuti hasil agregasi cluster saat ini."
                displayAoa={clusterFilteredDisplayAoa ?? []}
                metaCount={metaCount}
              />

              <div style={pvaStyleCssVars}>
                {pvaClusterPreview && pvaClusterTableModel ? (
                  <VirtualizedGrid
                    preview={pvaClusterPreview}
                    density={density}
                    jumpRowInput={jumpRowInput}
                    jumpColInput={jumpColInput}
                    headerMode={headerMode}
                    dateDisplayMode={dateDisplayMode}
                    columnWidths={columnWidths}
                    tableModel={pvaClusterTableModel}
                    getRowClassName={pvaClusterRowClassName}
                    getCellClassName={pvaClusterCellClassName}
                    centerAlignAllContent
                    decimalPlaces={clusterDecimalConfig.decimalPlaces}
                    percentDecimalPlaces={clusterDecimalConfig.percentDecimalPlaces}
                  />
                ) : (
                  <div className="flex h-[180px] items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground sm:h-[220px]">
                    Belum ada cluster berisi group untuk ditampilkan.
                  </div>
                )}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="gramasi" className="mt-0">
            <div className="space-y-3 rounded-lg border border-border/60 bg-muted/10 p-3 sm:space-y-4 sm:p-4">
              <div className="space-y-1">
                <p className="text-sm font-semibold">PvA per Gramasi</p>
                <p className="text-[11px] text-muted-foreground sm:text-xs">
                  Rekap Plan vs Actual per LINE dan gramasi. Data Awal, Update, dan Actual dikelompokkan berdasarkan gramasi masing-masing sumber.
                </p>
              </div>

              <PlanVsActualVisualization
                title="Visualisasi PvA per Gramasi"
                description="Grouped bar chart yang memakai data gramasi hasil filter dan konfigurasi gramasi aktif."
                displayAoa={gramasiFilteredDisplayAoa ?? []}
                metaCount={gramasiMetaCount}
              />

              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="h-7 px-2 text-[10px] sm:h-8 sm:px-3 sm:text-xs">
                  Style shared dengan PvA utama
                </Badge>

                <Popover open={isGramasiConfigOpen} onOpenChange={setIsGramasiConfigOpen}>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm" className="h-7 gap-1 px-2 text-[10px] sm:h-8 sm:px-3 sm:text-xs">
                      <Settings2 className="h-3 w-3" />
                      <span className="hidden sm:inline">Config Gramasi</span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-[min(96vw,760px)] max-h-[82vh] space-y-3 overflow-y-auto p-3">
                    <div className="space-y-1">
                      <p className="text-sm font-semibold">Konfigurasi PvA Gramasi</p>
                      <p className="text-xs text-muted-foreground">Atur gramasi yang dihitung dan keyword pemetaan variant.</p>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-[10px] sm:text-xs">Allowed Gramasi (pisahkan dengan koma)</Label>
                      <Input
                        value={allowedGramasisInput}
                        onChange={(e) => setAllowedGramasisInput(e.target.value)}
                        placeholder="4 g, 15 g, 33 g, 35 g, 37 g, 100 g"
                        className="h-7 text-[10px] sm:h-8 sm:text-xs"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label className="text-[10px] sm:text-xs">Variant Mapping (keyword dipisah /)</Label>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {variantMappingsDraft.map((mapping, index) => (
                          <div key={`variant-mapping-${index}`} className="space-y-1 rounded-md border border-border/50 bg-background/80 p-2">
                            <Input
                              value={mapping.name}
                              onChange={(e) => {
                                setVariantMappingsDraft((prev) =>
                                  prev.map((item, itemIndex) =>
                                    itemIndex === index ? { ...item, name: e.target.value } : item,
                                  ),
                                )
                              }}
                              placeholder="Nama variant"
                              className="h-7 text-[10px] sm:h-8 sm:text-xs"
                            />
                            <Input
                              value={mapping.keywords.join("/")}
                              onChange={(e) => {
                                setVariantMappingsDraft((prev) =>
                                  prev.map((item, itemIndex) =>
                                    itemIndex === index
                                      ? { ...item, keywords: parseVariantMappingKeywordsInput(e.target.value) }
                                      : item,
                                  ),
                                )
                              }}
                              placeholder="LONG/Long Size/LS"
                              className="h-7 text-[10px] sm:h-8 sm:text-xs"
                            />
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-[10px] sm:h-8 sm:px-3 sm:text-xs"
                        onClick={() => setVariantMappingsDraft((prev) => [...prev, { name: "", keywords: [] }])}
                      >
                        Tambah Variant
                      </Button>
                      <Button
                        size="sm"
                        className="h-7 px-2 text-[10px] sm:h-8 sm:px-3 sm:text-xs"
                        onClick={handleSaveGramasiConfig}
                        disabled={isSavingGramasiConfig || gramasiConfigSnapshotKey !== projectId}
                      >
                        {isSavingGramasiConfig ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : null}
                        Simpan Config
                      </Button>
                    </div>
                  </PopoverContent>
                </Popover>
              </div>

              <div style={pvaStyleCssVars}>
                {gramasiPreview && gramasiTableModel ? (
                  <VirtualizedGrid
                    preview={gramasiPreview}
                    density={density}
                    jumpRowInput={jumpRowInput}
                    jumpColInput={jumpColInput}
                    headerMode={headerMode}
                    dateDisplayMode={dateDisplayMode}
                    columnWidths={columnWidths}
                    tableModel={gramasiTableModel}
                    getRowClassName={gramasiRowClassName}
                    getCellClassName={gramasiCellClassName}
                    centerAlignAllContent
                    decimalPlaces={gramasiDecimalConfig.decimalPlaces}
                    percentDecimalPlaces={gramasiDecimalConfig.percentDecimalPlaces}
                  />
                ) : (
                  <div className="flex h-[180px] items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground sm:h-[220px]">
                    Belum ada data gramasi yang bisa ditampilkan.
                  </div>
                )}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="berat" className="mt-0">
            <div className="space-y-3 rounded-lg border border-border/60 bg-muted/10 p-3 sm:space-y-4 sm:p-4">
              <div className="space-y-1">
                <p className="text-sm font-semibold">PvA Berat</p>
                <p className="text-[11px] text-muted-foreground sm:text-xs">
                  Versi Kg dari PvA utama. Hanya menampilkan group yang punya LHP, dengan rumus <code>Qty × Kg/Ctn</code> dari data coding gr.
                </p>
              </div>

              <PlanVsActualVisualization
                title="Visualisasi PvA Berat"
                description="Grouped bar chart berbasis data berat (Kg) hasil konversi Qty × Kg/Ctn. Item tanpa coding gr ditandai Check Coding."
                displayAoa={beratFilteredDisplayAoa ?? []}
                metaCount={beratMetaCount}
              />

              <div style={pvaStyleCssVars}>
                {beratPreview && beratTableModel ? (
                  <VirtualizedGrid
                    preview={beratPreview}
                    density={density}
                    jumpRowInput={jumpRowInput}
                    jumpColInput={jumpColInput}
                    headerMode={headerMode}
                    dateDisplayMode={dateDisplayMode}
                    columnWidths={columnWidths}
                    tableModel={beratTableModel}
                    getRowClassName={beratRowClassName}
                    getCellClassName={beratCellClassName}
                    centerAlignAllContent
                    decimalPlaces={beratDecimalConfig.decimalPlaces}
                    percentDecimalPlaces={beratDecimalConfig.percentDecimalPlaces}
                  />
                ) : (
                  <div className="flex h-[180px] items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground sm:h-[220px]">
                    Belum ada data berat yang bisa ditampilkan.
                  </div>
                )}
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  )
}
