import { resolveEepeManualSchema } from "@/features/production-flow/ui/lib/eepe-manual-bs-processing"
import type { CellValue } from "@/features/production-flow/ui/lib/dashboard-utils"

export type BsRejectComparisonStatus = "match" | "gap" | "missing-oee" | "missing-eepe" | "duplicate"

export interface BsRejectComparisonRow {
  dateKey: string
  lineNumber: number
  lineLabel: string
  oeeRejects: number | null
  eepeTotalBs: number | null
  gap: number | null
  status: BsRejectComparisonStatus
  oeeRowCount: number
  eepeRowCount: number
  notes: string[]
}

export interface BsRejectComparisonSummary {
  overlapDateCount: number
  rowCount: number
  matchCount: number
  gapCount: number
  missingOeeCount: number
  missingEepeCount: number
  duplicateCount: number
  excludedInactiveLineCount: number
  nonOverlappingOeeDateCount: number
  nonOverlappingEepeDateCount: number
}

interface BuildBsRejectComparisonParams {
  oeeAoa: CellValue[][]
  eepeAoa: CellValue[][]
  activeLineNumbers?: Set<number>
  epsilon?: number
}

export interface BuildBsRejectComparisonResult {
  rows: BsRejectComparisonRow[]
  summary: BsRejectComparisonSummary
  overlapDates: string[]
}

interface AggregatedMetric {
  value: number
  rowCount: number
}

interface OeeHeaderColumns {
  headerRowIndex: number
  tanggalCol: number
  lineCol: number
  rejectsCol: number
}

interface FilterBsRejectComparisonOptions {
  status: "all" | "gap" | "missing" | "duplicate" | "match"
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

function parseNumber(value: CellValue): number | null {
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
    OKT: 10,
    OCT: 10,
    OCTOBER: 10,
    OKTOBER: 10,
    NOV: 11,
    NOVEMBER: 11,
    DEC: 12,
    DESEMBER: 12,
    DECEMBER: 12,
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

function normalizeDateKey(value: CellValue): string | null {
  if (value instanceof Date) {
    const year = value.getFullYear()
    const month = value.getMonth() + 1
    const day = value.getDate()
    return toIsoDate(year, month, day)
  }

  if (typeof value === "number") {
    const parsed = XLSXDateSerialToIso(value)
    return parsed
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
    return toIsoDate(
      toFourDigitYear(Number(slashMatch[3])),
      Number(slashMatch[2]),
      Number(slashMatch[1]),
    )
  }

  const monthTextMatch = trimmed.match(/^(\d{1,2})[-\s]([A-Za-z\.]+)[-\s](\d{2,4})$/)
  if (monthTextMatch) {
    const month = monthTextToNumber(monthTextMatch[2])
    if (!month) return null
    return toIsoDate(toFourDigitYear(Number(monthTextMatch[3])), month, Number(monthTextMatch[1]))
  }

  return null
}

function XLSXDateSerialToIso(value: number): string | null {
  if (!Number.isFinite(value) || value <= 0) return null
  const ms = (value - 25569) * 86400 * 1000
  const date = new Date(ms)
  if (Number.isNaN(date.getTime())) return null
  return toIsoDate(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate())
}

function normalizeLineNumber(value: CellValue): number | null {
  if (typeof value === "number") {
    const rounded = Math.round(value)
    return Number.isFinite(rounded) && rounded > 0 ? rounded : null
  }
  const raw = String(value ?? "").trim().toUpperCase()
  if (!raw) return null
  const match = raw.match(/(\d{1,2})$/)
  if (!match) return null
  const parsed = Number(match[1])
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

function buildKey(dateKey: string, lineNumber: number): string {
  return `${dateKey}__${lineNumber}`
}

function findOeeEntryColumns(aoa: CellValue[][]): OeeHeaderColumns | null {
  const maxRows = Math.min(aoa.length, 30)
  for (let rowIndex = 0; rowIndex < maxRows; rowIndex += 1) {
    const row = aoa[rowIndex] ?? []
    let tanggalCol = -1
    let lineCol = -1
    let rejectsCol = -1
    for (let colIndex = 0; colIndex < row.length; colIndex += 1) {
      const token = normalizeHeaderToken(row[colIndex])
      if (token === "TANGGAL") tanggalCol = colIndex
      if (token === "LINE") lineCol = colIndex
      if (token === "REJECTS") rejectsCol = colIndex
    }
    if (tanggalCol >= 0 && lineCol >= 0 && rejectsCol >= 0) {
      return { headerRowIndex: rowIndex, tanggalCol, lineCol, rejectsCol }
    }
  }
  return null
}

function collectOeeRejectsByDateLine(aoa: CellValue[][]): {
  map: Map<string, AggregatedMetric>
  dates: Set<string>
} {
  const result = new Map<string, AggregatedMetric>()
  const dates = new Set<string>()
  const columns = findOeeEntryColumns(aoa)
  if (!columns) return { map: result, dates }

  for (let rowIndex = columns.headerRowIndex + 1; rowIndex < aoa.length; rowIndex += 1) {
    const row = aoa[rowIndex] ?? []
    const dateKey = normalizeDateKey(row[columns.tanggalCol] ?? null)
    const lineNumber = normalizeLineNumber(row[columns.lineCol] ?? null)
    const rejects = parseNumber(row[columns.rejectsCol] ?? null)
    if (!dateKey || lineNumber === null || rejects === null) continue
    dates.add(dateKey)
    const key = buildKey(dateKey, lineNumber)
    const prev = result.get(key)
    if (prev) {
      prev.value += rejects
      prev.rowCount += 1
    } else {
      result.set(key, { value: rejects, rowCount: 1 })
    }
  }

  return { map: result, dates }
}

function collectEepeManualTotalBsByDateLine(aoa: CellValue[][]): {
  map: Map<string, AggregatedMetric>
  dates: Set<string>
} {
  const result = new Map<string, AggregatedMetric>()
  const dates = new Set<string>()
  if (aoa.length === 0) return { map: result, dates }

  const schema = resolveEepeManualSchema(aoa)
  const dateHeaderRow = aoa[0] ?? []
  const dailyCols: Array<{ colIndex: number; dateKey: string }> = []

  for (let colIndex = schema.dataStartCol; colIndex < dateHeaderRow.length; colIndex += 1) {
    const dateKey = normalizeDateKey(dateHeaderRow[colIndex] ?? null)
    if (!dateKey) continue
    dailyCols.push({ colIndex, dateKey })
    dates.add(dateKey)
  }

  for (let rowIndex = schema.headerRows; rowIndex < aoa.length; rowIndex += 1) {
    const row = aoa[rowIndex] ?? []
    const lineNumber = normalizeLineNumber(row[schema.lineCol] ?? null)
    if (lineNumber === null) continue

    const rasa =
      schema.rasaCol === null
        ? "TOTAL"
        : String(row[schema.rasaCol] ?? "")
            .trim()
            .toUpperCase()

    const metric = String(row[schema.metricCol] ?? "")
      .trim()
      .toUpperCase()

    if (rasa !== "TOTAL" || metric !== "TOTAL BS") continue

    for (const { colIndex, dateKey } of dailyCols) {
      const value = parseNumber(row[colIndex] ?? null)
      if (value === null) continue
      const key = buildKey(dateKey, lineNumber)
      const prev = result.get(key)
      if (prev) {
        prev.value += value
        prev.rowCount += 1
      } else {
        result.set(key, { value, rowCount: 1 })
      }
    }
  }

  return { map: result, dates }
}

export function buildBsRejectComparison({
  oeeAoa,
  eepeAoa,
  activeLineNumbers,
  epsilon = 1e-6,
}: BuildBsRejectComparisonParams): BuildBsRejectComparisonResult {
  const oee = collectOeeRejectsByDateLine(oeeAoa)
  const eepe = collectEepeManualTotalBsByDateLine(eepeAoa)

  const overlapDates = Array.from(oee.dates).filter((dateKey) => eepe.dates.has(dateKey)).sort()
  const overlapDateSet = new Set(overlapDates)

  const keys = new Set<string>()
  const collectKeys = (map: Map<string, AggregatedMetric>) => {
    map.forEach((_value, key) => {
      const [dateKey] = key.split("__")
      if (overlapDateSet.has(dateKey)) keys.add(key)
    })
  }
  collectKeys(oee.map)
  collectKeys(eepe.map)

  const rows: BsRejectComparisonRow[] = []
  const excludedInactiveLines = new Set<number>()

  keys.forEach((key) => {
    const [dateKey, lineRaw] = key.split("__")
    const lineNumber = Number(lineRaw)
    if (!Number.isFinite(lineNumber)) return

    if (activeLineNumbers && activeLineNumbers.size > 0 && !activeLineNumbers.has(lineNumber)) {
      excludedInactiveLines.add(lineNumber)
      return
    }

    const oeeMetric = oee.map.get(key) ?? null
    const eepeMetric = eepe.map.get(key) ?? null

    const oeeValue = oeeMetric?.value ?? null
    const eepeValue = eepeMetric?.value ?? null
    const gap = oeeValue !== null && eepeValue !== null ? oeeValue - eepeValue : null

    const notes: string[] = []
    if ((oeeMetric?.rowCount ?? 0) > 1) notes.push(`Duplikat OEE (${oeeMetric?.rowCount})`)
    if ((eepeMetric?.rowCount ?? 0) > 1) notes.push(`Duplikat EEPE (${eepeMetric?.rowCount})`)

    let status: BsRejectComparisonStatus
    if (oeeValue === null && eepeValue !== null) {
      status = "missing-oee"
    } else if (oeeValue !== null && eepeValue === null) {
      status = "missing-eepe"
    } else if ((oeeMetric?.rowCount ?? 0) > 1 || (eepeMetric?.rowCount ?? 0) > 1) {
      status = "duplicate"
    } else if (oeeValue !== null && eepeValue !== null && Math.abs(oeeValue - eepeValue) > epsilon) {
      status = "gap"
    } else {
      status = "match"
    }

    rows.push({
      dateKey,
      lineNumber,
      lineLabel: `LINE${String(lineNumber).padStart(2, "0")}`,
      oeeRejects: oeeValue,
      eepeTotalBs: eepeValue,
      gap,
      status,
      oeeRowCount: oeeMetric?.rowCount ?? 0,
      eepeRowCount: eepeMetric?.rowCount ?? 0,
      notes,
    })
  })

  rows.sort((a, b) => {
    if (a.dateKey !== b.dateKey) return a.dateKey.localeCompare(b.dateKey)
    return a.lineNumber - b.lineNumber
  })

  const summary: BsRejectComparisonSummary = {
    overlapDateCount: overlapDates.length,
    rowCount: rows.length,
    matchCount: rows.filter((row) => row.status === "match").length,
    gapCount: rows.filter((row) => row.status === "gap").length,
    missingOeeCount: rows.filter((row) => row.status === "missing-oee").length,
    missingEepeCount: rows.filter((row) => row.status === "missing-eepe").length,
    duplicateCount: rows.filter((row) => row.status === "duplicate").length,
    excludedInactiveLineCount: excludedInactiveLines.size,
    nonOverlappingOeeDateCount: Array.from(oee.dates).filter((dateKey) => !eepe.dates.has(dateKey)).length,
    nonOverlappingEepeDateCount: Array.from(eepe.dates).filter((dateKey) => !oee.dates.has(dateKey)).length,
  }

  return { rows, summary, overlapDates }
}

export function filterBsRejectComparisonRows(
  rows: BsRejectComparisonRow[],
  options: FilterBsRejectComparisonOptions,
): BsRejectComparisonRow[] {
  return rows.filter((row) => {
    if (options.hideMatched && row.status === "match") return false
    if (options.hideZero) {
      const isZeroOee = row.oeeRejects === null || Math.abs(row.oeeRejects) < 1e-9
      const isZeroEepe = row.eepeTotalBs === null || Math.abs(row.eepeTotalBs) < 1e-9
      if (isZeroOee && isZeroEepe) return false
    }

    if (options.status === "all") return true
    if (options.status === "missing") return row.status === "missing-oee" || row.status === "missing-eepe"
    return row.status === options.status
  })
}
