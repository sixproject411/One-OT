import * as XLSX from "xlsx-js-style"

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

interface MppDateColumnInfo {
  colIndex: number
  datasetName: "MPP Rencana" | "MPP Real"
  dateKey: string
}

interface MppDateColumnExtractionResult {
  columns: MppDateColumnInfo[]
  invalidHeaders: string[]
}

export function isMppWorkbook(workbook: XLSX.WorkBook): boolean {
  return inspectMppWorkbook(workbook).matched
}

export function extractMppMonthlyRows(workbook: XLSX.WorkBook, monthKey: string): MppExtractResult | null {
  const monthlySheet = findMonthlySheetForMonth(workbook, monthKey)
  if (!monthlySheet) {
    return null
  }

  const worksheet = workbook.Sheets[monthlySheet.sheetName]
  if (!worksheet || !worksheet["!ref"]) {
    return null
  }

  const range = XLSX.utils.decode_range(worksheet["!ref"])
  const { columns: dateColumns, invalidHeaders } = getDateColumns(worksheet, monthlySheet.dateHeaderRowIndex, range.e.c, monthKey)
  if (invalidHeaders.length > 0) {
    throw new Error(`Header tanggal MPP tidak valid pada sheet "${monthlySheet.sheetName}": ${invalidHeaders.join(", ")}`)
  }

  if (dateColumns.length === 0) {
    return null
  }

  const rows: MppExtractRow[] = []
  let skippedStructuralRows = 0
  let skippedOutOfScopeRows = 0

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

    if (sourceMarker !== "RENCANA" && sourceMarker !== "REAL") {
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

    for (const { colIndex, dateKey } of dateColumns) {
      const value = toNumericValue(worksheet[XLSX.utils.encode_cell({ r: rowIndex, c: colIndex })]?.v)
      if (value === null) {
        continue
      }

      rows.push({
        datasetName: sourceMarker === "REAL" ? "MPP Real" : "MPP Rencana",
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

    const worksheet = workbook.Sheets[sheetName]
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

    const worksheet = workbook.Sheets[sheetName]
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
  let hasStartedDateSpan = false

  for (let colIndex = 0; colIndex <= maxColIndex; colIndex += 1) {
    const raw = worksheet[XLSX.utils.encode_cell({ r: rowIndex, c: colIndex })]?.v
    if (raw === null || raw === undefined || raw === "") {
      if (hasStartedDateSpan) {
        break
      }
      continue
    }

    const dateKey = parseMonthDateKey(raw, monthKey)
    if (dateKey) {
      hasStartedDateSpan = true
      const marker = readCellText(worksheet, rowIndex - 1, colIndex)
      const datasetName = marker === "REAL" ? "MPP Real" : "MPP Rencana"
      columns.push({ colIndex, datasetName, dateKey })
      continue
    }

    if (!hasStartedDateSpan) {
      continue
    }

    const nextDateDistance = getNextDateHeaderDistance(worksheet, rowIndex, colIndex + 1, maxColIndex, monthKey)
    if (nextDateDistance !== null && nextDateDistance <= 2) {
      invalidHeaders.push(normalizeText(raw) || `kolom ${colIndex + 1}`)
      continue
    }
  }

  return { columns, invalidHeaders }
}

function getNextDateHeaderDistance(
  worksheet: XLSX.WorkSheet,
  rowIndex: number,
  startColIndex: number,
  maxColIndex: number,
  monthKey: string,
): number | null {
  for (let colIndex = startColIndex; colIndex <= maxColIndex; colIndex += 1) {
    const raw = worksheet[XLSX.utils.encode_cell({ r: rowIndex, c: colIndex })]?.v
    if (raw === null || raw === undefined || raw === "") {
      continue
    }

    if (parseMonthDateKey(raw, monthKey)) {
      return colIndex - startColIndex + 1
    }
  }

  return null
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
