import * as XLSX from "xlsx-js-style"

import {
  EEPE_ACTUAL_METRICS,
  type EepeDayRecord,
} from "@/features/production-flow/model/presets/eepe-pershift-actual-extractor"
import { findSheet } from "@/features/production-flow/model/xlsx-sheet-utils"

const GRAMASI_SHEET_PATTERN = /^GRAMASI\s+PERSHIFT\s+L(\d{1,2})$/i
const IGNORED_TOTAL_METRICS = new Set(["BS Proses", "TOTAL BS", "INPUT", "OUTPUT"])
const METRIC_LOOKUP = new Map(EEPE_ACTUAL_METRICS.map((metric) => [normalizeText(metric), metric]))
const TANDEM_IMPUTATION_METRICS = EEPE_ACTUAL_METRICS.slice(0, 12)
const TANDEM_IMPUTATION_RATIO = 0.3

interface GramasiBlock {
  lineLabel: string
  rasa: string
  gramasi: string
  valuesByDateAndShift: Map<string, Map<string, Map<string, number>>>
}

interface TandemGroupEntry {
  block: GramasiBlock
  metricMap: Map<string, number>
}

export interface EepePerGramasiExtractionResult {
  records: EepeDayRecord[]
  monthOptions: string[]
  sheetNames: string[]
}

export function isEepePerGramasiWorkbook(workbook: XLSX.WorkBook): boolean {
  return workbook.SheetNames.some((sheetName) => GRAMASI_SHEET_PATTERN.test(sheetName.trim()))
}

export function extractEepePerGramasiWorkbook(workbook: XLSX.WorkBook): EepePerGramasiExtractionResult {
  const allBlocks: GramasiBlock[] = []
  const matchedSheetNames = workbook.SheetNames.filter((sheetName) => GRAMASI_SHEET_PATTERN.test(sheetName.trim()))

  for (const sheetName of matchedSheetNames) {
    const worksheet = findSheet(workbook, sheetName)
    if (!worksheet) continue

    const lineLabel = normalizeLineLabelFromSheetName(sheetName)
    if (!lineLabel) continue

    const aoa = XLSX.utils.sheet_to_json(worksheet, {
      header: 1,
      raw: true,
      blankrows: false,
      defval: null,
    }) as Array<Array<unknown>>

    allBlocks.push(...extractSheetBlocks(aoa, lineLabel))
  }

  applyTandemMetricImputation(allBlocks)

  const recordByDate = new Map<string, { lineOrder: string[]; lineSet: Set<string>; values: Map<string, Map<string, number>> }>()

  for (const block of allBlocks) {
    for (const [dateKey, shiftMap] of block.valuesByDateAndShift.entries()) {
      const recordBucket =
        recordByDate.get(dateKey) ??
        {
          lineOrder: [],
          lineSet: new Set<string>(),
          values: new Map<string, Map<string, number>>(),
        }

      for (const [shift, metricMap] of shiftMap.entries()) {
        const lineKey = `${block.lineLabel}|${block.rasa}|${block.gramasi}|${shift}`
        if (!recordBucket.lineSet.has(lineKey)) {
          recordBucket.lineSet.add(lineKey)
          recordBucket.lineOrder.push(lineKey)
        }
        recordBucket.values.set(lineKey, metricMap)
      }

      recordByDate.set(dateKey, recordBucket)
    }
  }

  const records = Array.from(recordByDate.entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([dateKey, record]) => ({
      dateKey,
      lineOrder: record.lineOrder,
      values: record.values,
    }))

  const monthOptions = Array.from(new Set(records.map((record) => record.dateKey.slice(0, 7)))).sort(
    (left, right) => right.localeCompare(left),
  )

  return {
    records,
    monthOptions,
    sheetNames: matchedSheetNames,
  }
}

function extractSheetBlocks(aoa: Array<Array<unknown>>, lineLabel: string): GramasiBlock[] {
  const blocks: GramasiBlock[] = []

  for (let rowIndex = 0; rowIndex < aoa.length; rowIndex += 1) {
    const blockMeta = parseBlockMeta(aoa[rowIndex] ?? [])
    if (!blockMeta) continue

    const itemRow = aoa[rowIndex + 1] ?? []
    const shiftRow = aoa[rowIndex + 2] ?? []
    const itemLabelIndex = findRowLabelIndex(itemRow, "ITEM")
    const shiftLabelIndex = findRowLabelIndex(shiftRow, "SHIFT")
    if (itemLabelIndex < 0 || shiftLabelIndex < 0) {
      continue
    }

    const validColumnIndexes = collectValidColumnIndexes(itemRow, shiftRow, Math.max(itemLabelIndex, shiftLabelIndex) + 1)
    if (validColumnIndexes.length === 0) {
      continue
    }

    const nextBlockIndex = findNextBlockIndex(aoa, rowIndex + 3)
    const valuesByDateAndShift = new Map<string, Map<string, Map<string, number>>>()

    for (let metricRowIndex = rowIndex + 3; metricRowIndex < nextBlockIndex; metricRowIndex += 1) {
      const row = aoa[metricRowIndex] ?? []
      const metric = resolveMetricLabel(row)
      if (!metric) continue

      for (const colIndex of validColumnIndexes) {
        const dateKey = parseExcelDateKey(itemRow[colIndex])
        const shift = normalizeShift(shiftRow[colIndex])
        const value = parseNumericValue(row[colIndex])
        if (!dateKey || !shift || value === null) {
          continue
        }

        const shiftMap = valuesByDateAndShift.get(dateKey) ?? new Map<string, Map<string, number>>()
        const metricMap = shiftMap.get(shift) ?? new Map<string, number>()
        metricMap.set(metric, value)
        shiftMap.set(shift, metricMap)
        valuesByDateAndShift.set(dateKey, shiftMap)
      }
    }

    const finalized = finalizeBlockMetrics(valuesByDateAndShift)
    if (blockHasAnyNumericValue(finalized)) {
      blocks.push({
        lineLabel,
        rasa: blockMeta.rasa,
        gramasi: blockMeta.gramasi,
        valuesByDateAndShift: finalized,
      })
    }
  }

  return blocks
}

function findRowLabelIndex(row: Array<unknown>, label: string): number {
  return row.findIndex((cell) => normalizeText(cell) === label)
}

function collectValidColumnIndexes(itemRow: Array<unknown>, shiftRow: Array<unknown>, startCol: number): number[] {
  const validIndexes: number[] = []

  for (let colIndex = startCol; colIndex < Math.max(itemRow.length, shiftRow.length); colIndex += 1) {
    const dateKey = parseExcelDateKey(itemRow[colIndex])
    const shift = normalizeShift(shiftRow[colIndex])
    if (!dateKey || !shift) {
      continue
    }

    validIndexes.push(colIndex)
  }

  return validIndexes
}

function parseBlockMeta(row: Array<unknown>): { rasa: string; gramasi: string } | null {
  let rasa = ""
  let gramasi = ""

  for (let index = 0; index < row.length; index += 1) {
    const cell = normalizeText(row[index])
    if (cell === "RASA") {
      rasa = normalizeValueToken(row[index + 1])
    }
    if (cell === "GRAMASI") {
      gramasi = normalizeGramasi(row[index + 1])
    }
  }

  if (!rasa || !gramasi) {
    return null
  }

  return { rasa, gramasi }
}

function findNextBlockIndex(aoa: Array<Array<unknown>>, startRow: number): number {
  for (let rowIndex = startRow; rowIndex < aoa.length; rowIndex += 1) {
    if (parseBlockMeta(aoa[rowIndex] ?? [])) {
      return rowIndex
    }
  }

  return aoa.length
}

function resolveMetricLabel(row: Array<unknown>): string | null {
  const candidates = [row[1], row[0]]
  for (const candidate of candidates) {
    const normalized = normalizeText(candidate)
    const metric = METRIC_LOOKUP.get(normalized)
    if (metric) {
      return metric
    }
  }

  return null
}

function finalizeBlockMetrics(valuesByDateAndShift: Map<string, Map<string, Map<string, number>>>) {
  for (const shiftMap of valuesByDateAndShift.values()) {
    for (const metricMap of shiftMap.values()) {
      metricMap.delete("TOTAL BS")

      let totalBs = 0
      let hasMetric = false

      for (const [metric, value] of metricMap.entries()) {
        if (IGNORED_TOTAL_METRICS.has(metric)) {
          continue
        }
        totalBs += value
        hasMetric = true
      }

      if (hasMetric) {
        metricMap.set("TOTAL BS", totalBs)
      }
    }
  }

  return valuesByDateAndShift
}

function applyTandemMetricImputation(blocks: GramasiBlock[]): void {
  const groups = new Map<string, TandemGroupEntry[]>()

  for (const block of blocks) {
    for (const [dateKey, shiftMap] of block.valuesByDateAndShift.entries()) {
      for (const [shift, metricMap] of shiftMap.entries()) {
        if (!metricMapHasAnyNumericValue(metricMap)) {
          continue
        }

        const groupKey = `${block.lineLabel}|${block.rasa}|${dateKey}|${shift}`
        const group = groups.get(groupKey) ?? []
        group.push({ block, metricMap })
        groups.set(groupKey, group)
      }
    }
  }

  for (const group of groups.values()) {
    if (group.length < 2) {
      continue
    }

    for (const entry of group) {
      for (const metric of TANDEM_IMPUTATION_METRICS) {
        if (entry.metricMap.has(metric)) {
          continue
        }

        const peerValues = group
          .filter((candidate) => candidate.block !== entry.block)
          .map((candidate) => candidate.metricMap.get(metric))
          .filter((value): value is number => typeof value === "number" && Number.isFinite(value) && Math.abs(value) > 1e-9)

        if (peerValues.length === 0) {
          continue
        }

        const referenceValue = Math.max(...peerValues)
        const imputedValue = referenceValue * TANDEM_IMPUTATION_RATIO
        if (Math.abs(imputedValue) > 1e-9) {
          entry.metricMap.set(metric, imputedValue)
        }
      }
    }
  }

  for (const block of blocks) {
    finalizeBlockMetrics(block.valuesByDateAndShift)
  }
}

function blockHasAnyNumericValue(valuesByDateAndShift: Map<string, Map<string, Map<string, number>>>) {
  for (const shiftMap of valuesByDateAndShift.values()) {
    for (const metricMap of shiftMap.values()) {
      for (const value of metricMap.values()) {
        if (Number.isFinite(value) && Math.abs(value) > 1e-9) {
          return true
        }
      }
    }
  }

  return false
}

function metricMapHasAnyNumericValue(metricMap: Map<string, number>): boolean {
  for (const value of metricMap.values()) {
    if (Number.isFinite(value) && Math.abs(value) > 1e-9) {
      return true
    }
  }

  return false
}

function normalizeLineLabelFromSheetName(sheetName: string): string {
  const match = sheetName.trim().match(GRAMASI_SHEET_PATTERN)
  if (!match) return ""
  return match[1].padStart(2, "0")
}

function normalizeValueToken(value: unknown): string {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase()
}

function normalizeGramasi(value: unknown): string {
  const normalized = normalizeValueToken(value)
  return normalized.replace(/GR$/, "GR")
}

function normalizeText(value: unknown): string {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase()
}

function normalizeShift(value: unknown): string {
  const normalized = normalizeText(value)
  return normalized === "I" || normalized === "II" || normalized === "III" ? normalized : ""
}

function parseExcelDateKey(value: unknown): string {
  const asDate = toDate(value)
  if (!asDate) {
    return ""
  }

  return `${asDate.getUTCFullYear()}-${String(asDate.getUTCMonth() + 1).padStart(2, "0")}-${String(asDate.getUTCDate()).padStart(2, "0")}`
}

function toDate(value: unknown): Date | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const normalized = new Date(Date.UTC(value.getFullYear(), value.getMonth(), value.getDate()))
    return isReasonableWorkbookDate(normalized) ? normalized : null
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    const parsed = XLSX.SSF.parse_date_code(value)
    if (!parsed) return null
    const normalized = new Date(Date.UTC(parsed.y, parsed.m - 1, parsed.d))
    return isReasonableWorkbookDate(normalized) ? normalized : null
  }

  return null
}

function isReasonableWorkbookDate(value: Date): boolean {
  const year = value.getUTCFullYear()
  return year >= 2000 && year <= 2100
}

function parseNumericValue(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value
  }

  const text = String(value ?? "").trim()
  if (!text || text.includes("%")) {
    return null
  }

  const parsed = Number(text.replaceAll(",", ""))
  return Number.isFinite(parsed) ? parsed : null
}
