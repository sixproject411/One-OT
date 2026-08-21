import * as XLSX from "xlsx-js-style"

import { findSheet } from "@/features/production-flow/model/xlsx-sheet-utils"

import { type EepeDayRecord, EEPE_ACTUAL_METRICS } from "@/features/production-flow/model/presets/eepe-pershift-actual-extractor"
import { DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG } from "@/features/production-flow/input/config"
import type { EepeWeeklyOptions } from "@/features/production-flow/model/presets/eepe-monthly-pivot"
import type { SanitizedSheetPreview, SanitizedSheetReport } from "@/features/production-flow/model/xlsx-preview-sanitizer"

type EepeShiftCode = "I" | "II" | "III"

const PPIC_KEY_SEPARATOR = "\t"

interface EepeManualBPpicExtractResult {
  dayShiftItems: Map<string, Map<EepeShiftCode, Map<string, number>>>
  itemOrder: string[]
}

interface EepeManualPpicDayRecord {
  dateKey: string
  rowOrder: string[]
  values: Map<string, number>
}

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

function isErrorDisplayValue(value: unknown): boolean {
  return typeof value === "string" && value.trim().startsWith("#")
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

  const dayCount = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const groups: Array<{ dateKey: string; shifts: Array<{ shift: EepeShiftCode; colIndex: number }> }> = []
  const firstDayIndex = startColumns.findIndex(({ day }) => day === 1)

  if (firstDayIndex < 0) {
    return []
  }

  let expectedDay = 1

  for (let index = firstDayIndex; index < startColumns.length; index += 1) {
    const { colIndex, day } = startColumns[index]
    if (day !== expectedDay || day > dayCount) {
      break
    }

    const nextStartCol = startColumns[index + 1]?.colIndex ?? shiftRow.length
    const shifts = SHIFT_ORDER.flatMap((shift) => {
      const shiftColIndex = findShiftColumnIndex(shiftRow, colIndex, nextStartCol, shift)
      return shiftColIndex >= 0 ? [{ shift, colIndex: shiftColIndex }] : []
    })

    if (shifts.length === 0) {
      break
    }

    groups.push({
      dateKey: toDateKey(year, month, day),
      shifts,
    })

    expectedDay += 1
  }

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

function extractBSharedContext(
  workbook: XLSX.WorkBook,
  monthKey: string,
): {
  displayAoa: unknown[][]
  rawAoa: unknown[][]
  parsedMonth: { year: number; month: number }
  dateGroups: Array<{ dateKey: string; shifts: Array<{ shift: EepeShiftCode; colIndex: number }> }>
} | null {
  const bSheetName = findBSheetName(workbook)
  if (!bSheetName) {
    return null
  }

  const parsedMonth = parseMonthKey(monthKey)
  if (!parsedMonth) {
    return null
  }

  const worksheet = findSheet(workbook, bSheetName)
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

  return { displayAoa, rawAoa, parsedMonth, dateGroups }
}

function buildPershiftResult(
  displayAoa: unknown[][],
  rawAoa: unknown[][],
  dateGroups: Array<{ dateKey: string; shifts: Array<{ shift: EepeShiftCode; colIndex: number }> }>,
): EepeManualBShiftExtractResult | null {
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

        const displayValue = displayAoa[rowIndex]?.[colIndex]
        if (isErrorDisplayValue(displayValue)) {
          metricValues.set(metric, 0)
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

function buildPpicResult(
  displayAoa: unknown[][],
  rawAoa: unknown[][],
  dateGroups: Array<{ dateKey: string; shifts: Array<{ shift: EepeShiftCode; colIndex: number }> }>,
): EepeManualBPpicExtractResult | null {
  const startRowIndex = findPpicStartRowIndex(displayAoa)
  const endRowIndex = findPpicEndRowIndex(displayAoa, startRowIndex)
  if (startRowIndex < 0 || endRowIndex <= startRowIndex) {
    return null
  }

  const dayShiftItems = new Map<string, Map<EepeShiftCode, Map<string, number>>>()
  const itemOrder: string[] = []
  const seenItems = new Set<string>()

  for (let rowIndex = startRowIndex; rowIndex < endRowIndex; rowIndex += 1) {
    const displayRow = displayAoa[rowIndex] ?? []
    const rawRow = rawAoa[rowIndex] ?? []
    const label = String(displayRow[3] ?? "").replace(/\s+/g, " ").trim()
    const unit = String(displayRow[4] ?? "").replace(/\s+/g, " ").trim()

    if (!label) {
      continue
    }

    let hasNonZeroValue = false
    for (const { shifts } of dateGroups) {
      for (const { colIndex } of shifts) {
        if (isErrorDisplayValue(displayRow[colIndex])) {
          continue
        }
        if (Math.abs(toNumeric(rawRow[colIndex])) > 1e-9) {
          hasNonZeroValue = true
          break
        }
      }
      if (hasNonZeroValue) {
        break
      }
    }

    if (label === "0" && !hasNonZeroValue) {
      continue
    }

    const itemKey = buildPpicItemKey(label, unit)
    if (!seenItems.has(itemKey)) {
      seenItems.add(itemKey)
      itemOrder.push(itemKey)
    }

    for (const { dateKey, shifts } of dateGroups) {
      const shiftMap = dayShiftItems.get(dateKey) ?? new Map<EepeShiftCode, Map<string, number>>()

      for (const { shift, colIndex } of shifts) {
        if (isErrorDisplayValue(displayRow[colIndex])) {
          continue
        }
        const value = toNumeric(rawRow[colIndex])
        const itemMap = shiftMap.get(shift) ?? new Map<string, number>()
        if (Math.abs(value) > 1e-9) {
          itemMap.set(itemKey, value)
        }
        shiftMap.set(shift, itemMap)
      }

      if (shiftMap.size > 0) {
        dayShiftItems.set(dateKey, shiftMap)
      }
    }
  }

  return itemOrder.length > 0 ? { dayShiftItems, itemOrder } : null
}

export function extractEepeManualBCombined(
  workbook: XLSX.WorkBook,
  monthKey: string,
): { pershift: EepeManualBShiftExtractResult | null; ppic: EepeManualBPpicExtractResult | null } {
  const ctx = extractBSharedContext(workbook, monthKey)
  if (!ctx) {
    return { pershift: null, ppic: null }
  }

  const { displayAoa, rawAoa, dateGroups } = ctx

  const pershift = buildPershiftResult(displayAoa, rawAoa, dateGroups)
  const ppic = buildPpicResult(displayAoa, rawAoa, dateGroups)

  return { pershift, ppic }
}

export function extractEepeManualBPershiftByDay(
  workbook: XLSX.WorkBook,
  monthKey: string,
): EepeManualBShiftExtractResult | null {
  return extractEepeManualBCombined(workbook, monthKey).pershift
}

export function extractEepeManualBPpicPershiftByDay(
  workbook: XLSX.WorkBook,
  monthKey: string,
): EepeManualBPpicExtractResult | null {
  return extractEepeManualBCombined(workbook, monthKey).ppic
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

function buildPpicItemKey(label: string, unit: string): string {
  return [label.trim(), unit.trim()].join(PPIC_KEY_SEPARATOR)
}

function parsePpicItemKey(value: string): { label: string; unit: string } {
  const [label = "", unit = ""] = value.split(PPIC_KEY_SEPARATOR)
  return { label, unit }
}

function findPpicStartRowIndex(aoa: unknown[][]): number {
  return findRowIndexByPredicate(buildRowSignatureIndex(aoa), ({ signature }) => includesAll(signature, ["PENYERAHAN", "PRO_PPIC"]))
}

function findPpicEndRowIndex(aoa: unknown[][], startRowIndex: number): number {
  if (startRowIndex < 0) {
    return -1
  }

  for (let rowIndex = startRowIndex + 1; rowIndex < aoa.length; rowIndex += 1) {
    const signature = getRowLabelSignature(aoa[rowIndex] ?? [])
    if (includesAll(signature, ["STAB TEST QC"])) {
      return rowIndex
    }
  }

  return aoa.length
}

function buildPpicRowOrder(left: string, right: string): number {
  const leftParts = left.split(PPIC_KEY_SEPARATOR)
  const rightParts = right.split(PPIC_KEY_SEPARATOR)
  const [leftLine = "", leftRasa = "", leftShift = "", leftItem = "", leftUnit = ""] = leftParts
  const [rightLine = "", rightRasa = "", rightShift = "", rightItem = "", rightUnit = ""] = rightParts
  const byLine = leftLine.localeCompare(rightLine, undefined, { numeric: true })
  if (byLine !== 0) return byLine
  const byRasa = leftRasa.localeCompare(rightRasa)
  if (byRasa !== 0) return byRasa
  const byShift = SHIFT_ORDER.indexOf(leftShift as EepeShiftCode) - SHIFT_ORDER.indexOf(rightShift as EepeShiftCode)
  if (byShift !== 0) return byShift
  const byItem = leftItem.localeCompare(rightItem, undefined, { numeric: true })
  if (byItem !== 0) return byItem
  return leftUnit.localeCompare(rightUnit)
}

export function buildEepeManualPpicPershiftRecords(params: {
  entries: Array<{
    lineLabel: string
    rasa: string
    monthKey: string
    extracted: EepeManualBPpicExtractResult
  }>
}) {
  const valuesByDate = new Map<string, Map<string, number>>()
  const labels = new Set<string>()

  params.entries.forEach((entry) => {
    entry.extracted.itemOrder.forEach((itemKey) => {
      const { label, unit } = parsePpicItemKey(itemKey)
      SHIFT_ORDER.forEach((shift) => {
        labels.add([entry.lineLabel, entry.rasa, shift, label, unit].join(PPIC_KEY_SEPARATOR))
      })
    })

    entry.extracted.dayShiftItems.forEach((shiftMap, dateKey) => {
      if (!dateKey.startsWith(`${entry.monthKey}-`)) {
        return
      }

      const values = valuesByDate.get(dateKey) ?? new Map<string, number>()

      shiftMap.forEach((itemMap, shift) => {
        itemMap.forEach((value, itemKey) => {
          const { label, unit } = parsePpicItemKey(itemKey)
          const rowLabel = [entry.lineLabel, entry.rasa, shift, label, unit].join(PPIC_KEY_SEPARATOR)
          values.set(rowLabel, (values.get(rowLabel) ?? 0) + value)
        })
      })

      valuesByDate.set(dateKey, values)
    })
  })

  const rowOrder = Array.from(labels).sort(buildPpicRowOrder)
  const records: EepeManualPpicDayRecord[] = Array.from(valuesByDate.entries())
    .sort((left, right) => left[0].localeCompare(right[0]))
    .map(([dateKey, values]) => ({ dateKey, rowOrder, values }))

  const monthOptions = Array.from(new Set(params.entries.map((entry) => entry.monthKey))).sort()

  return {
    records,
    rowOrder,
    monthOptions,
  }
}

function normalizeWeeklyOptions(weeklyOptions: EepeWeeklyOptions): EepeWeeklyOptions {
  if (weeklyOptions.mode !== "custom") {
    return { mode: "auto", customEndDays: [] }
  }

  const customEndDays = Array.from(
    new Set(
      (weeklyOptions.customEndDays ?? [])
        .filter((day) => Number.isInteger(day) && day >= 1 && day <= 31)
        .sort((left, right) => left - right),
    ),
  )

  return { mode: "custom", customEndDays }
}

interface PpicDateGroup {
  periodIndex: number
  dateIndexes: number[]
}

type PpicColDef =
  | { kind: "date"; outCol: number; date: Date; dateIndex: number; periodIndex: number }
  | { kind: "period"; outCol: number; periodIndex: number }
  | { kind: "ytd"; outCol: number; periodIndex: number }
  | { kind: "grand"; outCol: number }

function ensureMaxFivePeriods(groups: PpicDateGroup[]): PpicDateGroup[] {
  if (groups.length <= 5) {
    return groups
  }

  const firstFour = groups.slice(0, 4)
  const rest = groups.slice(4).flatMap((group) => group.dateIndexes)
  return [...firstFour, { periodIndex: 5, dateIndexes: rest }]
}

function buildDateGroups(dateValues: Date[], weeklyOptions: EepeWeeklyOptions): PpicDateGroup[] {
  if (dateValues.length === 0) {
    return []
  }

  if (weeklyOptions.mode === "custom") {
    const customEndDays = weeklyOptions.customEndDays ?? []
    const groups: PpicDateGroup[] = []
    let currentIndexes: number[] = []
    let customIndex = 0
    let currentEndDay = customEndDays[customIndex] ?? dateValues[dateValues.length - 1]?.getUTCDate() ?? 31

    dateValues.forEach((date, index) => {
      currentIndexes.push(index)
      const day = date.getUTCDate()
      const isLast = index === dateValues.length - 1
      if (day >= currentEndDay || isLast) {
        groups.push({ periodIndex: groups.length + 1, dateIndexes: currentIndexes })
        currentIndexes = []
        customIndex += 1
        currentEndDay = customEndDays[customIndex] ?? 31
      }
    })

    return ensureMaxFivePeriods(groups)
  }

  const groups: PpicDateGroup[] = []
  let currentIndexes: number[] = []
  dateValues.forEach((date, index) => {
    currentIndexes.push(index)
    const isSunday = date.getUTCDay() === 0
    const isLast = index === dateValues.length - 1
    if (isSunday || isLast) {
      groups.push({ periodIndex: groups.length + 1, dateIndexes: currentIndexes })
      currentIndexes = []
    }
  })
  return ensureMaxFivePeriods(groups)
}

function buildColumnDefs(dateValues: Date[], groups: PpicDateGroup[], rowHeaderCount: number): PpicColDef[] {
  const defs: PpicColDef[] = []
  let outCol = rowHeaderCount
  groups.forEach((group) => {
    group.dateIndexes.forEach((dateIndex) => {
      defs.push({
        kind: "date",
        outCol,
        date: dateValues[dateIndex],
        dateIndex,
        periodIndex: group.periodIndex,
      })
      outCol += 1
    })
    defs.push({ kind: "period", outCol, periodIndex: group.periodIndex })
    outCol += 1
    defs.push({ kind: "ytd", outCol, periodIndex: group.periodIndex })
    outCol += 1
  })
  defs.push({ kind: "grand", outCol })
  return defs
}

function mapDayCode(date: Date): string {
  return ["MIN", "SEN", "SEL", "RAB", "KAM", "JUM", "SAB"][date.getUTCDay()] ?? ""
}

export function buildEepeManualPpicPershiftPreview(
  records: EepeManualPpicDayRecord[],
  monthKey: string,
  weeklyOptions: EepeWeeklyOptions,
): SanitizedSheetPreview {
  const sheetName = "EEPE_PERSHIFT_PPIC_MONTHLY"
  const rowHeaderLabels = ["LINE", "RASA", "SHIFT", "ITEM", "SATUAN"] as const
  const { year, month: monthOneBased } = parseMonthKey(monthKey) ?? { year: new Date().getUTCFullYear(), month: new Date().getUTCMonth() + 1 }
  const monthIndex = monthOneBased - 1
  const dayCount = new Date(Date.UTC(year, monthOneBased, 0)).getUTCDate()
  const dateKeys: string[] = []
  const dateValues: Date[] = []

  for (let day = 1; day <= dayCount; day += 1) {
    dateKeys.push(toDateKey(year, monthOneBased, day))
    dateValues.push(new Date(Date.UTC(year, monthIndex, day)))
  }

  const recordByDate = new Map(records.filter((record) => record.dateKey.startsWith(`${monthKey}-`)).map((record) => [record.dateKey, record]))
  const rowOrder: string[] = []
  const rowSet = new Set<string>()

  records.forEach((record) => {
    if (!record.dateKey.startsWith(`${monthKey}-`)) {
      return
    }

    record.rowOrder.forEach((rowLabel) => {
      if (!rowSet.has(rowLabel)) {
        rowSet.add(rowLabel)
        rowOrder.push(rowLabel)
      }
    })
  })

  const dateGroups = buildDateGroups(dateValues, normalizeWeeklyOptions(weeklyOptions))
  const columnDefs = buildColumnDefs(dateValues, dateGroups, rowHeaderLabels.length)
  const markers = DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.markers

  const headerRow: Array<string | Date> = [markers.tgl.primary, ...new Array(rowHeaderLabels.length - 1).fill("")]
  const dayRow: string[] = [markers.hari.primary, ...new Array(rowHeaderLabels.length - 1).fill("")]
  const itemHeaderRow: string[] = [...rowHeaderLabels]

  for (const colDef of columnDefs) {
    if (colDef.kind === "date") {
      headerRow.push(colDef.date)
      dayRow.push(mapDayCode(colDef.date))
      itemHeaderRow.push("")
      continue
    }
    if (colDef.kind === "period") {
      headerRow.push(`P${colDef.periodIndex}`)
      dayRow.push("")
      itemHeaderRow.push("")
      continue
    }
    if (colDef.kind === "ytd") {
      headerRow.push(`YTD P${colDef.periodIndex}`)
      dayRow.push("")
      itemHeaderRow.push("")
      continue
    }
    headerRow.push(markers.grand.primary)
    dayRow.push(markers.total.primary)
    itemHeaderRow.push("")
  }

  const dataRows: Array<Array<string | number | Date | null>> = []

  for (const rowLabel of rowOrder) {
    const valuesByDate = dateKeys.map((dateKey) => recordByDate.get(dateKey)?.values.get(rowLabel) ?? null)
    const hasAnyValue = valuesByDate.some((value) => typeof value === "number")
    if (!hasAnyValue) {
      continue
    }

    const periodSum = new Map<number, number>()
    for (const group of dateGroups) {
      let total = 0
      for (const dateIndex of group.dateIndexes) {
        const value = valuesByDate[dateIndex]
        if (typeof value === "number") {
          total += value
        }
      }
      periodSum.set(group.periodIndex, total)
    }

    const grand = valuesByDate.reduce<number>((sum, value) => (typeof value === "number" ? sum + value : sum), 0)
    const computedCells: Array<string | number | Date | null> = []

    for (const colDef of columnDefs) {
      if (colDef.kind === "date") {
        computedCells.push(valuesByDate[colDef.dateIndex] ?? null)
      } else if (colDef.kind === "period") {
        const total = periodSum.get(colDef.periodIndex) ?? 0
        computedCells.push(Math.abs(total) < 1e-9 ? null : total)
      } else if (colDef.kind === "ytd") {
        let ytd = 0
        for (const group of dateGroups) {
          if (group.periodIndex > colDef.periodIndex) {
            break
          }
          ytd += periodSum.get(group.periodIndex) ?? 0
        }
        computedCells.push(Math.abs(ytd) < 1e-9 ? null : ytd)
      } else {
        computedCells.push(Math.abs(grand) < 1e-9 ? null : grand)
      }
    }

    const [line = "", rasa = "", shift = "", item = "", unit = ""] = rowLabel.split(PPIC_KEY_SEPARATOR)
    dataRows.push([line, rasa, shift, item, unit, ...computedCells])
  }

  const aoa = [headerRow, dayRow, itemHeaderRow, ...dataRows]
  const worksheet = XLSX.utils.aoa_to_sheet(aoa, { cellDates: true })

  for (const colDef of columnDefs) {
    if (colDef.kind !== "date") {
      continue
    }

    const address = XLSX.utils.encode_cell({ r: 0, c: colDef.outCol })
    worksheet[address] = {
      ...(worksheet[address] ?? {}),
      t: "d",
      v: colDef.date,
      z: "d/m/yyyy",
    }
  }

  const report: SanitizedSheetReport = {
    sheetName,
    sourceMaxRow: aoa.length,
    sourceMaxCol: headerRow.length,
    effectiveMaxRow: aoa.length,
    hiddenRowsSkipped: 0,
    hiddenColsSkipped: 0,
    rowsWritten: aoa.length,
    colsWritten: headerRow.length,
    emptyRowsDropped: 0,
    errorCellsBlanked: 0,
    cellsWrittenNonEmpty: dataRows.length * headerRow.length,
    formulaCellsWithoutCachedValue: 0,
  }

  return {
    sheetName,
    worksheet,
    visibleRows: Array.from({ length: aoa.length }, (_, index) => index),
    visibleCols: Array.from({ length: headerRow.length }, (_, index) => index),
    report,
  }
}

export type { EepeManualBShiftExtractResult, EepeManualBPpicExtractResult, EepeManualPpicDayRecord }
