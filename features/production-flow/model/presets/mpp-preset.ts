import * as XLSX from "xlsx-js-style"

import { findSheet } from "@/features/production-flow/model/xlsx-sheet-utils"

const HELPER_SHEET_NAMES = new Set(["MAPPING", "Fin Sum", "PYTD", "CODING", "Motion Outline"])
const MPP_STOP_SECTION_MARKERS = ["HARIAN", "BORONGAN"] as const
const MPP_SKIP_SECTION_MARKERS = ["SELISIH"] as const

const MONTH_NAME_PATTERN = /^(JANUARI|FEBRUARI|MARET|APRIL|MEI|JUNI|JULI|AGUSTUS|SEPTEMBER|OKTOBER|NOVEMBER|DESEMBER)\s+\d{4}$/i
const MONTH_YEAR_HEADER_PATTERN = /\b(JANUARI|FEBRUARI|MARET|APRIL|MEI|JUNI|JULI|AGUSTUS|SEPTEMBER|OKTOBER|NOVEMBER|DESEMBER)\b.*\b\d{4}\b/i

export interface MppMonthlySheetInfo {
  sheetName: string
  title: string
  dateHeaderRowIndex: number
  hasJenisLabel: boolean
  hasRencanaOrRealLabel: boolean
  dateHeaders: string[]
}

export interface MppWorkbookDebugInfo {
  matched: boolean
  sheetName: string | null
  reasons: string[]
  warnings: string[]
  monthlySheet: MppMonthlySheetInfo | null
}

export interface MppExtractRow {
  datasetName: "MPP Rencana" | "MPP Real"
  sheetName: string
  monthKey: string
  lineLabel: string
  itemLabel: string
  metricLabel: string
  dateKey: string
  value: number | null
}

export interface MppExtractResult {
  sheetName: string
  monthKey: string
  rows: MppExtractRow[]
  datasets: {
    "MPP Rencana": MppExtractRow[]
    "MPP Real": MppExtractRow[]
  }
}

export type MppDatasetName = MppExtractRow["datasetName"]
export type MppWeekMode = "auto" | "custom"
export type MppPivotCell = string | number | Date | null

export interface MppWeeklyOptions {
  mode: MppWeekMode
  customEndDays?: number[]
}

export interface MppPivotBuildOptions {
  monthKey: string
  datasetName: MppDatasetName
  weeklyOptions?: MppWeeklyOptions
}

export interface MppPivotBuildResult {
  datasetName: MppDatasetName
  monthKey: string
  aoa: MppPivotCell[][]
  worksheet: XLSX.WorkSheet
  rowCount: number
  colCount: number
  dateKeys: string[]
  periodCount: number
}

interface MppDateColumnInfo {
  colIndex: number
  dateKey: string
}

interface MppDateColumnExtractionResult {
  columns: MppDateColumnInfo[]
  invalidHeaders: string[]
  unusableFirstSpanContext: string | null
}

interface MppInvalidSourceMarkerRow {
  rowNumber: number
  marker: string
}

interface MppPivotEntry {
  lineLabel: string
  itemLabel: string
  perDate: Map<string, number>
}

interface MppDateGroup {
  periodIndex: number
  dateIndexes: number[]
}

type MppColumnDef =
  | { kind: "date"; outCol: number; date: Date; dateIndex: number; periodIndex: number }
  | { kind: "period"; outCol: number; periodIndex: number }
  | { kind: "ytd"; outCol: number; periodIndex: number }
  | { kind: "grand"; outCol: number }

export const DEFAULT_MPP_WEEKLY_OPTIONS: MppWeeklyOptions = {
  mode: "auto",
  customEndDays: [],
}

export function isMppWorkbook(workbook: XLSX.WorkBook): boolean {
  return inspectMppWorkbook(workbook).matched
}

export function extractMppMonthlyRows(workbook: XLSX.WorkBook, monthKey: string): MppExtractResult | null {
  const monthlySheet = findMonthlySheetForMonth(workbook, monthKey)
  if (!monthlySheet) {
    return null
  }

  const worksheet = findSheet(workbook, monthlySheet.sheetName)
  if (!worksheet || !worksheet["!ref"]) {
    return null
  }

  const range = XLSX.utils.decode_range(worksheet["!ref"])
  const { columns: dateColumns, invalidHeaders, unusableFirstSpanContext } = getDateColumns(
    worksheet,
    monthlySheet.dateHeaderRowIndex,
    range.e.c,
    monthKey,
  )
  if (invalidHeaders.length > 0) {
    throw new Error(`Header tanggal MPP tidak valid pada sheet "${monthlySheet.sheetName}": ${invalidHeaders.join(", ")}`)
  }

  if (dateColumns.length === 0) {
    if (unusableFirstSpanContext) {
      throw new Error(
        `Span tanggal pertama pada sheet "${monthlySheet.sheetName}" bulan ${monthKey} tidak bisa dipakai untuk ekstraksi (${unusableFirstSpanContext}). Pastikan header tanggal pertama berisi tanggal bulan ${monthKey} secara kontigu tanpa token lain di tengah span.`
      )
    }

    return null
  }

  const rows: MppExtractRow[] = []
  let skippedStructuralRows = 0
  let skippedOutOfScopeRows = 0
  const invalidSourceMarkerRows: MppInvalidSourceMarkerRow[] = []

  for (let rowIndex = monthlySheet.dateHeaderRowIndex + 1; rowIndex <= range.e.r; rowIndex += 1) {
    const sourceMarker = readCellText(worksheet, rowIndex, 1)
    const lineLabel = readCellText(worksheet, rowIndex, 2)
    const itemLabel = readCellText(worksheet, rowIndex, 3)
    const metricLabel = readCellText(worksheet, rowIndex, 6)
    const scopeLabels = [sourceMarker, lineLabel, itemLabel]

    if (isMppStopSectionRow(scopeLabels)) {
      break
    }

    if (isMppSkippedScopeRow(scopeLabels)) {
      skippedOutOfScopeRows += 1
      continue
    }

    if (!lineLabel || !lineLabel.startsWith("LINE ")) {
      skippedStructuralRows += 1
      continue
    }

    if (!itemLabel) {
      skippedStructuralRows += 1
      continue
    }

    if (normalizeText(metricLabel) !== "NJP (KARTON)") {
      continue
    }

    const valuesByDate: Array<{ dateKey: string; value: number }> = []
    for (const { colIndex, dateKey } of dateColumns) {
      const value = toNumericValue(worksheet[XLSX.utils.encode_cell({ r: rowIndex, c: colIndex })]?.v)
      if (value === null) {
        continue
      }

      valuesByDate.push({ dateKey, value })
    }

    if (valuesByDate.length === 0) {
      continue
    }

    const normalizedSourceMarker = normalizeMppSourceMarker(sourceMarker)
    if (!normalizedSourceMarker) {
      invalidSourceMarkerRows.push({
        rowNumber: rowIndex + 1,
        marker: sourceMarker,
      })
      continue
    }

    const rowDatasetName = normalizedSourceMarker === "REAL" ? "MPP Real" : "MPP Rencana"

    for (const { dateKey, value } of valuesByDate) {
      rows.push({
        datasetName: rowDatasetName,
        sheetName: monthlySheet.sheetName,
        monthKey,
        lineLabel,
        itemLabel,
        metricLabel,
        dateKey,
        value,
      })
    }
  }

  if (invalidSourceMarkerRows.length > 0) {
    const details = invalidSourceMarkerRows
      .map(({ rowNumber, marker }) => `baris ${rowNumber}="${marker || "<kosong>"}"`)
      .join(", ")
    throw new Error(
      `Marker sumber MPP tidak valid pada sheet "${monthlySheet.sheetName}" bulan ${monthKey}. Isi kolom B dengan "REAL" atau "RENCANA" (tanpa teks tambahan) untuk baris data kandidat berikut: ${details}`
    )
  }

  if (rows.length === 0) {
    const structureDetail = skippedStructuralRows > 0 ? `; ${skippedStructuralRows} baris MPP dilewati karena line/item kosong` : ""
    const scopeDetail = skippedOutOfScopeRows > 0 ? `; ${skippedOutOfScopeRows} baris scope MPP dilewati (mis. SELISIH)` : ""
    throw new Error(`Tidak ada data MPP NJP (karton) yang valid untuk bulan ${monthKey}${structureDetail}${scopeDetail}`)
  }

  return {
    sheetName: monthlySheet.sheetName,
    monthKey,
    rows,
    datasets: {
      "MPP Rencana": rows.filter((row) => row.datasetName === "MPP Rencana"),
      "MPP Real": rows.filter((row) => row.datasetName === "MPP Real"),
    },
  }
}

export function buildMppMonthlyPivot(
  rows: MppExtractRow[],
  options: MppPivotBuildOptions,
): MppPivotBuildResult {
  const weeklyOptions = normalizeMppWeeklyOptions(options.weeklyOptions ?? DEFAULT_MPP_WEEKLY_OPTIONS)
  const { year, monthOneBased } = parseMppMonthKey(options.monthKey)
  const monthIndex = monthOneBased - 1
  const dayCount = new Date(Date.UTC(year, monthOneBased, 0)).getUTCDate()

  const dateKeys: string[] = []
  const dateValues: Date[] = []
  for (let day = 1; day <= dayCount; day += 1) {
    const dateKey = `${options.monthKey}-${String(day).padStart(2, "0")}`
    dateKeys.push(dateKey)
    dateValues.push(new Date(Date.UTC(year, monthIndex, day)))
  }
  const dateKeySet = new Set(dateKeys)

  const grouped = new Map<string, MppPivotEntry>()
  for (const row of rows) {
    if (row.datasetName !== options.datasetName || row.monthKey !== options.monthKey || !dateKeySet.has(row.dateKey)) {
      continue
    }

    const key = `${row.datasetName}||${row.lineLabel}||${row.itemLabel}`
    const entry = grouped.get(key) ?? {
      lineLabel: row.lineLabel,
      itemLabel: row.itemLabel,
      perDate: new Map<string, number>(),
    }

    if (row.value !== null) {
      entry.perDate.set(row.dateKey, (entry.perDate.get(row.dateKey) ?? 0) + row.value)
    }

    grouped.set(key, entry)
  }

  const sortedRows = Array.from(grouped.values()).sort((left, right) => {
    const lineDiff = compareMppLineLabels(left.lineLabel, right.lineLabel)
    if (lineDiff !== 0) {
      return lineDiff
    }

    return left.itemLabel.localeCompare(right.itemLabel)
  })

  const dateGroups = buildMppDateGroups(dateValues, weeklyOptions)
  const columnDefs = buildMppColumnDefs(dateValues, dateGroups)

  const headerRow: MppPivotCell[] = ["TGL", ""]
  const dayRow: MppPivotCell[] = ["HARI", ""]
  const labelRow: MppPivotCell[] = ["LINE", "ITEM"]

  for (const colDef of columnDefs) {
    if (colDef.kind === "date") {
      headerRow.push(colDef.date)
      dayRow.push(mapMppDayCode(colDef.date))
      labelRow.push("")
      continue
    }

    if (colDef.kind === "period") {
      headerRow.push(`P${colDef.periodIndex}`)
      dayRow.push("")
      labelRow.push("")
      continue
    }

    if (colDef.kind === "ytd") {
      headerRow.push(`YTD P${colDef.periodIndex}`)
      dayRow.push("")
      labelRow.push("")
      continue
    }

    headerRow.push("GRAND")
    dayRow.push("TOTAL")
    labelRow.push("")
  }

  const dataRows: MppPivotCell[][] = sortedRows.map((entry) => {
    const valuesByDate = dateKeys.map((dateKey) => entry.perDate.get(dateKey) ?? null)
    const periodSums = new Map<number, number>()

    for (const group of dateGroups) {
      let periodTotal = 0
      for (const dateIndex of group.dateIndexes) {
        const value = valuesByDate[dateIndex]
        if (typeof value === "number") {
          periodTotal += value
        }
      }

      periodSums.set(group.periodIndex, periodTotal)
    }

    const grand = valuesByDate.reduce<number>((total, value) => {
      if (typeof value === "number") {
        return total + value
      }

      return total
    }, 0)

    const computedCells: MppPivotCell[] = []
    for (const colDef of columnDefs) {
      if (colDef.kind === "date") {
        computedCells.push(valuesByDate[colDef.dateIndex] ?? null)
      } else if (colDef.kind === "period") {
        const total = periodSums.get(colDef.periodIndex) ?? 0
        computedCells.push(Math.abs(total) < 1e-9 ? null : total)
      } else if (colDef.kind === "ytd") {
        let ytd = 0
        for (const group of dateGroups) {
          if (group.periodIndex > colDef.periodIndex) {
            break
          }

          ytd += periodSums.get(group.periodIndex) ?? 0
        }

        computedCells.push(Math.abs(ytd) < 1e-9 ? null : ytd)
      } else {
        computedCells.push(Math.abs(grand) < 1e-9 ? null : grand)
      }
    }

    return [entry.lineLabel, entry.itemLabel, ...computedCells]
  })

  const aoa = [headerRow, dayRow, labelRow, ...dataRows]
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

  return {
    datasetName: options.datasetName,
    monthKey: options.monthKey,
    aoa,
    worksheet,
    rowCount: aoa.length,
    colCount: headerRow.length,
    dateKeys,
    periodCount: dateGroups.length,
  }
}

export function inspectMppWorkbook(workbook: XLSX.WorkBook): MppWorkbookDebugInfo {
  const monthlySheet = findMonthlySheet(workbook)
  if (!monthlySheet) {
    return {
      matched: false,
      sheetName: null,
      reasons: [
        "Workbook MPP tidak memiliki sheet bulanan yang valid",
        `Wajib ada sheet bulan-tahun dan header tanggal horizontal di baris 3`,
        "Wajib ada label metadata kiri: Rencana/Real dan Jenis",
      ],
      warnings: [],
      monthlySheet: null,
    }
  }

  const { sheetName, hasJenisLabel, hasRencanaOrRealLabel, dateHeaders } = monthlySheet
  const reasons: string[] = []

  if (!hasJenisLabel) {
    reasons.push(`Sheet "${sheetName}" tidak memiliki label metadata "Jenis"`)
  }

  if (!hasRencanaOrRealLabel) {
    reasons.push(`Sheet "${sheetName}" tidak memiliki label metadata "Rencana" atau "Real"`)
  }

  if (dateHeaders.length === 0) {
    reasons.push(`Sheet "${sheetName}" tidak memiliki header tanggal horizontal yang valid pada baris 3`)
  }

  return {
    matched: reasons.length === 0,
    sheetName: reasons.length === 0 ? sheetName : null,
    reasons,
    warnings: [],
    monthlySheet: reasons.length === 0 ? monthlySheet : null,
  }
}

function findMonthlySheet(workbook: XLSX.WorkBook): MppMonthlySheetInfo | null {
  let bestCandidate: MppMonthlySheetInfo | null = null
  let bestScore = -1

  for (const sheetName of workbook.SheetNames) {
    if (HELPER_SHEET_NAMES.has(sheetName) || isHelperLikeSheetName(sheetName)) {
      continue
    }

    if (!MONTH_NAME_PATTERN.test(sheetName) && !MONTH_YEAR_HEADER_PATTERN.test(sheetName)) {
      continue
    }

    const worksheet = findSheet(workbook, sheetName)
    if (!worksheet || !worksheet["!ref"]) {
      continue
    }

    const dateHeaderRowIndex = 2
    const range = XLSX.utils.decode_range(worksheet["!ref"])
    const dateHeaders = collectDateHeaders(worksheet, dateHeaderRowIndex, range.e.c)
    const leftMetaValues = collectRowValues(worksheet, 2, Math.min(range.e.c, 8))

    if (dateHeaders.length === 0) {
      continue
    }

    const candidate: MppMonthlySheetInfo = {
      sheetName,
      title: readCellText(worksheet, 0, 0),
      dateHeaderRowIndex,
      hasJenisLabel: leftMetaValues.some((value) => normalizeText(value) === "JENIS"),
      hasRencanaOrRealLabel: leftMetaValues.some((value) => {
        const normalized = normalizeLooseText(value)
        return normalized.includes("RENCANA") || normalized.includes("REAL")
      }),
      dateHeaders,
    }

    const score = (candidate.hasJenisLabel ? 2 : 0) + (candidate.hasRencanaOrRealLabel ? 2 : 0) + (candidate.dateHeaders.length > 0 ? 1 : 0)
    if (score > bestScore) {
      bestCandidate = candidate
      bestScore = score
    }
  }

  return bestCandidate
}

function findMonthlySheetForMonth(workbook: XLSX.WorkBook, monthKey: string): MppMonthlySheetInfo | null {
  let bestCandidate: MppMonthlySheetInfo | null = null
  let bestScore = -1

  for (const sheetName of workbook.SheetNames) {
    if (HELPER_SHEET_NAMES.has(sheetName) || isHelperLikeSheetName(sheetName)) {
      continue
    }

    const worksheet = findSheet(workbook, sheetName)
    if (!worksheet || !worksheet["!ref"]) {
      continue
    }

    const range = XLSX.utils.decode_range(worksheet["!ref"])
    const dateHeaders = collectDateHeaders(worksheet, 2, range.e.c)
    if (dateHeaders.length === 0) {
      continue
    }

    const hasMonthMatch = hasMonthKeyDates(worksheet, 2, range.e.c, monthKey)
    if (!hasMonthMatch) {
      continue
    }

    const leftMetaValues = collectRowValues(worksheet, 2, Math.min(range.e.c, 8))
    const candidate: MppMonthlySheetInfo = {
      sheetName,
      title: readCellText(worksheet, 0, 0),
      dateHeaderRowIndex: 2,
      hasJenisLabel: leftMetaValues.some((value) => normalizeText(value) === "JENIS"),
      hasRencanaOrRealLabel: leftMetaValues.some((value) => {
        const normalized = normalizeLooseText(value)
        return normalized.includes("RENCANA") || normalized.includes("REAL")
      }),
      dateHeaders,
    }

    const score = (candidate.hasJenisLabel ? 2 : 0) + (candidate.hasRencanaOrRealLabel ? 2 : 0) + candidate.dateHeaders.length
    if (score > bestScore) {
      bestCandidate = candidate
      bestScore = score
    }
  }

  return bestCandidate
}

function collectDateHeaders(worksheet: XLSX.WorkSheet, rowIndex: number, maxColIndex: number): string[] {
  const headers: string[] = []

  for (let colIndex = 0; colIndex <= maxColIndex; colIndex += 1) {
    const raw = worksheet[XLSX.utils.encode_cell({ r: rowIndex, c: colIndex })]?.v
    if (!raw) {
      continue
    }

    if (parseMonthDateKey(raw, "2026-01")) {
      headers.push(readCellText(worksheet, rowIndex, colIndex))
    }
  }

  return headers
}

function collectRowValues(worksheet: XLSX.WorkSheet, rowIndex: number, maxColIndex: number): string[] {
  const values: string[] = []
  for (let colIndex = 0; colIndex <= maxColIndex; colIndex += 1) {
    const raw = readCellText(worksheet, rowIndex, colIndex)
    if (raw) values.push(raw)
  }
  return values
}

function hasMonthKeyDates(worksheet: XLSX.WorkSheet, rowIndex: number, maxColIndex: number, monthKey: string): boolean {
  for (let colIndex = 0; colIndex <= maxColIndex; colIndex += 1) {
    const raw = worksheet[XLSX.utils.encode_cell({ r: rowIndex, c: colIndex })]?.v
    const dateKey = parseMonthDateKey(raw, monthKey)
    if (dateKey && dateKey.startsWith(monthKey)) {
      return true
    }
  }

  return false
}

function isHelperLikeSheetName(sheetName: string): boolean {
  const normalized = sheetName.trim().toUpperCase()
  return normalized.includes("FIN SUM") || normalized.includes("PYTD") || normalized.includes("CODING") || normalized.includes("MAPPING") || normalized.includes("MOTION OUTLINE")
}

function rowContainsMarker(values: string[], markers: readonly string[]): boolean {
  return values.some((value) => {
    const normalized = normalizeLooseText(value)
    return markers.some((marker) => normalized.includes(marker))
  })
}

function isMppStopSectionRow(values: string[]): boolean {
  return rowContainsMarker(values, MPP_STOP_SECTION_MARKERS)
}

function isMppSkippedScopeRow(values: string[]): boolean {
  return rowContainsMarker(values, MPP_SKIP_SECTION_MARKERS)
}

function readCellText(worksheet: XLSX.WorkSheet, rowIndex: number, colIndex: number): string {
  const value = worksheet[XLSX.utils.encode_cell({ r: rowIndex, c: colIndex })]?.v
  return normalizeText(value)
}

function getDateColumns(
  worksheet: XLSX.WorkSheet,
  rowIndex: number,
  maxColIndex: number,
  monthKey: string,
): MppDateColumnExtractionResult {
  const columns: MppDateColumnInfo[] = []
  const invalidHeaders: string[] = []
  let unusableFirstSpanContext: string | null = null
  let hasStartedDateSpan = false
  let hasClosedDateSpan = false
  let firstSpanStartCol: number | null = null
  let firstDateSpanEndCol: number | null = null

  const addInvalidHeader = (colIndex: number, raw: unknown): void => {
    const text = normalizeText(raw)
    if (!text) {
      return
    }

    const formatted = `${text} (kolom ${colIndex + 1})`
    if (!invalidHeaders.includes(formatted)) {
      invalidHeaders.push(formatted)
    }
  }

  for (let colIndex = 0; colIndex <= maxColIndex; colIndex += 1) {
    if (hasClosedDateSpan) {
      break
    }

    const raw = worksheet[XLSX.utils.encode_cell({ r: rowIndex, c: colIndex })]?.v
    if (raw === null || raw === undefined || raw === "") {
      if (hasStartedDateSpan) {
        hasClosedDateSpan = true
        break
      }
      continue
    }

    const dateLike = isDateLikeHeaderValue(raw)
    if (!dateLike && !hasStartedDateSpan) {
      continue
    }

    if (dateLike && !hasStartedDateSpan) {
      hasStartedDateSpan = true
      firstSpanStartCol = colIndex
    }

    if (!dateLike && hasStartedDateSpan) {
      if (!isAllowedMppBoundaryAggregateHeader(raw)) {
        addInvalidHeader(colIndex, raw)
      }
      hasClosedDateSpan = true
      break
    }

    const parsedDateKey = parseMonthDateKey(raw, monthKey)
    const dateKey = parsedDateKey && parsedDateKey.startsWith(monthKey) ? parsedDateKey : null
    if (dateKey) {
      firstDateSpanEndCol = colIndex
      columns.push({ colIndex, dateKey })
      continue
    }

    firstDateSpanEndCol = colIndex
  }

  if (firstDateSpanEndCol !== null) {
    const adjacentCol = firstDateSpanEndCol + 1
    if (adjacentCol <= maxColIndex) {
      const adjacentRaw = worksheet[XLSX.utils.encode_cell({ r: rowIndex, c: adjacentCol })]?.v
      const parsedAdjacentDateKey = parseMonthDateKey(adjacentRaw, monthKey)
      const adjacentDateKey = parsedAdjacentDateKey && parsedAdjacentDateKey.startsWith(monthKey) ? parsedAdjacentDateKey : null
      if (!adjacentDateKey) {
        const hasAdjacentValue = adjacentRaw !== null && adjacentRaw !== undefined && adjacentRaw !== ""
        if (hasAdjacentValue && !isAllowedMppBoundaryAggregateHeader(adjacentRaw)) {
          addInvalidHeader(adjacentCol, adjacentRaw)
        }
      }
    }
  }

  if (hasStartedDateSpan && columns.length === 0 && firstSpanStartCol !== null && firstDateSpanEndCol !== null) {
    const firstCell = normalizeText(worksheet[XLSX.utils.encode_cell({ r: rowIndex, c: firstSpanStartCol })]?.v)
    const lastCell = normalizeText(worksheet[XLSX.utils.encode_cell({ r: rowIndex, c: firstDateSpanEndCol })]?.v)
    const firstLabel = firstCell || "<kosong>"
    const lastLabel = lastCell || "<kosong>"
    unusableFirstSpanContext = `rentang kolom ${firstSpanStartCol + 1}-${firstDateSpanEndCol + 1}, header awal "${firstLabel}", header akhir "${lastLabel}"`
  }

  return { columns, invalidHeaders, unusableFirstSpanContext }
}

function isAllowedMppBoundaryAggregateHeader(value: unknown): boolean {
  const normalized = normalizeText(value)
  if (!normalized) {
    return false
  }

  if (normalized === "TOTAL" || normalized === "GRAND" || normalized === "GRAND TOTAL" || normalized === "YTD") {
    return true
  }

  if (/^P\s*\d{1,2}$/.test(normalized)) {
    return true
  }

  if (/^YTD\s*P\s*\d{1,2}$/.test(normalized)) {
    return true
  }

  const loose = normalizeLooseText(value)
  return /^YTDP\d{1,2}$/.test(loose)
}

function isDateLikeHeaderValue(value: unknown): boolean {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return true
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    return excelSerialToUtcDate(value) !== null
  }

  const text = normalizeText(value)
  return /^\d{1,2}$/.test(text)
}

function parseMonthDateKey(value: unknown, monthKey: string): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return toMonthDateKey(value)
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    const date = excelSerialToUtcDate(value)
    if (!date) return null
    return toMonthDateKey(date)
  }

  const text = normalizeText(value)
  const match = text.match(/^(\d{1,2})$/)
  if (!match) return null
  const day = Number(match[1])
  return `${monthKey}-${String(day).padStart(2, "0")}`
}

function toMonthDateKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`
}

function excelSerialToUtcDate(serial: number): Date | null {
  if (!Number.isFinite(serial)) return null
  const wholeDays = Math.floor(serial)
  const epochMillis = (wholeDays - 25569) * 86400 * 1000
  const date = new Date(epochMillis)
  return Number.isNaN(date.getTime()) ? null : date
}

function toNumericValue(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null
  if (typeof value === "number" && Number.isFinite(value)) return value
  const parsed = Number(String(value).replace(/,/g, ".").trim())
  return Number.isFinite(parsed) ? parsed : null
}

function normalizeText(value: unknown): string {
  if (value === null || value === undefined) return ""
  return String(value).trim().toUpperCase()
}

function normalizeLooseText(value: unknown): string {
  return normalizeText(value).replace(/[^A-Z0-9]+/g, "")
}

function normalizeMppSourceMarker(value: string): "REAL" | "RENCANA" | null {
  const normalized = normalizeText(value)
  if (normalized === "REAL" || normalized === "RENCANA") {
    return normalized
  }

  return null
}

function buildMppDateGroups(dateValues: Date[], weeklyOptions: MppWeeklyOptions): MppDateGroup[] {
  if (dateValues.length === 0) {
    return []
  }

  if (weeklyOptions.mode === "custom") {
    return buildCustomMppDateGroups(dateValues, weeklyOptions.customEndDays ?? [])
  }

  const groups: MppDateGroup[] = []
  let currentIndexes: number[] = []

  dateValues.forEach((date, index) => {
    currentIndexes.push(index)
    const isSunday = date.getUTCDay() === 0
    const isLast = index === dateValues.length - 1
    if (isSunday || isLast) {
      groups.push({
        periodIndex: groups.length + 1,
        dateIndexes: currentIndexes,
      })
      currentIndexes = []
    }
  })

  return ensureMaxFiveMppPeriods(groups)
}

function buildCustomMppDateGroups(dateValues: Date[], customEndDays: number[]): MppDateGroup[] {
  if (dateValues.length === 0) {
    return []
  }

  const maxDay = dateValues[dateValues.length - 1]?.getUTCDate() ?? 1
  const cutoffs = [...customEndDays.filter((day) => day >= 1 && day < maxDay), maxDay]
  const groups: MppDateGroup[] = []

  let startDay = 1
  for (const endDay of cutoffs) {
    if (endDay < startDay) {
      continue
    }

    const dateIndexes = dateValues
      .map((date, index) => ({ day: date.getUTCDate(), index }))
      .filter((entry) => entry.day >= startDay && entry.day <= endDay)
      .map((entry) => entry.index)

    if (dateIndexes.length > 0) {
      groups.push({
        periodIndex: groups.length + 1,
        dateIndexes,
      })
    }

    startDay = endDay + 1
  }

  return ensureMaxFiveMppPeriods(groups)
}

function ensureMaxFiveMppPeriods(groups: MppDateGroup[]): MppDateGroup[] {
  if (groups.length <= 5) {
    return groups
  }

  const compact = groups.slice(0, 4)
  const mergedLastIndexes = groups.slice(4).flatMap((group) => group.dateIndexes)
  compact.push({ periodIndex: 5, dateIndexes: mergedLastIndexes })
  return compact
}

function buildMppColumnDefs(dateValues: Date[], dateGroups: MppDateGroup[]): MppColumnDef[] {
  const defs: MppColumnDef[] = []
  let outCol = 2

  for (const group of dateGroups) {
    for (const dateIndex of group.dateIndexes) {
      defs.push({
        kind: "date",
        outCol,
        date: dateValues[dateIndex],
        dateIndex,
        periodIndex: group.periodIndex,
      })
      outCol += 1
    }

    defs.push({ kind: "period", outCol, periodIndex: group.periodIndex })
    outCol += 1
    defs.push({ kind: "ytd", outCol, periodIndex: group.periodIndex })
    outCol += 1
  }

  defs.push({ kind: "grand", outCol })
  return defs
}

function normalizeMppWeeklyOptions(options: MppWeeklyOptions): MppWeeklyOptions {
  if (options.mode !== "custom") {
    return {
      mode: "auto",
      customEndDays: [],
    }
  }

  const normalizedDays = Array.from(
    new Set(
      (options.customEndDays ?? [])
        .filter((value) => Number.isFinite(value) && Number.isInteger(value))
        .map((value) => Math.min(31, Math.max(1, value)))
    )
  ).sort((left, right) => left - right)

  return {
    mode: "custom",
    customEndDays: normalizedDays.slice(0, 4),
  }
}

function parseMppMonthKey(monthKey: string): { year: number; monthOneBased: number } {
  const match = monthKey.match(/^(\d{4})-(\d{2})$/)
  if (!match) {
    throw new Error(`Format monthKey MPP tidak valid: ${monthKey}`)
  }

  const year = Number(match[1])
  const monthOneBased = Number(match[2])
  if (!Number.isInteger(year) || !Number.isInteger(monthOneBased) || monthOneBased < 1 || monthOneBased > 12) {
    throw new Error(`Format monthKey MPP tidak valid: ${monthKey}`)
  }

  return { year, monthOneBased }
}

function mapMppDayCode(date: Date): string {
  const codes = ["MG", "SN", "SL", "RB", "KM", "JM", "SB"]
  return codes[date.getUTCDay()] ?? ""
}

function compareMppLineLabels(left: string, right: string): number {
  const leftNumber = extractMppLineNumber(left)
  const rightNumber = extractMppLineNumber(right)

  if (leftNumber !== null && rightNumber !== null && leftNumber !== rightNumber) {
    return leftNumber - rightNumber
  }

  if (leftNumber !== null && rightNumber === null) {
    return -1
  }

  if (leftNumber === null && rightNumber !== null) {
    return 1
  }

  return left.localeCompare(right)
}

function extractMppLineNumber(value: string): number | null {
  const match = value.match(/LINE\s*0*(\d{1,2})/)
  if (!match) {
    return null
  }

  const lineNumber = Number(match[1])
  return Number.isFinite(lineNumber) ? lineNumber : null
}
