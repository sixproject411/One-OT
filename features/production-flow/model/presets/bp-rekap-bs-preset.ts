import * as XLSX from "xlsx"

import {
  getSanitizedCellValue,
  type SanitizedSheetPreview,
  type SanitizedSheetReport,
} from "@/features/production-flow/model/xlsx-preview-sanitizer"

const REKAP_BS_SHEET = "REKAP_BS"
const BULANAN_SHEET = "Bulanan"
const BULANAN_TITLE = "LAPORAN BULANAN PEMAKAIAN BAHAN PACKING"
const LABEL_COL = 1
const UNIT_COL = 2

export interface BpRekapBsPreviewTableModel {
  aoa: Array<Array<string | number | boolean | Date | null>>
  rowPosByActual: Map<number, number>
  colPosByActual: Map<number, number>
}

interface ApplyBpRekapBsPresetResult {
  previewsBySheet: Record<string, SanitizedSheetPreview>
  defaultSheetName: string
}

interface BpLineBlock {
  lineLabel: string
  dayColByNumber: Map<number, number>
  totalCol: number | null
  dataStartRow: number
  dataEndRow: number
}

export function isBpRekapBsWorkbook(workbook: XLSX.WorkBook) {
  const rekapBsSheetName = findSheetName(workbook, REKAP_BS_SHEET)
  if (!rekapBsSheetName) {
    return false
  }

  const bulananSheetName = findSheetName(workbook, BULANAN_SHEET)
  if (!bulananSheetName) {
    return false
  }

  const bulananSheet = workbook.Sheets[bulananSheetName]
  if (!bulananSheet) {
    return false
  }

  const title = readString(bulananSheet, "A2")
  return title.includes(BULANAN_TITLE)
}

export function applyBpRekapBsPreset(
  workbook: XLSX.WorkBook,
  previewsBySheet: Record<string, SanitizedSheetPreview>,
  defaultSheetName: string
): ApplyBpRekapBsPresetResult {
  const rekapBsSheetName = findSheetName(workbook, REKAP_BS_SHEET)
  if (!rekapBsSheetName) {
    return {
      previewsBySheet,
      defaultSheetName,
    }
  }

  const preview = previewsBySheet[rekapBsSheetName]
  if (!preview) {
    return {
      previewsBySheet,
      defaultSheetName,
    }
  }

  const forcedFullPreview = forceFullVisibleRange(preview)

  return {
    previewsBySheet: { [rekapBsSheetName]: forcedFullPreview },
    defaultSheetName: rekapBsSheetName,
  }
}

export function buildPivotPreviewFromBpRekapBs(
  workbook: XLSX.WorkBook,
  monthKey: string
): SanitizedSheetPreview | null {
  const rekapBsSheetName = findSheetName(workbook, REKAP_BS_SHEET)
  if (!rekapBsSheetName) {
    return null
  }

  const worksheet = workbook.Sheets[rekapBsSheetName]
  if (!worksheet) {
    return null
  }

  const range = XLSX.utils.decode_range(worksheet["!ref"] ?? "A1")
  const { year, monthOneBased } = parseMonthKey(monthKey)
  const daysInMonth = new Date(Date.UTC(year, monthOneBased, 0)).getUTCDate()

  const lineBlocks = collectLineBlocks(worksheet, range.e.r, range.e.c)
  if (lineBlocks.length === 0) {
    return null
  }

  const selectedDayNumbers = buildSelectedDayNumbers(lineBlocks, daysInMonth)
  if (selectedDayNumbers.length === 0) {
    return null
  }

  const dateValues = selectedDayNumbers.map((day) => new Date(Date.UTC(year, monthOneBased - 1, day)))
  const headerRow: Array<string | Date> = ["TGL", "", "", ...dateValues, "GRAND"]
  const dayRow: string[] = ["HARI", "", "", ...dateValues.map((date) => mapDayCode(date)), "TOTAL"]
  const itemHeaderRow: string[] = ["LINE", "SAT", "ITEM", ...Array.from({ length: dateValues.length + 1 }, () => "")]

  const dataRows: Array<Array<string | number | Date | boolean | null>> = []

  for (const block of lineBlocks) {
    for (let row = block.dataStartRow; row <= block.dataEndRow; row += 1) {
      const itemLabel = readCellDisplay(worksheet, row, LABEL_COL)
      const sat = readCellDisplay(worksheet, row, UNIT_COL)
      const perDayValues = selectedDayNumbers.map((day) => {
        const sourceCol = block.dayColByNumber.get(day)
        if (sourceCol === undefined) {
          return null
        }

        return getBpRekapBsCellValueByAddress(worksheet, row, sourceCol)
      })

      const grand = block.totalCol !== null ? getBpRekapBsCellValueByAddress(worksheet, row, block.totalCol) : null
      const hasDailyValue = perDayValues.some((value) => value !== null)

      if (!itemLabel && !sat && !hasDailyValue && grand === null) {
        continue
      }

      dataRows.push([block.lineLabel || null, sat || null, itemLabel || null, ...perDayValues, grand])
    }
  }

  const aoa = [headerRow, dayRow, itemHeaderRow, ...dataRows]
  const pivotWorksheet = XLSX.utils.aoa_to_sheet(aoa, { cellDates: true })

  const TGL_ROW_INDEX = 0
  const DATE_START_COL_INDEX = 3
  for (let index = 0; index < dateValues.length; index += 1) {
    const colIndex = DATE_START_COL_INDEX + index
    const address = XLSX.utils.encode_cell({ r: TGL_ROW_INDEX, c: colIndex })
    pivotWorksheet[address] = {
      ...(pivotWorksheet[address] ?? {}),
      t: "d",
      v: dateValues[index],
      z: "d/m/yyyy",
    }
  }

  const visibleRows = Array.from({ length: aoa.length }, (_, index) => index)
  const visibleCols = Array.from({ length: headerRow.length }, (_, index) => index)

  const report: SanitizedSheetReport = {
    sheetName: REKAP_BS_SHEET,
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
    sheetName: REKAP_BS_SHEET,
    worksheet: pivotWorksheet,
    visibleRows,
    visibleCols,
    report,
  }
}

export function buildBpRekapBsPreviewTableModel(preview: SanitizedSheetPreview): BpRekapBsPreviewTableModel {
  const rowPosByActual = new Map<number, number>()
  const colPosByActual = new Map<number, number>()

  preview.visibleRows.forEach((actual, pos) => rowPosByActual.set(actual, pos))
  preview.visibleCols.forEach((actual, pos) => colPosByActual.set(actual, pos))

  const aoa = preview.visibleRows.map((actualRow) => {
    return preview.visibleCols.map((actualCol) => getBpRekapBsCellValue(preview, actualRow, actualCol))
  })

  return {
    aoa,
    rowPosByActual,
    colPosByActual,
  }
}

function forceFullVisibleRange(preview: SanitizedSheetPreview): SanitizedSheetPreview {
  const ref = preview.worksheet["!ref"]
  if (!ref) {
    return preview
  }

  const range = XLSX.utils.decode_range(ref)
  const visibleRows = collectVisibleRows(preview.worksheet, range.s.r, range.e.r)
  const visibleCols = collectVisibleCols(preview.worksheet, range.s.c, range.e.c)

  return {
    ...preview,
    visibleRows,
    visibleCols,
    report: {
      ...preview.report,
      rowsWritten: visibleRows.length,
      colsWritten: visibleCols.length,
      effectiveMaxRow: visibleRows.length > 0 ? visibleRows[visibleRows.length - 1] + 1 : 0,
    },
  }
}

function collectVisibleRows(worksheet: XLSX.WorkSheet, startRow: number, endRow: number) {
  const rowMeta = worksheet["!rows"]
  const visibleRows: number[] = []

  for (let row = startRow; row <= endRow; row += 1) {
    if (rowMeta?.[row]?.hidden === true) {
      continue
    }

    visibleRows.push(row)
  }

  return visibleRows
}

function collectVisibleCols(worksheet: XLSX.WorkSheet, startCol: number, endCol: number) {
  const colMeta = worksheet["!cols"]
  const visibleCols: number[] = []

  for (let col = startCol; col <= endCol; col += 1) {
    if (colMeta?.[col]?.hidden === true) {
      continue
    }

    visibleCols.push(col)
  }

  return visibleCols
}

function getBpRekapBsCellValue(preview: SanitizedSheetPreview, actualRow: number, actualCol: number) {
  return getBpRekapBsCellValueByAddress(preview.worksheet, actualRow, actualCol)
}

function getBpRekapBsCellValueByAddress(worksheet: XLSX.WorkSheet, row: number, col: number) {
  const address = XLSX.utils.encode_cell({ r: row, c: col })
  const cell = worksheet[address]

  if (!cell) {
    return null
  }

  if (cell.t === "e") {
    return null
  }

  const display = typeof cell.w === "string" ? cell.w.trim() : ""
  if (display.startsWith("#")) {
    return null
  }

  if (display.includes("%")) {
    return display
  }

  const sanitizedValue = getSanitizedCellValue(worksheet, row, col)
  if (sanitizedValue === 0) {
    return null
  }

  if (typeof sanitizedValue === "string" && isZeroLikeNumericString(sanitizedValue)) {
    return null
  }

  return sanitizedValue
}

function isZeroLikeNumericString(value: string) {
  const compact = value.trim().replace(/\s+/g, "")
  if (!/^[+-]?\d+(?:[.,]\d+)?$/.test(compact)) {
    return false
  }

  const numeric = Number(compact.replace(",", "."))
  return Number.isFinite(numeric) && numeric === 0
}

function collectLineBlocks(worksheet: XLSX.WorkSheet, maxRow: number, maxCol: number) {
  const blocks: BpLineBlock[] = []

  let row = 0
  while (row <= maxRow) {
    const marker = readCellDisplay(worksheet, row, LABEL_COL).toUpperCase()
    if (marker !== "TANGGAL") {
      row += 1
      continue
    }

    const dayColByNumber = collectDayColumns(worksheet, row, maxCol)
    if (dayColByNumber.size === 0) {
      row += 1
      continue
    }

    const lineLabel = parseLineLabel(readCellDisplay(worksheet, row + 1, LABEL_COL))
    const nextMarkerRow = findNextTanggalRow(worksheet, row + 1, maxRow)
    const dataStartRow = row + 2
    const dataEndRow = nextMarkerRow - 1

    if (dataStartRow <= dataEndRow) {
      const sortedDayCols = Array.from(dayColByNumber.values()).sort((a, b) => a - b)
      const lastDayCol = sortedDayCols[sortedDayCols.length - 1]
      const totalCol = findTotalCol(worksheet, row, lastDayCol + 1, maxCol)

      blocks.push({
        lineLabel,
        dayColByNumber,
        totalCol,
        dataStartRow,
        dataEndRow,
      })
    }

    row = nextMarkerRow
  }

  return blocks
}

function buildSelectedDayNumbers(blocks: BpLineBlock[], daysInMonth: number) {
  const allDays = new Set<number>()
  for (const block of blocks) {
    for (const day of block.dayColByNumber.keys()) {
      if (day >= 1 && day <= daysInMonth) {
        allDays.add(day)
      }
    }
  }

  return Array.from(allDays).sort((a, b) => a - b)
}

function collectDayColumns(worksheet: XLSX.WorkSheet, tanggalRow: number, maxCol: number) {
  const dayColByNumber = new Map<number, number>()
  let foundStart = false
  let expectedDay = 1

  for (let col = LABEL_COL + 1; col <= maxCol; col += 1) {
    const dayNumber = parseDayHeader(readCellDisplay(worksheet, tanggalRow, col))

    if (!foundStart) {
      if (dayNumber !== 1) {
        continue
      }

      foundStart = true
    }

    if (dayNumber !== expectedDay) {
      break
    }

    dayColByNumber.set(dayNumber, col)
    expectedDay += 1
  }

  return dayColByNumber
}

function parseDayHeader(raw: string) {
  if (!raw) {
    return null
  }

  const parsed = Number(raw)
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 1 || parsed > 31) {
    return null
  }

  return parsed
}

function findTotalCol(worksheet: XLSX.WorkSheet, tanggalRow: number, startCol: number, maxCol: number) {
  for (let col = startCol; col <= maxCol; col += 1) {
    const text = readCellDisplay(worksheet, tanggalRow, col).toUpperCase()
    if (text === "TOTAL") {
      return col
    }

    if (text === "P1") {
      break
    }
  }

  return null
}

function findNextTanggalRow(worksheet: XLSX.WorkSheet, startRow: number, maxRow: number) {
  for (let row = startRow; row <= maxRow; row += 1) {
    if (readCellDisplay(worksheet, row, LABEL_COL).toUpperCase() === "TANGGAL") {
      return row
    }
  }

  return maxRow + 1
}

function parseLineLabel(raw: string) {
  const normalized = raw.trim().toUpperCase()
  const match = normalized.match(/^LINE\s*0*(\d{1,2})$/)
  if (!match) {
    return normalized
  }

  const parsed = Number(match[1])
  if (!Number.isFinite(parsed)) {
    return normalized
  }

  return String(parsed).padStart(2, "0")
}

function readCellDisplay(worksheet: XLSX.WorkSheet, row: number, col: number) {
  const cell = worksheet[XLSX.utils.encode_cell({ r: row, c: col })]
  if (!cell) {
    return ""
  }

  const raw = cell.w ?? cell.v
  if (raw === null || raw === undefined) {
    return ""
  }

  return String(raw).trim()
}

function parseMonthKey(monthKey: string) {
  const match = monthKey.match(/^(\d{4})-(\d{2})$/)
  if (!match) {
    const now = new Date()
    return {
      year: now.getUTCFullYear(),
      monthOneBased: now.getUTCMonth() + 1,
    }
  }

  const year = Number(match[1])
  const monthOneBased = Number(match[2])
  if (!Number.isFinite(year) || !Number.isFinite(monthOneBased) || monthOneBased < 1 || monthOneBased > 12) {
    const now = new Date()
    return {
      year: now.getUTCFullYear(),
      monthOneBased: now.getUTCMonth() + 1,
    }
  }

  return { year, monthOneBased }
}

function mapDayCode(date: Date) {
  const day = date.getUTCDay()
  const map = ["MG", "SN", "SL", "RB", "KM", "JM", "SB"]
  return map[day] ?? ""
}

function readString(worksheet: XLSX.WorkSheet, address: string) {
  const raw = worksheet[address]?.v
  if (raw === null || raw === undefined) {
    return ""
  }

  return String(raw).trim().toUpperCase()
}

function findSheetName(workbook: XLSX.WorkBook, expectedName: string) {
  const target = expectedName.trim().toUpperCase()
  return workbook.SheetNames.find((sheetName) => sheetName.trim().toUpperCase() === target) ?? null
}
