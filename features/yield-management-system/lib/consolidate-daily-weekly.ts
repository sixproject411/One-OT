import * as XLSX from "xlsx-js-style"

export type LineFormat = "number" | "roman"

export type PeriodMode = "calendar" | "custom"

export interface PeriodRange {
  p: number
  startDay: number
  endDay: number
}

export interface PeriodMonthConfig {
  periods: PeriodRange[]
}

export interface PeriodConfig {
  version: number
  mode: PeriodMode
  months: Record<string, PeriodMonthConfig>
}

export interface ConsolidateOptions {
  sheetDaily?: string
  sheetWeekly?: string
  sheetYtd?: string
  lineFormat?: LineFormat
  activeMetrics?: string[]
  periodMode?: PeriodMode
  periodConfig?: PeriodConfig
}

export interface ColumnSpec {
  kind: "day" | "p" | "ytd"
  label: string
  year: number
  month: number
  weekNo: number
  day?: number
}

export interface ConsolidationStats {
  dailyFiles: number
  weeklyFiles: number
  totalLines: number
  totalColumns: number
  lineFormat: LineFormat
}

export interface ConsolidationResult {
  rows: string[][]
  csv: string
  warnings: string[]
  columns: ColumnSpec[]
  lines: string[]
  stats: ConsolidationStats
}

interface WorkbookInput {
  file: File
  workbook: XLSX.WorkBook
}

interface LineHeader {
  name: string
  row: number
  col: number
}

interface ExtractedLineCandidate {
  name: string
  col: number
  values: string[]
  nonMissing: number
  efficiency: number
  totalBs: number
}

type ExtractedRows = Array<[string, Array<[string, string]>]>

type DailyData = Record<string, Record<string, Record<string, string>>>
type WeeklyData = Record<string, Record<string, Record<string, string>>>
type PeriodicByDate = Record<string, Record<string, Record<string, string>>>

interface DateParts {
  year: number
  month: number
  day: number
}

interface DateVersionParts extends DateParts {
  version: number
}

interface WeekInfo {
  year: number
  month: number
  weekNo: number
}

export const DATA_LABELS = [
  "EFFISIENSI",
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
] as const

const MONTH_MAP: Record<string, number> = {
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

const MONTH_ABBR: Record<number, string> = {
  1: "Jan",
  2: "Feb",
  3: "Mar",
  4: "Apr",
  5: "Mei",
  6: "Jun",
  7: "Jul",
  8: "Agu",
  9: "Sep",
  10: "Okt",
  11: "Nov",
  12: "Des",
}

const DAY_ABBR: Record<number, string> = {
  0: "Sen",
  1: "Sel",
  2: "Rab",
  3: "Kam",
  4: "Jum",
  5: "Sab",
  6: "Min",
}

const LINE_PATTERN = /\bLINE\b\s*([IVXLCDM]+)\b/i
const DAILY_DATE_PATTERN = /(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/
const DAILY_DATE_VERSION_PATTERN = /(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})(?:-(\d+))?/i
const WEEKLY_PATTERN = /\bP(\d+)\b\s*\(\s*(\d{1,2})\s*-\s*(\d{1,2})\s+([A-Za-z]+)\s*\)\s*(\d{4})/i

function stripExtension(name: string): string {
  const index = name.lastIndexOf(".")
  return index === -1 ? name : name.slice(0, index)
}

function pad2(value: number): string {
  return String(value).padStart(2, "0")
}

function toDateKey(parts: DateParts): string {
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`
}

function toWeekKey(year: number, month: number, weekNo: number): string {
  return `${year}-${pad2(month)}-P${weekNo}`
}

function compareMonthKey(a: [number, number], b: [number, number]): number {
  if (a[0] !== b[0]) {
    return a[0] - b[0]
  }
  return a[1] - b[1]
}

function parsePercentage(value: unknown): number | null {
  if (value === null || value === undefined || typeof value === "boolean") {
    return null
  }

  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) {
      return null
    }
    if (value <= 1) {
      return value * 100
    }
    if (value <= 100) {
      return value
    }
    return null
  }

  if (typeof value !== "string") {
    return null
  }

  const trimmed = value.trim()
  if (!trimmed) {
    return null
  }

  const hasPercent = trimmed.endsWith("%")
  const normalized = (hasPercent ? trimmed.slice(0, -1) : trimmed).trim().replace(/,/g, ".")
  const parsed = Number(normalized)
  if (!Number.isFinite(parsed) || parsed < 0) {
    return null
  }

  if (hasPercent) {
    return Math.max(0, Math.min(parsed, 100))
  }

  if (parsed <= 1) {
    return parsed * 100
  }
  if (parsed <= 100) {
    return parsed
  }
  return null
}

function formatPercentage(value: number | null): string {
  if (value === null) {
    return "-"
  }
  return `${value.toFixed(2)}%`
}

function normalizeLineName(value: unknown): string | null {
  if (typeof value !== "string") {
    return null
  }
  const match = LINE_PATTERN.exec(value)
  if (!match) {
    return null
  }
  return `LINE ${match[1].toUpperCase()}`
}

function decodeSheetRange(ws: XLSX.WorkSheet): { maxRow: number; maxCol: number } {
  const ref = ws["!ref"]
  if (!ref) {
    return { maxRow: 0, maxCol: 0 }
  }
  const range = XLSX.utils.decode_range(ref)
  return {
    maxRow: range.e.r + 1,
    maxCol: range.e.c + 1,
  }
}

function getCellValue(ws: XLSX.WorkSheet, row: number, col: number): unknown {
  const cellAddress = XLSX.utils.encode_cell({ r: row - 1, c: col - 1 })
  const cell = ws[cellAddress]
  if (!cell) {
    return null
  }
  // SheetJS: cell.t === 'e' means error type. Return formatted text (e.g. "#REF!") or fallback string.
  if (cell.t === "e") {
    return cell.w || "#ERROR"
  }
  return cell.v ?? null
}

function isErrorMarker(value: unknown): boolean {
  return typeof value === "string" && value.trim().toUpperCase().startsWith("#")
}

function resolveSheetName(workbook: XLSX.WorkBook, wantedSheet: string): string | null {
  if (workbook.SheetNames.includes(wantedSheet)) {
    return wantedSheet
  }
  const wanted = wantedSheet.toUpperCase().replace(/\s+/g, "")
  for (const existing of workbook.SheetNames) {
    const normalized = existing.toUpperCase().replace(/\s+/g, "")
    if (normalized === wanted) {
      return existing
    }
  }
  return null
}

function findLineHeaders(ws: XLSX.WorkSheet, maxScanRows = 120): Map<number, LineHeader[]> {
  const grouped = new Map<number, LineHeader[]>()
  const { maxRow, maxCol } = decodeSheetRange(ws)
  const rowLimit = Math.min(maxScanRows, maxRow)

  for (let row = 1; row <= rowLimit; row += 1) {
    for (let col = 1; col <= maxCol; col += 1) {
      const lineName = normalizeLineName(getCellValue(ws, row, col))
      if (!lineName) {
        continue
      }
      const existing = grouped.get(row) ?? []
      existing.push({ name: lineName, row, col })
      grouped.set(row, existing)
    }
  }

  for (const [row, lines] of grouped.entries()) {
    grouped.set(
      row,
      [...lines].sort((a, b) => a.col - b.col)
    )
  }

  return grouped
}

function selectBestHeaderRow(grouped: Map<number, LineHeader[]>): [number, LineHeader[]] {
  const candidates = [...grouped.entries()].filter(([, lines]) => lines.length >= 1)
  if (candidates.length === 0) {
    throw new Error("Tidak menemukan header LINE yang valid di sheet.")
  }

  candidates.sort((a, b) => b[0] - a[0])
  return [candidates[0][0], [...candidates[0][1]].sort((a, b) => a.col - b.col)]
}

function collectTotalHeaderColumns(
  ws: XLSX.WorkSheet,
  headerRow: number,
  startCol: number,
  endCol: number,
  strictTotalExact = false
): Map<number, number> {
  const candidates = new Map<number, number>()
  const { maxRow, maxCol } = decodeSheetRange(ws)
  const rowStop = Math.min(maxRow, headerRow + 3)
  const colStart = Math.max(1, startCol)
  const colStop = Math.min(maxCol, endCol)

  for (let row = headerRow + 1; row <= rowStop; row += 1) {
    for (let col = colStart; col <= colStop; col += 1) {
      const value = getCellValue(ws, row, col)
      if (typeof value !== "string") {
        continue
      }
      const normalized = value.toUpperCase().trim().replace(/\s+/g, " ")
      if (!normalized.includes("TOTAL")) {
        continue
      }

      if (strictTotalExact && normalized !== "TOTAL") {
        continue
      }

      let priority = 1
      if (normalized === "TOTAL") {
        priority = 3
      } else if (normalized.startsWith("TOTAL ")) {
        priority = 2
      }

      const previous = candidates.get(col) ?? 0
      if (priority > previous) {
        candidates.set(col, priority)
      }
    }
  }

  return candidates
}

function findFirstDataRow(ws: XLSX.WorkSheet, totalCol: number, headerRow: number): number | null {
  const { maxRow } = decodeSheetRange(ws)
  const start = headerRow + 2
  const stop = Math.min(maxRow, headerRow + 40)
  for (let row = start; row <= stop; row += 1) {
    if (parsePercentage(getCellValue(ws, row, totalCol)) !== null) {
      return row
    }
  }
  return null
}

function countPercentageHits(ws: XLSX.WorkSheet, totalCol: number, headerRow: number): number {
  const { maxRow } = decodeSheetRange(ws)
  const start = headerRow + 2
  const stop = Math.min(maxRow, headerRow + 40)
  let hits = 0
  for (let row = start; row <= stop; row += 1) {
    if (parsePercentage(getCellValue(ws, row, totalCol)) !== null) {
      hits += 1
    }
  }
  return hits
}

function countErrorMarkers(ws: XLSX.WorkSheet, col: number, startRow: number): number {
  const { maxRow } = decodeSheetRange(ws)
  const stop = Math.min(maxRow, startRow + DATA_LABELS.length - 1)
  let count = 0
  for (let row = startRow; row <= stop; row += 1) {
    if (isErrorMarker(getCellValue(ws, row, col))) {
      count += 1
    }
  }
  return count
}

function findBestTotalColumn(
  ws: XLSX.WorkSheet,
  line: LineHeader,
  segmentEndCol: number,
  strictTotalExact = false
): { totalCol: number | null; firstRow: number | null; hits: number } {
  const candidateMap = collectTotalHeaderColumns(
    ws,
    line.row,
    line.col,
    segmentEndCol,
    strictTotalExact
  )
  const ranked: Array<{ hits: number; priority: number; col: number; firstRowSort: number }> = []

  for (const [col, priority] of candidateMap.entries()) {
    const firstRow = findFirstDataRow(ws, col, line.row)
    const probeStart = firstRow ?? line.row + 2
    if (countErrorMarkers(ws, col, probeStart) > 0) {
      continue
    }
    ranked.push({
      hits: countPercentageHits(ws, col, line.row),
      priority,
      col,
      firstRowSort: firstRow ?? 10 ** 9,
    })
  }

  if (ranked.length > 0) {
    ranked.sort((a, b) => {
      if (a.hits !== b.hits) {
        return b.hits - a.hits
      }
      if (a.priority !== b.priority) {
        return b.priority - a.priority
      }
      if (a.col !== b.col) {
        return b.col - a.col
      }
      return a.firstRowSort - b.firstRowSort
    })

    const picked = ranked[0]
    return {
      totalCol: picked.col,
      firstRow: picked.firstRowSort === 10 ** 9 ? null : picked.firstRowSort,
      hits: picked.hits,
    }
  }

  // If TOTAL-like headers exist but all are invalid (e.g. #REF! in metric window),
  // do not fallback to unrelated aggregate columns.
  if (candidateMap.size > 0) {
    return { totalCol: null, firstRow: null, hits: 0 }
  }

  if (strictTotalExact) {
    return { totalCol: null, firstRow: null, hits: 0 }
  }

  const { maxCol } = decodeSheetRange(ws)
  const colStop = Math.min(segmentEndCol, maxCol)
  let bestCol: number | null = null
  let bestFirst: number | null = null
  let bestHits = 0

  for (let col = line.col; col <= colStop; col += 1) {
    const firstRow = findFirstDataRow(ws, col, line.row)
    if (firstRow === null) {
      continue
    }
    if (countErrorMarkers(ws, col, firstRow) > 0) {
      continue
    }
    const hits = countPercentageHits(ws, col, line.row)
    if (hits > bestHits || (hits === bestHits && (bestCol === null || col > bestCol))) {
      bestCol = col
      bestFirst = firstRow
      bestHits = hits
    }
  }

  return {
    totalCol: bestCol,
    firstRow: bestFirst,
    hits: bestHits,
  }
}

function extractValues(
  ws: XLSX.WorkSheet,
  totalCol: number | null,
  firstRow: number | null,
  activeMetrics?: string[]
): string[] {
  if (totalCol === null || firstRow === null) {
    return Array.from({ length: (activeMetrics ?? DATA_LABELS).length }, () => "-")
  }

  const { maxRow } = decodeSheetRange(ws)
  const values: string[] = []
  
  // Create mapping of label -> value
  const metricMap = new Map<string, string>()
  for (let idx = 0; idx < DATA_LABELS.length; idx += 1) {
    const label = DATA_LABELS[idx]
    const row = firstRow + idx
    if (row > maxRow) {
      metricMap.set(label, "-")
      continue
    }
    const val = formatPercentage(parsePercentage(getCellValue(ws, row, totalCol)))
    metricMap.set(label, val)
  }

  // Return values only for active metrics
  const targetMetrics = activeMetrics ?? DATA_LABELS
  for (const metric of targetMetrics) {
    values.push(metricMap.get(metric) ?? "-")
  }

  const nonMissing = values.filter((value) => value !== "-").length
  if (nonMissing <= 1 && values.every((value) => value === "-" || value === "0.00%")) {
    return Array.from({ length: targetMetrics.length }, () => "-")
  }

  return values
}

function qualityMetrics(values: string[]): { nonMissing: number; eff: number; totalBs: number } {
  const nonMissing = values.filter((value) => value !== "-").length
  const eff = values.length > 0 && values[0] !== "-" ? Number(values[0].replace("%", "")) : 0
  const totalBs = values.length > 0 && values[values.length - 1] !== "-"
    ? Number(values[values.length - 1].replace("%", ""))
    : 0

  return {
    nonMissing,
    eff: Number.isFinite(eff) ? eff : 0,
    totalBs: Number.isFinite(totalBs) ? totalBs : 0,
  }
}

function extractFromWorksheet(
  ws: XLSX.WorkSheet,
  includeEmptyLines = false,
  strictTotalExact = false
): { extracted: ExtractedRows; warnings: string[] } {
  const warnings: string[] = []
  const grouped = findLineHeaders(ws)
  const [headerRow, lines] = selectBestHeaderRow(grouped)
  const { maxCol } = decodeSheetRange(ws)

  const extractedCandidates: ExtractedLineCandidate[] = []

  lines.forEach((line, index) => {
    const segmentEndCol = index + 1 < lines.length ? lines[index + 1].col - 1 : maxCol
    const best = findBestTotalColumn(ws, line, segmentEndCol, strictTotalExact)

    if (best.totalCol === null) {
      warnings.push(
        `WARNING: ${line.name} (row ${line.row}, col ${line.col}) tidak punya kolom TOTAL.`
      )
    } else if (best.hits === 0) {
      warnings.push(
        `WARNING: ${line.name} (TOTAL col ${best.totalCol}) tidak punya data persen.`
      )
    }

    const values = extractValues(ws, best.totalCol, best.firstRow)
    const metrics = qualityMetrics(values)
    extractedCandidates.push({
      name: line.name,
      col: line.col,
      values,
      nonMissing: metrics.nonMissing,
      efficiency: metrics.eff,
      totalBs: metrics.totalBs,
    })
  })

  const bestPerLine = new Map<string, ExtractedLineCandidate>()
  for (const item of extractedCandidates) {
    const existing = bestPerLine.get(item.name)
    if (!existing) {
      bestPerLine.set(item.name, item)
      continue
    }

    const existingRank: [number, number, number, number] = [
      existing.nonMissing,
      existing.efficiency,
      existing.totalBs,
      -existing.col,
    ]
    const itemRank: [number, number, number, number] = [
      item.nonMissing,
      item.efficiency,
      item.totalBs,
      -item.col,
    ]

    let replace = false
    for (let index = 0; index < itemRank.length; index += 1) {
      if (itemRank[index] > existingRank[index]) {
        replace = true
        break
      }
      if (itemRank[index] < existingRank[index]) {
        break
      }
    }
    if (replace) {
      bestPerLine.set(item.name, item)
    }
  }

  let finalLines = [...bestPerLine.values()].sort((a, b) => a.col - b.col)

  if (!includeEmptyLines) {
    finalLines = finalLines.filter((item) => {
      if (item.nonMissing === 0) {
        warnings.push(`WARNING: ${item.name} dilewati karena tidak ada data persen (kosong).`)
        return false
      }
      return true
    })
  }

  const duplicateCounter = new Map<string, number>()
  extractedCandidates.forEach((item) => {
    duplicateCounter.set(item.name, (duplicateCounter.get(item.name) ?? 0) + 1)
  })
  for (const [lineName, count] of duplicateCounter.entries()) {
    if (count > 1) {
      warnings.push(
        `WARNING: ${lineName} muncul ${count} kali di row header ${headerRow}; dipakai kandidat terbaik.`
      )
    }
  }

  const extracted: ExtractedRows = finalLines.map((line) => [
    line.name,
    DATA_LABELS.map((label, index) => [label, line.values[index]]),
  ])

  return { extracted, warnings }
}

function findStrictTotalColumn(
  ws: XLSX.WorkSheet,
  line: LineHeader,
  segmentEndCol: number
): { totalCol: number | null; firstRow: number | null; hits: number } {
  const candidates: Array<{ hits: number; col: number; firstRow: number }> = []
  const { maxRow, maxCol } = decodeSheetRange(ws)
  const rowStop = Math.min(maxRow, line.row + 3)

  for (let row = line.row + 1; row <= rowStop; row += 1) {
    for (let col = line.col; col <= Math.min(segmentEndCol, maxCol); col += 1) {
      const value = getCellValue(ws, row, col)
      if (typeof value !== "string") {
        continue
      }
      const normalized = value.toUpperCase().trim().replace(/\s+/g, " ")
      if (normalized !== "TOTAL") {
        continue
      }

      const firstRow = findFirstDataRow(ws, col, line.row)
      if (firstRow === null) {
        continue
      }
      if (countErrorMarkers(ws, col, firstRow) > 0) {
        continue
      }

      const hits = countPercentageHits(ws, col, line.row)
      if (hits > 0) {
        candidates.push({ hits, col, firstRow })
      }
    }
  }

  if (candidates.length === 0) {
    return { totalCol: null, firstRow: null, hits: 0 }
  }

  candidates.sort((a, b) => {
    if (a.hits !== b.hits) {
      return b.hits - a.hits
    }
    return b.col - a.col
  })

  return {
    totalCol: candidates[0].col,
    firstRow: candidates[0].firstRow,
    hits: candidates[0].hits,
  }
}

function extractValuesFromColumn(ws: XLSX.WorkSheet, col: number, firstRow: number): string[] {
  const { maxRow } = decodeSheetRange(ws)
  const values: string[] = []

  for (let index = 0; index < DATA_LABELS.length; index += 1) {
    const row = firstRow + index
    if (row > maxRow) {
      values.push("-")
      continue
    }
    values.push(formatPercentage(parsePercentage(getCellValue(ws, row, col))))
  }

  const nonMissing = values.filter((value) => value !== "-").length
  if (nonMissing <= 1 && values.every((value) => value === "-" || value === "0.00%")) {
    return Array.from({ length: DATA_LABELS.length }, () => "-")
  }

  return values
}

function extractWeeklyStrictTotal(
  ws: XLSX.WorkSheet
): { normalized: Record<string, Record<string, string>>; warnings: string[] } {
  const warnings: string[] = []
  const grouped = findLineHeaders(ws)
  const [headerRow, lines] = selectBestHeaderRow(grouped)
  const { maxCol } = decodeSheetRange(ws)

  const candidatesByLine = new Map<
    string,
    { nonMissing: number; eff: number; totalBs: number; col: number; values: string[] }
  >()
  const lineCount = new Map<string, number>()

  lines.forEach((line, index) => {
    lineCount.set(line.name, (lineCount.get(line.name) ?? 0) + 1)
    const segmentEndCol = index + 1 < lines.length ? lines[index + 1].col - 1 : maxCol
    const strict = findStrictTotalColumn(ws, line, segmentEndCol)

    let values = Array.from({ length: DATA_LABELS.length }, () => "-")
    if (strict.totalCol === null || strict.firstRow === null) {
      warnings.push(
        `WARNING: ${line.name} (row ${line.row}, col ${line.col}) tidak punya kolom TOTAL valid.`
      )
    } else {
      values = extractValuesFromColumn(ws, strict.totalCol, strict.firstRow)
      if (strict.hits === 0) {
        warnings.push(
          `WARNING: ${line.name} (TOTAL col ${strict.totalCol}) tidak punya data persen.`
        )
      }
    }

    const nonMissing = values.filter((value) => value !== "-").length
    const eff = values[0] && values[0] !== "-" ? Number(values[0].replace("%", "")) : 0
    const totalBs = values[values.length - 1] && values[values.length - 1] !== "-"
      ? Number(values[values.length - 1].replace("%", ""))
      : 0

    const previous = candidatesByLine.get(line.name)
    const currentRank: [number, number, number, number] = [nonMissing, eff, totalBs, -line.col]

    if (!previous) {
      candidatesByLine.set(line.name, {
        nonMissing,
        eff,
        totalBs,
        col: line.col,
        values,
      })
      return
    }

    const prevRank: [number, number, number, number] = [
      previous.nonMissing,
      previous.eff,
      previous.totalBs,
      -previous.col,
    ]
    let replace = false
    for (let indexRank = 0; indexRank < currentRank.length; indexRank += 1) {
      if (currentRank[indexRank] > prevRank[indexRank]) {
        replace = true
        break
      }
      if (currentRank[indexRank] < prevRank[indexRank]) {
        break
      }
    }

    if (replace) {
      candidatesByLine.set(line.name, {
        nonMissing,
        eff,
        totalBs,
        col: line.col,
        values,
      })
    }
  })

  for (const [lineName, count] of lineCount.entries()) {
    if (count > 1) {
      warnings.push(
        `WARNING: ${lineName} muncul ${count} kali di row header ${headerRow}; dipakai kandidat terbaik.`
      )
    }
  }

  const normalized: Record<string, Record<string, string>> = {}
  for (const [lineName, data] of candidatesByLine.entries()) {
    if (data.nonMissing === 0) {
      warnings.push(`WARNING: ${lineName} dilewati karena tidak ada data persen (kosong).`)
      continue
    }
    normalized[lineName] = Object.fromEntries(
      DATA_LABELS.map((label, index) => {
        const value = data.values[index]
        return [label, value === "-" || value === "KOSONG" ? "" : value]
      })
    )
  }

  return { normalized, warnings }
}

function normalizeMetricRows(extracted: ExtractedRows): Record<string, Record<string, string>> {
  const normalized: Record<string, Record<string, string>> = {}
  extracted.forEach(([lineName, rows]) => {
    const metricMap: Record<string, string> = {}
    rows.forEach(([label, value]) => {
      metricMap[label] = value === "-" || value === "KOSONG" ? "" : value
    })
    normalized[lineName] = metricMap
  })
  return normalized
}

function extractDateFromDailyFilename(filename: string): DateParts | null {
  const stem = stripExtension(filename)
  const match = DAILY_DATE_PATTERN.exec(stem)
  if (!match) {
    return null
  }

  const day = Number(match[1])
  const month = MONTH_MAP[match[2].toUpperCase()]
  const year = Number(match[3])
  if (!month || Number.isNaN(day) || Number.isNaN(year)) {
    return null
  }

  return { year, month, day }
}

function extractDateAndVersionFromDailyFilename(filename: string): DateVersionParts | null {
  const stem = stripExtension(filename)
  const match = DAILY_DATE_VERSION_PATTERN.exec(stem)
  if (!match) {
    return null
  }

  const day = Number(match[1])
  const month = MONTH_MAP[match[2].toUpperCase()]
  const year = Number(match[3])
  const version = match[4] ? Number(match[4]) : 0

  if (!month || Number.isNaN(day) || Number.isNaN(year) || Number.isNaN(version)) {
    return null
  }

  return { year, month, day, version }
}

function extractWeekInfoFromWeeklyFilename(filename: string): WeekInfo | null {
  const stem = stripExtension(filename)
  const match = WEEKLY_PATTERN.exec(stem)
  if (!match) {
    return null
  }

  const weekNo = Number(match[1])
  const month = MONTH_MAP[match[4].toUpperCase()]
  const year = Number(match[5])

  if (!month || Number.isNaN(weekNo) || Number.isNaN(year)) {
    return null
  }

  return { year, month, weekNo }
}

function readWorkbook(file: File): Promise<WorkbookInput> {
  return file.arrayBuffer().then((buffer) => ({
    file,
    workbook: XLSX.read(buffer, { type: "array", cellDates: false }),
  }))
}

function extractFromWorkbook(
  workbook: XLSX.WorkBook,
  sheetName: string,
  includeEmptyLines = false,
  strictTotalExact = false
): { extracted: ExtractedRows; warnings: string[] } {
  const resolved = resolveSheetName(workbook, sheetName)
  if (!resolved) {
    throw new Error(
      `Sheet '${sheetName}' tidak ditemukan. Sheet tersedia: ${workbook.SheetNames.join(", ")}`
    )
  }

  const ws = workbook.Sheets[resolved]
  if (!ws) {
    throw new Error(`Sheet '${resolved}' tidak dapat dibaca.`)
  }

  return extractFromWorksheet(ws, includeEmptyLines, strictTotalExact)
}

function extractWeeklyStrictFromWorkbook(
  workbook: XLSX.WorkBook,
  sheetName: string
): { normalized: Record<string, Record<string, string>>; warnings: string[] } {
  const resolved = resolveSheetName(workbook, sheetName)
  if (!resolved) {
    throw new Error(
      `Sheet '${sheetName}' tidak ditemukan. Sheet tersedia: ${workbook.SheetNames.join(", ")}`
    )
  }

  const ws = workbook.Sheets[resolved]
  if (!ws) {
    throw new Error(`Sheet '${resolved}' tidak dapat dibaca.`)
  }

  return extractWeeklyStrictTotal(ws)
}

function buildDailyFileIndex(files: WorkbookInput[]): Map<string, WorkbookInput> {
  const chosen = new Map<string, { version: number; file: WorkbookInput }>()

  for (const item of files) {
    const parsed = extractDateAndVersionFromDailyFilename(item.file.name)
    if (!parsed) {
      continue
    }

    const key = toDateKey(parsed)
    const previous = chosen.get(key)
    if (!previous) {
      chosen.set(key, { version: parsed.version, file: item })
      continue
    }

    if (parsed.version > previous.version) {
      chosen.set(key, { version: parsed.version, file: item })
      continue
    }

    if (parsed.version === previous.version && item.file.name > previous.file.file.name) {
      chosen.set(key, { version: parsed.version, file: item })
    }
  }

  const out = new Map<string, WorkbookInput>()
  for (const [key, value] of chosen.entries()) {
    out.set(key, value.file)
  }
  return out
}

function romanToInt(roman: string): number {
  const values: Record<string, number> = {
    I: 1,
    V: 5,
    X: 10,
    L: 50,
    C: 100,
    D: 500,
    M: 1000,
  }

  let total = 0
  let previous = 0
  for (let index = roman.length - 1; index >= 0; index -= 1) {
    const value = values[roman[index]] ?? 0
    if (value < previous) {
      total -= value
    } else {
      total += value
      previous = value
    }
  }
  return total
}

function lineSortCompare(a: string, b: string): number {
  const matchA = LINE_PATTERN.exec(a)
  const matchB = LINE_PATTERN.exec(b)
  const keyA = matchA ? romanToInt(matchA[1].toUpperCase()) : 10 ** 9
  const keyB = matchB ? romanToInt(matchB[1].toUpperCase()) : 10 ** 9
  if (keyA !== keyB) {
    return keyA - keyB
  }
  return a.localeCompare(b)
}

function displayLineName(lineName: string, lineFormat: LineFormat): string {
  if (lineFormat === "roman") {
    return lineName
  }
  const match = LINE_PATTERN.exec(lineName)
  if (!match) {
    return lineName
  }
  return `LINE ${romanToInt(match[1].toUpperCase())}`
}

function buildMonthCalendar(year: number, month: number): number[][] {
  const daysInMonth = new Date(year, month, 0).getDate()
  const firstDay = new Date(year, month - 1, 1).getDay()
  const firstMondayIndex = (firstDay + 6) % 7

  const weeks: number[][] = []
  let currentWeek = Array.from({ length: 7 }, () => 0)

  for (let day = 1; day <= daysInMonth; day += 1) {
    const dayIndex = (firstMondayIndex + day - 1) % 7
    if (day > 1 && dayIndex === 0) {
      weeks.push(currentWeek)
      currentWeek = Array.from({ length: 7 }, () => 0)
    }
    currentWeek[dayIndex] = day
  }

  weeks.push(currentWeek)
  return weeks
}

function dayLabel(year: number, month: number, day: number): string {
  const dt = new Date(year, month - 1, day)
  const mondayFirstWeekday = (dt.getDay() + 6) % 7
  return `${DAY_ABBR[mondayFirstWeekday]} ${pad2(day)} ${MONTH_ABBR[month]}`
}

function buildMonthColumns(year: number, month: number): ColumnSpec[] {
  const columns: ColumnSpec[] = []
  const calendar = buildMonthCalendar(year, month)

  calendar.forEach((week, index) => {
    const weekNo = index + 1
    const days = week.filter((day) => day !== 0)
    if (days.length === 0) {
      return
    }

    days.forEach((day) => {
      columns.push({
        kind: "day",
        label: dayLabel(year, month, day),
        year,
        month,
        weekNo,
        day,
      })
    })

    columns.push({
      kind: "p",
      label: `P${weekNo}`,
      year,
      month,
      weekNo,
    })
    columns.push({
      kind: "ytd",
      label: `YTD P${weekNo}`,
      year,
      month,
      weekNo,
    })
  })

  return columns
}

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

function toMonthKey(year: number, month: number): string {
  return `${year}-${pad2(month)}`
}

function getCustomPeriodsForMonth(
  periodConfig: PeriodConfig | undefined,
  year: number,
  month: number,
  warnings: string[]
): PeriodRange[] {
  const monthConfig = periodConfig?.months?.[toMonthKey(year, month)]
  if (!monthConfig?.periods?.length) {
    return []
  }

  const daysInMonth = getDaysInMonth(year, month)
  const sanitized = monthConfig.periods
    .map((period) => ({
      p: Math.trunc(period.p),
      startDay: Math.trunc(period.startDay),
      endDay: Math.trunc(period.endDay),
    }))
    .filter((period) => {
      if (
        period.p < 1 ||
        period.startDay < 1 ||
        period.endDay < 1 ||
        period.startDay > daysInMonth ||
        period.endDay > daysInMonth ||
        period.startDay > period.endDay
      ) {
        warnings.push(
          `WARNING: Period mapping invalid untuk ${toMonthKey(year, month)} (P${period.p}: ${period.startDay}-${period.endDay}) diabaikan.`
        )
        return false
      }
      return true
    })
    .sort((a, b) => {
      if (a.p !== b.p) {
        return a.p - b.p
      }
      if (a.startDay !== b.startDay) {
        return a.startDay - b.startDay
      }
      return a.endDay - b.endDay
    })

  const seenPeriod = new Set<number>()
  const valid: PeriodRange[] = []
  for (const period of sanitized) {
    if (seenPeriod.has(period.p)) {
      warnings.push(
        `WARNING: Period mapping duplikat P${period.p} untuk ${toMonthKey(year, month)} diabaikan.`
      )
      continue
    }
    seenPeriod.add(period.p)
    valid.push(period)
  }

  const dayUsage = new Map<number, number>()
  let hasOverlap = false
  for (const period of valid) {
    for (let day = period.startDay; day <= period.endDay; day += 1) {
      if (dayUsage.has(day)) {
        hasOverlap = true
        break
      }
      dayUsage.set(day, period.p)
    }
    if (hasOverlap) {
      break
    }
  }

  if (hasOverlap) {
    warnings.push(
      `WARNING: Period mapping overlap untuk ${toMonthKey(year, month)}. Fallback ke calendar mode untuk bulan ini.`
    )
    return []
  }

  return valid
}

function buildCustomPeriodColumns(
  year: number,
  month: number,
  periods: PeriodRange[]
): { columns: ColumnSpec[]; weekKeys: string[]; candidateDates: Record<string, string[]> } {
  const columns: ColumnSpec[] = []
  const periodEndMap = new Map<number, PeriodRange[]>()
  const weekKeys: string[] = []
  const candidateDates: Record<string, string[]> = {}

  periods.forEach((period) => {
    const endBucket = periodEndMap.get(period.endDay) ?? []
    endBucket.push(period)
    periodEndMap.set(period.endDay, endBucket)

    const weekKey = toWeekKey(year, month, period.p)
    weekKeys.push(weekKey)
    const candidates: string[] = []
    for (let day = period.endDay; day >= period.startDay; day -= 1) {
      candidates.push(toDateKey({ year, month, day }))
    }
    candidateDates[weekKey] = candidates
  })

  const daysInMonth = getDaysInMonth(year, month)
  for (let day = 1; day <= daysInMonth; day += 1) {
    columns.push({
      kind: "day",
      label: dayLabel(year, month, day),
      year,
      month,
      weekNo: 0,
      day,
    })

    const endedPeriods = (periodEndMap.get(day) ?? []).sort((a, b) => a.p - b.p)
    endedPeriods.forEach((period) => {
      columns.push({
        kind: "p",
        label: `P${period.p}`,
        year,
        month,
        weekNo: period.p,
      })
      columns.push({
        kind: "ytd",
        label: `YTD P${period.p}`,
        year,
        month,
        weekNo: period.p,
      })
    })
  }

  return { columns, weekKeys, candidateDates }
}

function buildColumnsAndCandidates(
  monthKeys: Array<[number, number]>,
  periodMode: PeriodMode,
  periodConfig: PeriodConfig | undefined,
  warnings: string[]
): { columns: ColumnSpec[]; weekCandidateDates: Record<string, string[]>; allowedWeekKeys: Set<string> } {
  const uniqueMonths = [...new Set(monthKeys.map(([year, month]) => `${year}-${pad2(month)}`))]
    .map((key): [number, number] => {
      const [year, month] = key.split("-")
      return [Number(year), Number(month)]
    })
    .sort(compareMonthKey)

  const columns: ColumnSpec[] = []
  const weekCandidateDates: Record<string, string[]> = {}
  const allowedWeekKeys = new Set<string>()

  uniqueMonths.forEach(([year, month]) => {
    if (periodMode !== "custom") {
      const monthColumns = buildMonthColumns(year, month)
      columns.push(...monthColumns)
      const monthCandidates = buildWeekCandidateDates([[year, month]])
      Object.entries(monthCandidates).forEach(([key, dates]) => {
        weekCandidateDates[key] = dates
        allowedWeekKeys.add(key)
      })
      return
    }

    const customPeriods = getCustomPeriodsForMonth(periodConfig, year, month, warnings)
    if (customPeriods.length === 0) {
      warnings.push(
        `WARNING: Period mapping tidak ditemukan untuk ${toMonthKey(year, month)}. Fallback ke calendar mode untuk bulan ini.`
      )
      const monthColumns = buildMonthColumns(year, month)
      columns.push(...monthColumns)
      const monthCandidates = buildWeekCandidateDates([[year, month]])
      Object.entries(monthCandidates).forEach(([key, dates]) => {
        weekCandidateDates[key] = dates
        allowedWeekKeys.add(key)
      })
      return
    }

    const custom = buildCustomPeriodColumns(year, month, customPeriods)
    columns.push(...custom.columns)
    Object.entries(custom.candidateDates).forEach(([key, dates]) => {
      weekCandidateDates[key] = dates
      allowedWeekKeys.add(key)
    })
  })

  return { columns, weekCandidateDates, allowedWeekKeys }
}

function buildWeekDayRanges(year: number, month: number): Record<number, [number, number]> {
  const ranges: Record<number, [number, number]> = {}
  const calendar = buildMonthCalendar(year, month)
  calendar.forEach((week, index) => {
    const days = week.filter((day) => day !== 0)
    if (days.length === 0) {
      return
    }
    ranges[index + 1] = [days[0], days[days.length - 1]]
  })
  return ranges
}

function buildWeekCandidateDates(monthKeys: Array<[number, number]>): Record<string, string[]> {
  const uniqueMonths = [...new Set(monthKeys.map(([year, month]) => `${year}-${pad2(month)}`))]
    .map((key): [number, number] => {
      const [year, month] = key.split("-")
      return [Number(year), Number(month)]
    })
    .sort(compareMonthKey)

  const out: Record<string, string[]> = {}
  uniqueMonths.forEach(([year, month]) => {
    const weekRanges = buildWeekDayRanges(year, month)
    Object.entries(weekRanges).forEach(([weekNo, [startDay, endDay]]) => {
      const key = toWeekKey(year, month, Number(weekNo))
      const dates: string[] = []
      for (let day = endDay; day >= startDay; day -= 1) {
        dates.push(toDateKey({ year, month, day }))
      }
      out[key] = dates
    })
  })
  return out
}

function collectDailyData(
  files: WorkbookInput[],
  sheetName: string
): { dailyData: DailyData; monthKeys: Array<[number, number]>; warnings: string[] } {
  const dailyData: DailyData = {}
  const monthKeys: Array<[number, number]> = []
  const warnings: string[] = []

  for (const item of files) {
    const dateParts = extractDateFromDailyFilename(item.file.name)
    if (!dateParts) {
      warnings.push(`WARNING: tanggal tidak terbaca dari file harian: ${item.file.name}`)
      continue
    }

    const extracted = extractFromWorkbook(item.workbook, sheetName, false)
    warnings.push(...extracted.warnings.map((warn) => `${item.file.name}: ${warn}`))
    const normalized = normalizeMetricRows(extracted.extracted)

    const dateKey = toDateKey(dateParts)
    monthKeys.push([dateParts.year, dateParts.month])
    Object.entries(normalized).forEach(([lineName, metricMap]) => {
      if (!dailyData[lineName]) {
        dailyData[lineName] = {}
      }
      dailyData[lineName][dateKey] = metricMap
    })
  }

  return { dailyData, monthKeys, warnings }
}

function collectWeeklyData(
  files: WorkbookInput[],
  sheetName: string
): { weeklyData: WeeklyData; monthKeys: Array<[number, number]>; warnings: string[] } {
  const weeklyData: WeeklyData = {}
  const monthKeys: Array<[number, number]> = []
  const warnings: string[] = []

  for (const item of files) {
    const info = extractWeekInfoFromWeeklyFilename(item.file.name)
    if (!info) {
      warnings.push(`WARNING: info P tidak terbaca dari file weekly: ${item.file.name}`)
      continue
    }

    const extracted = extractWeeklyStrictFromWorkbook(item.workbook, sheetName)
    warnings.push(...extracted.warnings.map((warn) => `${item.file.name}: ${warn}`))

    const key = toWeekKey(info.year, info.month, info.weekNo)
    monthKeys.push([info.year, info.month])

    Object.entries(extracted.normalized).forEach(([lineName, metricMap]) => {
      if (!weeklyData[lineName]) {
        weeklyData[lineName] = {}
      }
      weeklyData[lineName][key] = metricMap
    })
  }

  return { weeklyData, monthKeys, warnings }
}

function collectPeriodicallyByDate(
  dailyFileIndex: Map<string, WorkbookInput>,
  sheetName: string
): { periodicByDate: PeriodicByDate; warnings: string[] } {
  const periodicByDate: PeriodicByDate = {}
  const warnings: string[] = []

  const sortedDateKeys = [...dailyFileIndex.keys()].sort((a, b) => a.localeCompare(b))
  for (const dateKey of sortedDateKeys) {
    const item = dailyFileIndex.get(dateKey)
    if (!item) {
      continue
    }
    const extracted = extractFromWorkbook(item.workbook, sheetName, false, true)
    warnings.push(...extracted.warnings.map((warn) => `${item.file.name}: ${warn}`))
    periodicByDate[dateKey] = normalizeMetricRows(extracted.extracted)
  }

  return { periodicByDate, warnings }
}

function getCellValueForOutput(
  lineName: string,
  metric: string,
  col: ColumnSpec,
  dailyData: DailyData,
  weeklyData: WeeklyData,
  periodicByDate: PeriodicByDate,
  weekCandidateDates: Record<string, string[]>
): string {
  if (col.kind === "day") {
    if (!col.day) {
      return ""
    }
    const key = toDateKey({ year: col.year, month: col.month, day: col.day })
    return dailyData[lineName]?.[key]?.[metric] ?? ""
  }

  const weekKey = toWeekKey(col.year, col.month, col.weekNo)
  if (col.kind === "p") {
    return weeklyData[lineName]?.[weekKey]?.[metric] ?? ""
  }

  // YTD: search backward within the same P range from periodic daily data.
  // We do this even if weekly data is missing for this week.
  for (const dateKey of weekCandidateDates[weekKey] ?? []) {
    const value = periodicByDate[dateKey]?.[lineName]?.[metric] ?? ""
    if (value) {
      return value
    }
  }

  return ""
}

function buildRows(
  lines: string[],
  columns: ColumnSpec[],
  dailyData: DailyData,
  weeklyData: WeeklyData,
  periodicByDate: PeriodicByDate,
  weekCandidateDates: Record<string, string[]>,
  lineFormat: LineFormat,
  activeMetrics?: string[]
): string[][] {
  const rows: string[][] = []
  const headerCols = columns.map((column) => column.label)
  const targetMetrics = activeMetrics ?? DATA_LABELS

  lines.forEach((lineName, lineIndex) => {
    rows.push([displayLineName(lineName, lineFormat), ...headerCols])
    targetMetrics.forEach((metric) => {
      const row = [`${metric}:`]
      columns.forEach((column) => {
        row.push(
          getCellValueForOutput(
            lineName,
            metric,
            column,
            dailyData,
            weeklyData,
            periodicByDate,
            weekCandidateDates
          )
        )
      })
      rows.push(row)
    })

    if (lineIndex < lines.length - 1) {
      rows.push([])
    }
  })

  return rows
}

function escapeCsvCell(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

function rowsToCsv(rows: string[][]): string {
  return rows
    .map((row) => row.map((cell) => escapeCsvCell(cell ?? "")).join(","))
    .join("\n")
}

const FIXED_LINES = [
  "LINE IX",
  "LINE XVIII",
  "LINE XIX",
  "LINE XX",
  "LINE XXI",
  "LINE XXII",
  "LINE XXIII",
  "LINE XXIV",
]

export async function consolidateDailyWeeklyFiles(
  dailyFiles: File[],
  weeklyFiles: File[],
  options: ConsolidateOptions = {}
): Promise<ConsolidationResult> {
  const sheetDaily = options.sheetDaily ?? "PERSHIFT"
  const sheetWeekly = options.sheetWeekly ?? "PERIODICALLY"
  const sheetYtd = options.sheetYtd ?? sheetWeekly
  const lineFormat = options.lineFormat ?? "number"
  const periodMode = options.periodMode ?? options.periodConfig?.mode ?? "calendar"

  if (dailyFiles.length === 0 && weeklyFiles.length === 0) {
    throw new Error("Pilih setidaknya satu file harian atau mingguan (.xlsx).")
  }

  const [dailyBooks, weeklyBooks] = await Promise.all([
    Promise.all(dailyFiles.map((file) => readWorkbook(file))),
    Promise.all(weeklyFiles.map((file) => readWorkbook(file))),
  ])

  const dailyCollected = collectDailyData(dailyBooks, sheetDaily)
  const weeklyCollected = collectWeeklyData(weeklyBooks, sheetWeekly)
  const dailyFileIndex = buildDailyFileIndex(dailyBooks)
  const periodicCollected = collectPeriodicallyByDate(dailyFileIndex, sheetYtd)

  const monthKeys = [...dailyCollected.monthKeys, ...weeklyCollected.monthKeys].sort(compareMonthKey)
  const periodWarnings: string[] = []
  const structures = buildColumnsAndCandidates(
    monthKeys,
    periodMode,
    options.periodConfig,
    periodWarnings
  )
  const columns = structures.columns
  const weekCandidateDates = structures.weekCandidateDates

  const unknownWeeklyWarnings: string[] = []
  if (periodMode === "custom") {
    const seen = new Set<string>()
    Object.entries(weeklyCollected.weeklyData).forEach(([lineName, weekMap]) => {
      Object.keys(weekMap).forEach((weekKey) => {
        if (structures.allowedWeekKeys.has(weekKey)) {
          return
        }
        const marker = `${lineName}::${weekKey}`
        if (seen.has(marker)) {
          return
        }
        seen.add(marker)
        unknownWeeklyWarnings.push(
          `WARNING: Weekly data ${lineName} pada ${weekKey} diabaikan karena tidak ada di period mapping custom.`
        )
      })
    })
  }

  const foundLines = [
    ...Object.keys(dailyCollected.dailyData),
    ...Object.keys(weeklyCollected.weeklyData),
  ]
  const allLines = [...new Set([...FIXED_LINES, ...foundLines])].sort(lineSortCompare)

  const rows = buildRows(
    allLines,
    columns,
    dailyCollected.dailyData,
    weeklyCollected.weeklyData,
    periodicCollected.periodicByDate,
    weekCandidateDates,
    lineFormat,
    options.activeMetrics
  )

  const csv = rowsToCsv(rows)

  return {
    rows,
    csv,
    warnings: [
      ...dailyCollected.warnings,
      ...weeklyCollected.warnings,
      ...periodicCollected.warnings,
      ...periodWarnings,
      ...unknownWeeklyWarnings,
    ],
    columns,
    lines: allLines,
    stats: {
      dailyFiles: dailyFiles.length,
      weeklyFiles: weeklyFiles.length,
      totalLines: allLines.length,
      totalColumns: columns.length,
      lineFormat,
    },
  }
}

export function downloadConsolidatedCsv(csv: string, filename = "daily_weekly_consolidated.csv"): void {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export function downloadConsolidatedExcel(
  rows: string[][],
  filename = "daily_weekly_consolidated.xlsx"
): void {
  const worksheet = XLSX.utils.aoa_to_sheet(rows)

  // Apply column widths matching Python script logic:
  // Column A (Line Name): width 30
  // Other columns (Data): width 12
  if (rows.length > 0) {
    const colCount = rows[0].length
    const cols = []
    for (let i = 0; i < colCount; i++) {
      if (i === 0) {
        cols.push({ wch: 30 }) // Python: ws.column_dimensions["A"].width = 30
      } else {
        cols.push({ wch: 12 }) // Python: ws.column_dimensions[col_letter].width = 12
      }
    }
    worksheet["!cols"] = cols
  }

  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, "Consolidated")
  XLSX.writeFile(workbook, filename)
}
