import type { BpRekapBsSavedDocument } from "@/features/production-flow/data/bp-rekap-bs-firestore"
import type { DowntimeSavedDocument } from "@/features/production-flow/data/downtime-firestore"
import type { EepeManualSavedDocument } from "@/features/production-flow/data/eepe-manual-monthly-firestore"
import type { ItemMappingByLine } from "@/features/production-flow/data/item-mapping-by-line-firestore"
import type { LhpInputFgSavedDocument } from "@/features/production-flow/data/lhp-input-fg-firestore"
import { buildPlanVsActualAoaDualPlan } from "@/features/production-flow/data/plan-vs-actual-builder"
import type { OeeEntrySavedDocument } from "@/features/production-flow/data/oee-entry-firestore"
import type { RpWaferAwalSavedDocument } from "@/features/production-flow/data/rp-wafer-awal-firestore"
import type { RpWaferSavedDocument } from "@/features/production-flow/data/rp-wafer-firestore"
import { injectBpAggregateRows, normalizeBpPercentRows } from "@/features/production-flow/ui/lib/bp-bs-processing"
import { buildDowntimeProcessingRows } from "@/features/production-flow/ui/lib/downtime-processing"
import {
  injectEepeManualAllLinesTotalRows,
  injectEepeManualPercentRows,
  resolveEepeManualSchema,
} from "@/features/production-flow/ui/lib/eepe-manual-bs-processing"
import { buildPlanVsActualDisplayModel, getPvaMetaCount } from "@/features/production-flow/ui/lib/plan-vs-actual-display"
import type { CellValue } from "@/features/production-flow/ui/lib/dashboard-utils"

export type DailyAnalysisSourceKey =
  | "rp-awal"
  | "rp-update"
  | "lhp"
  | "bp"
  | "eepe-manual"
  | "oee-entry"
  | "downtime"

export type DailyAnalysisSectionKey = DailyAnalysisSourceKey | "plan-vs-actual"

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
  oeeActualOutput: number | null
  oeeAverage: number | null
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

interface BuildDailyAnalysisSnapshotParams {
  monthKey: string
  dateKey: string
  activeLineNumbers: Set<number>
  rpAwalData: RpWaferAwalSavedDocument | null
  rpUpdateData: RpWaferSavedDocument | null
  lhpData: LhpInputFgSavedDocument | null
  itemMappings: ItemMappingByLine[]
  pvaCutoffDay: number | null
  bpData: BpRekapBsSavedDocument | null
  eepeManualData: EepeManualSavedDocument | null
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

interface DailyPercentSectionResult {
  section: DailyAnalysisSection
  lineTotals: Map<number, number>
  totalPercent: number | null
  dates: Set<string>
}

interface BpDetailRow {
  lineNumber: number
  info: string
  item: string
  unit: string
  qty: CellValue
}

interface EepeDetailRow {
  lineNumber: number
  rasa: string
  metric: string
  unit: string
  qty: CellValue
}

interface OeeDetailRow {
  lineNumber: number
  shift: number
  regu: string
  item: string
  rejects: number | null
  actualOutput: number | null
  goodOutputKg: number | null
  oee: number | null
}

interface OeeEntryColumns {
  headerRowIndex: number
  tanggalCol: number
  lineCol: number
  shiftCol: number
  reguCol: number
  itemCol: number
  rejectsCol: number
  actualOutputCol: number
  goodOutputKgCol: number
  oeeCol: number
}

interface OeeLineAggregate {
  rejectTotals: Map<number, number>
  actualOutputTotals: Map<number, number>
  averageOee: Map<number, number>
}

function formatLineLabel(lineNumber: number): string {
  return `Line ${String(lineNumber).padStart(2, "0")}`
}

function normalizeText(value: CellValue): string {
  return String(value ?? "").trim()
}

function normalizeHeaderToken(value: CellValue): string {
  return normalizeText(value)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .replace(/\s+/g, " ")
}

function selectHeaderColumn(row: CellValue[], expectedTokens: string[]): number {
  const normalizedTokens = row.map((cell) => normalizeHeaderToken(cell))
  for (let index = 0; index < normalizedTokens.length; index += 1) {
    const token = normalizedTokens[index]
    if (!token) continue
    if (expectedTokens.some((expectedToken) => token === expectedToken || token.includes(expectedToken))) {
      return index
    }
  }
  return -1
}

function hasUnitTokenInColumn(
  aoa: CellValue[][],
  headerRowIndex: number,
  columnIndex: number,
  unitTokens: string[],
  lookbackRows: number,
): boolean {
  const startRow = Math.max(0, headerRowIndex - lookbackRows)
  for (let rowIndex = startRow; rowIndex <= headerRowIndex; rowIndex += 1) {
    const token = normalizeHeaderToken(aoa[rowIndex]?.[columnIndex] ?? null)
    if (unitTokens.some((unitToken) => token === unitToken || token.includes(unitToken))) {
      return true
    }
  }
  return false
}

function selectHeaderColumnWithUnit(
  aoa: CellValue[][],
  headerRowIndex: number,
  expectedTokens: string[],
  unitTokens: string[],
  lookbackRows = 3,
): number {
  const row = aoa[headerRowIndex] ?? []
  const matches: number[] = []
  for (let index = 0; index < row.length; index += 1) {
    const token = normalizeHeaderToken(row[index])
    if (!token) continue
    if (expectedTokens.some((expectedToken) => token === expectedToken || token.includes(expectedToken))) {
      matches.push(index)
    }
  }
  if (matches.length === 0) return -1
  const withUnit = matches.find((columnIndex) => hasUnitTokenInColumn(aoa, headerRowIndex, columnIndex, unitTokens, lookbackRows))
  if (withUnit !== undefined) return withUnit
  return matches[0] ?? -1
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

function buildBpSection(
  data: BpRekapBsSavedDocument | null,
  dateKey: string,
  preferredMonth?: number,
): DailyPercentSectionResult {
  const dates = new Set<string>()
  if (!data || data.aoa.length < 4) {
    return {
      section: { key: "bp", label: "BP Rekap BS", description: "Ringkasan BS Packing per line untuk tanggal terpilih.", available: false, rowCount: 0, columns: ["Line", "Info", "Item", "Persentase"], rows: [], stats: [] },
      lineTotals: new Map(),
      totalPercent: null,
      dates,
    }
  }

  const schema = resolveBpSchema(data.aoa)
  if (!schema) {
    return {
        section: { key: "bp", label: "BP Rekap BS", description: "Ringkasan BS Packing per line untuk tanggal terpilih.", available: true, rowCount: 0, columns: ["Line", "Info", "Item", "Persentase"], rows: [], stats: [{ label: "Status", value: "Struktur tidak dikenali" }] },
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
      section: { key: "bp", label: "BP Rekap BS", description: "Baris persentase total BS Packing per line pada tanggal terpilih.", available: true, rowCount: 0, columns: ["Line", "Info", "Item", "Persentase"], rows: [], stats: [{ label: "Status", value: "Struktur agregat tidak dikenali" }] },
      lineTotals: new Map(),
      totalPercent: null,
      dates,
    }
  }

  const dateIndex = indexPivotDateColumns(aggregateAoa[0] ?? [], aggregateSchema.dataStartCol, preferredMonth)
  for (const value of dateIndex.keys()) dates.add(value)
  const targetCol = dateIndex.get(dateKey)
  const detailRows: BpDetailRow[] = []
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

      if (lineNumber === null || info.toUpperCase() !== "TOTAL" || unit !== "%" || !item) continue
      const qty = typeof rawValue === "string" ? rawValue.trim() : rawValue
      if (qty === null || qty === "") continue
      detailRows.push({ lineNumber, info, item, unit, qty })
    }
  }

  return {
    section: {
      key: "bp",
      label: "BP Rekap BS",
      description: "Baris persentase total BS Packing per line pada tanggal terpilih.",
      available: true,
      rowCount: detailRows.length,
      columns: ["Line", "Info", "Item", "Persentase"],
      rows: sortByLineNumber(detailRows).map((row) => [formatLineLabel(row.lineNumber), row.info, row.item, row.qty]),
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
  const percentAoa = injectEepeManualPercentRows(rawAoa)
  const aggregateAoa = injectEepeManualAllLinesTotalRows(percentAoa)
  const percentSchema = resolveEepeManualSchema(aggregateAoa)
  const dateIndex = indexPivotDateColumns(aggregateAoa[0] ?? [], percentSchema.dataStartCol, preferredMonth)
  for (const value of dateIndex.keys()) dates.add(value)
  const targetCol = dateIndex.get(dateKey)
  const detailRows: EepeDetailRow[] = []
  const lineTotals = new Map<number, number>()
  let totalPercent: number | null = null

  if (targetCol !== undefined) {
    for (let rowIndex = percentSchema.headerRows; rowIndex < aggregateAoa.length; rowIndex += 1) {
      const row = aggregateAoa[rowIndex] ?? []
      const lineNumber = normalizeLineNumber(row[percentSchema.lineCol] ?? null)
      const metric = normalizeText(row[percentSchema.metricCol] ?? null)
      const rasa = percentSchema.rasaCol === null ? "TOTAL" : normalizeText(row[percentSchema.rasaCol] ?? null) || "TOTAL"
      const unit = percentSchema.unitCol === null ? "" : normalizeText(row[percentSchema.unitCol] ?? null)
      if (metric.toUpperCase() === "TOTAL BS (%)" && rasa.toUpperCase() === "TOTAL") {
        const percentValue = parsePercentNumber(row[targetCol] ?? null)
        if (lineNumber !== null && percentValue !== null) {
          lineTotals.set(lineNumber, percentValue)
        } else if (String(row[percentSchema.lineCol] ?? "").trim().toUpperCase() === "TOTAL" && percentValue !== null) {
          totalPercent = percentValue
        }
      }
      if (lineNumber === null || !metric || !metric.endsWith("(%)") || rasa.toUpperCase() !== "TOTAL") continue
      const qty = typeof row[targetCol] === "string" ? String(row[targetCol]).trim() : row[targetCol]
      if (qty === null || qty === "") continue
      detailRows.push({ lineNumber, rasa, metric, unit, qty })
    }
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

function findOeeEntryColumns(aoa: CellValue[][]): OeeEntryColumns | null {
  const maxRows = Math.min(aoa.length, 60)
  for (let rowIndex = 0; rowIndex < maxRows; rowIndex += 1) {
    const row = aoa[rowIndex] ?? []
    const tanggalCol = selectHeaderColumn(row, ["TANGGAL"])
    const lineCol = selectHeaderColumn(row, ["LINE"])
    const shiftCol = selectHeaderColumn(row, ["SHIFT"])
    const reguCol = selectHeaderColumn(row, ["REGU"])
    const itemCol = selectHeaderColumn(row, ["ITEM NO", "ITEM"])
    const rejectsCol = selectHeaderColumn(row, ["REJECTS", "REJECT"])
    const actualOutputCol = selectHeaderColumn(row, ["ACTUAL OUTPUT"])
    const goodOutputKgCol = selectHeaderColumnWithUnit(aoa, rowIndex, ["GOOD OUTPUT KG", "GOOD OUTPUT"], ["KG"], 3)
    const oeeCol = selectHeaderColumn(row, ["OEE"])
    if (tanggalCol >= 0 && lineCol >= 0 && shiftCol >= 0 && reguCol >= 0 && itemCol >= 0 && oeeCol >= 0) {
      return {
        headerRowIndex: rowIndex,
        tanggalCol,
        lineCol,
        shiftCol,
        reguCol,
        itemCol,
        rejectsCol,
        actualOutputCol,
        goodOutputKgCol,
        oeeCol,
      }
    }
  }
  return null
}

function normalizeShiftNumber(value: CellValue): number | null {
  if (typeof value === "number") {
    const rounded = Math.round(value)
    return Number.isFinite(rounded) && rounded > 0 ? rounded : null
  }
  const match = normalizeText(value).match(/(\d{1,2})/)
  if (!match) return null
  const parsed = Number(match[1])
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

function pushMapTotal(map: Map<number, number>, lineNumber: number, value: number | null): void {
  if (value === null || !Number.isFinite(value)) return
  map.set(lineNumber, (map.get(lineNumber) ?? 0) + value)
}

function buildOeeLineAggregate(rows: OeeDetailRow[]): OeeLineAggregate {
  const rejectTotals = new Map<number, number>()
  const actualOutputTotals = new Map<number, number>()
  const oeeParts = new Map<number, { total: number; count: number }>()

  for (const row of rows) {
    pushMapTotal(rejectTotals, row.lineNumber, row.rejects)
    pushMapTotal(actualOutputTotals, row.lineNumber, row.actualOutput)
    if (row.oee !== null && Number.isFinite(row.oee)) {
      const current = oeeParts.get(row.lineNumber) ?? { total: 0, count: 0 }
      current.total += row.oee
      current.count += 1
      oeeParts.set(row.lineNumber, current)
    }
  }

  const averageOee = new Map<number, number>()
  for (const [lineNumber, value] of oeeParts.entries()) {
    if (value.count > 0) {
      averageOee.set(lineNumber, value.total / value.count)
    }
  }

  return { rejectTotals, actualOutputTotals, averageOee }
}

function buildOeeSection(
  data: OeeEntrySavedDocument | null,
  dateKey: string,
  preferredMonth?: number,
): { section: DailyAnalysisSection; lineRejectTotals: Map<number, number>; lineActualOutputTotals: Map<number, number>; lineAverageOee: Map<number, number>; dates: Set<string> } {
  const dates = new Set<string>()
  if (!data || data.aoa.length < 2) {
    return {
      section: { key: "oee-entry", label: "OEE Entry", description: "Data OEE Entry per line/shift/regu pada tanggal terpilih.", available: false, rowCount: 0, columns: ["Line", "Shift", "Regu", "Item", "Rejects", "Actual Output", "Good Output Kg", "OEE"], rows: [], stats: [] },
      lineRejectTotals: new Map(),
      lineActualOutputTotals: new Map(),
      lineAverageOee: new Map(),
      dates,
    }
  }

  const columns = findOeeEntryColumns(data.aoa)
  if (!columns) {
    return {
      section: { key: "oee-entry", label: "OEE Entry", description: "Data OEE Entry per line/shift/regu pada tanggal terpilih.", available: true, rowCount: 0, columns: ["Line", "Shift", "Regu", "Item", "Rejects", "Actual Output", "Good Output Kg", "OEE"], rows: [], stats: [{ label: "Status", value: "Struktur tidak dikenali" }] },
      lineRejectTotals: new Map(),
      lineActualOutputTotals: new Map(),
      lineAverageOee: new Map(),
      dates,
    }
  }

  const preferred = preferredMonth
  const detailRows: OeeDetailRow[] = []
  for (let rowIndex = columns.headerRowIndex + 1; rowIndex < data.aoa.length; rowIndex += 1) {
    const row = data.aoa[rowIndex] ?? []
    const parsedDateKey = parseDateKey(row[columns.tanggalCol] ?? null, preferred)
    if (!parsedDateKey) continue
    dates.add(parsedDateKey)
    if (parsedDateKey !== dateKey) continue
    const lineNumber = normalizeLineNumber(row[columns.lineCol] ?? null)
    const shift = normalizeShiftNumber(row[columns.shiftCol] ?? null)
    if (lineNumber === null || shift === null) continue
    const rejects = columns.rejectsCol >= 0 ? parseLocalizedNumber(row[columns.rejectsCol] ?? null) : null
    const actualOutput = columns.actualOutputCol >= 0 ? parseLocalizedNumber(row[columns.actualOutputCol] ?? null) : null
    const goodOutputKg = columns.goodOutputKgCol >= 0 ? parseLocalizedNumber(row[columns.goodOutputKgCol] ?? null) : null
    const oee = parseLocalizedNumber(row[columns.oeeCol] ?? null)
    detailRows.push({
      lineNumber,
      shift,
      regu: normalizeText(row[columns.reguCol] ?? null),
      item: normalizeText(row[columns.itemCol] ?? null),
      rejects,
      actualOutput,
      goodOutputKg,
      oee,
    })
  }

  const aggregate = buildOeeLineAggregate(detailRows)

  return {
    section: {
      key: "oee-entry",
      label: "OEE Entry",
      description: "Data OEE Entry per line/shift/regu pada tanggal terpilih.",
      available: true,
      rowCount: detailRows.length,
      columns: ["Line", "Shift", "Regu", "Item", "Rejects", "Actual Output", "Good Output Kg", "OEE"],
      rows: sortByLineNumber(detailRows).map((row) => [formatLineLabel(row.lineNumber), row.shift, row.regu, row.item, row.rejects, row.actualOutput, row.goodOutputKg, row.oee]),
      stats: [
        { label: "Tanggal", value: detailRows.length > 0 ? dateKey : dates.has(dateKey) ? dateKey : "Tidak tersedia" },
        { label: "Baris OEE", value: String(detailRows.length) },
      ],
    },
    lineRejectTotals: aggregate.rejectTotals,
    lineActualOutputTotals: aggregate.actualOutputTotals,
    lineAverageOee: aggregate.averageOee,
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

  const averageField = (selector: (line: DailyAnalysisLineSummary) => number | null): number | null => {
    let total = 0
    let count = 0
    for (const line of lines) {
      const value = selector(line)
      if (value === null) continue
      total += value
      count += 1
    }
    return count > 0 ? total / count : null
  }

  return [
    { key: "sources", label: "Sumber Tersedia", value: Object.values(availability).filter(Boolean).length, unit: "/ 7" },
    { key: "rp-awal", label: "Total RP Awal", value: sumField((line) => line.rpAwalPlan), unit: "qty" },
    { key: "rp-update", label: "Total RP Update", value: sumField((line) => line.rpUpdatePlan), unit: "qty" },
    { key: "lhp", label: "Total LHP", value: sumField((line) => line.lhpActual), unit: "qty" },
    { key: "bp", label: "Total BS BP", value: bpTotalPercent, unit: "%" },
    { key: "eepe", label: "Total BS EEPE", value: eepeTotalPercent, unit: "%" },
    { key: "oee", label: "Total Reject OEE", value: sumField((line) => line.oeeRejects), unit: "qty" },
    { key: "oee-output", label: "Actual Output OEE", value: sumField((line) => line.oeeActualOutput), unit: "qty" },
    { key: "oee-avg", label: "Rata-rata OEE", value: averageField((line) => line.oeeAverage), unit: "%" },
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
  itemMappings,
  pvaCutoffDay,
  bpData,
  eepeManualData,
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
  const bp = buildBpSection(bpData, dateKey, preferredMonth)
  const eepe = buildEepeSection(eepeManualData, dateKey, preferredMonth)
  const oee = buildOeeSection(oeeEntryData, dateKey, preferredMonth)
  const downtime = buildDowntimeSection(downtimeDocuments, dateKey)

  const availability: Record<DailyAnalysisSourceKey, boolean> = {
    "rp-awal": Boolean(rpAwalData),
    "rp-update": Boolean(rpUpdateData),
    lhp: Boolean(lhpData),
    bp: Boolean(bpData),
    "eepe-manual": Boolean(eepeManualData),
    "oee-entry": Boolean(oeeEntryData),
    downtime: downtimeDocuments.length > 0,
  }

  const availableDates = Array.from(
    new Set([...pva.dates, ...bp.dates, ...eepe.dates, ...oee.dates, ...downtime.dates])
  ).sort((left, right) => left.localeCompare(right))

  const lineNumbers = unionLineNumbers(
    [
      pva.awalLineTotals,
      pva.updateLineTotals,
      pva.actualLineTotals,
      bp.lineTotals,
      eepe.lineTotals,
      oee.lineRejectTotals,
      oee.lineActualOutputTotals,
      oee.lineAverageOee,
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
    oeeActualOutput: getNumberOrNull(oee.lineActualOutputTotals, lineNumber),
    oeeAverage: getNumberOrNull(oee.lineAverageOee, lineNumber),
    downtimeMinutes: getNumberOrNull(downtime.lineTotals, lineNumber),
  }))

  return {
    dateKey,
    monthKey,
    availableDates,
    availableSourceCount: Object.values(availability).filter(Boolean).length,
    availability,
    summaryCards: buildSummaryCards(lines, availability, bp.totalPercent, eepe.totalPercent),
    lines,
    sections: [pva.section, bp.section, eepe.section, oee.section, downtime.section],
  }
}
