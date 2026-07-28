import { DOWNTIME_HEADERS } from "@/features/production-flow/model/presets/downtime-utils"

import type { DowntimeSavedDocument } from "@/features/production-flow/data/downtime/downtime-firestore"

export interface DowntimeProcessingRow {
  id: string
  sheetName: string
  dateKey: string
  tanggal: number
  shift: number
  line: number
  kodeDowntime: string
  noMesin: string
  keterangan: string
  tindakan: string
  teknisi: string
  operator: string
  jamTerima: string
  jamMulai: string
  jamSelesai: string
  jamDiterima: string
  responseTime: number | null
  repairTime: number | null
  sparePart: string
  lineStop: string
  lineStopMinutes: number
  effectiveProductionMinutes: number | null
  startAwal: string
  stopKarena: string
  produk: string
}

interface DowntimeFilterOptions {
  line: string
  startDate: string
  endDate: string
  lineStop: "all" | "with-line-stop" | "without-line-stop"
}

type DowntimeProcessingAoa = (string | number | null)[][]

export interface DowntimeProcessingDerivedResult {
  rows: DowntimeProcessingRow[]
  lineOptions: string[]
  filteredRows: DowntimeProcessingRow[]
  sortedRows: DowntimeProcessingRow[]
  resultAoa: DowntimeProcessingAoa
  totalSheets: number
  totalLineStopMinutes: number
  rowsWithLineStop: number
  averageLineStopMinutes: number
}

function normalizeText(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return ""
  return String(value).trim()
}

function parseDateKey(value: string | number | null | undefined): string | null {
  const text = normalizeText(value)
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text
  const match = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
  if (!match) return null
  return `${match[3]}-${match[2]!.padStart(2, "0")}-${match[1]!.padStart(2, "0")}`
}

function parseLineNumber(value: string | number | null | undefined): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return Math.trunc(value)
  const match = normalizeText(value).match(/\d+/)
  return match ? Number(match[0]) : null
}

function parsePositiveNumber(value: string | number | null | undefined): number | null {
  if (typeof value === "number") return Number.isFinite(value) && value > 0 ? value : null
  const parsed = Number(normalizeText(value).replace(",", "."))
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

function addProductToLookup(lookup: Map<string, string[]>, dateKey: string, line: number, description: string): void {
  const key = `${dateKey}:${line}`
  const products = lookup.get(key) ?? []
  if (!products.includes(description)) {
    products.push(description)
    lookup.set(key, products)
  }
}

export function buildDowntimeProductLookup(lhpAoa: (string | number | null)[][]): Map<string, string[]> {
  const lookup = new Map<string, string[]>()
  const isFlatLhp = normalizeText(lhpAoa[0]?.[0]).toLowerCase() === "tgl" && normalizeText(lhpAoa[0]?.[1]).toLowerCase() === "line"

  if (isFlatLhp) {
    for (const row of lhpAoa.slice(1)) {
      const dateKey = parseDateKey(row[0])
      const line = parseLineNumber(row[1])
      const description = normalizeText(row[3])
      if (dateKey && line && description && parsePositiveNumber(row[4]) !== null) {
        addProductToLookup(lookup, dateKey, line, description)
      }
    }
    return lookup
  }

  const itemHeaderRowIndex = lhpAoa.findIndex((row) => normalizeText(row[0]).toUpperCase() === "LINE" && normalizeText(row[1]).toUpperCase() === "ITEM NO")
  if (itemHeaderRowIndex < 2) return lookup
  const dateHeaderRow = lhpAoa[itemHeaderRowIndex - 2] ?? []

  for (let columnIndex = 3; columnIndex < dateHeaderRow.length; columnIndex += 1) {
    const dateKey = parseDateKey(dateHeaderRow[columnIndex])
    if (!dateKey) continue
    for (const row of lhpAoa.slice(itemHeaderRowIndex + 1)) {
      const line = parseLineNumber(row[0])
      const description = normalizeText(row[2])
      if (line && description && parsePositiveNumber(row[columnIndex]) !== null) {
        addProductToLookup(lookup, dateKey, line, description)
      }
    }
  }

  return lookup
}

function normalizeNumber(value: string | number | null | undefined): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null
  }

  if (typeof value === "string") {
    const trimmed = value.trim()
    if (!trimmed) return null
    const parsed = Number(trimmed.replace(/,/g, "."))
    return Number.isFinite(parsed) ? parsed : null
  }

  return null
}

function normalizeLineStopText(value: string): string {
  return value
    .replace(/\b(pkl|pk|jam)\b/gi, "")
    .replace(/[–—]/g, "-")
    .replace(/\s*-\s*/g, "-")
    .replace(/\s*,\s*/g, ",")
    .replace(/\s*;\s*/g, ",")
    .replace(/\s+/g, " ")
    .trim()
}

function parseClockToken(value: string): number | null {
  const match = value.trim().match(/^(\d{1,2})[.:](\d{2})$/)
  if (!match) return null

  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return null
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null

  return hours * 60 + minutes
}

function parseLineStopSegmentMinutes(segment: string): number {
  const normalizedSegment = normalizeLineStopText(segment)
  if (!normalizedSegment) return 0

  const rangeMatch = normalizedSegment.match(/(\d{1,2}[.:]\d{2})-(\d{1,2}[.:]\d{2})/)
  if (!rangeMatch) {
    return 0
  }

  const startMinutes = parseClockToken(rangeMatch[1])
  const endMinutes = parseClockToken(rangeMatch[2])
  if (startMinutes === null || endMinutes === null) {
    return 0
  }

  const normalizedEndMinutes = endMinutes >= startMinutes ? endMinutes : endMinutes + 24 * 60
  return Math.max(0, normalizedEndMinutes - startMinutes)
}

export function computeLineStopMinutes(lineStop: string): number {
  const normalizedValue = normalizeLineStopText(lineStop)
  if (!normalizedValue) return 0

  return normalizedValue
    .split(",")
    .map((segment) => parseLineStopSegmentMinutes(segment))
    .reduce((total, minutes) => total + minutes, 0)
}

function buildLineStopMinutesResolver(): (lineStop: string) => number {
  const cache = new Map<string, number>()

  return (lineStop: string): number => {
    const normalizedValue = normalizeLineStopText(lineStop)
    if (!normalizedValue) {
      return 0
    }

    const cachedValue = cache.get(normalizedValue)
    if (cachedValue !== undefined) {
      return cachedValue
    }

    const totalMinutes = normalizedValue
      .split(",")
      .map((segment) => parseLineStopSegmentMinutes(segment))
      .reduce((total, minutes) => total + minutes, 0)

    cache.set(normalizedValue, totalMinutes)
    return totalMinutes
  }
}

function buildDateKey(monthKey: string | null, dayValue: string | number | null | undefined): string | null {
  if (!monthKey) return null
  const monthMatch = monthKey.match(/^(\d{4})-(\d{2})$/)
  if (!monthMatch) return null

  const day = normalizeNumber(dayValue)
  if (!day || day < 1) return null

  const year = Number(monthMatch[1])
  const monthIndex = Number(monthMatch[2]) - 1
  const candidate = new Date(year, monthIndex, day)
  if (candidate.getFullYear() !== year || candidate.getMonth() !== monthIndex || candidate.getDate() !== day) {
    return null
  }

  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

function getStandardShiftMinutes(dateKey: string, shift: number): number | null {
  const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return null
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  if (Number.isNaN(date.getTime())) return null

  const weekday = date.getUTCDay()
  if (weekday >= 1 && weekday <= 5) return shift >= 1 && shift <= 3 ? 480 : null
  if (weekday === 6) {
    if (shift === 1 || shift === 2) return 300
    if (shift === 3) return 840
  }
  return null
}

function buildShiftGroupKey(row: Pick<DowntimeProcessingRow, "dateKey" | "line" | "shift">): string {
  return `${row.dateKey}:${row.line}:${row.shift}`
}

export function buildDowntimeProcessingRows(
  documents: DowntimeSavedDocument[],
  productLookup: ReadonlyMap<string, string[]> = new Map(),
): DowntimeProcessingRow[] {
  const getLineStopMinutes = buildLineStopMinutesResolver()

  const rawRows = documents.flatMap((document) => {
    const rows = document.aoa.slice(1)

    return rows.flatMap((row, rowIndex) => {
      const dateKey = buildDateKey(document.metadata.monthKey, row[0])
      const line = normalizeNumber(row[2])
      const shift = normalizeNumber(row[1])
      if (!dateKey || !line || !shift) {
        return []
      }

      return [
        {
          id: `${document.metadata.sheetName}-${dateKey}-${line}-${shift}-${rowIndex}`,
          sheetName: document.metadata.sheetName,
          dateKey,
          tanggal: normalizeNumber(row[0]) ?? 0,
          shift,
          line,
          kodeDowntime: normalizeText(row[3]),
          noMesin: normalizeText(row[4]),
          keterangan: normalizeText(row[5]),
          tindakan: normalizeText(row[6]),
          teknisi: normalizeText(row[7]),
          operator: normalizeText(row[8]),
          jamTerima: normalizeText(row[9]),
          jamMulai: normalizeText(row[10]),
          jamSelesai: normalizeText(row[11]),
          jamDiterima: normalizeText(row[12]),
          responseTime: normalizeNumber(row[13]),
          repairTime: normalizeNumber(row[14]),
          sparePart: normalizeText(row[15]),
          lineStop: normalizeText(row[16]),
          lineStopMinutes: getLineStopMinutes(normalizeText(row[16])),
          effectiveProductionMinutes: null,
          startAwal: normalizeText(row[17]),
          stopKarena: normalizeText(row[18]),
          produk: productLookup.get(`${dateKey}:${line}`)?.join(", ") ?? "",
        },
      ]
    })
  })

  const lineStopMinutesByShift = new Map<string, number>()
  for (const row of rawRows) {
    const key = buildShiftGroupKey(row)
    lineStopMinutesByShift.set(key, (lineStopMinutesByShift.get(key) ?? 0) + row.lineStopMinutes)
  }

  return rawRows.map((row) => {
    const standardShiftMinutes = getStandardShiftMinutes(row.dateKey, row.shift)
    if (standardShiftMinutes === null) return row
    return {
      ...row,
      effectiveProductionMinutes: Math.max(0, standardShiftMinutes - (lineStopMinutesByShift.get(buildShiftGroupKey(row)) ?? 0)),
    }
  })
}

export function filterDowntimeProcessingRows(
  rows: DowntimeProcessingRow[],
  options: DowntimeFilterOptions,
): DowntimeProcessingRow[] {
  return rows.filter((row) => {
    const hasLineStop = row.lineStopMinutes > 0

    if (options.line !== "all" && String(row.line) !== options.line) {
      return false
    }

    if (options.lineStop === "with-line-stop" && !hasLineStop) {
      return false
    }

    if (options.lineStop === "without-line-stop" && hasLineStop) {
      return false
    }

    if (options.startDate && row.dateKey < options.startDate) {
      return false
    }

    if (options.endDate && row.dateKey > options.endDate) {
      return false
    }

    return true
  })
}

export function getDowntimeLineOptions(rows: DowntimeProcessingRow[], activeLineNumbers: Set<number>): string[] {
  const lines = new Set<number>()

  for (const row of rows) {
    if (activeLineNumbers.size === 0 || activeLineNumbers.has(row.line)) {
      lines.add(row.line)
    }
  }

  return Array.from(lines)
    .sort((left, right) => left - right)
    .map((line) => String(line))
}

export function formatDowntimeDate(dateKey: string): string {
  const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return dateKey
  return `${match[3]}/${match[2]}/${match[1]}`
}

export function buildDowntimeFilterRange(monthKey: string): { startDate: string; endDate: string } {
  const match = monthKey.match(/^(\d{4})-(\d{2})$/)
  if (!match) {
    return { startDate: "", endDate: "" }
  }

  const year = Number(match[1])
  const monthIndex = Number(match[2]) - 1
  const lastDate = new Date(year, monthIndex + 1, 0).getDate()

  return {
    startDate: `${year}-${String(monthIndex + 1).padStart(2, "0")}-01`,
    endDate: `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(lastDate).padStart(2, "0")}`,
  }
}

export const DOWNTIME_PROCESSING_EXPORT_HEADERS = [
  "Tanggal",
  ...DOWNTIME_HEADERS.slice(1, 17),
  "Stop Line (menit)",
  "Jam Produksi Efektif (mnt)",
  ...DOWNTIME_HEADERS.slice(17),
  "Sheet",
  "Produk",
] as const

export function buildDowntimeProcessingAoA(rows: DowntimeProcessingRow[]): (string | number | null)[][] {
  return [
    [...DOWNTIME_PROCESSING_EXPORT_HEADERS],
    ...rows.map((row) => [
      row.dateKey,
      row.shift,
      row.line,
      row.kodeDowntime,
      row.noMesin,
      row.keterangan,
      row.tindakan,
      row.teknisi,
      row.operator,
      row.jamTerima,
      row.jamMulai,
      row.jamSelesai,
      row.jamDiterima,
      row.responseTime,
      row.repairTime,
      row.sparePart,
      row.lineStop,
      row.lineStopMinutes,
      row.effectiveProductionMinutes,
      row.startAwal,
      row.stopKarena,
      row.sheetName,
      row.produk,
    ]),
  ]
}

export function buildDowntimeProcessingDerivedResult(
  documents: DowntimeSavedDocument[],
  options: DowntimeFilterOptions & {
    activeLineNumbers: Set<number>
    dateSortOrder: "asc" | "desc"
    productLookup?: ReadonlyMap<string, string[]>
  },
): DowntimeProcessingDerivedResult {
  const rows = buildDowntimeProcessingRows(documents, options.productLookup)
  const lineOptions = getDowntimeLineOptions(rows, options.activeLineNumbers)
  const filteredRows = filterDowntimeProcessingRows(rows, options)
  const sortedRows = [...filteredRows].sort((left, right) => {
    const dateCompare = left.dateKey.localeCompare(right.dateKey)
    if (dateCompare !== 0) {
      return options.dateSortOrder === "asc" ? dateCompare : -dateCompare
    }

    if (left.line !== right.line) {
      return left.line - right.line
    }

    if (left.shift !== right.shift) {
      return left.shift - right.shift
    }

    return left.id.localeCompare(right.id)
  })

  const totalSheets = new Set<string>()
  let totalLineStopMinutes = 0
  let rowsWithLineStop = 0

  for (const row of sortedRows) {
    totalSheets.add(row.sheetName)
    totalLineStopMinutes += row.lineStopMinutes
    if (row.lineStop.trim().length > 0) {
      rowsWithLineStop += 1
    }
  }

  return {
    rows,
    lineOptions,
    filteredRows,
    sortedRows,
    resultAoa: buildDowntimeProcessingAoA(sortedRows),
    totalSheets: totalSheets.size,
    totalLineStopMinutes,
    rowsWithLineStop,
    averageLineStopMinutes: rowsWithLineStop > 0 ? Math.round(totalLineStopMinutes / rowsWithLineStop) : 0,
  }
}
