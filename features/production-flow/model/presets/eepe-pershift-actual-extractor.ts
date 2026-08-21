import * as XLSX from "xlsx-js-style"

import { DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG, markerMatches } from "@/features/production-flow/input/config"
import { findSheet } from "@/features/production-flow/model/xlsx-sheet-utils"

export interface EepeDayRecord {
  dateKey: string
  lineOrder: string[]
  values: Map<string, Map<string, number>>
}

export interface EepeExtractionResult {
  record: EepeDayRecord
}

export const EEPE_ACTUAL_METRICS = [
  "BS Adonan",
  "BS Cream",
  "Co Product 1",
  "BS Oven Basah",
  "Co Product Book",
  "Co Product Cutting",
  "Co Product Baik Cutting",
  "BS Bubuk",
  "Co Product Baik Packing",
  "BS Lantai",
  "BS Uji Bocor",
  "BS Overweight",
  "BS Proses",
  "TOTAL BS",
  "INPUT",
  "OUTPUT",
] as const

const EEPE_METRIC_LOOKUP = new Map(
  EEPE_ACTUAL_METRICS.map((metric) => [normalizeMetric(metric), metric])
)

const SHEET_PERSHIFT = "PERSHIFT"

export function parseEepeDateKeyFromFilename(fileName: string) {
  const normalized = fileName.replace(/[_\-]/g, " ")
  const match = normalized.match(
    /(\d{1,2})\s+(JANUARI|FEBRUARI|MARET|APRIL|MEI|JUNI|JULI|AGUSTUS|SEPTEMBER|OKTOBER|NOVEMBER|DESEMBER)\s+(20\d{2})/i
  )
  if (!match) {
    return ""
  }

  const day = Number(match[1])
  const month = mapIndonesianMonthToNumber(match[2])
  const year = Number(match[3])

  if (!Number.isFinite(day) || day < 1 || day > 31 || !month || !Number.isFinite(year)) {
    return ""
  }

  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

export function extractEepePershiftActualTotals(
  workbook: XLSX.WorkBook,
  dateKey: string
): EepeExtractionResult | null {
  const sheetName = findSheetName(workbook, SHEET_PERSHIFT)
  if (!sheetName) {
    return null
  }

  const worksheet = findSheet(workbook, sheetName)
  if (!worksheet) {
    return null
  }

  const aoa = XLSX.utils.sheet_to_json(worksheet, {
    header: 1,
    raw: true,
    blankrows: false,
    defval: null,
  }) as Array<Array<unknown>>

  const headerRowIndex = findHeaderRowIndex(aoa)
  if (headerRowIndex < 0) {
    return null
  }

  const groupRow = fillRight(aoa[headerRowIndex + 1] ?? [])
  const subRow = fillRight(aoa[headerRowIndex + 2] ?? [])

  const columnDefs: Array<{ colIndex: number; lineLabel: string }> = []
  const lineOrder: string[] = []
  const lineSet = new Set<string>()

  const maxCols = Math.max(groupRow.length, subRow.length)
  for (let colIndex = 0; colIndex < maxCols; colIndex += 1) {
    const groupLabel = normalizeHeaderLabel(groupRow[colIndex])
    const subLabel = normalizeHeaderLabel(subRow[colIndex])

    if (!groupLabel.startsWith("LINE") || !markerMatches(subLabel, DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.markers.total)) {
      continue
    }

    const lineLabel = normalizeLineLabel(groupLabel)
    columnDefs.push({ colIndex, lineLabel })

    if (!lineSet.has(lineLabel)) {
      lineSet.add(lineLabel)
      lineOrder.push(lineLabel)
    }
  }

  if (columnDefs.length === 0) {
    return null
  }

  const stopRowIndex = findMarkerRowIndex(aoa, headerRowIndex + 3, "LAPORAN BS HARIAN")
  const endRow = stopRowIndex >= 0 ? stopRowIndex : aoa.length

  const values = new Map<string, Map<string, number>>()

  for (let rowIndex = headerRowIndex + 3; rowIndex < endRow; rowIndex += 1) {
    const row = aoa[rowIndex] ?? []
    const metric = normalizeMetric(row[1])
    const canonicalMetric = EEPE_METRIC_LOOKUP.get(metric)
    if (!canonicalMetric) {
      continue
    }

    for (const colDef of columnDefs) {
      const rawValue = row[colDef.colIndex]
      const parsed = parseNumericValue(rawValue)
      if (parsed === null) {
        continue
      }

      const lineMap = values.get(colDef.lineLabel) ?? new Map<string, number>()
      lineMap.set(canonicalMetric, parsed)
      values.set(colDef.lineLabel, lineMap)
    }
  }

  if (values.size === 0) {
    return null
  }

  return {
    record: {
      dateKey,
      lineOrder,
      values,
    },
  }
}

function findHeaderRowIndex(aoa: Array<Array<unknown>>) {
  for (let rowIndex = 0; rowIndex < Math.min(40, aoa.length); rowIndex += 1) {
    const row = aoa[rowIndex] ?? []
    const col0 = normalizeHeaderLabel(row[0])
    const col1 = normalizeHeaderLabel(row[1])
    if (col0 === "NO" && col1.includes("SAT")) {
      return rowIndex
    }
  }

  return -1
}

function findMarkerRowIndex(
  aoa: Array<Array<unknown>>,
  startRow: number,
  marker: string
) {
  const target = marker.trim().toUpperCase()
  for (let rowIndex = startRow; rowIndex < aoa.length; rowIndex += 1) {
    const row = aoa[rowIndex] ?? []
    const found = row.some((value) => normalizeHeaderLabel(value).includes(target))
    if (found) {
      return rowIndex
    }
  }

  return -1
}

function fillRight(row: Array<unknown>) {
  const result: string[] = []
  let last = ""
  for (const value of row) {
    const normalized = normalizeHeaderLabel(value)
    if (normalized) {
      last = normalized
      result.push(normalized)
    } else {
      result.push(last)
    }
  }
  return result
}

function normalizeHeaderLabel(value: unknown) {
  if (value === null || value === undefined) {
    return ""
  }

  return String(value).replace(/\s+/g, " ").trim().toUpperCase()
}

function normalizeLineLabel(value: string) {
  const normalized = value.replace(/\s+/g, " ").trim().toUpperCase()
  const numeric = parseLineNumber(normalized)
  if (numeric) {
    return String(numeric).padStart(2, "0")
  }
  return normalized
}

function parseLineNumber(value: string) {
  const match = value.match(/^LINE\s+(.+)$/)
  if (!match) {
    return 0
  }

  const raw = match[1].trim()
  const numeric = Number(raw)
  if (Number.isFinite(numeric)) {
    return numeric
  }

  return parseRomanNumeral(raw)
}

function parseRomanNumeral(value: string) {
  const roman = value.replace(/\s+/g, "").toUpperCase()
  const map: Record<string, number> = {
    I: 1,
    V: 5,
    X: 10,
    L: 50,
    C: 100,
    D: 500,
    M: 1000,
  }
  let total = 0
  let prev = 0
  for (let i = roman.length - 1; i >= 0; i -= 1) {
    const char = roman[i]
    const value = map[char]
    if (!value) {
      return 0
    }
    if (value < prev) {
      total -= value
    } else {
      total += value
      prev = value
    }
  }
  return total
}

function normalizeMetric(value: unknown) {
  if (value === null || value === undefined) {
    return ""
  }

  return String(value).replace(/\s+/g, " ").trim().toUpperCase()
}

function parseNumericValue(value: unknown) {
  if (value === null || value === undefined) {
    return null
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    return value
  }

  const text = String(value).trim()
  if (!text || text.includes("%")) {
    return null
  }

  const numeric = Number(text.replaceAll(",", ""))
  if (!Number.isFinite(numeric)) {
    return null
  }

  return numeric
}

function findSheetName(workbook: XLSX.WorkBook, expectedName: string) {
  const target = expectedName.trim().toUpperCase()
  return workbook.SheetNames.find((sheetName) => sheetName.trim().toUpperCase() === target) ?? null
}

function mapIndonesianMonthToNumber(monthName: string) {
  const map: Record<string, number> = {
    JANUARI: 1,
    FEBRUARI: 2,
    MARET: 3,
    APRIL: 4,
    MEI: 5,
    JUNI: 6,
    JULI: 7,
    AGUSTUS: 8,
    SEPTEMBER: 9,
    OKTOBER: 10,
    NOVEMBER: 11,
    DESEMBER: 12,
  }

  return map[monthName.trim().toUpperCase()] ?? 0
}
