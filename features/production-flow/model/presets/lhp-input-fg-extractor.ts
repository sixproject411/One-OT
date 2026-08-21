import * as XLSX from "xlsx-js-style"

import { type SanitizedSheetPreview, type SanitizedSheetReport } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG } from "@/features/production-flow/input/config"
import { resolveLhpInputFgLayout } from "@/features/production-flow/model/presets/lhp-input-fg-preset"
import { findSheet } from "@/features/production-flow/model/xlsx-sheet-utils"

const INPUT_FG_SHEET_NAME = "Input FG"
const CODING_GR_SHEET_NAME = "coding gr"

export interface LhpInputFgRow {
  dateKey: string
  lineLabel: string
  lineNumber: number
  itemNo: string
  description: string
  actualQty: number | null
}

export interface LhpInputFgPershiftRow {
  dateKey: string
  lineLabel: string
  lineNumber: number
  shift: "1" | "2" | "3"
  sourceType: "combined" | "fg" | "pengerjaan-wip"
  sourceLabel: "FG + Pengerjaan WIP" | "FG" | "Pengerjaan WIP"
  itemNo: string
  description: string
  actualQty: number | null
}

export interface LhpCodingGrRow {
  namaBarangToBe: string
  description: string
  gramasi: number | null
  packCtn: number | null
  kgCtn: number | null
}

export interface LhpInputFgValuesSnapshot {
  aoa: Array<Array<string | number | boolean | Date | null>>
  sheetName: string
  rowCount: number
  colCount: number
}

export interface ExtractRowsOptions {
  /** Active line numbers to keep. `undefined` = skip LINE filtering (keep all rows). */
  allowedLines?: Set<number>
}

export type LhpWeekMode = "auto" | "custom"

export interface LhpWeeklyOptions {
  mode: LhpWeekMode
  customEndDays?: number[]
}

export const DEFAULT_LHP_WEEKLY_OPTIONS: LhpWeeklyOptions = {
  mode: "auto",
  customEndDays: [],
}

export async function extractInputFgRows(
  workbook: XLSX.WorkBook,
  options: ExtractRowsOptions = {}
): Promise<LhpInputFgRow[]> {
  const worksheet = findSheet(workbook, INPUT_FG_SHEET_NAME)
  if (!worksheet) {
    return []
  }

  const allowedLines = options.allowedLines
  const layout = resolveLhpInputFgLayout(worksheet)
  if (!layout) {
    return []
  }
  const range = XLSX.utils.decode_range(worksheet["!ref"] ?? "A1:A1")
  const result: LhpInputFgRow[] = []

  for (let rowIndex = layout.dataStartRowIndex; rowIndex <= range.e.r; rowIndex += 1) {
    const dateCell = getCell(worksheet, rowIndex, layout.dateCol)
    const lineCell = getCell(worksheet, rowIndex, layout.lineCol)
    const itemNoCell = getCell(worksheet, rowIndex, layout.itemNoCol)
    const descriptionCell = getCell(worksheet, rowIndex, layout.descriptionCol)
    const actualQtyCell = getCell(worksheet, rowIndex, layout.actualQtyCol)

    const dateKey = parseDateKey(dateCell)
    const lineInfo = parseLine(lineCell)
    const itemNo = normalizeText(itemNoCell)
    const description = normalizeText(descriptionCell)

    if (!dateKey || !lineInfo || (allowedLines && !allowedLines.has(lineInfo.lineNumber)) || !itemNo || !description) {
      continue
    }

    result.push({
      dateKey,
      lineLabel: lineInfo.lineLabel,
      lineNumber: lineInfo.lineNumber,
      itemNo,
      description,
      actualQty: parseActualQty(actualQtyCell),
    })

    if ((rowIndex + 1) % 5000 === 0) {
      await waitForYield()
    }
  }

  return result
}

export async function extractInputFgPershiftRows(
  workbook: XLSX.WorkBook,
  options: ExtractRowsOptions = {},
): Promise<LhpInputFgPershiftRow[]> {
  const worksheet = findSheet(workbook, INPUT_FG_SHEET_NAME)
  if (!worksheet) {
    return []
  }

  const allowedLines = options.allowedLines
  const layout = resolveLhpInputFgLayout(worksheet)
  if (!layout) {
    return []
  }
  const range = XLSX.utils.decode_range(worksheet["!ref"] ?? "A1:A1")
  const result: LhpInputFgPershiftRow[] = []
  const shiftColumnGroups = resolvePershiftShiftColumnGroups(worksheet)

  for (let rowIndex = layout.dataStartRowIndex; rowIndex <= range.e.r; rowIndex += 1) {
    const dateCell = getCell(worksheet, rowIndex, layout.dateCol)
    const lineCell = getCell(worksheet, rowIndex, layout.lineCol)
    const itemNoCell = getCell(worksheet, rowIndex, layout.itemNoCol)
    const descriptionCell = getCell(worksheet, rowIndex, layout.descriptionCol)

    const dateKey = parseDateKey(dateCell)
    const lineInfo = parseLine(lineCell)
    const itemNo = normalizeText(itemNoCell)
    const description = normalizeText(descriptionCell)

    if (!dateKey || !lineInfo || (allowedLines && !allowedLines.has(lineInfo.lineNumber)) || !itemNo || !description) {
      continue
    }

    let hasNonZeroValue = false

    shiftColumnGroups.forEach(({ sourceType, sourceLabel, columns }) => {
      columns.forEach(({ shift, colIndex }) => {
        const value = parseActualQty(getCell(worksheet, rowIndex, colIndex))
        if (value === null || Math.abs(value) <= 1e-9) {
          return
        }

        hasNonZeroValue = true
        result.push({
          dateKey,
          lineLabel: lineInfo.lineLabel,
          lineNumber: lineInfo.lineNumber,
          shift,
          sourceType,
          sourceLabel,
          itemNo,
          description,
          actualQty: value,
        })
      })
    })

    if (!hasNonZeroValue) {
      continue
    }

    if ((rowIndex + 1) % 5000 === 0) {
      await waitForYield()
    }
  }

  return result
}

export async function extractInputFgValuesSnapshot(
  workbook: XLSX.WorkBook,
): Promise<LhpInputFgValuesSnapshot | null> {
  const worksheet = findSheet(workbook, INPUT_FG_SHEET_NAME)
  if (!worksheet) {
    return null
  }

  const layout = resolveLhpInputFgLayout(worksheet)
  const range = XLSX.utils.decode_range(worksheet["!ref"] ?? "A1:A1")
  const lastActiveRow = await findLastMeaningfulInputFgRow(worksheet, range.e.r, layout)
  const lastActiveCol = Math.max(0, range.e.c)
  const aoa: Array<Array<string | number | boolean | Date | null>> = []

  for (let rowIndex = 0; rowIndex <= lastActiveRow; rowIndex += 1) {
    const row: Array<string | number | boolean | Date | null> = []
    for (let colIndex = 0; colIndex <= lastActiveCol; colIndex += 1) {
      row.push(readFinalCellValue(getCell(worksheet, rowIndex, colIndex)))
    }
    aoa.push(row)

    if ((rowIndex + 1) % 5000 === 0) {
      await waitForYield()
    }
  }

  return {
    aoa,
    sheetName: INPUT_FG_SHEET_NAME,
    rowCount: aoa.length,
    colCount: aoa[0]?.length ?? 0,
  }
}

export async function extractLhpCodingGrRows(workbook: XLSX.WorkBook): Promise<LhpCodingGrRow[]> {
  const worksheet = findSheet(workbook, CODING_GR_SHEET_NAME)
  if (!worksheet) {
    return []
  }

  const range = XLSX.utils.decode_range(worksheet["!ref"] ?? "A1:E1")
  const result: LhpCodingGrRow[] = []

  for (let rowIndex = 1; rowIndex <= range.e.r; rowIndex += 1) {
    const namaBarangToBe = normalizeText(getCell(worksheet, rowIndex, 0))
    const description = normalizeText(getCell(worksheet, rowIndex, 1))
    const gramasi = parseActualQty(getCell(worksheet, rowIndex, 2))
    const packCtn = parseActualQty(getCell(worksheet, rowIndex, 3))
    const kgCtn = parseActualQty(getCell(worksheet, rowIndex, 4))

    if (!namaBarangToBe && !description && gramasi === null && packCtn === null && kgCtn === null) {
      continue
    }

    result.push({
      namaBarangToBe,
      description,
      gramasi,
      packCtn,
      kgCtn,
    })

    if ((rowIndex + 1) % 1000 === 0) {
      await waitForYield()
    }
  }

  return result
}

export function buildAoAFromLhpCodingGrRows(rows: LhpCodingGrRow[]): (string | number | null)[][] {
  return [
    ["Nama Barang To Be", "Deskripsi", "Gramasi", "Pack/Ctn", "Kg/Ctn"],
    ...rows.map((row) => [row.namaBarangToBe, row.description, row.gramasi, row.packCtn, row.kgCtn]),
  ]
}

export function pickDominantMonth(rows: LhpInputFgRow[]) {
  if (rows.length === 0) {
    return ""
  }

  const counts = new Map<string, number>()
  for (const row of rows) {
    const month = row.dateKey.slice(0, 7)
    counts.set(month, (counts.get(month) ?? 0) + 1)
  }

  let bestMonth = ""
  let bestCount = -1
  for (const [month, count] of counts) {
    if (count > bestCount) {
      bestMonth = month
      bestCount = count
    }
  }

  return bestMonth
}

export function listMonthOptions(rows: LhpInputFgRow[]) {
  const months = new Set(rows.map((row) => row.dateKey.slice(0, 7)))
  return Array.from(months).sort()
}

export function buildPreviewFromInputFgRows(rows: LhpInputFgRow[]): SanitizedSheetPreview {
  const header = ["Tgl", "Line", "Item No", "Description", "Actual Qty"]
  const aoa = [
    header,
    ...rows.map((row) => [
      row.dateKey,
      row.lineLabel,
      row.itemNo,
      row.description,
      row.actualQty,
    ]),
  ]

  const worksheet = XLSX.utils.aoa_to_sheet(aoa)
  const visibleRows = Array.from({ length: aoa.length }, (_, index) => index)
  const visibleCols = Array.from({ length: header.length }, (_, index) => index)

  const report: SanitizedSheetReport = {
    sheetName: INPUT_FG_SHEET_NAME,
    sourceMaxRow: aoa.length,
    sourceMaxCol: header.length,
    effectiveMaxRow: aoa.length,
    hiddenRowsSkipped: 0,
    hiddenColsSkipped: 0,
    rowsWritten: aoa.length,
    colsWritten: header.length,
    emptyRowsDropped: 0,
    errorCellsBlanked: 0,
    cellsWrittenNonEmpty: rows.length * header.length,
    formulaCellsWithoutCachedValue: 0,
  }

  return {
    sheetName: INPUT_FG_SHEET_NAME,
    worksheet,
    visibleRows,
    visibleCols,
    report,
  }
}

export function buildPivotPreviewFromInputFgRows(
  rows: LhpInputFgRow[],
  monthKey: string,
  weeklyOptions: LhpWeeklyOptions = DEFAULT_LHP_WEEKLY_OPTIONS
): SanitizedSheetPreview {
  const { year, monthOneBased } = parseMonthKey(monthKey)
  const monthIndex = monthOneBased - 1
  const dayCount = new Date(Date.UTC(year, monthOneBased, 0)).getUTCDate()

  const dateKeys: string[] = []
  const dateValues: Date[] = []
  for (let day = 1; day <= dayCount; day += 1) {
    dateKeys.push(`${year}-${String(monthOneBased).padStart(2, "0")}-${String(day).padStart(2, "0")}`)
    dateValues.push(new Date(Date.UTC(year, monthIndex, day)))
  }

  const grouped = new Map<string, {
    lineLabel: string
    itemNo: string
    description: string
    perDate: Map<string, number>
  }>()

  for (const row of rows) {
    if (!row.dateKey.startsWith(`${monthKey}-`)) {
      continue
    }

    const key = `${row.lineLabel}||${row.itemNo}||${row.description}`
    const entry = grouped.get(key) ?? {
      lineLabel: row.lineLabel,
      itemNo: row.itemNo,
      description: row.description,
      perDate: new Map<string, number>(),
    }

    if (row.actualQty !== null) {
      entry.perDate.set(row.dateKey, (entry.perDate.get(row.dateKey) ?? 0) + row.actualQty)
    }

    grouped.set(key, entry)
  }

  const sortedRows = Array.from(grouped.values()).sort((a, b) => {
    const lineDiff = extractLineNumber(a.lineLabel) - extractLineNumber(b.lineLabel)
    if (lineDiff !== 0) {
      return lineDiff
    }

    const itemNoDiff = a.itemNo.localeCompare(b.itemNo)
    if (itemNoDiff !== 0) {
      return itemNoDiff
    }

    return a.description.localeCompare(b.description)
  })

  const dateGroups = buildLhpDateGroups(dateValues, normalizeLhpWeeklyOptions(weeklyOptions))
  const columnDefs = buildLhpColumnDefs(dateValues, dateGroups)

  const markers = DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.markers
  const headerRow: Array<string | Date> = [markers.tgl.primary, "", ""]
  const dayRow: string[] = [markers.hari.primary, "", ""]
  const itemHeaderRow: string[] = ["LINE", "ITEM NO", markers.item.primary]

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

  const dataRows: Array<Array<string | number | Date | null>> = sortedRows.map((entry) => {
    const valuesByDate = dateKeys.map((dateKey) => {
      const qty = entry.perDate.get(dateKey)
      if (qty === undefined) {
        return null
      }

      return qty
    })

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

    const grand = valuesByDate.reduce<number>((acc, value) => {
      if (typeof value === "number") {
        return acc + value
      }
      return acc
    }, 0)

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

    return [entry.lineLabel, entry.itemNo, entry.description, ...computedCells]
  })

  const aoa = [headerRow, dayRow, itemHeaderRow, ...dataRows]
  const worksheet = XLSX.utils.aoa_to_sheet(aoa, { cellDates: true })

  // Force TGL row date cells to be real Date values (not Excel serial numbers)
  // so preview + CSV export display like RP style.
  const TGL_ROW_INDEX = 0
  for (const colDef of columnDefs) {
    if (colDef.kind !== "date") {
      continue
    }

    const colIndex = colDef.outCol
    const address = XLSX.utils.encode_cell({ r: TGL_ROW_INDEX, c: colIndex })
    worksheet[address] = {
      ...(worksheet[address] ?? {}),
      t: "d",
      v: colDef.date,
      z: "d/m/yyyy",
    }
  }
  const visibleRows = Array.from({ length: aoa.length }, (_, index) => index)
  const visibleCols = Array.from({ length: headerRow.length }, (_, index) => index)

  const report: SanitizedSheetReport = {
    sheetName: INPUT_FG_SHEET_NAME,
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
    sheetName: INPUT_FG_SHEET_NAME,
    worksheet,
    visibleRows,
    visibleCols,
    report,
  }
}

export function buildPivotPreviewFromInputFgPershiftRows(
  rows: LhpInputFgPershiftRow[],
  monthKey: string,
  weeklyOptions: LhpWeeklyOptions = DEFAULT_LHP_WEEKLY_OPTIONS,
): SanitizedSheetPreview {
  const { year, monthOneBased } = parseMonthKey(monthKey)
  const monthIndex = monthOneBased - 1
  const dayCount = new Date(Date.UTC(year, monthOneBased, 0)).getUTCDate()

  const dateKeys: string[] = []
  const dateValues: Date[] = []
  for (let day = 1; day <= dayCount; day += 1) {
    dateKeys.push(`${year}-${String(monthOneBased).padStart(2, "0")}-${String(day).padStart(2, "0")}`)
    dateValues.push(new Date(Date.UTC(year, monthIndex, day)))
  }

  const grouped = new Map<string, {
    lineLabel: string
    shift: "1" | "2" | "3"
    sourceType: "combined" | "fg" | "pengerjaan-wip"
    sourceLabel: "FG + Pengerjaan WIP" | "FG" | "Pengerjaan WIP"
    itemNo: string
    description: string
    perDate: Map<string, number>
  }>()

  for (const row of rows) {
    if (!row.dateKey.startsWith(`${monthKey}-`)) {
      continue
    }

    const key = `${row.lineLabel}||${row.shift}||${row.sourceType}||${row.itemNo}||${row.description}`
    const entry = grouped.get(key) ?? {
      lineLabel: row.lineLabel,
      shift: row.shift,
      sourceType: row.sourceType,
      sourceLabel: row.sourceLabel,
      itemNo: row.itemNo,
      description: row.description,
      perDate: new Map<string, number>(),
    }

    if (row.actualQty !== null) {
      entry.perDate.set(row.dateKey, (entry.perDate.get(row.dateKey) ?? 0) + row.actualQty)
    }

    grouped.set(key, entry)
  }

  const sortedRows = Array.from(grouped.values()).sort((a, b) => {
    const lineDiff = extractLineNumber(a.lineLabel) - extractLineNumber(b.lineLabel)
    if (lineDiff !== 0) {
      return lineDiff
    }

    const shiftDiff = compareLhpShift(a.shift, b.shift)
    if (shiftDiff !== 0) {
      return shiftDiff
    }

    const sourceDiff = compareLhpSource(a.sourceType, b.sourceType)
    if (sourceDiff !== 0) {
      return sourceDiff
    }

    const itemNoDiff = a.itemNo.localeCompare(b.itemNo)
    if (itemNoDiff !== 0) {
      return itemNoDiff
    }

    return a.description.localeCompare(b.description)
  })

  const dateGroups = buildLhpDateGroups(dateValues, normalizeLhpWeeklyOptions(weeklyOptions))
  const columnDefs = buildLhpColumnDefs(dateValues, dateGroups, 5)

  const markers = DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.markers
  const headerRow: Array<string | Date> = [markers.tgl.primary, "", "", "", ""]
  const dayRow: string[] = [markers.hari.primary, "", "", "", ""]
  const itemHeaderRow: string[] = ["LINE", "SHIFT", "SOURCE", "ITEM NO", markers.item.primary]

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

  const dataRows: Array<Array<string | number | Date | null>> = sortedRows.map((entry) => {
    const valuesByDate = dateKeys.map((dateKey) => entry.perDate.get(dateKey) ?? null)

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

    const grand = valuesByDate.reduce<number>((acc, value) => {
      if (typeof value === "number") {
        return acc + value
      }
      return acc
    }, 0)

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

    return [entry.lineLabel, entry.shift, entry.sourceLabel, entry.itemNo, entry.description, ...computedCells]
  })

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

  const visibleRows = Array.from({ length: aoa.length }, (_, index) => index)
  const visibleCols = Array.from({ length: headerRow.length }, (_, index) => index)

  const report: SanitizedSheetReport = {
    sheetName: "LHP_INPUT_FG_PERSHIFT",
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
    sheetName: "LHP_INPUT_FG_PERSHIFT",
    worksheet,
    visibleRows,
    visibleCols,
    report,
  }
}

interface LhpDateGroup {
  periodIndex: number
  dateIndexes: number[]
}

type LhpColDef =
  | { kind: "date"; outCol: number; date: Date; dateIndex: number; periodIndex: number }
  | { kind: "period"; outCol: number; periodIndex: number }
  | { kind: "ytd"; outCol: number; periodIndex: number }
  | { kind: "grand"; outCol: number }

function buildLhpDateGroups(dateValues: Date[], weeklyOptions: LhpWeeklyOptions) {
  if (dateValues.length === 0) {
    return [] as LhpDateGroup[]
  }

  if (weeklyOptions.mode === "custom") {
    return buildCustomLhpDateGroups(dateValues, weeklyOptions.customEndDays ?? [])
  }

  const groups: LhpDateGroup[] = []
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

  return ensureMaxFiveLhpPeriods(groups)
}

function buildCustomLhpDateGroups(dateValues: Date[], customEndDays: number[]) {
  if (dateValues.length === 0) {
    return [] as LhpDateGroup[]
  }

  const maxDay = dateValues[dateValues.length - 1]?.getUTCDate() ?? 1
  const cutoffs = [...customEndDays.filter((day) => day >= 1 && day < maxDay), maxDay]
  const groups: LhpDateGroup[] = []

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

  return ensureMaxFiveLhpPeriods(groups)
}

function ensureMaxFiveLhpPeriods(groups: LhpDateGroup[]) {
  if (groups.length <= 5) {
    return groups
  }

  const compact = groups.slice(0, 4)
  const mergedLastIndexes = groups.slice(4).flatMap((group) => group.dateIndexes)
  compact.push({ periodIndex: 5, dateIndexes: mergedLastIndexes })
  return compact
}

function buildLhpColumnDefs(dateValues: Date[], dateGroups: LhpDateGroup[], startOutCol = 3) {
  const defs: LhpColDef[] = []
  let outCol = startOutCol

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

function resolvePershiftShiftColumnGroups(worksheet: XLSX.WorkSheet) {
  const labels = ["1", "2", "3"] as const
  const blockConfigs = [
    {
      sourceType: "combined" as const,
      sourceLabel: "FG + Pengerjaan WIP" as const,
      headerText: "HASIL LINE FG + PENGERJAAN WIP",
      fallbackStartCol: 8,
    },
    {
      sourceType: "fg" as const,
      sourceLabel: "FG" as const,
      headerText: "HASIL LINE FG",
      fallbackStartCol: 12,
    },
    {
      sourceType: "pengerjaan-wip" as const,
      sourceLabel: "Pengerjaan WIP" as const,
      headerText: "HASIL PENGERJAAN WIP",
      fallbackStartCol: 20,
    },
  ]

  return blockConfigs.map((config) => {
    for (let colIndex = 0; colIndex < 40; colIndex += 1) {
      const headerCell = normalizeText(getCell(worksheet, 0, colIndex)).toUpperCase()
      if (headerCell !== config.headerText) {
        continue
      }

      const shiftHeader = normalizeText(getCell(worksheet, 1, colIndex)).toUpperCase()
      if (shiftHeader !== "SHIFT") {
        continue
      }

      const resolved = labels.map((shift, offset) => ({
        shift,
        colIndex: colIndex + offset,
        label: normalizeText(getCell(worksheet, 2, colIndex + offset)),
      }))

      if (resolved.every((entry) => entry.label === entry.shift)) {
        return {
          sourceType: config.sourceType,
          sourceLabel: config.sourceLabel,
          columns: resolved.map(({ shift, colIndex: nextColIndex }) => ({ shift, colIndex: nextColIndex })),
        }
      }
    }

    return {
      sourceType: config.sourceType,
      sourceLabel: config.sourceLabel,
      columns: labels.map((shift, offset) => ({ shift, colIndex: config.fallbackStartCol + offset })),
    }
  })
}

function compareLhpShift(left: "1" | "2" | "3", right: "1" | "2" | "3") {
  return Number(left) - Number(right)
}

function compareLhpSource(left: "combined" | "fg" | "pengerjaan-wip", right: "combined" | "fg" | "pengerjaan-wip") {
  const order = ["combined", "fg", "pengerjaan-wip"] as const
  return order.indexOf(left) - order.indexOf(right)
}

function normalizeLhpWeeklyOptions(options: LhpWeeklyOptions): LhpWeeklyOptions {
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
  ).sort((a, b) => a - b)

  return {
    mode: "custom",
    customEndDays: normalizedDays.slice(0, 4),
  }
}

function getCell(worksheet: XLSX.WorkSheet, row: number, col: number) {
  return worksheet[XLSX.utils.encode_cell({ r: row, c: col })]
}

function parseDateKey(cell: XLSX.CellObject | undefined) {
  if (!cell) {
    return ""
  }

  if (typeof cell.w === "string") {
    const fromDisplay = parseDisplayDate(cell.w)
    if (fromDisplay) {
      return fromDisplay
    }
  }

  if (cell.v instanceof Date) {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
    return formatter.format(cell.v)
  }

  return ""
}

function parseDisplayDate(display: string) {
  const normalized = display.trim().replace(/\s+/g, "")
  const match = normalized.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{2,4})$/)
  if (!match) {
    return ""
  }

  const day = Number(match[1])
  const monthText = match[2].toUpperCase()
  const yearRaw = Number(match[3])
  const monthMap: Record<string, number> = {
    JAN: 1,
    FEB: 2,
    MAR: 3,
    APR: 4,
    MAY: 5,
    JUN: 6,
    JUL: 7,
    AUG: 8,
    SEP: 9,
    OCT: 10,
    NOV: 11,
    DEC: 12,
  }

  const month = monthMap[monthText]
  if (!month || !Number.isFinite(day) || day < 1 || day > 31) {
    return ""
  }

  const year = yearRaw < 100 ? 2000 + yearRaw : yearRaw
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

function parseLine(cell: XLSX.CellObject | undefined) {
  const text = normalizeText(cell)
  if (!text) {
    return null
  }

  const match = text.toUpperCase().match(/LINE\s*0*(\d{1,2})/)
  if (!match) {
    return null
  }

  const lineNumber = Number(match[1])
  if (!Number.isFinite(lineNumber)) {
    return null
  }

  return {
    lineNumber,
    lineLabel: String(lineNumber).padStart(2, "0"),
  }
}

function parseActualQty(cell: XLSX.CellObject | undefined) {
  if (!cell) {
    return null
  }

  if (typeof cell.v === "number" && Number.isFinite(cell.v)) {
    return cell.v
  }

  const text = normalizeText(cell)
  if (!text || text === "-") {
    return null
  }

  const numeric = Number(text.replaceAll(",", ""))
  if (!Number.isFinite(numeric)) {
    return null
  }

  return numeric
}

async function findLastMeaningfulInputFgRow(
  worksheet: XLSX.WorkSheet,
  maxRow: number,
  layout: ReturnType<typeof resolveLhpInputFgLayout>,
) {
  const identityColumns = layout
    ? [layout.dateCol, layout.lineCol, layout.itemNoCol, layout.descriptionCol, layout.actualQtyCol]
    : [0, 1, 2, 3, 4, 6]
  let lastMeaningfulRow = 2

  for (let rowIndex = 3; rowIndex <= maxRow; rowIndex += 1) {
    const hasMeaningfulValue = identityColumns.some((colIndex) => {
      const cell = getCell(worksheet, rowIndex, colIndex)
      const value = readFinalCellValue(cell)

      if (value === null || value === undefined) {
        return false
      }

      if (value instanceof Date) {
        return true
      }

      if (typeof value === "number") {
        return Number.isFinite(value)
      }

      if (typeof value === "boolean") {
        return true
      }

      return String(value).trim().length > 0
    })

    if (hasMeaningfulValue) {
      lastMeaningfulRow = rowIndex
    }

    if ((rowIndex + 1) % 5000 === 0) {
      await waitForYield()
    }
  }

  return lastMeaningfulRow
}

function readFinalCellValue(cell: XLSX.CellObject | undefined) {
  if (!cell) {
    return null
  }

  const raw = cell.v
  if (raw === null || raw === undefined) {
    return null
  }

  if (raw instanceof Date) {
    return raw
  }

  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : null
  }

  if (typeof raw === "string") {
    return raw
  }

  if (typeof raw === "boolean") {
    return raw
  }

  return String(raw)
}

function normalizeText(cell: XLSX.CellObject | undefined) {
  if (!cell) {
    return ""
  }

  const raw = cell.w ?? cell.v
  if (raw === null || raw === undefined) {
    return ""
  }

  return String(raw).trim()
}

async function waitForYield() {
  await new Promise<void>((resolve) => {
    window.setTimeout(resolve, 0)
  })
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

function extractLineNumber(lineLabel: string) {
  const normalized = lineLabel.trim().toUpperCase()
  const match = normalized.match(/^LINE\s*0*(\d{1,2})$/) ?? normalized.match(/^0*(\d{1,2})$/)
  if (!match) {
    return Number.MAX_SAFE_INTEGER
  }

  const parsed = Number(match[1])
  return Number.isFinite(parsed) ? parsed : Number.MAX_SAFE_INTEGER
}
