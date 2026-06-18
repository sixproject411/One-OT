import type { BpRekapBsSavedDocument } from "@/features/production-flow/data/bp-bs/bp-rekap-bs-firestore"
import type { DowntimeSavedDocument } from "@/features/production-flow/data/downtime/downtime-firestore"
import type { EepeManualSavedDocument } from "@/features/production-flow/data/eepe/eepe-manual-monthly-firestore"
import type { EepeManualPershiftSavedDocument } from "@/features/production-flow/data/eepe/eepe-manual-pershift-monthly-firestore"
import type { ItemMappingByLine } from "@/features/production-flow/data/item-mapping/item-mapping-by-line-firestore"
import type { LhpInputFgSavedDocument } from "@/features/production-flow/data/lhp/lhp-input-fg-firestore"
import type { LhpInputFgPershiftSavedDocument } from "@/features/production-flow/data/lhp/lhp-input-fg-pershift-firestore"
import { buildPlanVsActualAoaDualPlan } from "@/features/production-flow/data/pva/plan-vs-actual-builder"
import type { OeeEntrySavedDocument } from "@/features/production-flow/data/oee/oee-entry-firestore"
import type { RpWaferAwalSavedDocument } from "@/features/production-flow/data/rp-wafer/rp-wafer-awal-firestore"
import type { RpWaferSavedDocument } from "@/features/production-flow/data/rp-wafer/rp-wafer-firestore"
import { injectBpAggregateRows, normalizeBpPercentRows } from "@/features/production-flow/ui/lib/bp-bs/bp-bs-processing"
import { buildDowntimeProcessingRows } from "@/features/production-flow/ui/lib/downtime/downtime-processing"
import {
  resolveEepeManualSchema,
} from "@/features/production-flow/ui/lib/eepe/eepe-manual-bs-processing"
import {
  aggregateOeeEntrySemanticRows,
  computeOeeMetricsFromRowLike,
  parseOeeEntrySemanticRows,
} from "@/features/production-flow/ui/lib/oee/oee-semantic-metrics"
import { buildPlanVsActualDisplayModel, getPvaMetaCount } from "@/features/production-flow/ui/lib/pva/plan-vs-actual-display"
import type { CellValue } from "@/features/production-flow/ui/lib/shared/dashboard-utils"

export type DailyAnalysisSourceKey =
  | "rp-awal"
  | "rp-update"
  | "lhp"
  | "lhp-pershift"
  | "bp"
  | "eepe-manual"
  | "oee-entry"
  | "downtime"

export type DailyAnalysisSectionKey = DailyAnalysisSourceKey | "plan-vs-actual" | "eepe-manual-pershift" | "bp-total" | "bp-gramasi"

export interface DailyAnalysisMetricCard {
  key: string
  label: string
  value: number | null
  unit: string
}

export interface DailyAnalysisLineSummary {
  lineNumber: number
  lineLabel: string
  rpAwalPlan: number | null
  rpUpdatePlan: number | null
  lhpActual: number | null
  bpTotalBs: number | null
  eepeTotalBs: number | null
  oeeRejects: number | null
  oeeActualOutputKg: number | null
  oeePercent: number | null
  downtimeMinutes: number | null
}

export interface DailyAnalysisSectionStat {
  label: string
  value: string
}

export interface DailyAnalysisSection {
  key: DailyAnalysisSectionKey
  label: string
  description: string
  available: boolean
  rowCount: number
  columns: string[]
  rows: CellValue[][]
  stats: DailyAnalysisSectionStat[]
}

export interface DailyAnalysisSnapshot {
  dateKey: string
  monthKey: string
  availableDates: string[]
  availableSourceCount: number
  availability: Record<DailyAnalysisSourceKey, boolean>
  summaryCards: DailyAnalysisMetricCard[]
  lines: DailyAnalysisLineSummary[]
  sections: DailyAnalysisSection[]
}

export interface DateRangeAnalysisSnapshot {
  startDateKey: string
  endDateKey: string
  monthKey: string
  availableDates: string[]
  availableSourceCount: number
  availability: Record<DailyAnalysisSourceKey, boolean>
  summaryCards: DailyAnalysisMetricCard[]
  lines: DailyAnalysisLineSummary[]
  sections: DailyAnalysisSection[]
}

interface BuildDailyAnalysisSnapshotParams {
  monthKey: string
  dateKey: string
  activeLineNumbers: Set<number>
  rpAwalData: RpWaferAwalSavedDocument | null
  rpUpdateData: RpWaferSavedDocument | null
  lhpData: LhpInputFgSavedDocument | null
  lhpPershiftData: LhpInputFgPershiftSavedDocument | null
  itemMappings: ItemMappingByLine[]
  pvaCutoffDay: number | null
  bpData: BpRekapBsSavedDocument | null
  eepeManualData: EepeManualSavedDocument | null
  eepeManualPershiftData: EepeManualPershiftSavedDocument | null
  oeeEntryData: OeeEntrySavedDocument | null
  downtimeDocuments: DowntimeSavedDocument[]
}

interface BuildDateRangeAnalysisSnapshotParams {
  monthKey: string
  startDateKey: string
  endDateKey: string
  activeLineNumbers: Set<number>
  rpAwalData: RpWaferAwalSavedDocument | null
  rpUpdateData: RpWaferSavedDocument | null
  lhpData: LhpInputFgSavedDocument | null
  lhpPershiftData: LhpInputFgPershiftSavedDocument | null
  itemMappings: ItemMappingByLine[]
  pvaCutoffDay: number | null
  bpData: BpRekapBsSavedDocument | null
  eepeManualData: EepeManualSavedDocument | null
  eepeManualPershiftData: EepeManualPershiftSavedDocument | null
  oeeEntryData: OeeEntrySavedDocument | null
  downtimeDocuments: DowntimeSavedDocument[]
}

interface DailyPvaAnalysisResult {
  section: DailyAnalysisSection
  awalLineTotals: Map<number, number>
  updateLineTotals: Map<number, number>
  actualLineTotals: Map<number, number>
  dates: Set<string>
}

interface DailyPercentSectionResult {
  section: DailyAnalysisSection
  lineTotals: Map<number, number>
  totalPercent: number | null
  dates: Set<string>
}

interface DailyBpSectionResult {
  totalSection: DailyAnalysisSection
  gramasiSection: DailyAnalysisSection
  lineTotals: Map<number, number>
  totalPercent: number | null
  dates: Set<string>
}

interface LhpPershiftDetailRow {
  lineNumber: number
  itemNo: string
  item: string
  combinedShift1: number | null
  combinedShift2: number | null
  combinedShift3: number | null
  combinedTotal: number | null
  fgShift1: number | null
  fgShift2: number | null
  fgShift3: number | null
  fgTotal: number | null
  pengerjaanWipShift1: number | null
  pengerjaanWipShift2: number | null
  pengerjaanWipShift3: number | null
  pengerjaanWipTotal: number | null
}

interface BpDetailRow {
  lineNumber: number
  info: string
  item: string
  unit: string
  qty: CellValue
}

function getLhpPershiftWorkbookColumns(): string[] {
  return [
    "Line",
    "Item No",
    "Item",
    "Actual Qty\nShift 1",
    "Actual Qty\nShift 2",
    "Actual Qty\nShift 3",
    "Actual Qty\nTotal",
    "FG\nShift 1",
    "FG\nShift 2",
    "FG\nShift 3",
    "FG\nTotal",
    "Pengerjaan WIP\nShift 1",
    "Pengerjaan WIP\nShift 2",
    "Pengerjaan WIP\nShift 3",
    "Pengerjaan WIP\nTotal",
  ]
}

interface EepeDetailRow {
  lineNumber: number
  rasa: string
  metric: string
  unit: string
  qty: CellValue
}

interface EepePershiftDetailRow {
  lineNumber: number
  rasa: string
  metric: string
  shift1: CellValue
  shift2: CellValue
  shift3: CellValue
  total: CellValue
  totalNumerator: number
  totalDenominator: number
}

function getEepePershiftColumns(): string[] {
  return ["Line", "Rasa", "Metric", "Shift 1", "Shift 2", "Shift 3", "Total"]
}

const EEPE_PERCENT_METRICS = new Set([
  "BS ADONAN",
  "BS CREAM",
  "CO PRODUCT 1",
  "BS OVEN BASAH",
  "CO PRODUCT BOOK",
  "CO PRODUCT CUTTING",
  "CO PRODUCT BAIK CUTTING",
  "BS BUBUK",
  "CO PRODUCT BAIK PACKING",
  "BS LANTAI",
  "BS UJI BOCOR",
  "BS OVERWEIGHT",
  "BS PROSES",
  "TOTAL BS",
])

interface OeeDetailRow {
  lineNumber: number
  shift: number
  regu: string
  item: string
  rejects: number | null
  actualOutputKg: number | null
  goodOutputKg: number | null
  oeePercent: number | null
  calendarTime: number | null
  noOrder: number | null
  breakTime: number | null
  maintenance: number | null
  trial: number | null
  setUp: number | null
  changeOver: number | null
  shutDown: number | null
  machineDowntime: number | null
  productionDowntime: number | null
  materialDowntime: number | null
  otherDowntime: number | null
  standardOutputKg: number | null
  rawOee: number | null
}

function normalizeEepeMetricKey(metric: CellValue): string {
  return normalizeText(metric).toUpperCase().replace(/\s*\(%\)$/, "")
}

function normalizeEepeShiftBucket(shift: string): "1" | "2" | "3" | "TOTAL" {
  const normalized = shift.trim().toUpperCase()
  if (normalized === "1" || normalized === "I") return "1"
  if (normalized === "2" || normalized === "II") return "2"
  if (normalized === "3" || normalized === "III") return "3"
  return "TOTAL"
}

function formatDisplayPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return ""
  return `${value.toFixed(2)}%`
}

function calculateRawEepePercent(numerator: number | null, denominator: number | null): number | null {
  if (numerator === null || denominator === null) return null
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator)) return null
  if (Math.abs(denominator) < 1e-9) return null
  return (numerator / denominator) * 100
}

interface OeeLineAggregate {
  rejectTotals: Map<number, number>
  actualOutputKgTotals: Map<number, number>
  oeePercentTotals: Map<number, number>
  totalOeePercent: number | null
}

function formatLineLabel(lineNumber: number): string {
  return `Line ${String(lineNumber).padStart(2, "0")}`
}

function normalizeText(value: CellValue): string {
  return String(value ?? "").trim()
}

function parseLocalizedNumber(value: CellValue): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null
  }
  if (typeof value !== "string") return null
  const compact = value.trim().replace(/\s+/g, "")
  if (!compact) return null

  const hasDot = compact.includes(".")
  const hasComma = compact.includes(",")
  let normalized = compact
  if (hasDot && hasComma) {
    normalized = compact.replace(/\./g, "").replace(/,/g, ".")
  } else if (hasComma) {
    normalized = compact.replace(/,/g, ".")
  } else {
    normalized = compact.replace(/,/g, "")
  }

  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

function parsePercentNumber(value: CellValue): number | null {
  if (typeof value === "string") {
    return parseLocalizedNumber(value.replace(/%/g, "").trim())
  }
  return parseLocalizedNumber(value)
}

function toFourDigitYear(raw: number): number {
  if (raw >= 1000) return raw
  if (raw >= 70) return 1900 + raw
  return 2000 + raw
}

function toIsoDate(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

function parseMonthFromMonthKey(monthKey: string): number | undefined {
  const match = monthKey.match(/^\d{4}-(\d{2})$/)
  if (!match) return undefined
  const month = Number(match[1])
  return month >= 1 && month <= 12 ? month : undefined
}

function excelSerialToDateKey(value: number): string | null {
  if (!Number.isFinite(value) || value <= 0) return null
  const ms = (value - 25569) * 86400 * 1000
  const date = new Date(ms)
  if (Number.isNaN(date.getTime())) return null
  return toIsoDate(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate())
}

function parseDateKey(value: CellValue, preferredMonth?: number): string | null {
  if (value instanceof Date) {
    return toIsoDate(value.getFullYear(), value.getMonth() + 1, value.getDate())
  }
  if (typeof value === "number") {
    return excelSerialToDateKey(value)
  }
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (!trimmed) return null

  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (isoMatch) {
    return toIsoDate(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]))
  }

  const slashMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/)
  if (slashMatch) {
    const left = Number(slashMatch[1])
    const right = Number(slashMatch[2])
    const year = toFourDigitYear(Number(slashMatch[3]))
    const asDmy = toIsoDate(year, right, left)
    const asMdy = toIsoDate(year, left, right)
    if (!asDmy) return asMdy
    if (!asMdy) return asDmy
    if (preferredMonth) {
      const dmyMonth = Number(asDmy.slice(5, 7))
      const mdyMonth = Number(asMdy.slice(5, 7))
      if (dmyMonth === preferredMonth && mdyMonth !== preferredMonth) return asDmy
      if (mdyMonth === preferredMonth && dmyMonth !== preferredMonth) return asMdy
    }
    return asDmy
  }

  const monthTextMatch = trimmed.match(/^(\d{1,2})[-\s]([A-Za-z\.]+)[-\s](\d{2,4})$/)
  if (monthTextMatch) {
    const monthText = monthTextMatch[2].trim().toUpperCase().replace(/\./g, "")
    const monthMap: Record<string, number> = {
      JAN: 1,
      JANUARI: 1,
      FEB: 2,
      FEBRUARI: 2,
      MAR: 3,
      MARET: 3,
      APR: 4,
      APRIL: 4,
      MEI: 5,
      JUN: 6,
      JUNI: 6,
      JUL: 7,
      JULI: 7,
      AGU: 8,
      AGUSTUS: 8,
      AUG: 8,
      SEP: 9,
      SEPT: 9,
      SEPTEMBER: 9,
      OKT: 10,
      OKTOBER: 10,
      OCT: 10,
      NOV: 11,
      NOVEMBER: 11,
      DES: 12,
      DESEMBER: 12,
      DEC: 12,
      DECEMBER: 12,
    }
    const month = monthMap[monthText]
    if (!month) return null
    return toIsoDate(toFourDigitYear(Number(monthTextMatch[3])), month, Number(monthTextMatch[1]))
  }

  return null
}

function normalizeLineNumber(value: CellValue): number | null {
  if (typeof value === "number") {
    const rounded = Math.round(value)
    return Number.isFinite(rounded) && rounded > 0 ? rounded : null
  }
  const raw = normalizeText(value).toUpperCase()
  if (!raw) return null
  const match = raw.match(/(\d{1,2})$/)
  if (!match) return null
  const parsed = Number(match[1])
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

function indexPivotDateColumns(headerRow: CellValue[], dataStartCol: number, preferredMonth?: number): Map<string, number> {
  const map = new Map<string, number>()
  for (let colIndex = dataStartCol; colIndex < headerRow.length; colIndex += 1) {
    const dateKey = parseDateKey(headerRow[colIndex] ?? null, preferredMonth)
    if (dateKey && !map.has(dateKey)) {
      map.set(dateKey, colIndex)
    }
  }
  return map
}

export function getMonthDateKeys(monthKey: string): string[] {
  const match = monthKey.match(/^(\d{4})-(\d{2})$/)
  if (!match) return []
  const year = Number(match[1])
  const month = Number(match[2])
  const lastDay = new Date(year, month, 0).getDate()
  return Array.from({ length: lastDay }, (_, index) =>
    `${year}-${String(month).padStart(2, "0")}-${String(index + 1).padStart(2, "0")}`
  )
}

function sortByLineNumber<T extends { lineNumber: number }>(rows: T[]): T[] {
  return [...rows].sort((left, right) => left.lineNumber - right.lineNumber)
}

function formatComputedPercentage(planValue: CellValue, actualValue: CellValue): CellValue {
  const plan = parseLocalizedNumber(planValue)
  const actual = parseLocalizedNumber(actualValue)
  if (plan === null || actual === null || Math.abs(plan) < 1e-9) return ""
  return `${(actual / plan) * 100}%`
}

function buildDailyPvaSection(
  rpAwalAoa: CellValue[][] | null,
  rpUpdateAoa: CellValue[][] | null,
  lhpAoa: CellValue[][] | null,
  mappings: ItemMappingByLine[],
  dateKey: string,
  monthKey: string,
  cutoffDay: number | null,
): DailyPvaAnalysisResult {
  const rpAwalSource = rpAwalAoa ?? []
  const rpUpdateSource = rpUpdateAoa ?? []
  const lhpSource = lhpAoa ?? []
  const hasSource = rpAwalSource.length >= 3 || rpUpdateSource.length >= 3 || lhpSource.length >= 3
  const emptySection: DailyAnalysisSection = {
    key: "plan-vs-actual",
    label: "Plan vs Actual",
    description: "Perbandingan RP Awal, RP Update, dan LHP untuk tanggal terpilih dengan model PvA.",
    available: hasSource,
    rowCount: 0,
    columns: [
      "Line",
      "Awal Item No",
      "Awal Item",
      "Update Item No",
      "Update Item",
      "Actual Item No",
      "Actual Item",
      "Awal",
      "Update",
      "Actual",
      "% Awal",
      "% Update",
    ],
    rows: [],
    stats: hasSource ? [{ label: "Tanggal", value: "Tidak tersedia" }] : [],
  }

  if (!hasSource) {
    return {
      section: emptySection,
      awalLineTotals: new Map(),
      updateLineTotals: new Map(),
      actualLineTotals: new Map(),
      dates: new Set(),
    }
  }

  const mergedAoa = buildPlanVsActualAoaDualPlan(
    rpAwalSource as unknown as Array<Array<string | number | Date | null>>,
    rpUpdateSource as unknown as Array<Array<string | number | Date | null>>,
    lhpSource as unknown as Array<Array<string | number | Date | null>>,
    mappings,
    cutoffDay ?? undefined,
    monthKey,
  )
  if (mergedAoa.length < 4) {
    return {
      section: emptySection,
      awalLineTotals: new Map(),
      updateLineTotals: new Map(),
      actualLineTotals: new Map(),
      dates: new Set(),
    }
  }

  const preferredMonth = parseMonthFromMonthKey(monthKey)
  const { displayAoa, metaCount } = buildPlanVsActualDisplayModel(mergedAoa, {
    hideAwalMeta: false,
    hideUpdateMeta: false,
    hideLhpMeta: false,
  })
  const effectiveAoa = displayAoa ?? mergedAoa
  const effectiveMetaCount = displayAoa ? metaCount : getPvaMetaCount(false, false, false)
  const dateIndex = indexPivotDateColumns(effectiveAoa[0] ?? [], effectiveMetaCount, preferredMonth)
  const dates = new Set(dateIndex.keys())
  const targetCol = dateIndex.get(dateKey)
  const rows: CellValue[][] = []
  const awalLineTotals = new Map<number, number>()
  const updateLineTotals = new Map<number, number>()
  const actualLineTotals = new Map<number, number>()
  let totalAwal: number | null = null
  let totalUpdate: number | null = null
  let totalActual: number | null = null

  if (targetCol !== undefined) {
    for (let rowIndex = 3; rowIndex < effectiveAoa.length; rowIndex += 1) {
      const row = effectiveAoa[rowIndex] ?? []
      const lineLabel = String(row[0] ?? "").trim()
      const awalValue = row[targetCol] ?? null
      const updateValue = row[targetCol + 1] ?? null
      const actualValue = row[targetCol + 2] ?? null

      if (lineLabel === "TOTAL") {
        totalAwal = parseLocalizedNumber(awalValue)
        totalUpdate = parseLocalizedNumber(updateValue)
        totalActual = parseLocalizedNumber(actualValue)
        continue
      }

      if (lineLabel.startsWith("TOTAL LINE")) {
        const lineNumber = normalizeLineNumber(lineLabel)
        if (lineNumber === null) continue

        const awalNumber = parseLocalizedNumber(awalValue)
        const updateNumber = parseLocalizedNumber(updateValue)
        const actualNumber = parseLocalizedNumber(actualValue)
        if (awalNumber !== null) awalLineTotals.set(lineNumber, awalNumber)
        if (updateNumber !== null) updateLineTotals.set(lineNumber, updateNumber)
        if (actualNumber !== null) actualLineTotals.set(lineNumber, actualNumber)
        continue
      }

      const lineNumber = normalizeLineNumber(lineLabel)
      if (lineNumber === null) continue

      const hasVisibleValue = [awalValue, updateValue, actualValue].some((value) => {
        if (value === null) return false
        if (typeof value === "number") return Math.abs(value) >= 1e-9
        return String(value).trim() !== ""
      })
      if (!hasVisibleValue) continue

      rows.push([
        formatLineLabel(lineNumber),
        row[1] ?? "",
        row[2] ?? "",
        row[3] ?? "",
        row[4] ?? "",
        row[5] ?? "",
        row[6] ?? "",
        awalValue,
        updateValue,
        actualValue,
        formatComputedPercentage(awalValue, actualValue),
        formatComputedPercentage(updateValue, actualValue),
      ])
    }
  }

  const safeTotalAwal = totalAwal ?? Array.from(awalLineTotals.values()).reduce((sum, value) => sum + value, 0)
  const safeTotalUpdate = totalUpdate ?? Array.from(updateLineTotals.values()).reduce((sum, value) => sum + value, 0)
  const safeTotalActual = totalActual ?? Array.from(actualLineTotals.values()).reduce((sum, value) => sum + value, 0)

  return {
    section: {
        ...emptySection,
        available: effectiveAoa.length >= 4,
        rowCount: rows.length,
        rows,
        stats: [
          { label: "Tanggal", value: targetCol === undefined ? "Tidak tersedia" : dateKey },
          { label: "Total Awal", value: Number.isFinite(safeTotalAwal) ? String(safeTotalAwal) : "-" },
          { label: "Total Update", value: Number.isFinite(safeTotalUpdate) ? String(safeTotalUpdate) : "-" },
          { label: "Total Actual", value: Number.isFinite(safeTotalActual) ? String(safeTotalActual) : "-" },
        ],
      },
    awalLineTotals,
    updateLineTotals,
    actualLineTotals,
    dates,
  }
}

function resolveBpSchema(aoa: CellValue[][]): { headerRows: number; dataStartCol: number } | null {
  const headerRowIndex = aoa.findIndex((row) => {
    return ["LINE", "SAT", "INFO", "ITEM"].every((token, index) => normalizeText(row[index] ?? null).toUpperCase() === token)
  })
  if (headerRowIndex < 0) return null
  const estimasiLabel = normalizeText(aoa[headerRowIndex]?.[4] ?? null).toUpperCase()
  return {
    headerRows: headerRowIndex + 1,
    dataStartCol: estimasiLabel === "ESTIMASI" ? 5 : 4,
  }
}

function buildBpSections(
  data: BpRekapBsSavedDocument | null,
  dateKey: string,
  preferredMonth?: number,
): DailyBpSectionResult {
  const dates = new Set<string>()
  const emptyTotalSection: DailyAnalysisSection = {
    key: "bp-total",
    label: "BP Rekap BS (Total)",
    description: "Baris persentase total BS Packing per line pada tanggal terpilih.",
    available: false,
    rowCount: 0,
    columns: ["Line", "Info", "Item", "Persentase"],
    rows: [],
    stats: [],
  }
  const emptyGramasiSection: DailyAnalysisSection = {
    key: "bp-gramasi",
    label: "BP Rekap BS (Per Gramasi)",
    description: "Baris persentase BS Packing per gramasi pada tanggal terpilih.",
    available: false,
    rowCount: 0,
    columns: ["Line", "Info", "Item", "Persentase"],
    rows: [],
    stats: [],
  }

  if (!data || data.aoa.length < 4) {
    return {
      totalSection: emptyTotalSection,
      gramasiSection: emptyGramasiSection,
      lineTotals: new Map(),
      totalPercent: null,
      dates,
    }
  }

  const schema = resolveBpSchema(data.aoa)
  if (!schema) {
    return {
      totalSection: {
        ...emptyTotalSection,
        available: true,
        stats: [{ label: "Status", value: "Struktur tidak dikenali" }],
      },
      gramasiSection: {
        ...emptyGramasiSection,
        available: true,
        stats: [{ label: "Status", value: "Struktur tidak dikenali" }],
      },
      lineTotals: new Map(),
      totalPercent: null,
      dates,
    }
  }

  const normalizedAoa = normalizeBpPercentRows(data.aoa)
  const aggregateAoa = injectBpAggregateRows(normalizedAoa)
  const aggregateSchema = resolveBpSchema(aggregateAoa)
  if (!aggregateSchema) {
    return {
      totalSection: {
        ...emptyTotalSection,
        available: true,
        stats: [{ label: "Status", value: "Struktur agregat tidak dikenali" }],
      },
      gramasiSection: {
        ...emptyGramasiSection,
        available: true,
        stats: [{ label: "Status", value: "Struktur agregat tidak dikenali" }],
      },
      lineTotals: new Map(),
      totalPercent: null,
      dates,
    }
  }

  const dateIndex = indexPivotDateColumns(aggregateAoa[0] ?? [], aggregateSchema.dataStartCol, preferredMonth)
  for (const value of dateIndex.keys()) dates.add(value)
  const targetCol = dateIndex.get(dateKey)
  const totalRows: BpDetailRow[] = []
  const gramasiRows: BpDetailRow[] = []
  const lineTotals = new Map<number, number>()
  let totalPercent: number | null = null

  if (targetCol !== undefined) {
    for (let rowIndex = aggregateSchema.headerRows; rowIndex < aggregateAoa.length; rowIndex += 1) {
      const row = aggregateAoa[rowIndex] ?? []
      const lineNumber = normalizeLineNumber(row[0] ?? null)
      const info = normalizeText(row[2] ?? null)
      const item = normalizeText(row[3] ?? null)
      const unit = normalizeText(row[1] ?? null)
      const rawValue = row[targetCol] ?? null

      if (info.toUpperCase() === "TOTAL" && item.toUpperCase() === "TOTAL % BS (OVERALL)") {
        const percentValue = parsePercentNumber(rawValue)
        if (lineNumber !== null && percentValue !== null) {
          lineTotals.set(lineNumber, percentValue)
        } else if (String(row[0] ?? "").trim().toUpperCase() === "TOTAL" && percentValue !== null) {
          totalPercent = percentValue
        }
      }

      if (lineNumber === null || unit !== "%" || !item) continue
      const qty = typeof rawValue === "string" ? rawValue.trim() : rawValue
      if (qty === null || qty === "") continue

      const detailRow = { lineNumber, info, item, unit, qty }
      if (info.toUpperCase() === "TOTAL") {
        totalRows.push(detailRow)
        continue
      }

      gramasiRows.push(detailRow)
    }
  }

  return {
    totalSection: {
      key: "bp-total",
      label: "BP Rekap BS (Total)",
      description: "Baris persentase total BS Packing per line pada tanggal terpilih.",
      available: true,
      rowCount: totalRows.length,
      columns: ["Line", "Info", "Item", "Persentase"],
      rows: sortByLineNumber(totalRows).map((row) => [formatLineLabel(row.lineNumber), row.info, row.item, row.qty]),
      stats: [{ label: "Tanggal", value: targetCol === undefined ? "Tidak tersedia" : dateKey }],
    },
    gramasiSection: {
      key: "bp-gramasi",
      label: "BP Rekap BS (Per Gramasi)",
      description: "Baris persentase BS Packing per gramasi pada tanggal terpilih.",
      available: true,
      rowCount: gramasiRows.length,
      columns: ["Line", "Info", "Item", "Persentase"],
      rows: sortByLineNumber(gramasiRows).map((row) => [formatLineLabel(row.lineNumber), row.info, row.item, row.qty]),
      stats: [{ label: "Tanggal", value: targetCol === undefined ? "Tidak tersedia" : dateKey }],
    },
    lineTotals,
    totalPercent,
    dates,
  }
}

function buildEepeSection(
  data: EepeManualSavedDocument | null,
  dateKey: string,
  preferredMonth?: number,
): DailyPercentSectionResult {
  const dates = new Set<string>()
  if (!data || data.aoa.length < 4) {
    return {
        section: { key: "eepe-manual", label: "EEPE Manual", description: "Data BS manual EEPE per line/rasa/metric pada tanggal terpilih.", available: false, rowCount: 0, columns: ["Line", "Rasa", "Metric", "Persentase"], rows: [], stats: [] },
      lineTotals: new Map(),
      totalPercent: null,
      dates,
    }
  }

  const rawAoa = data.aoa
  const schema = resolveEepeManualSchema(rawAoa)
  const dateIndex = indexPivotDateColumns(rawAoa[0] ?? [], schema.dataStartCol, preferredMonth)
  for (const value of dateIndex.keys()) dates.add(value)
  const targetCol = dateIndex.get(dateKey)
  const detailRows: EepeDetailRow[] = []
  const lineTotals = new Map<number, number>()
  let totalPercent: number | null = null

  if (targetCol !== undefined) {
    const inputByGroup = new Map<string, number>()
    const basisByMetric = new Map<string, { lineNumber: number; rasa: string; metric: string; numerator: number; denominator: number }>()

    for (let rowIndex = schema.headerRows; rowIndex < rawAoa.length; rowIndex += 1) {
      const row = rawAoa[rowIndex] ?? []
      const lineNumber = normalizeLineNumber(row[schema.lineCol] ?? null)
      const rasa = schema.rasaCol === null ? "TOTAL" : normalizeText(row[schema.rasaCol] ?? null) || "TOTAL"
      const shift = schema.shiftCol === null ? "TOTAL" : normalizeText(row[schema.shiftCol] ?? null) || "TOTAL"
      const metricKey = normalizeEepeMetricKey(row[schema.metricCol] ?? null)
      const qtyNumber = parseLocalizedNumber(row[targetCol] ?? null)

      if (lineNumber === null || !metricKey || qtyNumber === null) continue

      const groupKey = `${lineNumber}||${rasa.toUpperCase()}||${shift.toUpperCase()}`
      if (metricKey === "INPUT") {
        inputByGroup.set(groupKey, qtyNumber)
      }
    }

    let totalNumerator = 0
    let totalDenominator = 0

    for (let rowIndex = schema.headerRows; rowIndex < rawAoa.length; rowIndex += 1) {
      const row = rawAoa[rowIndex] ?? []
      const lineNumber = normalizeLineNumber(row[schema.lineCol] ?? null)
      const rasa = schema.rasaCol === null ? "TOTAL" : normalizeText(row[schema.rasaCol] ?? null) || "TOTAL"
      const shift = schema.shiftCol === null ? "TOTAL" : normalizeText(row[schema.shiftCol] ?? null) || "TOTAL"
      const metricKey = normalizeEepeMetricKey(row[schema.metricCol] ?? null)
      const qtyNumber = parseLocalizedNumber(row[targetCol] ?? null)

      if (lineNumber === null || !metricKey || qtyNumber === null) continue
      if (metricKey === "INPUT" || metricKey === "OUTPUT" || !EEPE_PERCENT_METRICS.has(metricKey)) continue
      if (rasa.toUpperCase() !== "TOTAL") continue

      const denominator = inputByGroup.get(`${lineNumber}||${rasa.toUpperCase()}||${shift.toUpperCase()}`)
      if (denominator === undefined || !Number.isFinite(denominator) || Math.abs(denominator) < 1e-9) continue

      const basisKey = `${lineNumber}||${metricKey}`
      const current = basisByMetric.get(basisKey) ?? {
        lineNumber,
        rasa,
        metric: metricKey,
        numerator: 0,
        denominator: 0,
      }
      current.numerator += qtyNumber
      current.denominator += denominator
      basisByMetric.set(basisKey, current)

      if (metricKey === "TOTAL BS") {
        totalNumerator += qtyNumber
        totalDenominator += denominator
      }
    }

    const sortedRows = Array.from(basisByMetric.values()).sort((left, right) => {
      if (left.lineNumber !== right.lineNumber) return left.lineNumber - right.lineNumber
      return left.metric.localeCompare(right.metric)
    })

    for (const row of sortedRows) {
      const percentValue = calculateRawEepePercent(row.numerator, row.denominator)
      if (percentValue === null) continue
      detailRows.push({
        lineNumber: row.lineNumber,
        rasa: row.rasa,
        metric: `${row.metric} (%)`,
        unit: "%",
        qty: formatDisplayPercent(percentValue),
      })

      if (row.metric === "TOTAL BS") {
        lineTotals.set(row.lineNumber, percentValue)
      }
    }

    totalPercent = calculateRawEepePercent(totalNumerator, totalDenominator)
  }

  return {
    section: {
      key: "eepe-manual",
      label: "EEPE Manual",
      description: "Data persentase BS manual EEPE TOTAL per line pada tanggal terpilih.",
      available: true,
      rowCount: detailRows.length,
      columns: ["Line", "Rasa", "Metric", "Persentase"],
      rows: sortByLineNumber(detailRows).map((row) => [formatLineLabel(row.lineNumber), row.rasa, row.metric, row.qty]),
      stats: [{ label: "Tanggal", value: targetCol === undefined ? "Tidak tersedia" : dateKey }],
    },
    lineTotals,
    totalPercent,
    dates,
  }
}

function buildEepePershiftSection(
  data: EepeManualPershiftSavedDocument | null,
  dateKey: string,
  preferredMonth?: number,
): { section: DailyAnalysisSection; dates: Set<string> } {
  const dates = new Set<string>()
  if (!data || data.aoa.length < 4) {
    return {
      section: {
        key: "eepe-manual-pershift",
        label: "EEPE Manual Pershift",
        description: "Detail BS manual EEPE per line, rasa, dan metric dengan susunan shift pada tanggal terpilih.",
        available: false,
        rowCount: 0,
        columns: getEepePershiftColumns(),
        rows: [],
        stats: [],
      },
      dates,
    }
  }

  const rawAoa = data.aoa
  const schema = resolveEepeManualSchema(rawAoa)
  const dateIndex = indexPivotDateColumns(rawAoa[0] ?? [], schema.dataStartCol, preferredMonth)
  for (const value of dateIndex.keys()) dates.add(value)
  const targetCol = dateIndex.get(dateKey)
  const detailRows = new Map<string, EepePershiftDetailRow>()
  const inputByShiftKey = new Map<string, number>()

  const ensureDetailRow = (lineNumber: number, rasa: string, metric: string): EepePershiftDetailRow => {
    const key = `${lineNumber}||${rasa}||${metric}`
    const existing = detailRows.get(key)
    if (existing) {
      return existing
    }

    const created: EepePershiftDetailRow = {
      lineNumber,
      rasa,
      metric,
      shift1: null,
      shift2: null,
      shift3: null,
      total: null,
      totalNumerator: 0,
      totalDenominator: 0,
    }
    detailRows.set(key, created)
    return created
  }

  const assignShiftValue = (row: EepePershiftDetailRow, shift: string, qty: CellValue) => {
    const normalizedShift = shift.trim().toUpperCase()

    if (normalizedShift === "1" || normalizedShift === "I") {
      row.shift1 = qty
      return
    }
    if (normalizedShift === "2" || normalizedShift === "II") {
      row.shift2 = qty
      return
    }
    if (normalizedShift === "3" || normalizedShift === "III") {
      row.shift3 = qty
      return
    }
    if (normalizedShift === "TOTAL" || normalizedShift === "") {
      row.total = qty
    }
  }

  if (targetCol !== undefined) {
    for (let rowIndex = schema.headerRows; rowIndex < rawAoa.length; rowIndex += 1) {
      const row = rawAoa[rowIndex] ?? []
      const lineNumber = normalizeLineNumber(row[schema.lineCol] ?? null)
      const rasa = schema.rasaCol === null ? "TOTAL" : normalizeText(row[schema.rasaCol] ?? null) || "TOTAL"
      const shift = schema.shiftCol === null ? "TOTAL" : normalizeText(row[schema.shiftCol] ?? null) || "TOTAL"
      const metric = normalizeEepeMetricKey(row[schema.metricCol] ?? null)
      const value = parseLocalizedNumber(row[targetCol] ?? null)

      if (lineNumber === null || metric !== "INPUT" || value === null) {
        continue
      }

      const shiftBucket = normalizeEepeShiftBucket(shift)
      const shiftKey = `${lineNumber}||${rasa.toUpperCase()}||${shiftBucket}`
      inputByShiftKey.set(shiftKey, value)
    }

    for (let rowIndex = schema.headerRows; rowIndex < rawAoa.length; rowIndex += 1) {
      const row = rawAoa[rowIndex] ?? []
      const lineNumber = normalizeLineNumber(row[schema.lineCol] ?? null)
      const rasa = schema.rasaCol === null ? "TOTAL" : normalizeText(row[schema.rasaCol] ?? null) || "TOTAL"
      const shift = schema.shiftCol === null ? "TOTAL" : normalizeText(row[schema.shiftCol] ?? null) || "TOTAL"
      const metric = normalizeEepeMetricKey(row[schema.metricCol] ?? null)
      const numerator = parseLocalizedNumber(row[targetCol] ?? null)

      if (lineNumber === null || !metric) continue
      if (metric === "INPUT" || metric === "OUTPUT") continue
      if (numerator === null || !EEPE_PERCENT_METRICS.has(metric)) continue

      const shiftBucket = normalizeEepeShiftBucket(shift)
      const shiftKey = `${lineNumber}||${rasa.toUpperCase()}||${shiftBucket}`

      const denominator = inputByShiftKey.get(shiftKey)
      const percentValue = calculateRawEepePercent(numerator, denominator ?? null)
      if (percentValue === null) continue

      const detailRow = ensureDetailRow(lineNumber, rasa, metric)
      assignShiftValue(detailRow, shiftBucket, formatDisplayPercent(percentValue))
      if (denominator !== undefined && Number.isFinite(denominator) && Math.abs(denominator) > 1e-9) {
        detailRow.totalNumerator += numerator
        detailRow.totalDenominator += denominator
      }
    }
  }

  const rows = Array.from(detailRows.values()).sort((left, right) => {
    if (left.lineNumber !== right.lineNumber) return left.lineNumber - right.lineNumber
    if (left.rasa !== right.rasa) return left.rasa.localeCompare(right.rasa)
    return left.metric.localeCompare(right.metric)
  }).map((row) => {
    if (row.total !== null && row.total !== "") {
      return row
    }

    const computedTotal = [row.shift1, row.shift2, row.shift3].reduce<number | null>((sum, value) => {
      const parsed = parseLocalizedNumber(value)
      if (parsed === null) {
        return sum
      }
      return (sum ?? 0) + parsed
    }, null)

    const computedPercentTotal = Math.abs(row.totalDenominator) > 1e-9
      ? formatDisplayPercent(calculateRawEepePercent(row.totalNumerator, row.totalDenominator))
      : computedTotal

    return {
      ...row,
      total: computedPercentTotal,
    }
  })

  return {
    section: {
      key: "eepe-manual-pershift",
      label: "EEPE Manual Pershift",
      description: "Detail BS manual EEPE per line, rasa, dan metric dengan susunan shift pada tanggal terpilih.",
      available: true,
      rowCount: rows.length,
      columns: getEepePershiftColumns(),
      rows: rows.map((row) => [
        formatLineLabel(row.lineNumber),
        row.rasa,
        row.metric,
        row.shift1,
        row.shift2,
        row.shift3,
        row.total,
      ]),
      stats: [{ label: "Tanggal", value: targetCol === undefined ? "Tidak tersedia" : dateKey }],
    },
    dates,
  }
}

function pushMapTotal(map: Map<number, number>, lineNumber: number, value: number | null): void {
  if (value === null || !Number.isFinite(value)) return
  map.set(lineNumber, (map.get(lineNumber) ?? 0) + value)
}

function buildOeeLineAggregate(rows: OeeDetailRow[]): OeeLineAggregate {
  const rejectTotals = new Map<number, number>()
  const actualOutputKgTotals = new Map<number, number>()
  const oeePercentTotals = new Map<number, number>()
  const rowsByLine = new Map<number, OeeDetailRow[]>()

  for (const row of rows) {
    pushMapTotal(rejectTotals, row.lineNumber, row.rejects)
    pushMapTotal(actualOutputKgTotals, row.lineNumber, row.actualOutputKg)
    const bucket = rowsByLine.get(row.lineNumber) ?? []
    bucket.push(row)
    rowsByLine.set(row.lineNumber, bucket)
  }

  for (const [lineNumber, lineRows] of rowsByLine.entries()) {
    const aggregate = aggregateOeeEntrySemanticRows(
      lineRows.map((row) => ({
        dateKey: "",
        lineNumber: row.lineNumber,
        shift: row.shift,
        regu: row.regu,
        item: row.item,
        rejects: row.rejects,
        actualOutputKg: row.actualOutputKg,
        goodOutputKg: row.goodOutputKg,
        calendarTime: row.calendarTime,
        noOrder: row.noOrder,
        breakTime: row.breakTime,
        maintenance: row.maintenance,
        trial: row.trial,
        setUp: row.setUp,
        changeOver: row.changeOver,
        shutDown: row.shutDown,
        machineDowntime: row.machineDowntime,
        productionDowntime: row.productionDowntime,
        materialDowntime: row.materialDowntime,
        otherDowntime: row.otherDowntime,
        standardOutputKg: row.standardOutputKg,
        rawOee: row.rawOee,
      }))
    )
    if (aggregate.oeePercent !== null) {
      oeePercentTotals.set(lineNumber, aggregate.oeePercent)
    }
  }

  const totalAggregate = aggregateOeeEntrySemanticRows(
    rows.map((row) => ({
      dateKey: "",
      lineNumber: row.lineNumber,
      shift: row.shift,
      regu: row.regu,
      item: row.item,
      rejects: row.rejects,
      actualOutputKg: row.actualOutputKg,
      goodOutputKg: row.goodOutputKg,
      calendarTime: row.calendarTime,
      noOrder: row.noOrder,
      breakTime: row.breakTime,
      maintenance: row.maintenance,
      trial: row.trial,
      setUp: row.setUp,
      changeOver: row.changeOver,
      shutDown: row.shutDown,
      machineDowntime: row.machineDowntime,
      productionDowntime: row.productionDowntime,
      materialDowntime: row.materialDowntime,
      otherDowntime: row.otherDowntime,
      standardOutputKg: row.standardOutputKg,
      rawOee: row.rawOee,
    }))
  )

  return {
    rejectTotals,
    actualOutputKgTotals,
    oeePercentTotals,
    totalOeePercent: totalAggregate.oeePercent,
  }
}

function resolveLhpPershiftSchema(aoa: CellValue[][]): { headerRows: number; dataStartCol: number } | null {
  const headerRowIndex = aoa.findIndex((row) => {
    return ["LINE", "SHIFT", "SOURCE", "ITEM NO", "ITEM"].every(
      (token, index) => normalizeText(row[index] ?? null).toUpperCase() === token,
    )
  })

  if (headerRowIndex < 0) {
    return null
  }

  return {
    headerRows: headerRowIndex + 1,
    dataStartCol: 5,
  }
}

function buildLhpPershiftSection(
  data: LhpInputFgPershiftSavedDocument | null,
  dateKey: string,
  preferredMonth?: number,
): { section: DailyAnalysisSection; dates: Set<string> } {
  const dates = new Set<string>()

  if (!data || data.aoa.length < 4) {
    return {
      section: {
        key: "lhp-pershift",
        label: "LHP Input FG Pershift",
        description: "Detail output LHP per item dengan susunan source dan shift seperti workbook asli.",
        available: false,
        rowCount: 0,
        columns: getLhpPershiftWorkbookColumns(),
        rows: [],
        stats: [],
      },
      dates,
    }
  }

  const schema = resolveLhpPershiftSchema(data.aoa)
  if (!schema) {
    return {
      section: {
        key: "lhp-pershift",
        label: "LHP Input FG Pershift",
        description: "Detail output LHP per item dengan susunan source dan shift seperti workbook asli.",
        available: true,
        rowCount: 0,
        columns: getLhpPershiftWorkbookColumns(),
        rows: [],
        stats: [{ label: "Status", value: "Struktur tidak dikenali" }],
      },
      dates,
    }
  }

  const dateIndex = indexPivotDateColumns(data.aoa[0] ?? [], schema.dataStartCol, preferredMonth)
  for (const value of dateIndex.keys()) dates.add(value)
  const targetCol = dateIndex.get(dateKey)
  const detailRows = new Map<string, LhpPershiftDetailRow>()

  const ensureDetailRow = (lineNumber: number, itemNo: string, item: string): LhpPershiftDetailRow => {
    const key = `${lineNumber}||${itemNo}||${item}`
    const existing = detailRows.get(key)
    if (existing) {
      return existing
    }

    const created: LhpPershiftDetailRow = {
      lineNumber,
      itemNo,
      item,
      combinedShift1: null,
      combinedShift2: null,
      combinedShift3: null,
      combinedTotal: null,
      fgShift1: null,
      fgShift2: null,
      fgShift3: null,
      fgTotal: null,
      pengerjaanWipShift1: null,
      pengerjaanWipShift2: null,
      pengerjaanWipShift3: null,
      pengerjaanWipTotal: null,
    }
    detailRows.set(key, created)
    return created
  }

  const assignShiftValue = (row: LhpPershiftDetailRow, source: string, shift: string, qtyNumber: number) => {
    const normalizedSource = normalizeText(source).toUpperCase()

    if (normalizedSource === "FG + PENGERJAAN WIP") {
      if (shift === "1") row.combinedShift1 = qtyNumber
      if (shift === "2") row.combinedShift2 = qtyNumber
      if (shift === "3") row.combinedShift3 = qtyNumber
      row.combinedTotal = [row.combinedShift1, row.combinedShift2, row.combinedShift3].reduce<number>(
        (sum, value) => sum + (value ?? 0),
        0,
      )
      return
    }

    if (normalizedSource === "FG") {
      if (shift === "1") row.fgShift1 = qtyNumber
      if (shift === "2") row.fgShift2 = qtyNumber
      if (shift === "3") row.fgShift3 = qtyNumber
      row.fgTotal = [row.fgShift1, row.fgShift2, row.fgShift3].reduce<number>(
        (sum, value) => sum + (value ?? 0),
        0,
      )
      return
    }

    if (normalizedSource === "PENGERJAAN WIP" || normalizedSource === "WIP") {
      if (shift === "1") row.pengerjaanWipShift1 = qtyNumber
      if (shift === "2") row.pengerjaanWipShift2 = qtyNumber
      if (shift === "3") row.pengerjaanWipShift3 = qtyNumber
      row.pengerjaanWipTotal = [row.pengerjaanWipShift1, row.pengerjaanWipShift2, row.pengerjaanWipShift3].reduce<number>(
        (sum, value) => sum + (value ?? 0),
        0,
      )
    }
  }

  if (targetCol !== undefined) {
    for (let rowIndex = schema.headerRows; rowIndex < data.aoa.length; rowIndex += 1) {
      const row = data.aoa[rowIndex] ?? []
      const lineNumber = normalizeLineNumber(row[0] ?? null)
      const shift = normalizeText(row[1] ?? null)
      const source = normalizeText(row[2] ?? null)
      const itemNo = normalizeText(row[3] ?? null)
      const item = normalizeText(row[4] ?? null)
      const qty = row[targetCol] ?? null
      const qtyNumber = parseLocalizedNumber(qty)

      if (lineNumber === null || !shift || !source || !itemNo || !item) continue
      if (qtyNumber === null || Math.abs(qtyNumber) < 1e-9) continue

      const detailRow = ensureDetailRow(lineNumber, itemNo, item)
      assignShiftValue(detailRow, source, shift, qtyNumber)
    }
  }

  const rows = Array.from(detailRows.values()).sort((left, right) => {
    if (left.lineNumber !== right.lineNumber) return left.lineNumber - right.lineNumber
    if (left.itemNo !== right.itemNo) return left.itemNo.localeCompare(right.itemNo)
    return left.item.localeCompare(right.item)
  })

  return {
    section: {
      key: "lhp-pershift",
      label: "LHP Input FG Pershift",
      description: "Detail output LHP per item dengan susunan source dan shift seperti workbook asli.",
      available: true,
      rowCount: rows.length,
      columns: getLhpPershiftWorkbookColumns(),
      rows: rows.map((row) => [
        formatLineLabel(row.lineNumber),
        row.itemNo,
        row.item,
        row.combinedShift1,
        row.combinedShift2,
        row.combinedShift3,
        row.combinedTotal,
        row.fgShift1,
        row.fgShift2,
        row.fgShift3,
        row.fgTotal,
        row.pengerjaanWipShift1,
        row.pengerjaanWipShift2,
        row.pengerjaanWipShift3,
        row.pengerjaanWipTotal,
      ]),
      stats: [
        { label: "Tanggal", value: targetCol === undefined ? "Tidak tersedia" : dateKey },
        { label: "Rows", value: String(rows.length) },
      ],
    },
    dates,
  }
}

function buildOeeSection(
  data: OeeEntrySavedDocument | null,
  dateKey: string,
  preferredMonth?: number,
) : { section: DailyAnalysisSection; lineRejectTotals: Map<number, number>; lineActualOutputKgTotals: Map<number, number>; lineOeePercentTotals: Map<number, number>; totalOeePercent: number | null; dates: Set<string> } {
  const dates = new Set<string>()
  if (!data || data.aoa.length < 2) {
    return {
      section: { key: "oee-entry", label: "OEE Entry", description: "Data OEE Entry per line/shift/regu pada tanggal terpilih.", available: false, rowCount: 0, columns: ["Line", "Shift", "Regu", "Item", "Rejects", "Actual Output Kg", "Good Output Kg", "OEE %"], rows: [], stats: [] },
      lineRejectTotals: new Map(),
      lineActualOutputKgTotals: new Map(),
      lineOeePercentTotals: new Map(),
      totalOeePercent: null,
      dates,
    }
  }

  const semanticRows = parseOeeEntrySemanticRows(data.aoa, preferredMonth)
  for (const row of semanticRows) {
    dates.add(row.dateKey)
  }

  if (semanticRows.length === 0) {
    return {
      section: { key: "oee-entry", label: "OEE Entry", description: "Data OEE Entry per line/shift/regu pada tanggal terpilih.", available: true, rowCount: 0, columns: ["Line", "Shift", "Regu", "Item", "Rejects", "Actual Output Kg", "Good Output Kg", "OEE %"], rows: [], stats: [{ label: "Status", value: "Struktur tidak dikenali" }] },
      lineRejectTotals: new Map(),
      lineActualOutputKgTotals: new Map(),
      lineOeePercentTotals: new Map(),
      totalOeePercent: null,
      dates,
    }
  }

  const detailRows: OeeDetailRow[] = semanticRows
    .filter((row) => row.dateKey === dateKey)
    .map((row) => ({
      lineNumber: row.lineNumber,
      shift: row.shift,
      regu: row.regu,
      item: row.item,
      rejects: row.rejects,
      actualOutputKg: row.actualOutputKg,
      goodOutputKg: row.goodOutputKg,
      oeePercent: computeOeeMetricsFromRowLike(row).oeePercent ?? row.rawOee,
      calendarTime: row.calendarTime,
      noOrder: row.noOrder,
      breakTime: row.breakTime,
      maintenance: row.maintenance,
      trial: row.trial,
      setUp: row.setUp,
      changeOver: row.changeOver,
      shutDown: row.shutDown,
      machineDowntime: row.machineDowntime,
      productionDowntime: row.productionDowntime,
      materialDowntime: row.materialDowntime,
      otherDowntime: row.otherDowntime,
      standardOutputKg: row.standardOutputKg,
      rawOee: row.rawOee,
    }))

  const aggregate = buildOeeLineAggregate(detailRows)

  return {
    section: {
      key: "oee-entry",
      label: "OEE Entry",
      description: "Data OEE Entry per line/shift/regu pada tanggal terpilih.",
      available: true,
      rowCount: detailRows.length,
      columns: ["Line", "Shift", "Regu", "Item", "Rejects", "Actual Output Kg", "Good Output Kg", "OEE %"],
      rows: sortByLineNumber(detailRows).map((row) => [formatLineLabel(row.lineNumber), row.shift, row.regu, row.item, row.rejects, row.actualOutputKg, row.goodOutputKg, row.oeePercent]),
      stats: [
        { label: "Tanggal", value: detailRows.length > 0 ? dateKey : dates.has(dateKey) ? dateKey : "Tidak tersedia" },
        { label: "Baris OEE", value: String(detailRows.length) },
      ],
    },
    lineRejectTotals: aggregate.rejectTotals,
    lineActualOutputKgTotals: aggregate.actualOutputKgTotals,
    lineOeePercentTotals: aggregate.oeePercentTotals,
    totalOeePercent: aggregate.totalOeePercent,
    dates,
  }
}

function buildDowntimeSection(
  documents: DowntimeSavedDocument[],
  dateKey: string,
): { section: DailyAnalysisSection; lineTotals: Map<number, number>; dates: Set<string> } {
  const allRows = buildDowntimeProcessingRows(documents)
  const dates = new Set(allRows.map((row) => row.dateKey))
  const rows = allRows.filter((row) => row.dateKey === dateKey)
  const lineTotals = new Map<number, number>()
  for (const row of rows) {
    lineTotals.set(row.line, (lineTotals.get(row.line) ?? 0) + row.lineStopMinutes)
  }

  return {
    section: {
      key: "downtime",
      label: "Downtime",
      description: "Event downtime dan stop line pada tanggal terpilih.",
      available: documents.length > 0,
      rowCount: rows.length,
      columns: ["Sheet", "Line", "Shift", "Kode", "Mesin", "Stop Line", "Keterangan"],
      rows: sortByLineNumber(rows.map((row) => ({ ...row, lineNumber: row.line }))).map((row) => [row.sheetName, formatLineLabel(row.line), row.shift, row.kodeDowntime, row.noMesin, row.lineStopMinutes, row.keterangan]),
      stats: [
        { label: "Tanggal", value: rows.length > 0 ? dateKey : dates.has(dateKey) ? dateKey : "Tidak tersedia" },
        { label: "Total Stop", value: String(rows.reduce((sum, row) => sum + row.lineStopMinutes, 0)) },
      ],
    },
    lineTotals,
    dates,
  }
}

function getNumberOrNull(map: Map<number, number>, lineNumber: number): number | null {
  const value = map.get(lineNumber)
  return value === undefined ? null : value
}

function unionLineNumbers(maps: Map<number, number>[], activeLineNumbers: Set<number>): number[] {
  const values = new Set<number>()
  for (const line of activeLineNumbers) values.add(line)
  for (const map of maps) {
    for (const line of map.keys()) values.add(line)
  }
  return Array.from(values).sort((left, right) => left - right)
}

function buildSummaryCards(
  lines: DailyAnalysisLineSummary[],
  availability: Record<DailyAnalysisSourceKey, boolean>,
  bpTotalPercent: number | null,
  eepeTotalPercent: number | null,
  oeeTotalPercent: number | null,
): DailyAnalysisMetricCard[] {
  const sumField = (selector: (line: DailyAnalysisLineSummary) => number | null): number | null => {
    let found = false
    let total = 0
    for (const line of lines) {
      const value = selector(line)
      if (value === null) continue
      found = true
      total += value
    }
    return found ? total : null
  }

  return [
    { key: "sources", label: "Sumber Tersedia", value: Object.values(availability).filter(Boolean).length, unit: "/ 8" },
    { key: "rp-awal", label: "Total RP Awal", value: sumField((line) => line.rpAwalPlan), unit: "qty" },
    { key: "rp-update", label: "Total RP Update", value: sumField((line) => line.rpUpdatePlan), unit: "qty" },
    { key: "lhp", label: "Total LHP", value: sumField((line) => line.lhpActual), unit: "qty" },
    { key: "bp", label: "Total BS BP", value: bpTotalPercent, unit: "%" },
    { key: "eepe", label: "Total BS EEPE", value: eepeTotalPercent, unit: "%" },
    { key: "oee", label: "Total Reject OEE", value: sumField((line) => line.oeeRejects), unit: "qty" },
    { key: "oee-output", label: "Actual Output OEE", value: sumField((line) => line.oeeActualOutputKg), unit: "kg" },
    { key: "oee-percent", label: "OEE Total %", value: oeeTotalPercent, unit: "%" },
    { key: "downtime", label: "Total Downtime", value: sumField((line) => line.downtimeMinutes), unit: "menit" },
  ]
}

export function buildDailyAnalysisSnapshot({
  monthKey,
  dateKey,
  activeLineNumbers,
  rpAwalData,
  rpUpdateData,
  lhpData,
  lhpPershiftData,
  itemMappings,
  pvaCutoffDay,
  bpData,
  eepeManualData,
  eepeManualPershiftData,
  oeeEntryData,
  downtimeDocuments,
}: BuildDailyAnalysisSnapshotParams): DailyAnalysisSnapshot {
  const preferredMonth = parseMonthFromMonthKey(monthKey)
  const pva = buildDailyPvaSection(
    rpAwalData?.aoa ?? null,
    rpUpdateData?.aoa ?? null,
    lhpData?.aoa ?? null,
    itemMappings,
    dateKey,
    monthKey,
    pvaCutoffDay,
  )
  const bp = buildBpSections(bpData, dateKey, preferredMonth)
  const lhpPershift = buildLhpPershiftSection(lhpPershiftData, dateKey, preferredMonth)
  const eepe = buildEepeSection(eepeManualData, dateKey, preferredMonth)
  const eepePershift = buildEepePershiftSection(eepeManualPershiftData, dateKey, preferredMonth)
  const oee = buildOeeSection(oeeEntryData, dateKey, preferredMonth)
  const downtime = buildDowntimeSection(downtimeDocuments, dateKey)

  const availability: Record<DailyAnalysisSourceKey, boolean> = {
    "rp-awal": Boolean(rpAwalData),
    "rp-update": Boolean(rpUpdateData),
    lhp: Boolean(lhpData),
    "lhp-pershift": Boolean(lhpPershiftData),
    bp: Boolean(bpData),
    "eepe-manual": Boolean(eepeManualData),
    "oee-entry": Boolean(oeeEntryData),
    downtime: downtimeDocuments.length > 0,
  }

  const availableDates = Array.from(
    new Set([...pva.dates, ...lhpPershift.dates, ...bp.dates, ...eepe.dates, ...eepePershift.dates, ...oee.dates, ...downtime.dates])
  ).sort((left, right) => left.localeCompare(right))

  const lineNumbers = unionLineNumbers(
    [
      pva.awalLineTotals,
      pva.updateLineTotals,
      pva.actualLineTotals,
      bp.lineTotals,
      eepe.lineTotals,
      oee.lineRejectTotals,
      oee.lineActualOutputKgTotals,
      oee.lineOeePercentTotals,
      downtime.lineTotals,
    ],
    activeLineNumbers,
  )

  const lines = lineNumbers.map((lineNumber) => ({
    lineNumber,
    lineLabel: formatLineLabel(lineNumber),
    rpAwalPlan: getNumberOrNull(pva.awalLineTotals, lineNumber),
    rpUpdatePlan: getNumberOrNull(pva.updateLineTotals, lineNumber),
    lhpActual: getNumberOrNull(pva.actualLineTotals, lineNumber),
    bpTotalBs: getNumberOrNull(bp.lineTotals, lineNumber),
    eepeTotalBs: getNumberOrNull(eepe.lineTotals, lineNumber),
    oeeRejects: getNumberOrNull(oee.lineRejectTotals, lineNumber),
    oeeActualOutputKg: getNumberOrNull(oee.lineActualOutputKgTotals, lineNumber),
    oeePercent: getNumberOrNull(oee.lineOeePercentTotals, lineNumber),
    downtimeMinutes: getNumberOrNull(downtime.lineTotals, lineNumber),
  }))

  return {
    dateKey,
    monthKey,
    availableDates,
    availableSourceCount: Object.values(availability).filter(Boolean).length,
    availability,
    summaryCards: buildSummaryCards(lines, availability, bp.totalPercent, eepe.totalPercent, oee.totalOeePercent),
    lines,
    sections: [pva.section, lhpPershift.section, bp.totalSection, bp.gramasiSection, eepe.section, eepePershift.section, oee.section, downtime.section],
  }
}

interface DateRangeAggregationState {
  rpAwalLineTotals: Map<number, number>
  rpUpdateLineTotals: Map<number, number>
  lhpLineTotals: Map<number, number>
  bpLineNumerator: Map<number, number>
  bpLineDenominator: Map<number, number>
  bpTotalNumerator: number
  bpTotalDenominator: number
  eepeLineNumerator: Map<number, number>
  eepeLineDenominator: Map<number, number>
  eepeTotalNumerator: number
  eepeTotalDenominator: number
  oeeRejectLineTotals: Map<number, number>
  oeeOutputKgLineTotals: Map<number, number>
  oeeLineCalendarTime: Map<number, number>
  oeeLineOperatingTime: Map<number, number>
  oeeLineNetOperatingTime: Map<number, number>
  oeeLineStandardOutputKg: Map<number, number>
  oeeLineActualOutputKg: Map<number, number>
  oeeLineGoodOutputKg: Map<number, number>
  oeeTotalCalendarTime: number
  oeeTotalOperatingTime: number
  oeeTotalNetOperatingTime: number
  oeeTotalStandardOutputKg: number
  oeeTotalActualOutputKg: number
  oeeTotalGoodOutputKg: number
  downtimeLineTotals: Map<number, number>
  allDates: Set<string>
  sourceAvailability: Record<DailyAnalysisSourceKey, boolean>
  lineNumbers: Set<number>
}

function initAggregationState(): DateRangeAggregationState {
  return {
    rpAwalLineTotals: new Map(),
    rpUpdateLineTotals: new Map(),
    lhpLineTotals: new Map(),
    bpLineNumerator: new Map(),
    bpLineDenominator: new Map(),
    bpTotalNumerator: 0,
    bpTotalDenominator: 0,
    eepeLineNumerator: new Map(),
    eepeLineDenominator: new Map(),
    eepeTotalNumerator: 0,
    eepeTotalDenominator: 0,
    oeeRejectLineTotals: new Map(),
    oeeOutputKgLineTotals: new Map(),
    oeeLineCalendarTime: new Map(),
    oeeLineOperatingTime: new Map(),
    oeeLineNetOperatingTime: new Map(),
    oeeLineStandardOutputKg: new Map(),
    oeeLineActualOutputKg: new Map(),
    oeeLineGoodOutputKg: new Map(),
    oeeTotalCalendarTime: 0,
    oeeTotalOperatingTime: 0,
    oeeTotalNetOperatingTime: 0,
    oeeTotalStandardOutputKg: 0,
    oeeTotalActualOutputKg: 0,
    oeeTotalGoodOutputKg: 0,
    downtimeLineTotals: new Map(),
    allDates: new Set(),
    sourceAvailability: {
      "rp-awal": false,
      "rp-update": false,
      lhp: false,
      "lhp-pershift": false,
      bp: false,
      "eepe-manual": false,
      "oee-entry": false,
      downtime: false,
    },
    lineNumbers: new Set(),
  }
}

function accumulateAggregationState(
  state: DateRangeAggregationState,
  daily: DailyAnalysisSnapshot,
  dailyOeeData: OeeEntrySavedDocument | null,
  preferredMonth: number | undefined,
): void {
  const { dateKey, availability, lines } = daily

  state.allDates.add(dateKey)

  for (const [key, value] of Object.entries(availability)) {
    if (value) {
      state.sourceAvailability[key as DailyAnalysisSourceKey] = true
    }
  }

  for (const line of lines) {
    state.lineNumbers.add(line.lineNumber)

    pushMapTotal(state.rpAwalLineTotals, line.lineNumber, line.rpAwalPlan)
    pushMapTotal(state.rpUpdateLineTotals, line.lineNumber, line.rpUpdatePlan)
    pushMapTotal(state.lhpLineTotals, line.lineNumber, line.lhpActual)
    pushMapTotal(state.downtimeLineTotals, line.lineNumber, line.downtimeMinutes)
    pushMapTotal(state.oeeRejectLineTotals, line.lineNumber, line.oeeRejects)
    pushMapTotal(state.oeeOutputKgLineTotals, line.lineNumber, line.oeeActualOutputKg)
  }

  for (const section of daily.sections) {
    if (section.key === "bp-total" && section.available) {
      for (const row of section.rows) {
        const lineLabel = String(row[0] ?? "").trim()
        const lineNumber = normalizeLineNumber(lineLabel)
        if (lineNumber === null) continue
        const percentStr = String(row[3] ?? "").replace("%", "").trim()
        const percentValue = parsePercentNumber(percentStr)
        if (percentValue !== null) {
          state.bpLineNumerator.set(lineNumber, (state.bpLineNumerator.get(lineNumber) ?? 0) + percentValue)
          state.bpLineDenominator.set(lineNumber, (state.bpLineDenominator.get(lineNumber) ?? 0) + 100)
        }
      }
      const overallStat = section.stats.find((s) => s.label === "Total %")
      if (overallStat) {
        const val = parsePercentNumber(overallStat.value)
        if (val !== null) {
          state.bpTotalNumerator += val
          state.bpTotalDenominator += 100
        }
      }
    }

    if (section.key === "eepe-manual" && section.available) {
      for (const row of section.rows) {
        const lineLabel = String(row[0] ?? "").trim()
        const lineNumber = normalizeLineNumber(lineLabel)
        if (lineNumber === null) continue
        const percentStr = String(row[3] ?? "").replace("%", "").trim()
        const percentValue = parsePercentNumber(percentStr)
        if (percentValue !== null) {
          state.eepeLineNumerator.set(lineNumber, (state.eepeLineNumerator.get(lineNumber) ?? 0) + percentValue)
          state.eepeLineDenominator.set(lineNumber, (state.eepeLineDenominator.get(lineNumber) ?? 0) + 100)
        }
      }
    }
  }

  if (dailyOeeData && dailyOeeData.aoa.length >= 2) {
    const semanticRows = parseOeeEntrySemanticRows(dailyOeeData.aoa, preferredMonth)
    const dateRows = semanticRows.filter((row) => row.dateKey === dateKey)
    for (const row of dateRows) {
      const metrics = computeOeeMetricsFromRowLike(row)
      pushMapTotal(state.oeeLineCalendarTime, row.lineNumber, row.calendarTime)
      if (metrics.availabilityRate !== null) {
        const existing = state.oeeLineOperatingTime.get(row.lineNumber) ?? 0
        state.oeeLineOperatingTime.set(row.lineNumber, existing + metrics.availabilityRate)
      }
      pushMapTotal(state.oeeLineStandardOutputKg, row.lineNumber, row.standardOutputKg)
      pushMapTotal(state.oeeLineActualOutputKg, row.lineNumber, row.actualOutputKg)
      pushMapTotal(state.oeeLineGoodOutputKg, row.lineNumber, row.goodOutputKg)

      state.oeeTotalCalendarTime += row.calendarTime ?? 0
      state.oeeTotalOperatingTime += metrics.availabilityRate ?? 0
      state.oeeTotalStandardOutputKg += row.standardOutputKg ?? 0
      state.oeeTotalActualOutputKg += row.actualOutputKg ?? 0
      state.oeeTotalGoodOutputKg += row.goodOutputKg ?? 0
    }
  }
}

function buildAggregatedLineSummaries(state: DateRangeAggregationState): DailyAnalysisLineSummary[] {
  const lineNumbers = Array.from(state.lineNumbers).sort((a, b) => a - b)

  return lineNumbers.map((lineNumber) => {
    const bpNumerator = state.bpLineNumerator.get(lineNumber) ?? 0
    const bpDenominator = state.bpLineDenominator.get(lineNumber) ?? 0
    const bpPercent = bpDenominator > 0 ? (bpNumerator / bpDenominator) * 100 : null

    const eepeNumerator = state.eepeLineNumerator.get(lineNumber) ?? 0
    const eepeDenominator = state.eepeLineDenominator.get(lineNumber) ?? 0
    const eepePercent = eepeDenominator > 0 ? (eepeNumerator / eepeDenominator) * 100 : null

    const calendarTime = state.oeeLineCalendarTime.get(lineNumber) ?? 0
    const operatingTime = state.oeeLineOperatingTime.get(lineNumber) ?? 0
    const availability = calendarTime > 0 ? (operatingTime / calendarTime) * 100 : 0

    const standardOutput = state.oeeLineStandardOutputKg.get(lineNumber) ?? 0
    const actualOutput = state.oeeLineActualOutputKg.get(lineNumber) ?? 0
    const performance = standardOutput > 0 ? (actualOutput / standardOutput) * 100 : 0

    const goodOutput = state.oeeLineGoodOutputKg.get(lineNumber) ?? 0
    const quality = actualOutput > 0 ? (goodOutput / actualOutput) * 100 : 0

    const oeePercent = (availability * performance * quality) / 10000

    return {
      lineNumber,
      lineLabel: formatLineLabel(lineNumber),
      rpAwalPlan: getNumberOrNull(state.rpAwalLineTotals, lineNumber),
      rpUpdatePlan: getNumberOrNull(state.rpUpdateLineTotals, lineNumber),
      lhpActual: getNumberOrNull(state.lhpLineTotals, lineNumber),
      bpTotalBs: bpPercent,
      eepeTotalBs: eepePercent,
      oeeRejects: getNumberOrNull(state.oeeRejectLineTotals, lineNumber),
      oeeActualOutputKg: getNumberOrNull(state.oeeOutputKgLineTotals, lineNumber),
      oeePercent: oeePercent > 0 ? oeePercent : null,
      downtimeMinutes: getNumberOrNull(state.downtimeLineTotals, lineNumber),
    }
  })
}

function buildAggregatedSections(
  allDailySections: DailyAnalysisSection[][],
): DailyAnalysisSection[] {
  const sectionKeys: DailyAnalysisSectionKey[] = [
    "plan-vs-actual",
    "lhp-pershift",
    "bp-total",
    "bp-gramasi",
    "eepe-manual",
    "eepe-manual-pershift",
    "oee-entry",
    "downtime",
  ]

  const sectionLabels: Partial<Record<DailyAnalysisSectionKey, string>> = {
    "plan-vs-actual": "Plan vs Actual",
    "lhp-pershift": "LHP Input FG Pershift",
    "bp-total": "BP Rekap BS (Total)",
    "bp-gramasi": "BP Rekap BS (Per Gramasi)",
    "eepe-manual": "EEPE Manual",
    "eepe-manual-pershift": "EEPE Manual Pershift",
    "oee-entry": "OEE Entry",
    downtime: "Downtime",
  }

  const sectionDescriptions: Partial<Record<DailyAnalysisSectionKey, string>> = {
    "plan-vs-actual": "Perbandingan RP Awal, RP Update, dan LHP untuk rentang tanggal terpilih.",
    "lhp-pershift": "Detail output LHP per item dengan susunan source dan shift.",
    "bp-total": "Persentase total BS Packing per line untuk rentang tanggal.",
    "bp-gramasi": "Persentase BS Packing per gramasi untuk rentang tanggal.",
    "eepe-manual": "Data persentase BS manual EEPE TOTAL per line untuk rentang tanggal.",
    "eepe-manual-pershift": "Detail BS manual EEPE per line, rasa, dan metric dengan susunan shift.",
    "oee-entry": "Data OEE Entry per line/shift/regu untuk rentang tanggal.",
    downtime: "Event downtime dan stop line untuk rentang tanggal.",
  }

  return sectionKeys.map((key) => {
    const allRows: CellValue[][] = []
    let hasData = false
    const allStats: DailyAnalysisSectionStat[] = []

    for (const dailySections of allDailySections) {
      const section = dailySections.find((s) => s.key === key)
      if (!section) continue
      if (section.available) hasData = true

      const dateKey = section.stats.find((s) => s.label === "Tanggal")?.value ?? ""

      if (section.columns.length > 0) {
        for (const row of section.rows) {
          allRows.push([dateKey, ...row])
        }
      }

      for (const stat of section.stats) {
        if (!allStats.some((s) => s.label === stat.label)) {
          allStats.push(stat)
        }
      }
    }

    const baseSection = allDailySections[0]?.find((s) => s.key === key)
    const baseColumns = baseSection?.columns ?? []
    const label = sectionLabels[key] ?? key
    const description = sectionDescriptions[key] ?? key

    return {
      key,
      label,
      description,
      available: hasData,
      rowCount: allRows.length,
      columns: baseColumns.length > 0 ? ["Tanggal", ...baseColumns] : ["Tanggal"],
      rows: allRows,
      stats: allStats,
    }
  })
}

export function buildDateRangeAnalysisSnapshot({
  startDateKey,
  endDateKey,
  monthKey,
  activeLineNumbers,
  rpAwalData,
  rpUpdateData,
  lhpData,
  lhpPershiftData,
  itemMappings,
  pvaCutoffDay,
  bpData,
  eepeManualData,
  eepeManualPershiftData,
  oeeEntryData,
  downtimeDocuments,
}: BuildDateRangeAnalysisSnapshotParams): DateRangeAnalysisSnapshot {
  const preferredMonth = parseMonthFromMonthKey(monthKey)
  const state = initAggregationState()
  const allDailySections: DailyAnalysisSection[][] = []

  const datesInRange = getDatesInRange(startDateKey, endDateKey)

  for (const dateKey of datesInRange) {
    const daily = buildDailyAnalysisSnapshot({
      monthKey,
      dateKey,
      activeLineNumbers,
      rpAwalData,
      rpUpdateData,
      lhpData,
      lhpPershiftData,
      itemMappings,
      pvaCutoffDay,
      bpData,
      eepeManualData,
      eepeManualPershiftData,
      oeeEntryData,
      downtimeDocuments,
    })

    accumulateAggregationState(state, daily, oeeEntryData, preferredMonth)
    allDailySections.push(daily.sections)
  }

  const lines = buildAggregatedLineSummaries(state)

  const bpTotalPercent = state.bpTotalDenominator > 0
    ? (state.bpTotalNumerator / state.bpTotalDenominator) * 100
    : null

  const eepeTotalPercent = state.eepeTotalDenominator > 0
    ? (state.eepeTotalNumerator / state.eepeTotalDenominator) * 100
    : null

  const oeeAvailability = state.oeeTotalCalendarTime > 0
    ? (state.oeeTotalOperatingTime / state.oeeTotalCalendarTime) * 100
    : 0
  const oeePerformance = state.oeeTotalStandardOutputKg > 0
    ? (state.oeeTotalActualOutputKg / state.oeeTotalStandardOutputKg) * 100
    : 0
  const oeeQuality = state.oeeTotalActualOutputKg > 0
    ? (state.oeeTotalGoodOutputKg / state.oeeTotalActualOutputKg) * 100
    : 0
  const oeeTotalPercent = (oeeAvailability * oeePerformance * oeeQuality) / 10000

  const sections = buildAggregatedSections(allDailySections)

  return {
    startDateKey,
    endDateKey,
    monthKey,
    availableDates: Array.from(state.allDates).sort((a, b) => a.localeCompare(b)),
    availableSourceCount: Object.values(state.sourceAvailability).filter(Boolean).length,
    availability: state.sourceAvailability,
    summaryCards: buildSummaryCards(lines, state.sourceAvailability, bpTotalPercent, eepeTotalPercent, oeeTotalPercent > 0 ? oeeTotalPercent : null),
    lines,
    sections,
  }
}

function getDatesInRange(startKey: string, endKey: string): string[] {
  const dates: string[] = []
  const start = parseDateKey(startKey)
  const end = parseDateKey(endKey)
  if (!start || !end) return [startKey]

  const startDate = new Date(start)
  const endDate = new Date(end)
  const current = new Date(startDate)
  while (current <= endDate) {
    dates.push(
      `${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, "0")}-${String(current.getDate()).padStart(2, "0")}`
    )
    current.setDate(current.getDate() + 1)
  }
  return dates
}
