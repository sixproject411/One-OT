import * as XLSX from "xlsx-js-style"

import type { CellValue } from "@/features/production-flow/ui/lib/shared/dashboard-utils"

export type OeeComparisonThresholdKey =
  | "noOrder"
  | "breakTime"
  | "maintenance"
  | "trial"
  | "calendarTime"
  | "calendarTimeRule"
  | "scheduleLoss"
  | "plannedDt"
  | "unplannedDt"
  | "standardOutput"
  | "goodOutputKg"
  | "actualOutput"

export interface OeeComparisonThresholds {
  noOrder: number
  breakTime: number
  maintenance: number
  trial: number
  calendarTime: number
  calendarTimeRule: number
  scheduleLoss: number
  plannedDt: number
  unplannedDt: number
  standardOutput: number
  goodOutputKg: number
  actualOutput: number
}

export const DEFAULT_OEE_COMPARISON_THRESHOLDS: OeeComparisonThresholds = {
  noOrder: 0,
  breakTime: 0,
  maintenance: 0,
  trial: 0,
  calendarTime: 0.001,
  calendarTimeRule: 0.001,
  scheduleLoss: 0.001,
  plannedDt: 0.001,
  unplannedDt: 0.001,
  standardOutput: 2,
  goodOutputKg: 0.5,
  actualOutput: 2,
}

const THRESHOLD_KEYS: OeeComparisonThresholdKey[] = [
  "noOrder",
  "breakTime",
  "maintenance",
  "trial",
  "calendarTime",
  "calendarTimeRule",
  "scheduleLoss",
  "plannedDt",
  "unplannedDt",
  "standardOutput",
  "goodOutputKg",
  "actualOutput",
]

export type OeeComparisonStatus = "ok" | "mismatch" | "missing-entry" | "missing-report"

export type OeeComparisonStatusFilter = "all" | "mismatch" | "missing" | "missing-entry" | "missing-report" | "split-item" | "duplicate-note" | "ok"

export type OeeComparisonMetricKey =
  | "noOrder"
  | "breakTime"
  | "maintenance"
  | "trial"
  | "calendarTime"
  | "calendarTimeRule"
  | "scheduleLoss"
  | "plannedDt"
  | "unplannedDt"
  | "standardOutput"
  | "goodOutputKg"
  | "actualOutput"
  | "itemDistinctCount"

export type OeeComparisonMetricOutcome = "match" | "mismatch" | "missing-entry" | "missing-report"

export type OeeRateMetricKey = "availabilityRate" | "performanceRate" | "qualityRate" | "oeeRate"

export type OeeRateMetricOutcome =
  | "match"
  | "mismatch"
  | "missing-entry"
  | "missing-report"
  | "ambiguous-entry"
  | "ambiguous-report"
  | "ambiguous-both"
  | "no-item"

export interface OeeComparisonMetricDetail {
  key: OeeComparisonMetricKey
  label: string
  unit: "minute" | "kg" | "count"
  entryValue: number | null
  reportValue: number | null
  gapValue: number | null
  tolerance: number
  outcome: OeeComparisonMetricOutcome
  affectsStatus: boolean
  description?: string
}

export interface OeeRateMetricDetail {
  key: OeeRateMetricKey
  label: string
  entryValue: number | null
  reportValue: number | null
  gapValue: number | null
  tolerance: number
  outcome: OeeRateMetricOutcome
}

export interface OeeRateItemComparison {
  itemKey: string
  entryRowCount: number
  reportRowCount: number
  metrics: OeeRateMetricDetail[]
  matchedMetricCount: number
  mismatchedMetricCount: number
  notes: string[]
}

export interface ItemMetricRow {
  itemCode: string
  itemDescription: string
  entryCalendarTime: number | null
  reportCalendarTime: number | null
  entryNoOrder: number | null
  reportNoOrder: number | null
  entryBreakTime: number | null
  reportBreakTime: number | null
  entryMaintenance: number | null
  reportMaintenance: number | null
  entryTrial: number | null
  reportTrial: number | null
  entryScheduleLoss: number | null
  reportScheduleLoss: number | null
  entryPlannedDt: number | null
  reportPlannedDt: number | null
  entrySetUp: number | null
  entryChangeOver: number | null
  entryShutDown: number | null
  entryMachineDowntime: number | null
  entryProductionDowntime: number | null
  entryMaterialDowntime: number | null
  entryOtherDowntime: number | null
  entryUnplannedDt: number | null
  reportUnplannedDt: number | null
  entryStandardOutput: number | null
  reportStandardOutput: number | null
  entryGoodOutputKg: number | null
  reportGoodOutputKg: number | null
  entryActualOutput: number | null
  reportActualOutput: number | null
}

export interface OeeComparisonItemBreakdown {
  entryItems: string[]
  reportItems: string[]
  onlyInEntryItems: string[]
  onlyInReportItems: string[]
}

export interface OeeComparisonTableRow {
  key: string
  dateKey: string
  lineNumber: number
  lineLabel: string
  shiftNumber: number
  shiftLabel: string
  reguKey: string
  itemCode: string
  entryItemCodes: string[]
  reportItemCodes: string[]
  entryItemDescription: string
  reportItemDescription: string
  entryRowCount: number
  reportRowCount: number
  entryItemDistinctCount: number
  reportItemDistinctCount: number
  entryCalendarTime: number | null
  reportCalendarTime: number | null
  gapCalendarTime: number | null
  entryExpectedCalendarTime: number | null
  reportExpectedCalendarTime: number | null
  entryCalendarTimeRuleGap: number | null
  reportCalendarTimeRuleGap: number | null
  calendarTimeRuleOutcome: OeeComparisonMetricOutcome
  entryNoOrder: number | null
  reportNoOrder: number | null
  gapNoOrder: number | null
  entryBreakTime: number | null
  reportBreakTime: number | null
  gapBreakTime: number | null
  entryMaintenance: number | null
  reportMaintenance: number | null
  gapMaintenance: number | null
  entryTrial: number | null
  reportTrial: number | null
  gapTrial: number | null
  entryScheduleLoss: number | null
  reportScheduleLoss: number | null
  gapScheduleLoss: number | null
  entryPlannedDt: number | null
  reportPlannedDt: number | null
  gapPlannedDt: number | null
  entrySetUp: number | null
  entryChangeOver: number | null
  entryShutDown: number | null
  entryMachineDowntime: number | null
  entryProductionDowntime: number | null
  entryMaterialDowntime: number | null
  entryOtherDowntime: number | null
  entryUnplannedDt: number | null
  reportUnplannedDt: number | null
  gapUnplannedDt: number | null
  entryStandardOutput: number | null
  reportStandardOutput: number | null
  gapStandardOutput: number | null
  entryGoodOutputKg: number | null
  reportGoodOutputKg: number | null
  gapGoodOutputKg: number | null
  entryActualOutput: number | null
  reportActualOutput: number | null
  gapActualOutput: number | null
  hasDuplicateEntry: boolean
  hasDuplicateReport: boolean
  hasSplitItem: boolean
  status: OeeComparisonStatus
  notes: string[]
  itemMetrics: Record<string, ItemMetricRow>
}

export interface OeeComparisonRow extends OeeComparisonTableRow {
  metricDetails: OeeComparisonMetricDetail[]
  matchedMetricCount: number
  mismatchedMetricCount: number
  rateItemCount: number
  rateMismatchItemCount: number
  rateAmbiguousItemCount: number
  rateComparisons: OeeRateItemComparison[]
  itemBreakdown: OeeComparisonItemBreakdown
}

interface OeeComparisonBaseRow extends OeeComparisonTableRow {
  entryItems: string[]
  reportItems: string[]
  entryRateItemMap: Map<string, RateItemAggregate>
  reportRateItemMap: Map<string, RateItemAggregate>
  itemMetrics: Record<string, ItemMetricRow>
}

export interface OeeComparisonBaseSummary {
  overlapDateCount: number
  rowCount: number
  splitItemCount: number
  duplicateCount: number
  excludedInactiveLineCount: number
  nonOverlappingEntryDateCount: number
  nonOverlappingReportDateCount: number
}

export interface BuildOeeComparisonBaseResult {
  rows: OeeComparisonBaseRow[]
  summary: OeeComparisonBaseSummary
  overlapDates: string[]
}

export interface BuildOeeComparisonThresholdResult {
  rows: OeeComparisonTableRow[]
  summary: OeeComparisonSummary
  overlapDates: string[]
}

interface OeeComparisonOptions {
  calendarTimeRuleEnabled?: boolean
}

export interface OeeComparisonSummary {
  overlapDateCount: number
  rowCount: number
  okCount: number
  mismatchCount: number
  missingEntryCount: number
  missingReportCount: number
  splitItemCount: number
  duplicateCount: number
  excludedInactiveLineCount: number
  nonOverlappingEntryDateCount: number
  nonOverlappingReportDateCount: number
}

export interface BuildOeeComparisonResult {
  rows: OeeComparisonTableRow[]
  summary: OeeComparisonSummary
  overlapDates: string[]
}

interface BuildOeeComparisonParams {
  entryAoa: CellValue[][]
  reportAoa: CellValue[][]
  activeLineNumbers?: Set<number>
  thresholds?: Partial<OeeComparisonThresholds>
}

interface FilterOeeComparisonOptions {
  status: OeeComparisonStatusFilter
  hideMatched: boolean
  hideZero: boolean
}

interface EntryColumns {
  headerRowIndex: number
  tanggalCol: number
  lineCol: number
  shiftCol: number
  reguCol: number
  itemCol: number
  descriptionCol: number
  calendarTimeCol: number
  noOrderCol: number
  breakTimeCol: number
  maintenanceCol: number
  trialCol: number
  availabilityRateCol: number
  performanceRateCol: number
  qualityRateCol: number
  oeeCol: number
  scheduleLossCol: number
  plannedDtCol: number
  unplannedDtCol: number
  setUpCol: number
  changeOverCol: number
  shutDownCol: number
  machineDowntimeCol: number
  productionDowntimeCol: number
  materialDowntimeCol: number
  otherDowntimeCol: number
  standardOutputCol: number
  goodOutputKgCol: number
  actualOutputCol: number
}

interface ReportColumns {
  headerRowIndex: number
  trxTglCol: number
  kodeMesinCol: number
  namaMesinCol: number
  kodeShiftCol: number
  namaShiftCol: number
  reguCol: number
  itemCol: number
  descriptionCol: number
  calendarTimeCol: number
  noOrderCol: number
  breakTimeCol: number
  maintenanceCol: number
  trialCol: number
  arCol: number
  prCol: number
  qrCol: number
  oeeCol: number
  scheduleLossCol: number
  plannedDtCol: number
  unplannedDtCol: number
  standardOutputCol: number
  goodOutputKgCol: number
  totalInputCol: number
}

interface ItemMetricAggregate {
  calendarTimeSum: number
  noOrderSum: number
  breakTimeSum: number
  maintenanceSum: number
  trialSum: number
  scheduleLossSum: number
  plannedDtSum: number
  unplannedDtSum: number
  setUpSum: number
  changeOverSum: number
  shutDownSum: number
  machineDowntimeSum: number
  productionDowntimeSum: number
  materialDowntimeSum: number
  otherDowntimeSum: number
  standardOutputSum: number
  goodOutputKgSum: number
  actualOutputSum: number
  rowCount: number
}

interface GroupAggregate {
  dateKey: string
  lineNumber: number
  shiftNumber: number
  reguKey: string
  itemCodes: Set<string>
  itemDescriptions: Map<string, string>
  itemMetricMap: Map<string, ItemMetricAggregate>
  rowCount: number
  itemSet: Set<string>
  rateItemMap: Map<string, RateItemAggregate>
  calendarTimeSum: number
  noOrderSum: number
  breakTimeSum: number
  maintenanceSum: number
  trialSum: number
  scheduleLossSum: number
  plannedDtSum: number
  unplannedDtSum: number
  setUpSum: number
  changeOverSum: number
  shutDownSum: number
  machineDowntimeSum: number
  productionDowntimeSum: number
  materialDowntimeSum: number
  otherDowntimeSum: number
  standardOutputSum: number
  goodOutputKgSum: number
  actualOutputSum: number
}

interface RateItemAggregate {
  rowCount: number
  availabilityRateSet: Set<number>
  performanceRateSet: Set<number>
  qualityRateSet: Set<number>
  oeeRateSet: Set<number>
}

function normalizeHeaderToken(value: CellValue): string {
  return String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .replace(/\s+/g, " ")
}

function parseLocalizedNumber(value: CellValue): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null
  }
  if (typeof value !== "string") {
    return null
  }

  const compact = value.trim().replace(/\s+/g, "")
  if (!compact) return null

  let normalized = compact
  const hasDot = normalized.includes(".")
  const hasComma = normalized.includes(",")
  if (hasDot && hasComma) {
    normalized = normalized.replace(/\./g, "").replace(/,/g, ".")
  } else if (hasComma) {
    normalized = normalized.replace(/,/g, ".")
  }

  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

const RATE_TOLERANCE = 0.001

function resolveOeeComparisonThresholds(thresholds?: Partial<OeeComparisonThresholds>): OeeComparisonThresholds {
  const merged: OeeComparisonThresholds = { ...DEFAULT_OEE_COMPARISON_THRESHOLDS }
  if (!thresholds) return merged

  for (const key of THRESHOLD_KEYS) {
    const value = thresholds[key]
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
      merged[key] = value
    }
  }

  return merged
}

function toFourDigitYear(raw: number): number {
  if (raw >= 1000) return raw
  if (raw >= 70) return 1900 + raw
  return 2000 + raw
}

function monthTextToNumber(raw: string): number | null {
  const key = raw.trim().toUpperCase().replace(/\./g, "")
  const map: Record<string, number> = {
    JAN: 1,
    JANUARY: 1,
    JANUARI: 1,
    FEB: 2,
    FEBRUARY: 2,
    FEBRUARI: 2,
    MAR: 3,
    MARCH: 3,
    MARET: 3,
    APR: 4,
    APRIL: 4,
    MAY: 5,
    MEI: 5,
    JUN: 6,
    JUNE: 6,
    JUNI: 6,
    JUL: 7,
    JULY: 7,
    JULI: 7,
    AUG: 8,
    AUGUST: 8,
    AGU: 8,
    AGUSTUS: 8,
    SEP: 9,
    SEPT: 9,
    SEPTEMBER: 9,
    OCT: 10,
    OKT: 10,
    OCTOBER: 10,
    OKTOBER: 10,
    NOV: 11,
    NOVEMBER: 11,
    DEC: 12,
    DES: 12,
    DECEMBER: 12,
    DESEMBER: 12,
  }
  return map[key] ?? null
}

function toIsoDate(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

function getDefaultCalendarTimeRuleExpected(dateKey: string, shiftNumber: number): number | null {
  const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return null

  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  if (Number.isNaN(date.getTime())) return null

  const weekday = date.getUTCDay()
  if (weekday >= 1 && weekday <= 5) {
    return shiftNumber >= 1 && shiftNumber <= 3 ? 480 : null
  }

  if (weekday === 6) {
    if (shiftNumber === 1 || shiftNumber === 2) return 300
    if (shiftNumber === 3) return 840
  }

  return null
}

function isSaturdayDateKey(dateKey: string): boolean {
  const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return false

  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  return !Number.isNaN(date.getTime()) && date.getUTCDay() === 6
}

function buildDateLineKey(dateKey: string, lineNumber: number): string {
  return `${dateKey}__${lineNumber}`
}

function isCloseToExpected(value: number, expected: number, tolerance = 0.001): boolean {
  return Math.abs(value - expected) <= tolerance
}

function buildSaturdayAll480ModeMap(groups: Map<string, GroupAggregate>): Map<string, boolean> {
  const shiftSumsByDateLine = new Map<string, Map<number, { calendarTime: number; noOrder: number }>>()

  groups.forEach((group) => {
    if (!isSaturdayDateKey(group.dateKey)) return

    const dateLineKey = buildDateLineKey(group.dateKey, group.lineNumber)
    const shiftMap = shiftSumsByDateLine.get(dateLineKey) ?? new Map<number, { calendarTime: number; noOrder: number }>()
    const current = shiftMap.get(group.shiftNumber) ?? { calendarTime: 0, noOrder: 0 }
    current.calendarTime += group.calendarTimeSum
    current.noOrder += group.noOrderSum
    shiftMap.set(group.shiftNumber, current)
    shiftSumsByDateLine.set(dateLineKey, shiftMap)
  })

  const modeMap = new Map<string, boolean>()
  shiftSumsByDateLine.forEach((shiftMap, dateLineKey) => {
    const shifts = [1, 2, 3]
    const hasAllShifts = shifts.every((shiftNumber) => shiftMap.has(shiftNumber))
    if (!hasAllShifts) {
      modeMap.set(dateLineKey, false)
      return
    }

    const usesAll480 = shifts.every((shiftNumber) => {
      const shift = shiftMap.get(shiftNumber)
      return Boolean(
        shift &&
          isCloseToExpected(shift.calendarTime, 480) &&
          isCloseToExpected(shift.noOrder, 480)
      )
    })

    modeMap.set(dateLineKey, usesAll480)
  })

  return modeMap
}

function getCalendarTimeRuleExpected(
  dateKey: string,
  lineNumber: number,
  shiftNumber: number,
  saturdayAll480ModeMap: Map<string, boolean>
): number | null {
  if (isSaturdayDateKey(dateKey) && saturdayAll480ModeMap.get(buildDateLineKey(dateKey, lineNumber))) {
    return shiftNumber >= 1 && shiftNumber <= 3 ? 480 : null
  }

  return getDefaultCalendarTimeRuleExpected(dateKey, shiftNumber)
}

function getCalendarTimeRuleDescription(
  dateKey: string,
  shiftNumber: number,
  entryExpectedCalendarTime: number | null,
  reportExpectedCalendarTime: number | null
): string {
  const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  const entryLabel = entryExpectedCalendarTime === null ? "-" : `${entryExpectedCalendarTime}`
  const reportLabel = reportExpectedCalendarTime === null ? "-" : `${reportExpectedCalendarTime}`

  if (!match) {
    return `Expected Entry ${entryLabel} / Report ${reportLabel} menit untuk Shift ${shiftNumber}`
  }

  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  const weekdayLabel = new Intl.DateTimeFormat("id-ID", { weekday: "long", timeZone: "UTC" }).format(date)
  if (isSaturdayDateKey(dateKey)) {
    return `Expected Entry ${entryLabel} / Report ${reportLabel} menit untuk ${weekdayLabel} Shift ${shiftNumber}. Sabtu valid: 300/300/840 atau 480/480/480 saat full no-run.`
  }
  return `Expected Entry ${entryLabel} / Report ${reportLabel} menit untuk ${weekdayLabel} Shift ${shiftNumber}`
}

function xlsxSerialToIso(value: number): string | null {
  const parsed = XLSX.SSF.parse_date_code(value)
  if (!parsed) return null
  return toIsoDate(parsed.y, parsed.m, parsed.d)
}

function normalizeDateKey(value: CellValue): string | null {
  if (value instanceof Date) {
    return toIsoDate(value.getFullYear(), value.getMonth() + 1, value.getDate())
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return xlsxSerialToIso(value)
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
    const first = Number(slashMatch[1])
    const second = Number(slashMatch[2])
    const year = toFourDigitYear(Number(slashMatch[3]))
    if (first > 12) return toIsoDate(year, second, first)
    if (second > 12) return toIsoDate(year, first, second)
    return toIsoDate(year, second, first)
  }

  const textMonthMatch = trimmed.match(/^(\d{1,2})[-\s]([A-Za-z\.]+)[-\s](\d{2,4})$/)
  if (textMonthMatch) {
    const month = monthTextToNumber(textMonthMatch[2])
    if (!month) return null
    return toIsoDate(toFourDigitYear(Number(textMonthMatch[3])), month, Number(textMonthMatch[1]))
  }

  return null
}

function normalizeLineNumber(value: CellValue): number | null {
  const numeric = parseLocalizedNumber(value)
  if (numeric !== null) {
    const rounded = Math.round(numeric)
    return Number.isFinite(rounded) && rounded > 0 ? rounded : null
  }

  const raw = String(value ?? "").trim().toUpperCase()
  if (!raw) return null
  const match = raw.match(/(\d{1,2})$/)
  if (!match) return null
  const parsed = Number(match[1])
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

function normalizeShiftNumber(value: CellValue): number | null {
  const numeric = parseLocalizedNumber(value)
  if (numeric !== null) {
    const rounded = Math.round(numeric)
    if (rounded >= 1 && rounded <= 3) return rounded
  }

  const raw = String(value ?? "").trim().toUpperCase()
  if (!raw) return null
  if (raw.includes("SHF0005")) return 1
  if (raw.includes("SHF0006")) return 2
  if (raw.includes("SHF0007")) return 3
  const match = raw.match(/(\d{1,2})/)
  if (!match) return null
  const parsed = Number(match[1])
  return Number.isFinite(parsed) && parsed >= 1 && parsed <= 3 ? parsed : null
}

function normalizeRegu(value: CellValue): string {
  const raw = String(value ?? "").trim().toUpperCase()
  if (!raw || raw === "NONE" || raw === "-") return "0"
  if (raw === "G") return "1"
  if (raw === "H") return "2"
  if (raw === "I") return "3"
  const match = raw.match(/(\d{1,2})/)
  if (match) return String(Number(match[1]))
  return raw
}

function normalizeItemCode(value: CellValue): string {
  const raw = String(value ?? "").trim()
  if (!raw || raw.toUpperCase() === "NONE" || raw === "-") return "(NONE)"
  return raw.toUpperCase()
}

function buildGroupKey(dateKey: string, lineNumber: number, shiftNumber: number, reguKey: string): string {
  return `${dateKey}__${lineNumber}__${shiftNumber}__${reguKey}`
}

function collectHeaderMatches(row: CellValue[], tokens: string[]): number[] {
  const matches: number[] = []
  for (let colIndex = 0; colIndex < row.length; colIndex += 1) {
    const token = normalizeHeaderToken(row[colIndex])
    if (tokens.some((candidate) => token === candidate || token.includes(candidate))) {
      matches.push(colIndex)
    }
  }
  return matches
}

function selectHeaderColumn(row: CellValue[], tokens: string[]): number {
  const matches = collectHeaderMatches(row, tokens)
  return matches[0] ?? -1
}

function hasUnitTokenInColumn(
  aoa: CellValue[][],
  headerRowIndex: number,
  columnIndex: number,
  unitTokens: string[],
  lookbackRows: number
): boolean {
  const headerToken = normalizeHeaderToken(aoa[headerRowIndex]?.[columnIndex] ?? null)
  if (unitTokens.some((token) => headerToken === token || headerToken.includes(token))) {
    return true
  }

  const startRow = Math.max(0, headerRowIndex - lookbackRows)
  for (let rowIndex = headerRowIndex - 1; rowIndex >= startRow; rowIndex -= 1) {
    const unitCellToken = normalizeHeaderToken(aoa[rowIndex]?.[columnIndex] ?? null)
    if (!unitCellToken) continue
    if (unitTokens.some((token) => unitCellToken === token || unitCellToken.includes(token))) {
      return true
    }
  }

  return false
}

function selectHeaderColumnWithUnit(
  aoa: CellValue[][],
  headerRowIndex: number,
  headerTokens: string[],
  unitTokens: string[],
  lookbackRows = 3
): number {
  const row = aoa[headerRowIndex] ?? []
  const matches = collectHeaderMatches(row, headerTokens)
  if (matches.length === 0) return -1

  const matchedWithUnit = matches.find((columnIndex) =>
    hasUnitTokenInColumn(aoa, headerRowIndex, columnIndex, unitTokens, lookbackRows)
  )

  if (matchedWithUnit !== undefined) return matchedWithUnit
  if (matches.length === 1) return matches[0]
  return -1
}

function findEntryColumns(aoa: CellValue[][]): EntryColumns | null {
  const maxRows = Math.min(aoa.length, 60)
  for (let rowIndex = 0; rowIndex < maxRows; rowIndex += 1) {
    const row = aoa[rowIndex] ?? []
    const tanggalCol = selectHeaderColumn(row, ["TANGGAL"])
    const lineCol = selectHeaderColumn(row, ["LINE"])
    const shiftCol = selectHeaderColumn(row, ["SHIFT"])
    const reguCol = selectHeaderColumn(row, ["REGU"])
    const itemCol = selectHeaderColumn(row, ["ITEM NO", "ITEM"])
    const descriptionCol = selectHeaderColumn(row, ["DESCRIPTION"])
    const calendarTimeCol = selectHeaderColumn(row, ["CALENDAR TIME"])
    const noOrderCol = selectHeaderColumn(row, ["NO ORDER"])
    const breakTimeCol = selectHeaderColumn(row, ["BREAK TIME"])
    const maintenanceCol = selectHeaderColumn(row, ["MAINTENANCE OVERHAUL", "MAINTE NANCE OVERHAUL", "MAINTENANCE"])
    const trialCol = selectHeaderColumn(row, ["TRIAL"])
    const availabilityRateCol = selectHeaderColumn(row, ["AVAILABILITY RATE"])
    const performanceRateCol = selectHeaderColumn(row, ["PERFORMANCE RATE"])
    const qualityRateCol = selectHeaderColumn(row, ["QUALITY RATE"])
    const oeeCol = selectHeaderColumn(row, ["OEE"])
    const scheduleLossCol = selectHeaderColumn(row, ["SCHEDULE LOSS"])
    const plannedDtCol = selectHeaderColumn(row, ["PLANNED DOWNTIME"])
    const unplannedDtCol = selectHeaderColumn(row, ["UNPLANNED DOWNTIME"])
    const setUpCol = selectHeaderColumn(row, ["SET UP", "SETUP"])
    const changeOverCol = selectHeaderColumn(row, ["CHANGE OVER", "CHANGEOVER"])
    const shutDownCol = selectHeaderColumn(row, ["SHUT DOWN", "SHUTDOWN"])
    const machineDowntimeCol = selectHeaderColumn(row, ["MACHINE DOWNTIME"])
    const productionDowntimeCol = selectHeaderColumn(row, ["PRODUCTION DOWNTIME"])
    const materialDowntimeCol = selectHeaderColumn(row, ["MATERIAL DOWNTIME"])
    const otherDowntimeCol = selectHeaderColumn(row, ["OTHER DOWNTIME"])
    const standardOutputCol = selectHeaderColumn(row, ["STANDARD OUPUT", "STANDARD OUTPUT"])
    const goodOutputKgCol = selectHeaderColumnWithUnit(
      aoa,
      rowIndex,
      ["GOOD OUTPUT KG", "GOOD OUTPUT"],
      ["KG"],
      3
    )
    const actualOutputCol = selectHeaderColumn(row, ["ACTUAL OUTPUT"])

    if (
      tanggalCol >= 0 &&
      lineCol >= 0 &&
      shiftCol >= 0 &&
      reguCol >= 0 &&
      itemCol >= 0 &&
      descriptionCol >= 0 &&
      calendarTimeCol >= 0 &&
      noOrderCol >= 0 &&
      breakTimeCol >= 0 &&
      maintenanceCol >= 0 &&
      trialCol >= 0 &&
      availabilityRateCol >= 0 &&
      performanceRateCol >= 0 &&
      qualityRateCol >= 0 &&
      oeeCol >= 0 &&
      scheduleLossCol >= 0 &&
      plannedDtCol >= 0 &&
      unplannedDtCol >= 0 &&
      setUpCol >= 0 &&
      changeOverCol >= 0 &&
      shutDownCol >= 0 &&
      machineDowntimeCol >= 0 &&
      productionDowntimeCol >= 0 &&
      materialDowntimeCol >= 0 &&
      otherDowntimeCol >= 0 &&
      standardOutputCol >= 0 &&
      goodOutputKgCol >= 0 &&
      actualOutputCol >= 0
    ) {
      return {
        headerRowIndex: rowIndex,
        tanggalCol,
        lineCol,
        shiftCol,
        reguCol,
        itemCol,
        descriptionCol,
        calendarTimeCol,
        noOrderCol,
        breakTimeCol,
        maintenanceCol,
        trialCol,
        availabilityRateCol,
        performanceRateCol,
        qualityRateCol,
        oeeCol,
        scheduleLossCol,
        plannedDtCol,
        unplannedDtCol,
        setUpCol,
        changeOverCol,
        shutDownCol,
        machineDowntimeCol,
        productionDowntimeCol,
        materialDowntimeCol,
        otherDowntimeCol,
        standardOutputCol,
        goodOutputKgCol,
        actualOutputCol,
      }
    }
  }
  return null
}

function findReportColumns(aoa: CellValue[][]): ReportColumns | null {
  const maxRows = Math.min(aoa.length, 30)
  for (let rowIndex = 0; rowIndex < maxRows; rowIndex += 1) {
    const row = aoa[rowIndex] ?? []
    const trxTglCol = selectHeaderColumn(row, ["TRXTGL"])
    const kodeMesinCol = selectHeaderColumn(row, ["KODEMESIN"])
    const namaMesinCol = selectHeaderColumn(row, ["NAMAMESIN"])
    const kodeShiftCol = selectHeaderColumn(row, ["KODESHIFT"])
    const namaShiftCol = selectHeaderColumn(row, ["NAMASHIFT"])
    const reguCol = selectHeaderColumn(row, ["REGU"])
    const itemCol = selectHeaderColumn(row, ["KODEITEM"])
    const descriptionCol = selectHeaderColumn(row, ["DESCRITEM", "DESCR ITEM"])
    const calendarTimeCol = selectHeaderColumn(row, ["CALENDARTIME"])
    const noOrderCol = selectHeaderColumn(row, ["TIDAK ADA ORDER", "NO ORDER"])
    const breakTimeCol = selectHeaderColumn(row, ["ISTIRAHAT", "BREAK TIME"])
    const maintenanceCol = selectHeaderColumn(row, ["MAINTENANCE"])
    const trialCol = selectHeaderColumn(row, ["TRIAL"])
    const arCol = selectHeaderColumn(row, ["AR"])
    const prCol = selectHeaderColumn(row, ["PR"])
    const qrCol = selectHeaderColumn(row, ["QR"])
    const oeeCol = selectHeaderColumn(row, ["OEE"])
    const scheduleLossCol = selectHeaderColumn(row, ["TOTALSCHEDULELOSS"])
    const plannedDtCol = selectHeaderColumn(row, ["TOTALPLANNEDDT"])
    const unplannedDtCol = selectHeaderColumn(row, ["TOTALUNPLANNEDDT"])
    const standardOutputCol = selectHeaderColumn(row, ["STANDARDOUTPUT"])
    const goodOutputKgCol = selectHeaderColumn(row, ["TOTALGOODQTY"])
    const totalInputCol = selectHeaderColumn(row, ["TOTALINPUT"])

    if (
      trxTglCol >= 0 &&
      (kodeMesinCol >= 0 || namaMesinCol >= 0) &&
      (kodeShiftCol >= 0 || namaShiftCol >= 0) &&
      reguCol >= 0 &&
      itemCol >= 0 &&
      calendarTimeCol >= 0 &&
      noOrderCol >= 0 &&
      breakTimeCol >= 0 &&
      maintenanceCol >= 0 &&
      trialCol >= 0 &&
      arCol >= 0 &&
      prCol >= 0 &&
      qrCol >= 0 &&
      oeeCol >= 0 &&
      scheduleLossCol >= 0 &&
      plannedDtCol >= 0 &&
      unplannedDtCol >= 0 &&
      standardOutputCol >= 0 &&
      goodOutputKgCol >= 0 &&
      totalInputCol >= 0
    ) {
      return {
        headerRowIndex: rowIndex,
        trxTglCol,
        kodeMesinCol,
        namaMesinCol,
        kodeShiftCol,
        namaShiftCol,
        reguCol,
        itemCol,
        descriptionCol,
        calendarTimeCol,
        noOrderCol,
        breakTimeCol,
        maintenanceCol,
        trialCol,
        arCol,
        prCol,
        qrCol,
        oeeCol,
        scheduleLossCol,
        plannedDtCol,
        unplannedDtCol,
        standardOutputCol,
        goodOutputKgCol,
        totalInputCol,
      }
    }
  }
  return null
}

function getOrCreateGroup(
  map: Map<string, GroupAggregate>,
  key: string,
  seed: Omit<
    GroupAggregate,
    | "rowCount"
    | "itemSet"
    | "rateItemMap"
    | "itemMetricMap"
    | "calendarTimeSum"
    | "noOrderSum"
    | "breakTimeSum"
    | "maintenanceSum"
    | "trialSum"
    | "scheduleLossSum"
    | "plannedDtSum"
    | "unplannedDtSum"
    | "setUpSum"
    | "changeOverSum"
    | "shutDownSum"
    | "machineDowntimeSum"
    | "productionDowntimeSum"
    | "materialDowntimeSum"
    | "otherDowntimeSum"
    | "standardOutputSum"
    | "goodOutputKgSum"
    | "actualOutputSum"
  >
): GroupAggregate {
  const existing = map.get(key)
  if (existing) return existing
  const created: GroupAggregate = {
    ...seed,
    rowCount: 0,
    itemSet: new Set<string>(),
    rateItemMap: new Map<string, RateItemAggregate>(),
    itemMetricMap: new Map<string, ItemMetricAggregate>(),
    calendarTimeSum: 0,
    noOrderSum: 0,
    breakTimeSum: 0,
    maintenanceSum: 0,
    trialSum: 0,
    scheduleLossSum: 0,
    plannedDtSum: 0,
    unplannedDtSum: 0,
    setUpSum: 0,
    changeOverSum: 0,
    shutDownSum: 0,
    machineDowntimeSum: 0,
    productionDowntimeSum: 0,
    materialDowntimeSum: 0,
    otherDowntimeSum: 0,
    standardOutputSum: 0,
    goodOutputKgSum: 0,
    actualOutputSum: 0,
  }
  map.set(key, created)
  return created
}

function getOrCreateRateItemAggregate(map: Map<string, RateItemAggregate>, itemKey: string): RateItemAggregate {
  const existing = map.get(itemKey)
  if (existing) return existing

  const created: RateItemAggregate = {
    rowCount: 0,
    availabilityRateSet: new Set<number>(),
    performanceRateSet: new Set<number>(),
    qualityRateSet: new Set<number>(),
    oeeRateSet: new Set<number>(),
  }
  map.set(itemKey, created)
  return created
}

function addRateValue(targetSet: Set<number>, rawValue: CellValue, source: "entry" | "report"): void {
  const parsed = parseLocalizedNumber(rawValue)
  if (parsed === null) return
  const normalized = source === "report" ? parsed / 100 : parsed
  if (!Number.isFinite(normalized)) return
  targetSet.add(normalized)
}

function getOrCreateItemMetricAggregate(
  map: Map<string, ItemMetricAggregate>,
  itemKey: string
): ItemMetricAggregate {
  const existing = map.get(itemKey)
  if (existing) return existing
  const created: ItemMetricAggregate = {
    calendarTimeSum: 0,
    noOrderSum: 0,
    breakTimeSum: 0,
    maintenanceSum: 0,
    trialSum: 0,
    scheduleLossSum: 0,
    plannedDtSum: 0,
    unplannedDtSum: 0,
    setUpSum: 0,
    changeOverSum: 0,
    shutDownSum: 0,
    machineDowntimeSum: 0,
    productionDowntimeSum: 0,
    materialDowntimeSum: 0,
    otherDowntimeSum: 0,
    standardOutputSum: 0,
    goodOutputKgSum: 0,
    actualOutputSum: 0,
    rowCount: 0,
  }
  map.set(itemKey, created)
  return created
}

function collectEntryGroups(aoa: CellValue[][]): { map: Map<string, GroupAggregate>; dates: Set<string> } {
  const map = new Map<string, GroupAggregate>()
  const dates = new Set<string>()
  const columns = findEntryColumns(aoa)
  if (!columns) return { map, dates }

  for (let rowIndex = columns.headerRowIndex + 1; rowIndex < aoa.length; rowIndex += 1) {
    const row = aoa[rowIndex] ?? []
    const dateKey = normalizeDateKey(row[columns.tanggalCol] ?? null)
    const lineNumber = normalizeLineNumber(row[columns.lineCol] ?? null)
    const shiftNumber = normalizeShiftNumber(row[columns.shiftCol] ?? null)
    if (!dateKey || lineNumber === null || shiftNumber === null) continue
    const reguKey = normalizeRegu(row[columns.reguCol] ?? null)
    const itemCode = normalizeItemCode(row[columns.itemCol] ?? null)
    const itemDescription = String(row[columns.descriptionCol] ?? "").trim() || "-"
    const key = buildGroupKey(dateKey, lineNumber, shiftNumber, reguKey)

    const group = getOrCreateGroup(map, key, { dateKey, lineNumber, shiftNumber, reguKey, itemCodes: new Set<string>(), itemDescriptions: new Map<string, string>() })
    group.rowCount += 1
    group.itemSet.add(itemCode)
    group.itemCodes.add(itemCode)
    if (itemDescription !== "-" && !group.itemDescriptions.has(itemCode)) {
      group.itemDescriptions.set(itemCode, itemDescription)
    }

    const itemAggregate = getOrCreateRateItemAggregate(group.rateItemMap, itemCode)
    itemAggregate.rowCount += 1
    addRateValue(itemAggregate.availabilityRateSet, row[columns.availabilityRateCol] ?? null, "entry")
    addRateValue(itemAggregate.performanceRateSet, row[columns.performanceRateCol] ?? null, "entry")
    addRateValue(itemAggregate.qualityRateSet, row[columns.qualityRateCol] ?? null, "entry")
    addRateValue(itemAggregate.oeeRateSet, row[columns.oeeCol] ?? null, "entry")

    const itemMetric = getOrCreateItemMetricAggregate(group.itemMetricMap, itemCode)
    itemMetric.rowCount += 1
    itemMetric.calendarTimeSum += parseLocalizedNumber(row[columns.calendarTimeCol] ?? null) ?? 0
    itemMetric.noOrderSum += parseLocalizedNumber(row[columns.noOrderCol] ?? null) ?? 0
    itemMetric.breakTimeSum += parseLocalizedNumber(row[columns.breakTimeCol] ?? null) ?? 0
    itemMetric.maintenanceSum += parseLocalizedNumber(row[columns.maintenanceCol] ?? null) ?? 0
    itemMetric.trialSum += parseLocalizedNumber(row[columns.trialCol] ?? null) ?? 0
    itemMetric.scheduleLossSum += parseLocalizedNumber(row[columns.scheduleLossCol] ?? null) ?? 0
    itemMetric.plannedDtSum += parseLocalizedNumber(row[columns.plannedDtCol] ?? null) ?? 0
    itemMetric.unplannedDtSum += parseLocalizedNumber(row[columns.unplannedDtCol] ?? null) ?? 0
    itemMetric.setUpSum += parseLocalizedNumber(row[columns.setUpCol] ?? null) ?? 0
    itemMetric.changeOverSum += parseLocalizedNumber(row[columns.changeOverCol] ?? null) ?? 0
    itemMetric.shutDownSum += parseLocalizedNumber(row[columns.shutDownCol] ?? null) ?? 0
    itemMetric.machineDowntimeSum += parseLocalizedNumber(row[columns.machineDowntimeCol] ?? null) ?? 0
    itemMetric.productionDowntimeSum += parseLocalizedNumber(row[columns.productionDowntimeCol] ?? null) ?? 0
    itemMetric.materialDowntimeSum += parseLocalizedNumber(row[columns.materialDowntimeCol] ?? null) ?? 0
    itemMetric.otherDowntimeSum += parseLocalizedNumber(row[columns.otherDowntimeCol] ?? null) ?? 0
    itemMetric.standardOutputSum += parseLocalizedNumber(row[columns.standardOutputCol] ?? null) ?? 0
    itemMetric.goodOutputKgSum += parseLocalizedNumber(row[columns.goodOutputKgCol] ?? null) ?? 0
    itemMetric.actualOutputSum += parseLocalizedNumber(row[columns.actualOutputCol] ?? null) ?? 0

    group.calendarTimeSum += parseLocalizedNumber(row[columns.calendarTimeCol] ?? null) ?? 0
    group.noOrderSum += parseLocalizedNumber(row[columns.noOrderCol] ?? null) ?? 0
    group.breakTimeSum += parseLocalizedNumber(row[columns.breakTimeCol] ?? null) ?? 0
    group.maintenanceSum += parseLocalizedNumber(row[columns.maintenanceCol] ?? null) ?? 0
    group.trialSum += parseLocalizedNumber(row[columns.trialCol] ?? null) ?? 0
    group.scheduleLossSum += parseLocalizedNumber(row[columns.scheduleLossCol] ?? null) ?? 0
    group.plannedDtSum += parseLocalizedNumber(row[columns.plannedDtCol] ?? null) ?? 0
    group.unplannedDtSum += parseLocalizedNumber(row[columns.unplannedDtCol] ?? null) ?? 0
    group.setUpSum += parseLocalizedNumber(row[columns.setUpCol] ?? null) ?? 0
    group.changeOverSum += parseLocalizedNumber(row[columns.changeOverCol] ?? null) ?? 0
    group.shutDownSum += parseLocalizedNumber(row[columns.shutDownCol] ?? null) ?? 0
    group.machineDowntimeSum += parseLocalizedNumber(row[columns.machineDowntimeCol] ?? null) ?? 0
    group.productionDowntimeSum += parseLocalizedNumber(row[columns.productionDowntimeCol] ?? null) ?? 0
    group.materialDowntimeSum += parseLocalizedNumber(row[columns.materialDowntimeCol] ?? null) ?? 0
    group.otherDowntimeSum += parseLocalizedNumber(row[columns.otherDowntimeCol] ?? null) ?? 0
    group.standardOutputSum += parseLocalizedNumber(row[columns.standardOutputCol] ?? null) ?? 0
    group.goodOutputKgSum += parseLocalizedNumber(row[columns.goodOutputKgCol] ?? null) ?? 0
    group.actualOutputSum += parseLocalizedNumber(row[columns.actualOutputCol] ?? null) ?? 0
    dates.add(dateKey)
  }

  return { map, dates }
}

function collectReportGroups(aoa: CellValue[][]): { map: Map<string, GroupAggregate>; dates: Set<string> } {
  const map = new Map<string, GroupAggregate>()
  const dates = new Set<string>()
  const columns = findReportColumns(aoa)
  if (!columns) return { map, dates }

  for (let rowIndex = columns.headerRowIndex + 1; rowIndex < aoa.length; rowIndex += 1) {
    const row = aoa[rowIndex] ?? []
    const dateKey = normalizeDateKey(row[columns.trxTglCol] ?? null)
    const lineRaw = columns.namaMesinCol >= 0 ? row[columns.namaMesinCol] : row[columns.kodeMesinCol]
    const shiftRaw = columns.namaShiftCol >= 0 ? row[columns.namaShiftCol] : row[columns.kodeShiftCol]
    const lineNumber = normalizeLineNumber(lineRaw ?? null)
    const shiftNumber = normalizeShiftNumber(shiftRaw ?? null)
    if (!dateKey || lineNumber === null || shiftNumber === null) continue
    const reguKey = normalizeRegu(row[columns.reguCol] ?? null)
    const itemCode = normalizeItemCode(row[columns.itemCol] ?? null)
    const itemDescription = columns.descriptionCol >= 0
      ? String(row[columns.descriptionCol] ?? "").trim() || "-"
      : "-"
    const key = buildGroupKey(dateKey, lineNumber, shiftNumber, reguKey)

    const group = getOrCreateGroup(map, key, { dateKey, lineNumber, shiftNumber, reguKey, itemCodes: new Set<string>(), itemDescriptions: new Map<string, string>() })
    group.rowCount += 1
    group.itemSet.add(itemCode)
    group.itemCodes.add(itemCode)
    if (itemDescription !== "-" && !group.itemDescriptions.has(itemCode)) {
      group.itemDescriptions.set(itemCode, itemDescription)
    }

    const itemAggregate = getOrCreateRateItemAggregate(group.rateItemMap, itemCode)
    itemAggregate.rowCount += 1
    addRateValue(itemAggregate.availabilityRateSet, row[columns.arCol] ?? null, "report")
    addRateValue(itemAggregate.performanceRateSet, row[columns.prCol] ?? null, "report")
    addRateValue(itemAggregate.qualityRateSet, row[columns.qrCol] ?? null, "report")
    addRateValue(itemAggregate.oeeRateSet, row[columns.oeeCol] ?? null, "report")

    const itemMetric = getOrCreateItemMetricAggregate(group.itemMetricMap, itemCode)
    itemMetric.rowCount += 1
    itemMetric.calendarTimeSum += parseLocalizedNumber(row[columns.calendarTimeCol] ?? null) ?? 0
    itemMetric.noOrderSum += parseLocalizedNumber(row[columns.noOrderCol] ?? null) ?? 0
    itemMetric.breakTimeSum += parseLocalizedNumber(row[columns.breakTimeCol] ?? null) ?? 0
    itemMetric.maintenanceSum += parseLocalizedNumber(row[columns.maintenanceCol] ?? null) ?? 0
    itemMetric.trialSum += parseLocalizedNumber(row[columns.trialCol] ?? null) ?? 0
    itemMetric.scheduleLossSum += parseLocalizedNumber(row[columns.scheduleLossCol] ?? null) ?? 0
    itemMetric.plannedDtSum += parseLocalizedNumber(row[columns.plannedDtCol] ?? null) ?? 0
    itemMetric.unplannedDtSum += parseLocalizedNumber(row[columns.unplannedDtCol] ?? null) ?? 0
    itemMetric.standardOutputSum += parseLocalizedNumber(row[columns.standardOutputCol] ?? null) ?? 0
    itemMetric.goodOutputKgSum += parseLocalizedNumber(row[columns.goodOutputKgCol] ?? null) ?? 0
    itemMetric.actualOutputSum += parseLocalizedNumber(row[columns.totalInputCol] ?? null) ?? 0

    group.calendarTimeSum += parseLocalizedNumber(row[columns.calendarTimeCol] ?? null) ?? 0
    group.noOrderSum += parseLocalizedNumber(row[columns.noOrderCol] ?? null) ?? 0
    group.breakTimeSum += parseLocalizedNumber(row[columns.breakTimeCol] ?? null) ?? 0
    group.maintenanceSum += parseLocalizedNumber(row[columns.maintenanceCol] ?? null) ?? 0
    group.trialSum += parseLocalizedNumber(row[columns.trialCol] ?? null) ?? 0
    group.scheduleLossSum += parseLocalizedNumber(row[columns.scheduleLossCol] ?? null) ?? 0
    group.plannedDtSum += parseLocalizedNumber(row[columns.plannedDtCol] ?? null) ?? 0
    group.unplannedDtSum += parseLocalizedNumber(row[columns.unplannedDtCol] ?? null) ?? 0
    group.standardOutputSum += parseLocalizedNumber(row[columns.standardOutputCol] ?? null) ?? 0
    group.goodOutputKgSum += parseLocalizedNumber(row[columns.goodOutputKgCol] ?? null) ?? 0
    group.actualOutputSum += parseLocalizedNumber(row[columns.totalInputCol] ?? null) ?? 0
    dates.add(dateKey)
  }

  return { map, dates }
}

function isNearZero(value: number | null): boolean {
  return value === null || Math.abs(value) < 1e-9
}

function buildMetricDetail(params: {
  key: OeeComparisonMetricKey
  label: string
  unit: "minute" | "kg" | "count"
  entryValue: number | null
  reportValue: number | null
  tolerance: number
  affectsStatus: boolean
}): OeeComparisonMetricDetail {
  const { key, label, unit, entryValue, reportValue, tolerance, affectsStatus } = params
  if (entryValue === null && reportValue === null) {
    return {
      key,
      label,
      unit,
      entryValue,
      reportValue,
      gapValue: null,
      tolerance,
      outcome: "match",
      affectsStatus,
    }
  }
  if (entryValue === null) {
    return {
      key,
      label,
      unit,
      entryValue,
      reportValue,
      gapValue: null,
      tolerance,
      outcome: "missing-entry",
      affectsStatus,
    }
  }
  if (reportValue === null) {
    return {
      key,
      label,
      unit,
      entryValue,
      reportValue,
      gapValue: null,
      tolerance,
      outcome: "missing-report",
      affectsStatus,
    }
  }

  const gapValue = entryValue - reportValue
  return {
    key,
    label,
    unit,
    entryValue,
    reportValue,
    gapValue,
    tolerance,
    outcome: Math.abs(gapValue) > tolerance ? "mismatch" : "match",
    affectsStatus,
  }
}

function buildCalendarTimeRuleDetail(
  row: OeeComparisonTableRow,
  tolerance: number
): OeeComparisonMetricDetail {
  const entryExpectedCalendarTime = row.entryExpectedCalendarTime
  const reportExpectedCalendarTime = row.reportExpectedCalendarTime
  const entryValue = row.entryCalendarTime
  const reportValue = row.reportCalendarTime
  const entryGap = row.entryCalendarTimeRuleGap
  const reportGap = row.reportCalendarTimeRuleGap

  if (entryExpectedCalendarTime === null && reportExpectedCalendarTime === null) {
    return {
      key: "calendarTimeRule",
      label: "Calendar Time Rule",
      unit: "minute",
      entryValue,
      reportValue,
      gapValue: null,
      tolerance,
      outcome: "match",
      affectsStatus: false,
      description: "Rule tidak berlaku untuk hari/shift ini.",
    }
  }

  const entryMissing = entryValue === null
  const reportMissing = reportValue === null
  if (entryMissing && reportMissing) {
    return {
      key: "calendarTimeRule",
      label: "Calendar Time Rule",
      unit: "minute",
      entryValue,
      reportValue,
      gapValue: null,
      tolerance,
      outcome: "match",
      affectsStatus: true,
      description: getCalendarTimeRuleDescription(
        row.dateKey,
        row.shiftNumber,
        entryExpectedCalendarTime,
        reportExpectedCalendarTime
      ),
    }
  }

  if (entryMissing) {
    return {
      key: "calendarTimeRule",
      label: "Calendar Time Rule",
      unit: "minute",
      entryValue,
      reportValue,
      gapValue: reportGap,
      tolerance,
      outcome: "missing-entry",
      affectsStatus: true,
      description: getCalendarTimeRuleDescription(
        row.dateKey,
        row.shiftNumber,
        entryExpectedCalendarTime,
        reportExpectedCalendarTime
      ),
    }
  }

  if (reportMissing) {
    return {
      key: "calendarTimeRule",
      label: "Calendar Time Rule",
      unit: "minute",
      entryValue,
      reportValue,
      gapValue: entryGap,
      tolerance,
      outcome: "missing-report",
      affectsStatus: true,
      description: getCalendarTimeRuleDescription(
        row.dateKey,
        row.shiftNumber,
        entryExpectedCalendarTime,
        reportExpectedCalendarTime
      ),
    }
  }

  const maxGap = Math.max(Math.abs(entryGap ?? 0), Math.abs(reportGap ?? 0))
  return {
    key: "calendarTimeRule",
    label: "Calendar Time Rule",
    unit: "minute",
    entryValue,
    reportValue,
    gapValue: maxGap,
    tolerance,
    outcome: maxGap > tolerance ? "mismatch" : "match",
    affectsStatus: true,
    description: getCalendarTimeRuleDescription(
      row.dateKey,
      row.shiftNumber,
      entryExpectedCalendarTime,
      reportExpectedCalendarTime
    ),
  }
}

function getSingleRateValue(rateSet: Set<number>): number | null {
  if (rateSet.size !== 1) return null
  const [single] = Array.from(rateSet)
  return Number.isFinite(single) ? single : null
}

function buildRateMetricDetail(params: {
  key: OeeRateMetricKey
  label: string
  itemKey: string
  entrySet: Set<number> | null
  reportSet: Set<number> | null
}): OeeRateMetricDetail {
  const { key, label, itemKey, entrySet, reportSet } = params

  if (itemKey === "(NONE)") {
    return {
      key,
      label,
      entryValue: null,
      reportValue: null,
      gapValue: null,
      tolerance: RATE_TOLERANCE,
      outcome: "no-item",
    }
  }

  const entryCount = entrySet?.size ?? 0
  const reportCount = reportSet?.size ?? 0

  if (entryCount > 1 && reportCount > 1) {
    return {
      key,
      label,
      entryValue: null,
      reportValue: null,
      gapValue: null,
      tolerance: RATE_TOLERANCE,
      outcome: "ambiguous-both",
    }
  }

  if (entryCount > 1) {
    return {
      key,
      label,
      entryValue: null,
      reportValue: getSingleRateValue(reportSet ?? new Set<number>()),
      gapValue: null,
      tolerance: RATE_TOLERANCE,
      outcome: "ambiguous-entry",
    }
  }

  if (reportCount > 1) {
    return {
      key,
      label,
      entryValue: getSingleRateValue(entrySet ?? new Set<number>()),
      reportValue: null,
      gapValue: null,
      tolerance: RATE_TOLERANCE,
      outcome: "ambiguous-report",
    }
  }

  const entryValue = getSingleRateValue(entrySet ?? new Set<number>())
  const reportValue = getSingleRateValue(reportSet ?? new Set<number>())

  if (entryValue === null && reportValue === null) {
    return {
      key,
      label,
      entryValue,
      reportValue,
      gapValue: null,
      tolerance: RATE_TOLERANCE,
      outcome: "match",
    }
  }

  if (entryValue === null) {
    return {
      key,
      label,
      entryValue,
      reportValue,
      gapValue: null,
      tolerance: RATE_TOLERANCE,
      outcome: "missing-entry",
    }
  }

  if (reportValue === null) {
    return {
      key,
      label,
      entryValue,
      reportValue,
      gapValue: null,
      tolerance: RATE_TOLERANCE,
      outcome: "missing-report",
    }
  }

  const gapValue = entryValue - reportValue
  return {
    key,
    label,
    entryValue,
    reportValue,
    gapValue,
    tolerance: RATE_TOLERANCE,
    outcome: Math.abs(gapValue) <= RATE_TOLERANCE ? "match" : "mismatch",
  }
}

export function buildOeeComparison({
  entryAoa,
  reportAoa,
  activeLineNumbers,
  thresholds,
}: BuildOeeComparisonParams): BuildOeeComparisonResult {
  const baseResult = buildOeeComparisonBase({ entryAoa, reportAoa, activeLineNumbers })
  return applyOeeComparisonThresholds(baseResult, thresholds)
}

export function buildOeeComparisonBase({
  entryAoa,
  reportAoa,
  activeLineNumbers,
}: Omit<BuildOeeComparisonParams, "thresholds">): BuildOeeComparisonBaseResult {
  const entry = collectEntryGroups(entryAoa)
  const report = collectReportGroups(reportAoa)
  const entrySaturdayAll480ModeMap = buildSaturdayAll480ModeMap(entry.map)
  const reportSaturdayAll480ModeMap = buildSaturdayAll480ModeMap(report.map)

  const overlapDates = Array.from(entry.dates)
    .filter((dateKey) => report.dates.has(dateKey))
    .sort()

  const keys = new Set<string>()
  entry.map.forEach((_value, key) => keys.add(key))
  report.map.forEach((_value, key) => keys.add(key))

  const rows: OeeComparisonBaseRow[] = []
  const excludedInactiveLines = new Set<number>()

  keys.forEach((key) => {
    const entryGroup = entry.map.get(key) ?? null
    const reportGroup = report.map.get(key) ?? null
    const seed = entryGroup ?? reportGroup
    if (!seed) return

    if (activeLineNumbers && activeLineNumbers.size > 0 && !activeLineNumbers.has(seed.lineNumber)) {
      excludedInactiveLines.add(seed.lineNumber)
      return
    }

    const entryCalendarTime = entryGroup ? entryGroup.calendarTimeSum : null
    const reportCalendarTime = reportGroup ? reportGroup.calendarTimeSum : null
    const entryExpectedCalendarTime = getCalendarTimeRuleExpected(
      seed.dateKey,
      seed.lineNumber,
      seed.shiftNumber,
      entrySaturdayAll480ModeMap
    )
    const reportExpectedCalendarTime = getCalendarTimeRuleExpected(
      seed.dateKey,
      seed.lineNumber,
      seed.shiftNumber,
      reportSaturdayAll480ModeMap
    )
    const entryCalendarTimeRuleGap =
      entryExpectedCalendarTime !== null && entryCalendarTime !== null
        ? entryCalendarTime - entryExpectedCalendarTime
        : null
    const reportCalendarTimeRuleGap =
      reportExpectedCalendarTime !== null && reportCalendarTime !== null
        ? reportCalendarTime - reportExpectedCalendarTime
        : null
    const entryNoOrder = entryGroup ? entryGroup.noOrderSum : null
    const reportNoOrder = reportGroup ? reportGroup.noOrderSum : null
    const entryBreakTime = entryGroup ? entryGroup.breakTimeSum : null
    const reportBreakTime = reportGroup ? reportGroup.breakTimeSum : null
    const entryMaintenance = entryGroup ? entryGroup.maintenanceSum : null
    const reportMaintenance = reportGroup ? reportGroup.maintenanceSum : null
    const entryTrial = entryGroup ? entryGroup.trialSum : null
    const reportTrial = reportGroup ? reportGroup.trialSum : null
    const entryScheduleLoss = entryGroup ? entryGroup.scheduleLossSum : null
    const reportScheduleLoss = reportGroup ? reportGroup.scheduleLossSum : null
    const entryPlannedDt = entryGroup ? entryGroup.plannedDtSum : null
    const reportPlannedDt = reportGroup ? reportGroup.plannedDtSum : null
    const entryUnplannedDt = entryGroup ? entryGroup.unplannedDtSum : null
    const reportUnplannedDt = reportGroup ? reportGroup.unplannedDtSum : null
    const entryStandardOutput = entryGroup ? entryGroup.standardOutputSum : null
    const reportStandardOutput = reportGroup ? reportGroup.standardOutputSum : null
    const entryGoodOutputKg = entryGroup ? entryGroup.goodOutputKgSum : null
    const reportGoodOutputKg = reportGroup ? reportGroup.goodOutputKgSum : null
    const entryActualOutput = entryGroup ? entryGroup.actualOutputSum : null
    const reportActualOutput = reportGroup ? reportGroup.actualOutputSum : null

    const gapCalendarTime = entryCalendarTime !== null && reportCalendarTime !== null ? entryCalendarTime - reportCalendarTime : null
    const gapNoOrder = entryNoOrder !== null && reportNoOrder !== null ? entryNoOrder - reportNoOrder : null
    const gapBreakTime = entryBreakTime !== null && reportBreakTime !== null ? entryBreakTime - reportBreakTime : null
    const gapMaintenance =
      entryMaintenance !== null && reportMaintenance !== null ? entryMaintenance - reportMaintenance : null
    const gapTrial = entryTrial !== null && reportTrial !== null ? entryTrial - reportTrial : null
    const gapScheduleLoss = entryScheduleLoss !== null && reportScheduleLoss !== null ? entryScheduleLoss - reportScheduleLoss : null
    const gapPlannedDt = entryPlannedDt !== null && reportPlannedDt !== null ? entryPlannedDt - reportPlannedDt : null
    const gapUnplannedDt =
      entryUnplannedDt !== null && reportUnplannedDt !== null ? entryUnplannedDt - reportUnplannedDt : null
    const gapStandardOutput =
      entryStandardOutput !== null && reportStandardOutput !== null ? entryStandardOutput - reportStandardOutput : null
    const gapGoodOutputKg =
      entryGoodOutputKg !== null && reportGoodOutputKg !== null ? entryGoodOutputKg - reportGoodOutputKg : null
    const gapActualOutput =
      entryActualOutput !== null && reportActualOutput !== null ? entryActualOutput - reportActualOutput : null

    const notes: string[] = []
    const hasDuplicateEntry = (entryGroup?.rowCount ?? 0) > 1
    const hasDuplicateReport = (reportGroup?.rowCount ?? 0) > 1
    const hasSplitItem = Boolean(entryGroup && reportGroup && entryGroup.itemSet.size !== reportGroup.itemSet.size)

    if (hasDuplicateEntry) notes.push(`Duplikat Entry (${entryGroup?.rowCount})`)
    if (hasDuplicateReport) notes.push(`Duplikat Report (${reportGroup?.rowCount})`)
    if (hasSplitItem && entryGroup && reportGroup) {
      notes.push(`Item split (${entryGroup.itemSet.size} vs ${reportGroup.itemSet.size})`)
    }

    const entryItems = Array.from(entryGroup?.itemSet ?? []).sort()
    const reportItems = Array.from(reportGroup?.itemSet ?? []).sort()

    const allItemCodes = Array.from(new Set<string>([
      ...Array.from(entryGroup?.itemCodes ?? []),
      ...Array.from(reportGroup?.itemCodes ?? []),
    ])).sort()
    const entryItemCodes = Array.from(entryGroup?.itemCodes ?? []).sort()
    const reportItemCodes = Array.from(reportGroup?.itemCodes ?? []).sort()

    const displayItemCode = allItemCodes.length === 0
      ? "(NONE)"
      : allItemCodes.length <= 3
        ? allItemCodes.join(", ")
        : `(${allItemCodes.length} items)`

    const entryItemDescription = entryGroup
      ? (entryItemCodes.length === 1
        ? (entryGroup.itemDescriptions.get(entryItemCodes[0]) ?? "-")
        : "-")
      : "-"
    const reportItemDescription = reportGroup
      ? (reportItemCodes.length === 1
        ? (reportGroup.itemDescriptions.get(reportItemCodes[0]) ?? "-")
        : "-")
      : "-"

    const itemMetrics: Record<string, ItemMetricRow> = {}
    for (const ic of allItemCodes) {
      const eIM = entryGroup?.itemMetricMap.get(ic) ?? null
      const rIM = reportGroup?.itemMetricMap.get(ic) ?? null
      itemMetrics[ic] = {
        itemCode: ic,
        itemDescription: entryGroup?.itemDescriptions.get(ic) ?? reportGroup?.itemDescriptions.get(ic) ?? "-",
        entryCalendarTime: eIM ? eIM.calendarTimeSum : null,
        reportCalendarTime: rIM ? rIM.calendarTimeSum : null,
        entryNoOrder: eIM ? eIM.noOrderSum : null,
        reportNoOrder: rIM ? rIM.noOrderSum : null,
        entryBreakTime: eIM ? eIM.breakTimeSum : null,
        reportBreakTime: rIM ? rIM.breakTimeSum : null,
        entryMaintenance: eIM ? eIM.maintenanceSum : null,
        reportMaintenance: rIM ? rIM.maintenanceSum : null,
        entryTrial: eIM ? eIM.trialSum : null,
        reportTrial: rIM ? rIM.trialSum : null,
        entryScheduleLoss: eIM ? eIM.scheduleLossSum : null,
        reportScheduleLoss: rIM ? rIM.scheduleLossSum : null,
        entryPlannedDt: eIM ? eIM.plannedDtSum : null,
        reportPlannedDt: rIM ? rIM.plannedDtSum : null,
        entrySetUp: eIM ? eIM.setUpSum : null,
        entryChangeOver: eIM ? eIM.changeOverSum : null,
        entryShutDown: eIM ? eIM.shutDownSum : null,
        entryMachineDowntime: eIM ? eIM.machineDowntimeSum : null,
        entryProductionDowntime: eIM ? eIM.productionDowntimeSum : null,
        entryMaterialDowntime: eIM ? eIM.materialDowntimeSum : null,
        entryOtherDowntime: eIM ? eIM.otherDowntimeSum : null,
        entryUnplannedDt: eIM ? eIM.unplannedDtSum : null,
        reportUnplannedDt: rIM ? rIM.unplannedDtSum : null,
        entryStandardOutput: eIM ? eIM.standardOutputSum : null,
        reportStandardOutput: rIM ? rIM.standardOutputSum : null,
        entryGoodOutputKg: eIM ? eIM.goodOutputKgSum : null,
        reportGoodOutputKg: rIM ? rIM.goodOutputKgSum : null,
        entryActualOutput: eIM ? eIM.actualOutputSum : null,
        reportActualOutput: rIM ? rIM.actualOutputSum : null,
      }
    }

    rows.push({
      key,
      dateKey: seed.dateKey,
      lineNumber: seed.lineNumber,
      lineLabel: `LINE${String(seed.lineNumber).padStart(2, "0")}`,
      shiftNumber: seed.shiftNumber,
      shiftLabel: `Shift ${seed.shiftNumber}`,
      reguKey: seed.reguKey,
      itemCode: displayItemCode,
      entryItemCodes,
      reportItemCodes,
      entryItemDescription,
      reportItemDescription,
      entryRowCount: entryGroup?.rowCount ?? 0,
      reportRowCount: reportGroup?.rowCount ?? 0,
      entryItemDistinctCount: entryGroup?.itemSet.size ?? 0,
      reportItemDistinctCount: reportGroup?.itemSet.size ?? 0,
      entryCalendarTime,
      reportCalendarTime,
      gapCalendarTime,
      entryExpectedCalendarTime,
      reportExpectedCalendarTime,
      entryCalendarTimeRuleGap,
      reportCalendarTimeRuleGap,
      calendarTimeRuleOutcome: "match",
      entryNoOrder,
      reportNoOrder,
      gapNoOrder,
      entryBreakTime,
      reportBreakTime,
      gapBreakTime,
      entryMaintenance,
      reportMaintenance,
      gapMaintenance,
      entryTrial,
      reportTrial,
      gapTrial,
      entryScheduleLoss,
      reportScheduleLoss,
      gapScheduleLoss,
      entryPlannedDt,
      reportPlannedDt,
      gapPlannedDt,
      entrySetUp: entryGroup ? entryGroup.setUpSum : null,
      entryChangeOver: entryGroup ? entryGroup.changeOverSum : null,
      entryShutDown: entryGroup ? entryGroup.shutDownSum : null,
      entryMachineDowntime: entryGroup ? entryGroup.machineDowntimeSum : null,
      entryProductionDowntime: entryGroup ? entryGroup.productionDowntimeSum : null,
      entryMaterialDowntime: entryGroup ? entryGroup.materialDowntimeSum : null,
      entryOtherDowntime: entryGroup ? entryGroup.otherDowntimeSum : null,
      entryUnplannedDt,
      reportUnplannedDt,
      gapUnplannedDt,
      entryStandardOutput,
      reportStandardOutput,
      gapStandardOutput,
      entryGoodOutputKg,
      reportGoodOutputKg,
      gapGoodOutputKg,
      entryActualOutput,
      reportActualOutput,
      gapActualOutput,
      hasDuplicateEntry,
      hasDuplicateReport,
      hasSplitItem,
      status: !entryGroup && reportGroup ? "missing-entry" : entryGroup && !reportGroup ? "missing-report" : "ok",
      notes,
      entryItems,
      reportItems,
      entryRateItemMap: entryGroup?.rateItemMap ?? new Map<string, RateItemAggregate>(),
      reportRateItemMap: reportGroup?.rateItemMap ?? new Map<string, RateItemAggregate>(),
      itemMetrics,
    })
  })

  rows.sort((left, right) => {
    if (left.dateKey !== right.dateKey) return left.dateKey.localeCompare(right.dateKey)
    if (left.lineNumber !== right.lineNumber) return left.lineNumber - right.lineNumber
    if (left.shiftNumber !== right.shiftNumber) return left.shiftNumber - right.shiftNumber
    return left.reguKey.localeCompare(right.reguKey)
  })

  const summary: OeeComparisonBaseSummary = {
    overlapDateCount: overlapDates.length,
    rowCount: rows.length,
    splitItemCount: rows.filter((row) => row.entryItemDistinctCount !== row.reportItemDistinctCount).length,
    duplicateCount: rows.filter((row) => row.entryRowCount > 1 || row.reportRowCount > 1).length,
    excludedInactiveLineCount: excludedInactiveLines.size,
    nonOverlappingEntryDateCount: Array.from(entry.dates).filter((dateKey) => !report.dates.has(dateKey)).length,
    nonOverlappingReportDateCount: Array.from(report.dates).filter((dateKey) => !entry.dates.has(dateKey)).length,
  }

  return { rows, summary, overlapDates }
}

function buildMetricDetailsForRow(
  row: OeeComparisonTableRow,
  thresholds: OeeComparisonThresholds,
  options?: OeeComparisonOptions
): OeeComparisonMetricDetail[] {
  const metricDetails: OeeComparisonMetricDetail[] = [
    buildMetricDetail({ key: "noOrder", label: "No Order", unit: "minute", entryValue: row.entryNoOrder, reportValue: row.reportNoOrder, tolerance: thresholds.noOrder, affectsStatus: true }),
    buildMetricDetail({ key: "breakTime", label: "Break Time", unit: "minute", entryValue: row.entryBreakTime, reportValue: row.reportBreakTime, tolerance: thresholds.breakTime, affectsStatus: true }),
    buildMetricDetail({ key: "maintenance", label: "Maintenance", unit: "minute", entryValue: row.entryMaintenance, reportValue: row.reportMaintenance, tolerance: thresholds.maintenance, affectsStatus: true }),
    buildMetricDetail({ key: "trial", label: "Trial", unit: "minute", entryValue: row.entryTrial, reportValue: row.reportTrial, tolerance: thresholds.trial, affectsStatus: true }),
    buildMetricDetail({ key: "calendarTime", label: "Calendar Time", unit: "minute", entryValue: row.entryCalendarTime, reportValue: row.reportCalendarTime, tolerance: thresholds.calendarTime, affectsStatus: true }),
    buildMetricDetail({ key: "scheduleLoss", label: "Schedule Loss", unit: "minute", entryValue: row.entryScheduleLoss, reportValue: row.reportScheduleLoss, tolerance: thresholds.scheduleLoss, affectsStatus: true }),
    buildMetricDetail({ key: "plannedDt", label: "Planned DT", unit: "minute", entryValue: row.entryPlannedDt, reportValue: row.reportPlannedDt, tolerance: thresholds.plannedDt, affectsStatus: true }),
    buildMetricDetail({ key: "unplannedDt", label: "Unplanned DT", unit: "minute", entryValue: row.entryUnplannedDt, reportValue: row.reportUnplannedDt, tolerance: thresholds.unplannedDt, affectsStatus: true }),
    buildMetricDetail({ key: "standardOutput", label: "Standard Output", unit: "kg", entryValue: row.entryStandardOutput, reportValue: row.reportStandardOutput, tolerance: thresholds.standardOutput, affectsStatus: true }),
    buildMetricDetail({ key: "goodOutputKg", label: "Good Output Kg", unit: "kg", entryValue: row.entryGoodOutputKg, reportValue: row.reportGoodOutputKg, tolerance: thresholds.goodOutputKg, affectsStatus: true }),
    buildMetricDetail({ key: "actualOutput", label: "Actual Output", unit: "kg", entryValue: row.entryActualOutput, reportValue: row.reportActualOutput, tolerance: thresholds.actualOutput, affectsStatus: true }),
    buildMetricDetail({ key: "itemDistinctCount", label: "Item Distinct", unit: "count", entryValue: row.entryItemDistinctCount, reportValue: row.reportItemDistinctCount, tolerance: 0, affectsStatus: false }),
  ]

  if (options?.calendarTimeRuleEnabled) {
    metricDetails.splice(5, 0, buildCalendarTimeRuleDetail(row, thresholds.calendarTimeRule))
  }

  return metricDetails
}

function getRowStatus(
  row: OeeComparisonTableRow,
  metricDetails: OeeComparisonMetricDetail[]
): { status: OeeComparisonStatus; matchedMetricCount: number; mismatchedMetricCount: number } {
  const matchedMetricCount = metricDetails.filter((metric) => metric.outcome === "match").length
  const mismatchedMetricCount = metricDetails.filter((metric) => metric.outcome === "mismatch" && metric.affectsStatus).length

  if (row.entryRowCount === 0 && row.reportRowCount > 0) {
    return { status: "missing-entry", matchedMetricCount, mismatchedMetricCount }
  }
  if (row.entryRowCount > 0 && row.reportRowCount === 0) {
    return { status: "missing-report", matchedMetricCount, mismatchedMetricCount }
  }

  const hasMismatch = metricDetails.some((metric) => metric.affectsStatus && metric.outcome === "mismatch")
  return { status: hasMismatch ? "mismatch" : "ok", matchedMetricCount, mismatchedMetricCount }
}

export function applyOeeComparisonThresholds(
  baseResult: BuildOeeComparisonBaseResult,
  thresholds?: Partial<OeeComparisonThresholds>,
  options?: OeeComparisonOptions
): BuildOeeComparisonThresholdResult {
  const resolvedThresholds = resolveOeeComparisonThresholds(thresholds)

  let okCount = 0
  let mismatchCount = 0
  let missingEntryCount = 0
  let missingReportCount = 0

  const rows = baseResult.rows.map<OeeComparisonTableRow>((row) => {
    const metricDetails = buildMetricDetailsForRow(row, resolvedThresholds, options)
    const { status } = getRowStatus(row, metricDetails)
    const calendarTimeRuleOutcome =
      metricDetails.find((metric) => metric.key === "calendarTimeRule")?.outcome ?? row.calendarTimeRuleOutcome

    if (status === "ok") okCount += 1
    else if (status === "mismatch") mismatchCount += 1
    else if (status === "missing-entry") missingEntryCount += 1
    else if (status === "missing-report") missingReportCount += 1

    if (status === row.status && calendarTimeRuleOutcome === row.calendarTimeRuleOutcome) {
      return row
    }
    return { ...row, status, calendarTimeRuleOutcome }
  })

  return {
    rows,
    overlapDates: baseResult.overlapDates,
    summary: {
      ...baseResult.summary,
      okCount,
      mismatchCount,
      missingEntryCount,
      missingReportCount,
    },
  }
}

export function buildOeeComparisonDetailRow(
  baseResult: BuildOeeComparisonBaseResult,
  rowKey: string,
  thresholds?: Partial<OeeComparisonThresholds>,
  options?: OeeComparisonOptions
): OeeComparisonRow | null {
  const baseRow = baseResult.rows.find((row) => row.key === rowKey)
  if (!baseRow) return null

  const resolvedThresholds = resolveOeeComparisonThresholds(thresholds)
  const metricDetails = buildMetricDetailsForRow(baseRow, resolvedThresholds, options)
  const { status, matchedMetricCount, mismatchedMetricCount } = getRowStatus(baseRow, metricDetails)

  const reportItemSet = new Set(baseRow.reportItems)
  const entryItemSet = new Set(baseRow.entryItems)
  const onlyInEntryItems = baseRow.entryItems.filter((item) => !reportItemSet.has(item))
  const onlyInReportItems = baseRow.reportItems.filter((item) => !entryItemSet.has(item))
  const rateItemKeys = Array.from(new Set<string>([...baseRow.entryItems, ...baseRow.reportItems])).sort()

  let rateMismatchItemCount = 0
  let rateAmbiguousItemCount = 0

  const rateComparisons = rateItemKeys.map<OeeRateItemComparison>((itemKey) => {
    const entryRateAggregate = baseRow.entryRateItemMap.get(itemKey) ?? null
    const reportRateAggregate = baseRow.reportRateItemMap.get(itemKey) ?? null
    const metrics: OeeRateMetricDetail[] = [
      buildRateMetricDetail({ key: "availabilityRate", label: "AR", itemKey, entrySet: entryRateAggregate?.availabilityRateSet ?? null, reportSet: reportRateAggregate?.availabilityRateSet ?? null }),
      buildRateMetricDetail({ key: "performanceRate", label: "PR", itemKey, entrySet: entryRateAggregate?.performanceRateSet ?? null, reportSet: reportRateAggregate?.performanceRateSet ?? null }),
      buildRateMetricDetail({ key: "qualityRate", label: "QR", itemKey, entrySet: entryRateAggregate?.qualityRateSet ?? null, reportSet: reportRateAggregate?.qualityRateSet ?? null }),
      buildRateMetricDetail({ key: "oeeRate", label: "OEE", itemKey, entrySet: entryRateAggregate?.oeeRateSet ?? null, reportSet: reportRateAggregate?.oeeRateSet ?? null }),
    ]
    const matchedMetricCount = metrics.filter((metric) => metric.outcome === "match").length
    const mismatchedMetricCount = metrics.filter((metric) => metric.outcome === "mismatch").length
    const hasAmbiguousMetric = metrics.some(
      (metric) =>
        metric.outcome === "ambiguous-entry" || metric.outcome === "ambiguous-report" || metric.outcome === "ambiguous-both"
    )
    if (mismatchedMetricCount > 0) rateMismatchItemCount += 1
    if (hasAmbiguousMetric) rateAmbiguousItemCount += 1

    const notes: string[] = []
    if ((entryRateAggregate?.rowCount ?? 0) > 1) notes.push(`Duplikat item Entry (${entryRateAggregate?.rowCount})`)
    if ((reportRateAggregate?.rowCount ?? 0) > 1) notes.push(`Duplikat item Report (${reportRateAggregate?.rowCount})`)

    return {
      itemKey,
      entryRowCount: entryRateAggregate?.rowCount ?? 0,
      reportRowCount: reportRateAggregate?.rowCount ?? 0,
      metrics,
      matchedMetricCount,
      mismatchedMetricCount,
      notes,
    }
  })

  return {
    ...baseRow,
    status,
    metricDetails,
    matchedMetricCount,
    mismatchedMetricCount,
    rateItemCount: rateComparisons.length,
    rateMismatchItemCount,
    rateAmbiguousItemCount,
    rateComparisons,
    itemBreakdown: {
      entryItems: baseRow.entryItems,
      reportItems: baseRow.reportItems,
      onlyInEntryItems,
      onlyInReportItems,
    },
  }
}

export function filterOeeComparisonRows(
  rows: OeeComparisonTableRow[],
  options: FilterOeeComparisonOptions
): OeeComparisonTableRow[] {
  return rows.filter((row) => {
    if (options.hideMatched && row.status === "ok") return false

    if (options.hideZero) {
      if (
        isNearZero(row.entryCalendarTime) &&
        isNearZero(row.reportCalendarTime) &&
        isNearZero(row.entryNoOrder) &&
        isNearZero(row.reportNoOrder) &&
        isNearZero(row.entryBreakTime) &&
        isNearZero(row.reportBreakTime) &&
        isNearZero(row.entryMaintenance) &&
        isNearZero(row.reportMaintenance) &&
        isNearZero(row.entryTrial) &&
        isNearZero(row.reportTrial) &&
        isNearZero(row.entryScheduleLoss) &&
        isNearZero(row.reportScheduleLoss) &&
        isNearZero(row.entryPlannedDt) &&
        isNearZero(row.reportPlannedDt) &&
        isNearZero(row.entryUnplannedDt) &&
        isNearZero(row.reportUnplannedDt) &&
        isNearZero(row.entryStandardOutput) &&
        isNearZero(row.reportStandardOutput) &&
        isNearZero(row.entryGoodOutputKg) &&
        isNearZero(row.reportGoodOutputKg)
      ) {
        return false
      }
    }

    if (options.status === "all") return true
    if (options.status === "missing") {
      return row.status === "missing-entry" || row.status === "missing-report"
    }
    if (options.status === "missing-entry") {
      return row.status === "missing-entry"
    }
    if (options.status === "missing-report") {
      return row.status === "missing-report"
    }
    if (options.status === "split-item") {
      return row.entryItemDistinctCount !== row.reportItemDistinctCount
    }
    if (options.status === "duplicate-note") {
      return row.entryRowCount > 1 || row.reportRowCount > 1
    }
    return row.status === options.status
  })
}

export const OEE_COMPARISON_TOLERANCE = { ...DEFAULT_OEE_COMPARISON_THRESHOLDS } as const
