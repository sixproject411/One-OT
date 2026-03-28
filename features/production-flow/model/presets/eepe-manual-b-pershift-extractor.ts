import * as XLSX from "xlsx-js-style"

import { type EepeDayRecord, EEPE_ACTUAL_METRICS } from "@/features/production-flow/model/presets/eepe-pershift-actual-extractor"

type EepeShiftCode = "I" | "II" | "III"

interface EepeManualBShiftExtractResult {
  dayShiftMetrics: Map<string, Map<EepeShiftCode, Map<string, number>>>
}

const SHIFT_ORDER: EepeShiftCode[] = ["I", "II", "III"]
const COMPONENT_METRICS = EEPE_ACTUAL_METRICS.filter((metric) => !["TOTAL BS", "INPUT", "OUTPUT"].includes(metric))

function normalizeText(value: unknown): string {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase()
}

function toNumeric(value: unknown): number {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0
  }

  const normalized = String(value ?? "").trim()
  if (!normalized || normalized === "-") {
    return 0
  }

   const accountingMatch = normalized.match(/^\((.+)\)$/)
   if (accountingMatch) {
     return -toNumeric(accountingMatch[1])
   }

  const parsed = Number.parseFloat(normalized.replace(/,/g, ""))
  return Number.isFinite(parsed) ? parsed : 0
}

function toDateKey(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

function parseMonthKey(monthKey: string): { year: number; month: number } | null {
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

function findBSheetName(workbook: XLSX.WorkBook): string | undefined {
  return workbook.SheetNames.find((name) => normalizeText(name) === "B")
}

function getRowLabelSignature(row: unknown[]): string {
  return row
    .slice(1, 5)
    .map((value) => normalizeText(value))
    .filter(Boolean)
    .join(" ")
}

function parseDisplayedDay(value: unknown): number | null {
  if (value instanceof Date) {
    const day = value.getDate()
    return day >= 1 && day <= 31 ? day : null
  }

  if (typeof value === "number") {
    return Number.isInteger(value) && value >= 1 && value <= 31 ? value : null
  }

  const raw = String(value ?? "").trim()
  if (!raw) {
    return null
  }

   if (/^\d{1,2}$/.test(raw)) {
     const day = Number(raw)
     return Number.isFinite(day) && day >= 1 && day <= 31 ? day : null
   }

   const match = raw.match(/\b(\d{1,2})\b/)
   if (match) {
     const day = Number(match[1])
     if (Number.isFinite(day) && day >= 1 && day <= 31) {
       return day
     }
   }

  const parsedDate = new Date(raw)
  if (!Number.isNaN(parsedDate.getTime())) {
    const day = parsedDate.getDate()
    return day >= 1 && day <= 31 ? day : null
  }

   return null
}

function findAnchorRowIndex(aoa: unknown[][], label: string): number {
  for (let rowIndex = 0; rowIndex < Math.min(20, aoa.length); rowIndex += 1) {
    const row = aoa[rowIndex] ?? []
    if (row.some((value) => normalizeText(value) === label)) {
      return rowIndex
    }
  }

  return -1
}

function collectDateGroups(params: {
  tanggalRow: unknown[]
  shiftRow: unknown[]
  year: number
  month: number
}): Array<{ dateKey: string; shifts: Array<{ shift: EepeShiftCode; colIndex: number }> }> {
  const { tanggalRow, shiftRow, year, month } = params
  const startColumns: Array<{ colIndex: number; day: number }> = []

  for (let colIndex = 0; colIndex < tanggalRow.length; colIndex += 1) {
    const day = parseDisplayedDay(tanggalRow[colIndex])
    if (day !== null) {
      startColumns.push({ colIndex, day })
    }
  }

  if (startColumns.length === 0) {
    return []
  }

  const firstTargetMonthIndex = startColumns.findIndex(({ day }) => day === 1)
  const filteredStarts = startColumns.filter(({ day }, index) => {
    if (day < 1 || day > 31) {
      return false
    }

    if (firstTargetMonthIndex > 0 && index < firstTargetMonthIndex && day > 20) {
      return false
    }

    return true
  })

  const dayCount = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const groups: Array<{ dateKey: string; shifts: Array<{ shift: EepeShiftCode; colIndex: number }> }> = []

  filteredStarts.forEach(({ colIndex, day }, index) => {
    if (day < 1 || day > dayCount) {
      return
    }

    const nextStartCol = filteredStarts[index + 1]?.colIndex ?? shiftRow.length
    const shifts = SHIFT_ORDER.flatMap((shift) => {
      const shiftColIndex = findShiftColumnIndex(shiftRow, colIndex, nextStartCol, shift)
      return shiftColIndex >= 0 ? [{ shift, colIndex: shiftColIndex }] : []
    })

    if (shifts.length === 0) {
      return
    }

    groups.push({
      dateKey: toDateKey(year, month, day),
      shifts,
    })
  })

  return groups
}

function findShiftColumnIndex(row: unknown[], startCol: number, endCol: number, targetShift: EepeShiftCode): number {
  for (let colIndex = startCol; colIndex < endCol; colIndex += 1) {
    if (normalizeText(row[colIndex]) === targetShift) {
      return colIndex
    }
  }

  return -1
}

function findRowIndexByPredicate(
  rows: Array<{ index: number; signature: string }>,
  predicate: (row: { index: number; signature: string }, rowIndex: number) => boolean,
): number {
  const found = rows.find(predicate)
  return found?.index ?? -1
}

function buildRowSignatureIndex(aoa: unknown[][]): Array<{ index: number; signature: string }> {
  return aoa.map((row, index) => ({ index, signature: getRowLabelSignature(row ?? []) }))
}

function includesAll(signature: string, tokens: string[]): boolean {
  return tokens.every((token) => signature.includes(token))
}

function includesAny(signature: string, tokens: string[]): boolean {
  return tokens.some((token) => signature.includes(token))
}

function findMetricRowIndexes(aoa: unknown[][]): Map<string, number> {
  const indexedRows = buildRowSignatureIndex(aoa)
  const metricRows = new Map<string, number>()

  const setMetricRow = (metric: string, rowIndex: number) => {
    if (rowIndex >= 0) {
      metricRows.set(metric, rowIndex)
    }
  }

  setMetricRow(
    "BS Adonan",
    findRowIndexByPredicate(indexedRows, ({ signature }, rowIndex) => {
      if (!includesAll(signature, ["KERING", "KG"])) {
        return false
      }

      const previousSignatures = indexedRows.slice(Math.max(0, rowIndex - 2), rowIndex).map((row) => row.signature)
      return previousSignatures.some((value) => value.includes("BS ADONAN"))
    }),
  )
  setMetricRow("BS Cream", findRowIndexByPredicate(indexedRows, ({ signature }) => includesAll(signature, ["BS CREAM", "KG"])))
  setMetricRow("Co Product 1", findRowIndexByPredicate(indexedRows, ({ signature }) => includesAll(signature, ["BS SHEET", "KG"])))
  setMetricRow("BS Oven Basah", findRowIndexByPredicate(indexedRows, ({ signature }) => includesAll(signature, ["BS OVEN BASAH", "KG"])))
  setMetricRow("Co Product Book", findRowIndexByPredicate(indexedRows, ({ signature }) => includesAll(signature, ["BS BOOK", "KG"])))
  setMetricRow("Co Product Cutting", findRowIndexByPredicate(indexedRows, ({ signature }) => includesAll(signature, ["BS CUTTING", "KG"])))
  setMetricRow(
    "Co Product Baik Cutting",
    findRowIndexByPredicate(indexedRows, ({ signature }) => includesAll(signature, ["BS WAFER BAIK CUTTING", "KG"])),
  )
  setMetricRow("BS Bubuk", findRowIndexByPredicate(indexedRows, ({ signature }) => includesAll(signature, ["BS WAFER BUBUK", "KG"])))
  setMetricRow(
    "Co Product Baik Packing",
    findRowIndexByPredicate(indexedRows, ({ signature }) => includesAll(signature, ["BS WAFER BAIK PACKING", "KG"])),
  )
  setMetricRow("BS Lantai", findRowIndexByPredicate(indexedRows, ({ signature }) => includesAll(signature, ["BS WAFER LANTAI", "KG"])))
  setMetricRow(
    "BS Uji Bocor",
    findRowIndexByPredicate(indexedRows, ({ signature }) => includesAll(signature, ["BS WAFER TEST BOCOR", "KG"])),
  )
  setMetricRow("BS Overweight", findRowIndexByPredicate(indexedRows, ({ signature }) => signature.includes("OVER WEIGHT")))
  setMetricRow(
    "BS Proses",
    findRowIndexByPredicate(indexedRows, ({ signature }) => includesAny(signature, ["SUSUT TOTAL ( AKTUAL - TEORITIS )", "SUSUT TOTAL"])),
  )
  setMetricRow(
    "INPUT",
    findRowIndexByPredicate(indexedRows, ({ signature }) =>
      includesAny(signature, ["INPUT ( ADONAN + CREAM )", "INPUT ADONAN + CREAM", "INPUT TOTAL"]),
    ),
  )
  setMetricRow(
    "OUTPUT",
    findRowIndexByPredicate(indexedRows, ({ signature }) =>
      includesAny(signature, ["BARANG JADI REALISASI", "BARANG JADI + REALISASI", "HASIL PRODUKSI AKTUAL"]),
    ),
  )

  return metricRows
}

export function extractEepeManualBPershiftByDay(
  workbook: XLSX.WorkBook,
  monthKey: string,
): EepeManualBShiftExtractResult | null {
  const bSheetName = findBSheetName(workbook)
  if (!bSheetName) {
    return null
  }

  const parsedMonth = parseMonthKey(monthKey)
  if (!parsedMonth) {
    return null
  }

  const worksheet = workbook.Sheets[bSheetName]
  if (!worksheet) {
    return null
  }

  const displayAoa = XLSX.utils.sheet_to_json(worksheet, {
    header: 1,
    raw: false,
    blankrows: false,
    defval: null,
  }) as unknown[][]

  const rawAoa = XLSX.utils.sheet_to_json(worksheet, {
    header: 1,
    raw: true,
    blankrows: false,
    defval: null,
  }) as unknown[][]

  const tanggalRowIndex = findAnchorRowIndex(displayAoa, "TGL")
  const shiftRowIndex = findAnchorRowIndex(displayAoa, "SHIFT")
  if (tanggalRowIndex < 0 || shiftRowIndex < 0 || shiftRowIndex <= tanggalRowIndex) {
    return null
  }

  const dateGroups = collectDateGroups({
    tanggalRow: displayAoa[tanggalRowIndex] ?? [],
    shiftRow: displayAoa[shiftRowIndex] ?? [],
    year: parsedMonth.year,
    month: parsedMonth.month,
  })
  if (dateGroups.length === 0) {
    return null
  }

  const metricRows = findMetricRowIndexes(displayAoa)
  if (metricRows.size === 0) {
    return null
  }

  const dayShiftMetrics = new Map<string, Map<EepeShiftCode, Map<string, number>>>()

  dateGroups.forEach(({ dateKey, shifts }) => {
    const shiftMap = new Map<EepeShiftCode, Map<string, number>>()

    shifts.forEach(({ shift, colIndex }) => {
      const metricValues = new Map<string, number>()

      EEPE_ACTUAL_METRICS.forEach((metric) => {
        if (metric === "TOTAL BS") {
          return
        }

        const rowIndex = metricRows.get(metric)
        if (rowIndex === undefined) {
          return
        }

        const rawValue = rawAoa[rowIndex]?.[colIndex]
        const numericValue = metric === "BS Proses" ? Math.abs(toNumeric(rawValue)) : toNumeric(rawValue)
        metricValues.set(metric, numericValue)
      })

      const totalBs = COMPONENT_METRICS.reduce((sum, metric) => sum + (metricValues.get(metric) ?? 0), 0)
      metricValues.set("TOTAL BS", totalBs)
      shiftMap.set(shift, metricValues)
    })

    if (shiftMap.size > 0) {
      dayShiftMetrics.set(dateKey, shiftMap)
    }
  })

  return dayShiftMetrics.size > 0 ? { dayShiftMetrics } : null
}

export function buildEepeManualPershiftRecords(params: {
  entries: Array<{
    lineLabel: string
    rasa: string
    monthKey: string
    extracted: EepeManualBShiftExtractResult
  }>
}) {
  const valuesByDate = new Map<string, Map<string, Map<string, number>>>()
  const labels = new Set<string>()

  params.entries.forEach((entry) => {
    SHIFT_ORDER.forEach((shift) => {
      labels.add(`${entry.lineLabel}|${entry.rasa}|${shift}`)
    })

    entry.extracted.dayShiftMetrics.forEach((shiftMap, dateKey) => {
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

      shiftMap.forEach((metricMap, shift) => {
        const label = `${entry.lineLabel}|${entry.rasa}|${shift}`
        const lineMetricMap = byLine.get(label) ?? new Map<string, number>()
        metricMap.forEach((value, metric) => {
          lineMetricMap.set(metric, (lineMetricMap.get(metric) ?? 0) + value)
        })
        byLine.set(label, lineMetricMap)
      })
    })
  })

  const lineOrder = Array.from(labels).sort((left, right) => {
    const [leftLine, leftRasa, leftShift] = left.split("|")
    const [rightLine, rightRasa, rightShift] = right.split("|")
    const byLine = leftLine.localeCompare(rightLine, undefined, { numeric: true })
    if (byLine !== 0) {
      return byLine
    }
    const byRasa = leftRasa.localeCompare(rightRasa)
    if (byRasa !== 0) {
      return byRasa
    }
    return SHIFT_ORDER.indexOf(leftShift as EepeShiftCode) - SHIFT_ORDER.indexOf(rightShift as EepeShiftCode)
  })

  const records: EepeDayRecord[] = Array.from(valuesByDate.entries())
    .sort((left, right) => left[0].localeCompare(right[0]))
    .map(([dateKey, values]) => ({
      dateKey,
      lineOrder,
      values,
    }))

  const monthOptions = Array.from(new Set(params.entries.map((entry) => entry.monthKey))).sort()

  return {
    records,
    lineOrder,
    monthOptions,
  }
}
