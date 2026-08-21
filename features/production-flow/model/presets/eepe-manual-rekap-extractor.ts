import * as XLSX from "xlsx-js-style"

import { findSheet } from "@/features/production-flow/model/xlsx-sheet-utils"

import { EEPE_ACTUAL_METRICS, type EepeDayRecord } from "@/features/production-flow/model/presets/eepe-pershift-actual-extractor"
import {
  buildSanitizedSheetAoA,
  sanitizeSheetForPreview,
  DEFAULT_SANITIZER_OPTIONS,
  type SanitizerOptions,
} from "@/features/production-flow/model/xlsx-preview-sanitizer"

interface EepeManualFileMeta {
  lineLabel: string
  monthKey: string
  rasa: string
}

interface EepeManualExtractResult {
  dayMetricsByDate: Map<string, Map<string, number>>
}

const EEPE_MANUAL_FILENAME_REGEX = /^L(\d{1,2})(\d{2})(20\d{2})([A-Z0-9]+)\.(xls|xlsx)$/i

const REKAP_METRIC_TO_CANONICAL = new Map<string, string>([
  ["BS ADONAN", "BS Adonan"],
  ["CO PRODUCT BAIK CUTTING", "Co Product Baik Cutting"],
  ["CO PRODUCT BAIK PACKING", "Co Product Baik Packing"],
  ["CO PRODUCT BOOK", "Co Product Book"],
  ["BS BUBUK", "BS Bubuk"],
  ["BS CREAM", "BS Cream"],
  ["CO PRODUCT CUTTING", "Co Product Cutting"],
  ["BS LANTAI", "BS Lantai"],
  ["BS OVEN BASAH", "BS Oven Basah"],
  ["BS OVER WEIGHT", "BS Overweight"],
  ["BS PROSES", "BS Proses"],
  ["CO PRODUCT 1", "Co Product 1"],
  ["BS UJI BOCOR", "BS Uji Bocor"],
  ["TOTAL BS", "TOTAL BS"],
  ["INPUT (KG)", "INPUT"],
  ["BARANG JADI (KG)", "OUTPUT"],
])

function normalizeText(value: unknown) {
  return String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, " ")
}

function toNumeric(value: unknown) {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0
  }

  const normalized = String(value ?? "").trim()
  if (!normalized || normalized === "-") {
    return 0
  }

  const parsed = Number.parseFloat(normalized.replace(/,/g, ""))
  return Number.isFinite(parsed) ? parsed : 0
}

function toDateKey(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

function parseMonthKey(monthKey: string) {
  const match = monthKey.match(/^(\d{4})-(\d{2})$/)
  if (!match) {
    return null
  }

  const year = Number(match[1])
  const month = Number(match[2])
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
    return null
  }

  return { year, month }
}

function findRekapSheetName(workbook: XLSX.WorkBook) {
  return workbook.SheetNames.find((name) => name.trim().toUpperCase() === "REKAP")
}

function findTanggalHeader(aoa: unknown[][]) {
  for (let rowIndex = 0; rowIndex < aoa.length; rowIndex += 1) {
    const row = aoa[rowIndex] ?? []
    for (let colIndex = 0; colIndex < row.length; colIndex += 1) {
      if (normalizeText(row[colIndex]) === "TANGGAL") {
        return { rowIndex, labelColIndex: colIndex }
      }
    }
  }
  return null
}

function findMetricRows(aoa: unknown[][], headerRowIndex: number, labelColIndex: number) {
  const metricRowByMetric = new Map<string, number>()

  for (let rowIndex = headerRowIndex + 1; rowIndex < aoa.length; rowIndex += 1) {
    const label = normalizeText(aoa[rowIndex]?.[labelColIndex])
    if (!label) {
      continue
    }

    const canonical = REKAP_METRIC_TO_CANONICAL.get(label)
    if (!canonical) {
      continue
    }

    if (!metricRowByMetric.has(canonical)) {
      metricRowByMetric.set(canonical, rowIndex)
    }
  }

  return metricRowByMetric
}

function collectDayColumns(headerRow: unknown[], dayCount: number) {
  const dayColumns: Array<{ day: number; colIndex: number }> = []

  for (let colIndex = 0; colIndex < headerRow.length; colIndex += 1) {
    const headerCell = normalizeText(headerRow[colIndex])
    if (!headerCell || !/^\d{1,2}$/.test(headerCell)) {
      continue
    }

    const day = Number(headerCell)
    if (!Number.isFinite(day) || day < 1 || day > dayCount) {
      continue
    }

    dayColumns.push({ day, colIndex })
  }

  return dayColumns
}

export function parseEepeManualMetaFromFilename(fileName: string): EepeManualFileMeta | null {
  const match = fileName.trim().match(EEPE_MANUAL_FILENAME_REGEX)
  if (!match) {
    return null
  }

  const lineNumber = Number(match[1])
  const month = Number(match[2])
  const year = Number(match[3])
  const rasa = match[4].toUpperCase()

  if (!Number.isFinite(lineNumber) || lineNumber < 1 || lineNumber > 99) {
    return null
  }

  if (!Number.isFinite(month) || month < 1 || month > 12 || !Number.isFinite(year)) {
    return null
  }

  return {
    lineLabel: String(lineNumber).padStart(2, "0"),
    monthKey: `${year}-${String(month).padStart(2, "0")}`,
    rasa,
  }
}

export function isEepeManualWorkbook(workbook: XLSX.WorkBook) {
  const rekapSheetName = findRekapSheetName(workbook)
  if (!rekapSheetName) {
    return false
  }

  const sheet = findSheet(workbook, rekapSheetName)
  if (!sheet) {
    return false
  }

  const aoa = XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    raw: true,
    blankrows: false,
    defval: null,
  }) as unknown[][]

  return findTanggalHeader(aoa) !== null
}

export function extractEepeManualRekapByDay(
  workbook: XLSX.WorkBook,
  monthKey: string,
  sanitizerOptions?: SanitizerOptions,
): EepeManualExtractResult | null {
  const rekapSheetName = findRekapSheetName(workbook)
  if (!rekapSheetName) {
    return null
  }

  const parsedMonth = parseMonthKey(monthKey)
  if (!parsedMonth) {
    return null
  }

  const rekapSheet = findSheet(workbook, rekapSheetName)
  if (!rekapSheet) {
    return null
  }

  const rekapPreview = sanitizeSheetForPreview(
    rekapSheetName,
    rekapSheet,
    sanitizerOptions ?? DEFAULT_SANITIZER_OPTIONS,
  )
  if (!rekapPreview) {
    return null
  }

  const aoa = buildSanitizedSheetAoA(rekapPreview) as unknown[][]
  const headerMeta = findTanggalHeader(aoa)
  if (!headerMeta) {
    return null
  }

  const { rowIndex: headerRowIndex, labelColIndex } = headerMeta
  const headerRow = aoa[headerRowIndex] ?? []
  const dayCount = new Date(Date.UTC(parsedMonth.year, parsedMonth.month, 0)).getUTCDate()
  const dayColumns = collectDayColumns(headerRow, dayCount)
  if (dayColumns.length === 0) {
    return null
  }

  const metricRowByMetric = findMetricRows(aoa, headerRowIndex, labelColIndex)
  if (metricRowByMetric.size === 0) {
    return null
  }

  const dayMetricsByDate = new Map<string, Map<string, number>>()

  for (const { day, colIndex } of dayColumns) {
    const dateKey = toDateKey(parsedMonth.year, parsedMonth.month, day)
    const metricValues = new Map<string, number>()

    for (const metric of EEPE_ACTUAL_METRICS) {
      const rowIndex = metricRowByMetric.get(metric)
      if (rowIndex === undefined) {
        continue
      }

      const rawCell = aoa[rowIndex]?.[colIndex]
      metricValues.set(metric, toNumeric(rawCell))
    }

    dayMetricsByDate.set(dateKey, metricValues)
  }

  return { dayMetricsByDate }
}

export function buildEepeManualRecords(params: {
  entries: Array<{
    lineLabel: string
    rasa: string
    monthKey: string
    extracted: EepeManualExtractResult
  }>
}) {
  const valuesByDate = new Map<string, Map<string, Map<string, number>>>()
  const rasaByLine = new Map<string, Set<string>>()

  params.entries.forEach((entry) => {
    const lineRasaLabel = `${entry.lineLabel}-${entry.rasa}`
    if (!rasaByLine.has(entry.lineLabel)) {
      rasaByLine.set(entry.lineLabel, new Set())
    }
    rasaByLine.get(entry.lineLabel)?.add(entry.rasa)

    entry.extracted.dayMetricsByDate.forEach((metricMap, dateKey) => {
      if (!dateKey.startsWith(`${entry.monthKey}-`)) {
        return
      }

      if (!valuesByDate.has(dateKey)) {
        valuesByDate.set(dateKey, new Map())
      }

      const byLine = valuesByDate.get(dateKey)
      if (!byLine) {
        return
      }

      if (!byLine.has(lineRasaLabel)) {
        byLine.set(lineRasaLabel, new Map())
      }

      const lineMetricMap = byLine.get(lineRasaLabel)
      if (!lineMetricMap) {
        return
      }

      metricMap.forEach((value, metric) => {
        lineMetricMap.set(metric, (lineMetricMap.get(metric) ?? 0) + value)
      })
    })
  })

  const orderedBaseLines = Array.from(rasaByLine.keys()).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  const lineOrder: string[] = []

  orderedBaseLines.forEach((lineLabel) => {
    const rasaList = Array.from(rasaByLine.get(lineLabel) ?? []).sort((a, b) => a.localeCompare(b))
    rasaList.forEach((rasa) => lineOrder.push(`${lineLabel}-${rasa}`))
    lineOrder.push(lineLabel)
  })

  const records: EepeDayRecord[] = Array.from(valuesByDate.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([dateKey, byLine]) => {
      orderedBaseLines.forEach((lineLabel) => {
        const totalByMetric = new Map<string, number>()
        const rasaList = Array.from(rasaByLine.get(lineLabel) ?? [])

        rasaList.forEach((rasa) => {
          const lineRasaLabel = `${lineLabel}-${rasa}`
          const rasaMetrics = byLine.get(lineRasaLabel)
          if (!rasaMetrics) {
            return
          }

          rasaMetrics.forEach((value, metric) => {
            totalByMetric.set(metric, (totalByMetric.get(metric) ?? 0) + value)
          })
        })

        byLine.set(lineLabel, totalByMetric)
      })

      return {
        dateKey,
        lineOrder,
        values: byLine,
      }
    })

  const monthOptions = Array.from(new Set(params.entries.map((entry) => entry.monthKey))).sort()

  return {
    records,
    lineOrder,
    monthOptions,
  }
}

export type { EepeManualFileMeta }
