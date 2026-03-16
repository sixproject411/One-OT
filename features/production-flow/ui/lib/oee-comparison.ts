import * as XLSX from "xlsx-js-style"

import type { CellValue } from "@/features/production-flow/ui/lib/dashboard-utils"

export type OeeComparisonThresholdKey =
  | "noOrder"
  | "breakTime"
  | "maintenance"
  | "trial"
  | "calendarTime"
  | "scheduleLoss"
  | "plannedDt"
  | "unplannedDt"
  | "standardOutput"
  | "goodOutputKg"

export interface OeeComparisonThresholds {
  noOrder: number
  breakTime: number
  maintenance: number
  trial: number
  calendarTime: number
  scheduleLoss: number
  plannedDt: number
  unplannedDt: number
  standardOutput: number
  goodOutputKg: number
}

export const DEFAULT_OEE_COMPARISON_THRESHOLDS: OeeComparisonThresholds = {
  noOrder: 0,
  breakTime: 0,
  maintenance: 0,
  trial: 0,
  calendarTime: 0.001,
  scheduleLoss: 0.001,
  plannedDt: 0.001,
  unplannedDt: 0.001,
  standardOutput: 2,
  goodOutputKg: 0.5,
}

const THRESHOLD_KEYS: OeeComparisonThresholdKey[] = [
  "noOrder",
  "breakTime",
  "maintenance",
  "trial",
  "calendarTime",
  "scheduleLoss",
  "plannedDt",
  "unplannedDt",
  "standardOutput",
  "goodOutputKg",
]

export type OeeComparisonStatus = "ok" | "mismatch" | "missing-entry" | "missing-report"

export type OeeComparisonStatusFilter = "all" | "mismatch" | "missing" | "split-item" | "duplicate-note" | "ok"

export type OeeComparisonMetricKey =
  | "noOrder"
  | "breakTime"
  | "maintenance"
  | "trial"
  | "calendarTime"
  | "scheduleLoss"
  | "plannedDt"
  | "unplannedDt"
  | "standardOutput"
  | "goodOutputKg"
  | "itemDistinctCount"

export type OeeComparisonMetricOutcome = "match" | "mismatch" | "missing-entry" | "missing-report"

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
}

export interface OeeComparisonItemBreakdown {
  entryItems: string[]
  reportItems: string[]
  onlyInEntryItems: string[]
  onlyInReportItems: string[]
}

export interface OeeComparisonRow {
  key: string
  dateKey: string
  lineNumber: number
  lineLabel: string
  shiftNumber: number
  shiftLabel: string
  reguKey: string
  entryRowCount: number
  reportRowCount: number
  entryItemDistinctCount: number
  reportItemDistinctCount: number
  entryCalendarTime: number | null
  reportCalendarTime: number | null
  gapCalendarTime: number | null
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
  entryUnplannedDt: number | null
  reportUnplannedDt: number | null
  gapUnplannedDt: number | null
  entryStandardOutput: number | null
  reportStandardOutput: number | null
  gapStandardOutput: number | null
  entryGoodOutputKg: number | null
  reportGoodOutputKg: number | null
  gapGoodOutputKg: number | null
  metricDetails: OeeComparisonMetricDetail[]
  matchedMetricCount: number
  mismatchedMetricCount: number
  hasDuplicateEntry: boolean
  hasDuplicateReport: boolean
  hasSplitItem: boolean
  itemBreakdown: OeeComparisonItemBreakdown
  status: OeeComparisonStatus
  notes: string[]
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
  rows: OeeComparisonRow[]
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
  calendarTimeCol: number
  noOrderCol: number
  breakTimeCol: number
  maintenanceCol: number
  trialCol: number
  scheduleLossCol: number
  plannedDtCol: number
  unplannedDtCol: number
  standardOutputCol: number
  goodOutputKgCol: number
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
  calendarTimeCol: number
  noOrderCol: number
  breakTimeCol: number
  maintenanceCol: number
  trialCol: number
  scheduleLossCol: number
  plannedDtCol: number
  unplannedDtCol: number
  standardOutputCol: number
  goodOutputKgCol: number
}

interface GroupAggregate {
  dateKey: string
  lineNumber: number
  shiftNumber: number
  reguKey: string
  rowCount: number
  itemSet: Set<string>
  calendarTimeSum: number
  noOrderSum: number
  breakTimeSum: number
  maintenanceSum: number
  trialSum: number
  scheduleLossSum: number
  plannedDtSum: number
  unplannedDtSum: number
  standardOutputSum: number
  goodOutputKgSum: number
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
    const calendarTimeCol = selectHeaderColumn(row, ["CALENDAR TIME"])
    const noOrderCol = selectHeaderColumn(row, ["NO ORDER"])
    const breakTimeCol = selectHeaderColumn(row, ["BREAK TIME"])
    const maintenanceCol = selectHeaderColumn(row, ["MAINTENANCE OVERHAUL", "MAINTE NANCE OVERHAUL", "MAINTENANCE"])
    const trialCol = selectHeaderColumn(row, ["TRIAL"])
    const scheduleLossCol = selectHeaderColumn(row, ["SCHEDULE LOSS"])
    const plannedDtCol = selectHeaderColumn(row, ["PLANNED DOWNTIME"])
    const unplannedDtCol = selectHeaderColumn(row, ["UNPLANNED DOWNTIME"])
    const standardOutputCol = selectHeaderColumn(row, ["STANDARD OUPUT", "STANDARD OUTPUT"])
    const goodOutputKgCol = selectHeaderColumnWithUnit(
      aoa,
      rowIndex,
      ["GOOD OUTPUT KG", "GOOD OUTPUT"],
      ["KG"],
      3
    )

    if (
      tanggalCol >= 0 &&
      lineCol >= 0 &&
      shiftCol >= 0 &&
      reguCol >= 0 &&
      itemCol >= 0 &&
      calendarTimeCol >= 0 &&
      noOrderCol >= 0 &&
      breakTimeCol >= 0 &&
      maintenanceCol >= 0 &&
      trialCol >= 0 &&
      scheduleLossCol >= 0 &&
      plannedDtCol >= 0 &&
      unplannedDtCol >= 0 &&
      standardOutputCol >= 0 &&
      goodOutputKgCol >= 0
    ) {
      return {
        headerRowIndex: rowIndex,
        tanggalCol,
        lineCol,
        shiftCol,
        reguCol,
        itemCol,
        calendarTimeCol,
        noOrderCol,
        breakTimeCol,
        maintenanceCol,
        trialCol,
        scheduleLossCol,
        plannedDtCol,
        unplannedDtCol,
        standardOutputCol,
        goodOutputKgCol,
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
    const calendarTimeCol = selectHeaderColumn(row, ["CALENDARTIME"])
    const noOrderCol = selectHeaderColumn(row, ["TIDAK ADA ORDER", "NO ORDER"])
    const breakTimeCol = selectHeaderColumn(row, ["ISTIRAHAT", "BREAK TIME"])
    const maintenanceCol = selectHeaderColumn(row, ["MAINTENANCE"])
    const trialCol = selectHeaderColumn(row, ["TRIAL"])
    const scheduleLossCol = selectHeaderColumn(row, ["TOTALSCHEDULELOSS"])
    const plannedDtCol = selectHeaderColumn(row, ["TOTALPLANNEDDT"])
    const unplannedDtCol = selectHeaderColumn(row, ["TOTALUNPLANNEDDT"])
    const standardOutputCol = selectHeaderColumn(row, ["STANDARDOUTPUT"])
    const goodOutputKgCol = selectHeaderColumn(row, ["TOTALGOODQTY"])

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
      scheduleLossCol >= 0 &&
      plannedDtCol >= 0 &&
      unplannedDtCol >= 0 &&
      standardOutputCol >= 0 &&
      goodOutputKgCol >= 0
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
        calendarTimeCol,
        noOrderCol,
        breakTimeCol,
        maintenanceCol,
        trialCol,
        scheduleLossCol,
        plannedDtCol,
        unplannedDtCol,
        standardOutputCol,
        goodOutputKgCol,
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
    | "calendarTimeSum"
    | "noOrderSum"
    | "breakTimeSum"
    | "maintenanceSum"
    | "trialSum"
    | "scheduleLossSum"
    | "plannedDtSum"
    | "unplannedDtSum"
    | "standardOutputSum"
    | "goodOutputKgSum"
  >
): GroupAggregate {
  const existing = map.get(key)
  if (existing) return existing
  const created: GroupAggregate = {
    ...seed,
    rowCount: 0,
    itemSet: new Set<string>(),
    calendarTimeSum: 0,
    noOrderSum: 0,
    breakTimeSum: 0,
    maintenanceSum: 0,
    trialSum: 0,
    scheduleLossSum: 0,
    plannedDtSum: 0,
    unplannedDtSum: 0,
    standardOutputSum: 0,
    goodOutputKgSum: 0,
  }
  map.set(key, created)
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
    const key = buildGroupKey(dateKey, lineNumber, shiftNumber, reguKey)

    const group = getOrCreateGroup(map, key, { dateKey, lineNumber, shiftNumber, reguKey })
    group.rowCount += 1
    group.itemSet.add(normalizeItemCode(row[columns.itemCol] ?? null))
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
    const key = buildGroupKey(dateKey, lineNumber, shiftNumber, reguKey)

    const group = getOrCreateGroup(map, key, { dateKey, lineNumber, shiftNumber, reguKey })
    group.rowCount += 1
    group.itemSet.add(normalizeItemCode(row[columns.itemCol] ?? null))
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

export function buildOeeComparison({
  entryAoa,
  reportAoa,
  activeLineNumbers,
  thresholds,
}: BuildOeeComparisonParams): BuildOeeComparisonResult {
  const entry = collectEntryGroups(entryAoa)
  const report = collectReportGroups(reportAoa)
  const resolvedThresholds = resolveOeeComparisonThresholds(thresholds)

  const overlapDates = Array.from(entry.dates)
    .filter((dateKey) => report.dates.has(dateKey))
    .sort()

  const keys = new Set<string>()
  entry.map.forEach((_value, key) => keys.add(key))
  report.map.forEach((_value, key) => keys.add(key))

  const rows: OeeComparisonRow[] = []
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
    const reportItemSet = new Set(reportItems)
    const entryItemSet = new Set(entryItems)
    const onlyInEntryItems = entryItems.filter((item) => !reportItemSet.has(item))
    const onlyInReportItems = reportItems.filter((item) => !entryItemSet.has(item))

    const metricDetails: OeeComparisonMetricDetail[] = [
      buildMetricDetail({
        key: "noOrder",
        label: "No Order",
        unit: "minute",
        entryValue: entryNoOrder,
        reportValue: reportNoOrder,
        tolerance: resolvedThresholds.noOrder,
        affectsStatus: true,
      }),
      buildMetricDetail({
        key: "breakTime",
        label: "Break Time",
        unit: "minute",
        entryValue: entryBreakTime,
        reportValue: reportBreakTime,
        tolerance: resolvedThresholds.breakTime,
        affectsStatus: true,
      }),
      buildMetricDetail({
        key: "maintenance",
        label: "Maintenance",
        unit: "minute",
        entryValue: entryMaintenance,
        reportValue: reportMaintenance,
        tolerance: resolvedThresholds.maintenance,
        affectsStatus: true,
      }),
      buildMetricDetail({
        key: "trial",
        label: "Trial",
        unit: "minute",
        entryValue: entryTrial,
        reportValue: reportTrial,
        tolerance: resolvedThresholds.trial,
        affectsStatus: true,
      }),
      buildMetricDetail({
        key: "calendarTime",
        label: "Calendar Time",
        unit: "minute",
        entryValue: entryCalendarTime,
        reportValue: reportCalendarTime,
        tolerance: resolvedThresholds.calendarTime,
        affectsStatus: true,
      }),
      buildMetricDetail({
        key: "scheduleLoss",
        label: "Schedule Loss",
        unit: "minute",
        entryValue: entryScheduleLoss,
        reportValue: reportScheduleLoss,
        tolerance: resolvedThresholds.scheduleLoss,
        affectsStatus: true,
      }),
      buildMetricDetail({
        key: "plannedDt",
        label: "Planned DT",
        unit: "minute",
        entryValue: entryPlannedDt,
        reportValue: reportPlannedDt,
        tolerance: resolvedThresholds.plannedDt,
        affectsStatus: true,
      }),
      buildMetricDetail({
        key: "unplannedDt",
        label: "Unplanned DT",
        unit: "minute",
        entryValue: entryUnplannedDt,
        reportValue: reportUnplannedDt,
        tolerance: resolvedThresholds.unplannedDt,
        affectsStatus: true,
      }),
      buildMetricDetail({
        key: "standardOutput",
        label: "Standard Output",
        unit: "count",
        entryValue: entryStandardOutput,
        reportValue: reportStandardOutput,
        tolerance: resolvedThresholds.standardOutput,
        affectsStatus: true,
      }),
      buildMetricDetail({
        key: "goodOutputKg",
        label: "Good Output Kg",
        unit: "kg",
        entryValue: entryGoodOutputKg,
        reportValue: reportGoodOutputKg,
        tolerance: resolvedThresholds.goodOutputKg,
        affectsStatus: true,
      }),
      buildMetricDetail({
        key: "itemDistinctCount",
        label: "Item Distinct",
        unit: "count",
        entryValue: entryGroup?.itemSet.size ?? null,
        reportValue: reportGroup?.itemSet.size ?? null,
        tolerance: 0,
        affectsStatus: false,
      }),
    ]

    const matchedMetricCount = metricDetails.filter((metric) => metric.outcome === "match").length
    const mismatchedMetricCount = metricDetails.filter(
      (metric) => metric.outcome === "mismatch" && metric.affectsStatus
    ).length

    let status: OeeComparisonStatus = "ok"
    if (!entryGroup && reportGroup) {
      status = "missing-entry"
    } else if (entryGroup && !reportGroup) {
      status = "missing-report"
    } else {
      const hasMismatch = metricDetails.some((metric) => metric.affectsStatus && metric.outcome === "mismatch")
      status = hasMismatch ? "mismatch" : "ok"
    }

    rows.push({
      key,
      dateKey: seed.dateKey,
      lineNumber: seed.lineNumber,
      lineLabel: `LINE${String(seed.lineNumber).padStart(2, "0")}`,
      shiftNumber: seed.shiftNumber,
      shiftLabel: `Shift ${seed.shiftNumber}`,
      reguKey: seed.reguKey,
      entryRowCount: entryGroup?.rowCount ?? 0,
      reportRowCount: reportGroup?.rowCount ?? 0,
      entryItemDistinctCount: entryGroup?.itemSet.size ?? 0,
      reportItemDistinctCount: reportGroup?.itemSet.size ?? 0,
      entryCalendarTime,
      reportCalendarTime,
      gapCalendarTime,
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
      entryUnplannedDt,
      reportUnplannedDt,
      gapUnplannedDt,
      entryStandardOutput,
      reportStandardOutput,
      gapStandardOutput,
      entryGoodOutputKg,
      reportGoodOutputKg,
      gapGoodOutputKg,
      metricDetails,
      matchedMetricCount,
      mismatchedMetricCount,
      hasDuplicateEntry,
      hasDuplicateReport,
      hasSplitItem,
      itemBreakdown: {
        entryItems,
        reportItems,
        onlyInEntryItems,
        onlyInReportItems,
      },
      status,
      notes,
    })
  })

  rows.sort((left, right) => {
    if (left.dateKey !== right.dateKey) return left.dateKey.localeCompare(right.dateKey)
    if (left.lineNumber !== right.lineNumber) return left.lineNumber - right.lineNumber
    if (left.shiftNumber !== right.shiftNumber) return left.shiftNumber - right.shiftNumber
    return left.reguKey.localeCompare(right.reguKey)
  })

  const summary: OeeComparisonSummary = {
    overlapDateCount: overlapDates.length,
    rowCount: rows.length,
    okCount: rows.filter((row) => row.status === "ok").length,
    mismatchCount: rows.filter((row) => row.status === "mismatch").length,
    missingEntryCount: rows.filter((row) => row.status === "missing-entry").length,
    missingReportCount: rows.filter((row) => row.status === "missing-report").length,
    splitItemCount: rows.filter((row) => row.entryItemDistinctCount !== row.reportItemDistinctCount).length,
    duplicateCount: rows.filter((row) => row.entryRowCount > 1 || row.reportRowCount > 1).length,
    excludedInactiveLineCount: excludedInactiveLines.size,
    nonOverlappingEntryDateCount: Array.from(entry.dates).filter((dateKey) => !report.dates.has(dateKey)).length,
    nonOverlappingReportDateCount: Array.from(report.dates).filter((dateKey) => !entry.dates.has(dateKey)).length,
  }

  return { rows, summary, overlapDates }
}

export function filterOeeComparisonRows(rows: OeeComparisonRow[], options: FilterOeeComparisonOptions): OeeComparisonRow[] {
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
