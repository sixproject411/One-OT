import * as XLSX from "xlsx-js-style"

import type { CellValue } from "@/features/production-flow/ui/lib/dashboard-utils"

export type OeeComparisonStatus = "match" | "gap" | "missing-entry" | "missing-report"

export type OeeComparisonStatusFilter = "all" | "gap" | "missing" | "duplicate-note" | "regu-mismatch" | "match"

export interface OeeComparisonRow {
  key: string
  dateKey: string
  lineNumber: number
  lineLabel: string
  shiftLabel: string
  itemCode: string
  entryActualOutput: number | null
  reportTotalInput: number | null
  gapActualOutput: number | null
  entryOee: number | null
  reportOee: number | null
  gapOee: number | null
  entryUtilization: number | null
  reportUtilization: number | null
  gapUtilization: number | null
  entryRegu: string | null
  reportRegu: string | null
  status: OeeComparisonStatus
  entryRowCount: number
  reportRowCount: number
  notes: string[]
}

export interface OeeComparisonSummary {
  overlapDateCount: number
  rowCount: number
  matchCount: number
  gapCount: number
  missingEntryCount: number
  missingReportCount: number
  duplicateCount: number
  reguMismatchCount: number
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
  outputEpsilon?: number
  rateEpsilon?: number
}

interface EntryColumns {
  headerRowIndex: number
  tanggalCol: number
  lineCol: number
  shiftCol: number
  itemCol: number
  actualOutputCol: number
  oeeCol: number
  utilizationCol: number
  reguCol: number
}

interface ReportColumns {
  headerRowIndex: number
  trxTglCol: number
  kodeMesinCol: number
  namaMesinCol: number
  kodeShiftCol: number
  namaShiftCol: number
  kodeItemCol: number
  totalInputCol: number
  oeeCol: number
  calendarTimeCol: number
  totalScheduleLossCol: number
  reguCol: number
}

interface AggregatedEntryMetric {
  dateKey: string
  lineNumber: number
  shiftNumber: number
  itemCode: string
  actualOutputSum: number
  oeeSum: number
  oeeCount: number
  utilizationSum: number
  utilizationCount: number
  reguSet: Set<string>
  rowCount: number
}

interface AggregatedReportMetric {
  dateKey: string
  lineNumber: number
  shiftNumber: number
  itemCode: string
  totalInputSum: number
  oeeSum: number
  oeeCount: number
  utilizationSum: number
  utilizationCount: number
  reguSet: Set<string>
  rowCount: number
}

interface FilterOeeComparisonOptions {
  status: OeeComparisonStatusFilter
  hideMatched: boolean
  hideZero: boolean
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
  if (!compact) {
    return null
  }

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
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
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
    if (first > 12) {
      return toIsoDate(year, second, first)
    }
    if (second > 12) {
      return toIsoDate(year, first, second)
    }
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
  const match = raw.match(/(\d{1,2})/)
  if (!match) return null
  const parsed = Number(match[1])
  return Number.isFinite(parsed) && parsed >= 1 && parsed <= 3 ? parsed : null
}

function normalizeItemCode(value: CellValue): string {
  const raw = String(value ?? "").trim()
  if (!raw || raw.toUpperCase() === "NONE" || raw === "-") {
    return "(NO-ITEM)"
  }
  return raw.toUpperCase()
}

function normalizeRate(value: number | null): number | null {
  if (value === null || !Number.isFinite(value)) return null
  if (Math.abs(value) > 1.5) {
    return value / 100
  }
  return value
}

function normalizeRegu(value: CellValue): string | null {
  const raw = String(value ?? "").trim().toUpperCase()
  if (!raw || raw === "NONE" || raw === "-") return null

  if (raw === "G") return "1"
  if (raw === "H") return "2"
  if (raw === "I") return "3"

  const match = raw.match(/(\d{1,2})/)
  if (match) return String(Number(match[1]))

  return raw
}

function buildKey(dateKey: string, lineNumber: number, shiftNumber: number, itemCode: string): string {
  return `${dateKey}__${lineNumber}__${shiftNumber}__${itemCode}`
}

function avg(sum: number, count: number): number | null {
  if (count <= 0) return null
  return sum / count
}

function findEntryColumns(aoa: CellValue[][]): EntryColumns | null {
  const maxRows = Math.min(aoa.length, 40)
  for (let rowIndex = 0; rowIndex < maxRows; rowIndex += 1) {
    const row = aoa[rowIndex] ?? []
    let tanggalCol = -1
    let lineCol = -1
    let shiftCol = -1
    let itemCol = -1
    let actualOutputCol = -1
    let oeeCol = -1
    let utilizationCol = -1
    let reguCol = -1

    for (let colIndex = 0; colIndex < row.length; colIndex += 1) {
      const token = normalizeHeaderToken(row[colIndex])
      if (token === "TANGGAL") tanggalCol = colIndex
      if (token === "LINE") lineCol = colIndex
      if (token === "SHIFT") shiftCol = colIndex
      if (token === "REGU") reguCol = colIndex
      if (token === "ITEM NO" || token === "ITEM NO ") itemCol = colIndex
      if (token === "ACTUAL OUTPUT") actualOutputCol = colIndex
      if (token === "UTILIZATION RATE") utilizationCol = colIndex
      if (token === "OEE") oeeCol = colIndex
    }

    if (
      tanggalCol >= 0 &&
      lineCol >= 0 &&
      shiftCol >= 0 &&
      itemCol >= 0 &&
      actualOutputCol >= 0 &&
      oeeCol >= 0 &&
      utilizationCol >= 0
    ) {
      return {
        headerRowIndex: rowIndex,
        tanggalCol,
        lineCol,
        shiftCol,
        itemCol,
        actualOutputCol,
        oeeCol,
        utilizationCol,
        reguCol,
      }
    }
  }
  return null
}

function findReportColumns(aoa: CellValue[][]): ReportColumns | null {
  const maxRows = Math.min(aoa.length, 20)
  for (let rowIndex = 0; rowIndex < maxRows; rowIndex += 1) {
    const row = aoa[rowIndex] ?? []
    let trxTglCol = -1
    let kodeMesinCol = -1
    let namaMesinCol = -1
    let kodeShiftCol = -1
    let namaShiftCol = -1
    let kodeItemCol = -1
    let totalInputCol = -1
    let oeeCol = -1
    let calendarTimeCol = -1
    let totalScheduleLossCol = -1
    let reguCol = -1

    for (let colIndex = 0; colIndex < row.length; colIndex += 1) {
      const token = normalizeHeaderToken(row[colIndex])
      if (token === "TRXTGL") trxTglCol = colIndex
      if (token === "KODEMESIN") kodeMesinCol = colIndex
      if (token === "NAMAMESIN") namaMesinCol = colIndex
      if (token === "KODESHIFT") kodeShiftCol = colIndex
      if (token === "NAMASHIFT") namaShiftCol = colIndex
      if (token === "KODEITEM") kodeItemCol = colIndex
      if (token === "TOTALINPUT") totalInputCol = colIndex
      if (token === "OEE") oeeCol = colIndex
      if (token === "CALENDARTIME") calendarTimeCol = colIndex
      if (token === "TOTALSCHEDULELOSS") totalScheduleLossCol = colIndex
      if (token === "REGU") reguCol = colIndex
    }

    if (
      trxTglCol >= 0 &&
      (kodeMesinCol >= 0 || namaMesinCol >= 0) &&
      (kodeShiftCol >= 0 || namaShiftCol >= 0) &&
      kodeItemCol >= 0 &&
      totalInputCol >= 0 &&
      oeeCol >= 0 &&
      calendarTimeCol >= 0 &&
      totalScheduleLossCol >= 0
    ) {
      return {
        headerRowIndex: rowIndex,
        trxTglCol,
        kodeMesinCol,
        namaMesinCol,
        kodeShiftCol,
        namaShiftCol,
        kodeItemCol,
        totalInputCol,
        oeeCol,
        calendarTimeCol,
        totalScheduleLossCol,
        reguCol,
      }
    }
  }
  return null
}

function collectEntryMetrics(aoa: CellValue[][]): {
  map: Map<string, AggregatedEntryMetric>
  dates: Set<string>
} {
  const map = new Map<string, AggregatedEntryMetric>()
  const dates = new Set<string>()
  const columns = findEntryColumns(aoa)
  if (!columns) return { map, dates }

  for (let rowIndex = columns.headerRowIndex + 1; rowIndex < aoa.length; rowIndex += 1) {
    const row = aoa[rowIndex] ?? []
    const dateKey = normalizeDateKey(row[columns.tanggalCol] ?? null)
    const lineNumber = normalizeLineNumber(row[columns.lineCol] ?? null)
    const shiftNumber = normalizeShiftNumber(row[columns.shiftCol] ?? null)
    if (!dateKey || lineNumber === null || shiftNumber === null) continue

    const itemCode = normalizeItemCode(row[columns.itemCol] ?? null)
    const key = buildKey(dateKey, lineNumber, shiftNumber, itemCode)
    const existing = map.get(key)
    const actualOutput = parseLocalizedNumber(row[columns.actualOutputCol] ?? null)
    const oee = normalizeRate(parseLocalizedNumber(row[columns.oeeCol] ?? null))
    const utilization = normalizeRate(parseLocalizedNumber(row[columns.utilizationCol] ?? null))
    const regu = normalizeRegu(columns.reguCol >= 0 ? row[columns.reguCol] ?? null : null)

    if (existing) {
      if (actualOutput !== null) existing.actualOutputSum += actualOutput
      if (oee !== null) {
        existing.oeeSum += oee
        existing.oeeCount += 1
      }
      if (utilization !== null) {
        existing.utilizationSum += utilization
        existing.utilizationCount += 1
      }
      if (regu) existing.reguSet.add(regu)
      existing.rowCount += 1
      dates.add(dateKey)
      continue
    }

    map.set(key, {
      dateKey,
      lineNumber,
      shiftNumber,
      itemCode,
      actualOutputSum: actualOutput ?? 0,
      oeeSum: oee ?? 0,
      oeeCount: oee === null ? 0 : 1,
      utilizationSum: utilization ?? 0,
      utilizationCount: utilization === null ? 0 : 1,
      reguSet: regu ? new Set([regu]) : new Set<string>(),
      rowCount: 1,
    })
    dates.add(dateKey)
  }

  return { map, dates }
}

function collectReportMetrics(aoa: CellValue[][]): {
  map: Map<string, AggregatedReportMetric>
  dates: Set<string>
} {
  const map = new Map<string, AggregatedReportMetric>()
  const dates = new Set<string>()
  const columns = findReportColumns(aoa)
  if (!columns) return { map, dates }

  for (let rowIndex = columns.headerRowIndex + 1; rowIndex < aoa.length; rowIndex += 1) {
    const row = aoa[rowIndex] ?? []
    const dateKey = normalizeDateKey(row[columns.trxTglCol] ?? null)
    const lineValue = columns.namaMesinCol >= 0 ? row[columns.namaMesinCol] : row[columns.kodeMesinCol]
    const shiftValue = columns.namaShiftCol >= 0 ? row[columns.namaShiftCol] : row[columns.kodeShiftCol]
    const lineNumber = normalizeLineNumber(lineValue ?? null)
    const shiftNumber = normalizeShiftNumber(shiftValue ?? null)
    if (!dateKey || lineNumber === null || shiftNumber === null) continue

    const itemCode = normalizeItemCode(row[columns.kodeItemCol] ?? null)
    const key = buildKey(dateKey, lineNumber, shiftNumber, itemCode)
    const existing = map.get(key)

    const totalInput = parseLocalizedNumber(row[columns.totalInputCol] ?? null)
    const oee = normalizeRate(parseLocalizedNumber(row[columns.oeeCol] ?? null))
    const calendarTime = parseLocalizedNumber(row[columns.calendarTimeCol] ?? null)
    const totalScheduleLoss = parseLocalizedNumber(row[columns.totalScheduleLossCol] ?? null)
    const utilization =
      calendarTime !== null && calendarTime > 0 && totalScheduleLoss !== null
        ? (calendarTime - totalScheduleLoss) / calendarTime
        : null
    const regu = normalizeRegu(columns.reguCol >= 0 ? row[columns.reguCol] ?? null : null)

    if (existing) {
      if (totalInput !== null) existing.totalInputSum += totalInput
      if (oee !== null) {
        existing.oeeSum += oee
        existing.oeeCount += 1
      }
      if (utilization !== null) {
        existing.utilizationSum += utilization
        existing.utilizationCount += 1
      }
      if (regu) existing.reguSet.add(regu)
      existing.rowCount += 1
      dates.add(dateKey)
      continue
    }

    map.set(key, {
      dateKey,
      lineNumber,
      shiftNumber,
      itemCode,
      totalInputSum: totalInput ?? 0,
      oeeSum: oee ?? 0,
      oeeCount: oee === null ? 0 : 1,
      utilizationSum: utilization ?? 0,
      utilizationCount: utilization === null ? 0 : 1,
      reguSet: regu ? new Set([regu]) : new Set<string>(),
      rowCount: 1,
    })
    dates.add(dateKey)
  }

  return { map, dates }
}

function pickSingleRegu(reguSet: Set<string>): string | null {
  if (reguSet.size === 0) return null
  const values = Array.from(reguSet).sort()
  return values[0] ?? null
}

function isNearZero(value: number | null): boolean {
  return value === null || Math.abs(value) < 1e-9
}

export function buildOeeComparison({
  entryAoa,
  reportAoa,
  activeLineNumbers,
  outputEpsilon = 1,
  rateEpsilon = 0.01,
}: BuildOeeComparisonParams): BuildOeeComparisonResult {
  const entry = collectEntryMetrics(entryAoa)
  const report = collectReportMetrics(reportAoa)

  const overlapDates = Array.from(entry.dates)
    .filter((dateKey) => report.dates.has(dateKey))
    .sort()
  const overlapDateSet = new Set(overlapDates)

  const keys = new Set<string>()
  const collectKeys = (map: Map<string, AggregatedEntryMetric | AggregatedReportMetric>) => {
    map.forEach((_value, key) => {
      const [dateKey] = key.split("__")
      if (overlapDateSet.has(dateKey)) {
        keys.add(key)
      }
    })
  }
  collectKeys(entry.map)
  collectKeys(report.map)

  const rows: OeeComparisonRow[] = []
  const excludedInactiveLines = new Set<number>()

  keys.forEach((key) => {
    const [dateKey, lineRaw, shiftRaw, itemCode] = key.split("__")
    const lineNumber = Number(lineRaw)
    const shiftNumber = Number(shiftRaw)
    if (!Number.isFinite(lineNumber) || !Number.isFinite(shiftNumber)) return

    if (activeLineNumbers && activeLineNumbers.size > 0 && !activeLineNumbers.has(lineNumber)) {
      excludedInactiveLines.add(lineNumber)
      return
    }

    const entryMetric = entry.map.get(key) ?? null
    const reportMetric = report.map.get(key) ?? null
    const entryRegu = entryMetric ? pickSingleRegu(entryMetric.reguSet) : null
    const reportRegu = reportMetric ? pickSingleRegu(reportMetric.reguSet) : null

    const entryActualOutput = entryMetric ? entryMetric.actualOutputSum : null
    const reportTotalInput = reportMetric ? reportMetric.totalInputSum : null
    const entryOee = entryMetric ? avg(entryMetric.oeeSum, entryMetric.oeeCount) : null
    const reportOee = reportMetric ? avg(reportMetric.oeeSum, reportMetric.oeeCount) : null
    const entryUtilization = entryMetric ? avg(entryMetric.utilizationSum, entryMetric.utilizationCount) : null
    const reportUtilization = reportMetric ? avg(reportMetric.utilizationSum, reportMetric.utilizationCount) : null

    const gapActualOutput =
      entryActualOutput !== null && reportTotalInput !== null ? entryActualOutput - reportTotalInput : null
    const gapOee = entryOee !== null && reportOee !== null ? entryOee - reportOee : null
    const gapUtilization =
      entryUtilization !== null && reportUtilization !== null ? entryUtilization - reportUtilization : null

    const notes: string[] = []
    if ((entryMetric?.rowCount ?? 0) > 1) {
      notes.push(`Duplikat Entry (${entryMetric?.rowCount})`)
    }
    if ((reportMetric?.rowCount ?? 0) > 1) {
      notes.push(`Duplikat Report (${reportMetric?.rowCount})`)
    }
    const reguMismatch =
      entryRegu !== null && reportRegu !== null && entryRegu !== reportRegu
    if (reguMismatch) {
      notes.push(`Regu mismatch (${entryRegu} vs ${reportRegu})`)
    }

    let status: OeeComparisonStatus
    if (!entryMetric && reportMetric) {
      status = "missing-entry"
    } else if (entryMetric && !reportMetric) {
      status = "missing-report"
    } else {
      const outputGap = gapActualOutput !== null ? Math.abs(gapActualOutput) > outputEpsilon : false
      const oeeGap = gapOee !== null ? Math.abs(gapOee) > rateEpsilon : false
      const utilizationGap = gapUtilization !== null ? Math.abs(gapUtilization) > rateEpsilon : false
      const hasGap = outputGap || oeeGap || utilizationGap || reguMismatch
      status = hasGap ? "gap" : "match"
    }

    rows.push({
      key,
      dateKey,
      lineNumber,
      lineLabel: `LINE${String(lineNumber).padStart(2, "0")}`,
      shiftLabel: `Shift ${shiftNumber}`,
      itemCode,
      entryActualOutput,
      reportTotalInput,
      gapActualOutput,
      entryOee,
      reportOee,
      gapOee,
      entryUtilization,
      reportUtilization,
      gapUtilization,
      entryRegu,
      reportRegu,
      status,
      entryRowCount: entryMetric?.rowCount ?? 0,
      reportRowCount: reportMetric?.rowCount ?? 0,
      notes,
    })
  })

  rows.sort((left, right) => {
    if (left.dateKey !== right.dateKey) return left.dateKey.localeCompare(right.dateKey)
    if (left.lineNumber !== right.lineNumber) return left.lineNumber - right.lineNumber
    if (left.shiftLabel !== right.shiftLabel) return left.shiftLabel.localeCompare(right.shiftLabel)
    return left.itemCode.localeCompare(right.itemCode)
  })

  const summary: OeeComparisonSummary = {
    overlapDateCount: overlapDates.length,
    rowCount: rows.length,
    matchCount: rows.filter((row) => row.status === "match").length,
    gapCount: rows.filter((row) => row.status === "gap").length,
    missingEntryCount: rows.filter((row) => row.status === "missing-entry").length,
    missingReportCount: rows.filter((row) => row.status === "missing-report").length,
    duplicateCount: rows.filter((row) => row.entryRowCount > 1 || row.reportRowCount > 1).length,
    reguMismatchCount: rows.filter((row) => row.notes.some((note) => note.startsWith("Regu mismatch"))).length,
    excludedInactiveLineCount: excludedInactiveLines.size,
    nonOverlappingEntryDateCount: Array.from(entry.dates).filter((dateKey) => !report.dates.has(dateKey)).length,
    nonOverlappingReportDateCount: Array.from(report.dates).filter((dateKey) => !entry.dates.has(dateKey)).length,
  }

  return { rows, summary, overlapDates }
}

export function filterOeeComparisonRows(rows: OeeComparisonRow[], options: FilterOeeComparisonOptions): OeeComparisonRow[] {
  return rows.filter((row) => {
    if (options.hideMatched && row.status === "match") return false

    if (options.hideZero) {
      if (
        isNearZero(row.entryActualOutput) &&
        isNearZero(row.reportTotalInput) &&
        isNearZero(row.entryOee) &&
        isNearZero(row.reportOee) &&
        isNearZero(row.entryUtilization) &&
        isNearZero(row.reportUtilization)
      ) {
        return false
      }
    }

    if (options.status === "all") return true
    if (options.status === "missing") {
      return row.status === "missing-entry" || row.status === "missing-report"
    }
    if (options.status === "duplicate-note") {
      return row.entryRowCount > 1 || row.reportRowCount > 1
    }
    if (options.status === "regu-mismatch") {
      return row.notes.some((note) => note.startsWith("Regu mismatch"))
    }
    return row.status === options.status
  })
}
