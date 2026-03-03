import * as XLSX from "xlsx-js-style"

import {
  type SanitizedSheetPreview,
  type SanitizedSheetReport,
} from "@/features/production-flow/model/xlsx-preview-sanitizer"

import {
  REKAP_BS_SHEET,
  BP_TOTAL_ITEMS,
  BP_GRAMASI_ITEMS,
  BP_TOTAL_ITEM_LOOKUP,
  BP_GRAMASI_ITEM_LOOKUP,
  BULANAN_SHEET,
  BULANAN_TITLE,
  LABEL_COL,
  UNIT_COL,
  normalizeItemLabel,
  type BpBlockRowData,
  type BpLineBlock,
  type BpDateGroup,
  type BpPivotColDef,
  forceFullVisibleRange,
  getBpRekapBsCellValue,
  getBpRekapBsCellValueByAddress,
  collectLineBlocks,
  buildSelectedDayNumbers,
  buildBpDateGroups,
  buildBpColumnDefs,
  normalizeWeeklyOptions,
  isPercentMetricRow,
  parseMetricLabel,
  buildBpPlaceholderRowData,
  parseNumericValue,
  formatRatioPercent,
  toNullableNumber,
  readCellDisplay,
  readString,
  parseMonthKey,
  mapDayCode,
  findSheetName,
} from "./bp-rekap-bs-helpers"

export type { BpWeekMode, BpWeeklyOptions, BpRekapBsPreviewTableModel } from "./bp-rekap-bs-helpers"
export { DEFAULT_BP_WEEKLY_OPTIONS } from "./bp-rekap-bs-helpers"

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

interface ApplyBpRekapBsPresetResult {
  previewsBySheet: Record<string, SanitizedSheetPreview>
  defaultSheetName: string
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
  monthKey: string,
  weeklyOptions: import("./bp-rekap-bs-helpers").BpWeeklyOptions = { mode: "auto", customEndDays: [] }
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
  const dateGroups = buildBpDateGroups(dateValues, normalizeWeeklyOptions(weeklyOptions))
  const columnDefs = buildBpColumnDefs(dateValues, dateGroups)

  const headerRow: Array<string | Date> = ["TGL", "", "", ""]
  const dayRow: string[] = ["HARI", "", "", ""]
  const itemHeaderRow: string[] = ["LINE", "SAT", "INFO", "ITEM"]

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

    headerRow.push("GRAND")
    dayRow.push("TOTAL")
    itemHeaderRow.push("")
  }

  const dataRows: Array<Array<string | number | Date | boolean | null>> = []

  for (const block of lineBlocks) {
    const blockRows: BpBlockRowData[] = []
    const totalRowByLabel = new Map<string, BpBlockRowData>()
    const gramasiRowByLabel = new Map<string, BpBlockRowData>()
    const pakaiByKey = new Map<string, BpBlockRowData>()
    const bsByKey = new Map<string, BpBlockRowData>()
    let section: "total" | "gramasi" = "total"

    for (let row = block.dataStartRow; row <= block.dataEndRow; row += 1) {
      const itemLabel = readCellDisplay(worksheet, row, LABEL_COL)
      const normalizedItemLabel = normalizeItemLabel(itemLabel)
      if (normalizedItemLabel === "PER GRAMASI") {
        section = "gramasi"
        continue
      }

      if (
        section === "total" &&
        !BP_TOTAL_ITEM_LOOKUP.has(normalizedItemLabel)
      ) {
        continue
      }
      if (
        section === "gramasi" &&
        !BP_GRAMASI_ITEM_LOOKUP.has(normalizedItemLabel)
      ) {
        continue
      }

      const sat = readCellDisplay(worksheet, row, UNIT_COL)
      const metricMeta = parseMetricLabel(itemLabel)

      const dayValuesByIndex = selectedDayNumbers.map((day) => {
        const sourceCol = block.dayColByNumber.get(day)
        if (sourceCol === undefined) {
          return null
        }

        return getBpRekapBsCellValueByAddress(worksheet, row, sourceCol)
      })

      const grandRaw = block.totalCol !== null ? getBpRekapBsCellValueByAddress(worksheet, row, block.totalCol) : null
      const hasDailyValue = dayValuesByIndex.some((value) => value !== null)
      if (!itemLabel && !sat && !hasDailyValue && grandRaw === null) {
        continue
      }

      const isPercentRow = isPercentMetricRow(itemLabel, sat)
      const periodNumericTotals = new Map<number, number>()
      const ytdNumericTotals = new Map<number, number>()
      let ytdRunning = 0
      for (const group of dateGroups) {
        const periodSum = group.dateIndexes.reduce((acc, dateIndex) => {
          const numeric = parseNumericValue(dayValuesByIndex[dateIndex])
          return numeric === null ? acc : acc + numeric
        }, 0)

        ytdRunning += periodSum
        periodNumericTotals.set(group.periodIndex, periodSum)
        ytdNumericTotals.set(group.periodIndex, ytdRunning)
      }

      const grandNumericTotal =
        parseNumericValue(grandRaw) ??
        dayValuesByIndex.reduce((acc, value) => {
          const numeric = parseNumericValue(value)
          return numeric === null ? acc : acc + numeric
        }, 0)

      const rowData: BpBlockRowData = {
        rowIndex: row,
        itemLabel,
        sat,
        isPercentRow,
        metricKey: metricMeta?.key ?? null,
        metricKind: metricMeta?.kind ?? null,
        dayValuesByIndex,
        periodNumericTotals,
        ytdNumericTotals,
        grandNumericTotal,
        grandRaw,
      }

      if (rowData.metricKey && rowData.metricKind === "pakai") {
        pakaiByKey.set(rowData.metricKey, rowData)
      }

      if (rowData.metricKey && rowData.metricKind === "bs") {
        bsByKey.set(rowData.metricKey, rowData)
      }

      blockRows.push(rowData)
      if (section === "total" && !totalRowByLabel.has(normalizedItemLabel)) {
        totalRowByLabel.set(normalizedItemLabel, rowData)
      }
      if (section === "gramasi" && !gramasiRowByLabel.has(normalizedItemLabel)) {
        gramasiRowByLabel.set(normalizedItemLabel, rowData)
      }
    }

    const orderedRowData = [
      ...BP_TOTAL_ITEMS.map((label) => {
        const normalized = normalizeItemLabel(label)
        const existing = totalRowByLabel.get(normalized)
        return {
          info: "Total",
          rowData: existing ? { ...existing, itemLabel: label } : buildBpPlaceholderRowData(label, selectedDayNumbers.length),
        }
      }),
      ...BP_GRAMASI_ITEMS.map((label) => {
        const normalized = normalizeItemLabel(label)
        const existing = gramasiRowByLabel.get(normalized)
        return {
          info: "Per Gramasi",
          rowData: existing ? { ...existing, itemLabel: label } : buildBpPlaceholderRowData(label, selectedDayNumbers.length),
        }
      }),
    ]

    for (const { rowData, info } of orderedRowData) {
      const periodCells = new Map<number, string | number | null>()
      const ytdCells = new Map<number, string | number | null>()
      let grand: string | number | null = null
      let resolvedDayValues: Array<string | number | Date | boolean | null> = rowData.dayValuesByIndex

      if (rowData.isPercentRow && rowData.metricKey) {
        const pairedPakai = pakaiByKey.get(rowData.metricKey)
        const pairedBs = bsByKey.get(rowData.metricKey)

        if (pairedPakai && pairedBs) {
          // Compute daily Persentase: BS / (Pakai + BS) * 100
          resolvedDayValues = rowData.dayValuesByIndex.map((_, i) => {
            const pakaiVal = Number(pairedPakai.dayValuesByIndex[i] ?? 0) || 0
            const bsVal = Number(pairedBs.dayValuesByIndex[i] ?? 0) || 0
            return formatRatioPercent(bsVal, pakaiVal + bsVal)
          })

          for (const group of dateGroups) {
            const bsPeriod = pairedBs.periodNumericTotals.get(group.periodIndex) ?? 0
            const pakaiPeriod = pairedPakai.periodNumericTotals.get(group.periodIndex) ?? 0
            const bsYtd = pairedBs.ytdNumericTotals.get(group.periodIndex) ?? 0
            const pakaiYtd = pairedPakai.ytdNumericTotals.get(group.periodIndex) ?? 0

            periodCells.set(group.periodIndex, formatRatioPercent(bsPeriod, pakaiPeriod + bsPeriod))
            ytdCells.set(group.periodIndex, formatRatioPercent(bsYtd, pakaiYtd + bsYtd))
          }

          grand = formatRatioPercent(
            pairedBs.grandNumericTotal,
            pairedPakai.grandNumericTotal + pairedBs.grandNumericTotal
          )
        } else {
          resolvedDayValues = rowData.dayValuesByIndex.map(() => null)
          for (const group of dateGroups) {
            periodCells.set(group.periodIndex, null)
            ytdCells.set(group.periodIndex, null)
          }
          grand = null
        }
      } else {
        for (const group of dateGroups) {
          const periodSum = rowData.periodNumericTotals.get(group.periodIndex) ?? 0
          const ytdSum = rowData.ytdNumericTotals.get(group.periodIndex) ?? 0
          periodCells.set(group.periodIndex, toNullableNumber(periodSum))
          ytdCells.set(group.periodIndex, toNullableNumber(ytdSum))
        }

        grand = toNullableNumber(rowData.grandNumericTotal)
      }

      const computedCells: Array<string | number | Date | boolean | null> = []
      for (const colDef of columnDefs) {
        if (colDef.kind === "date") {
          computedCells.push(resolvedDayValues[colDef.dateIndex] ?? null)
          continue
        }

        if (colDef.kind === "period") {
          computedCells.push(periodCells.get(colDef.periodIndex) ?? null)
          continue
        }

        if (colDef.kind === "ytd") {
          computedCells.push(ytdCells.get(colDef.periodIndex) ?? null)
          continue
        }

        computedCells.push(grand)
      }

      dataRows.push([
        block.lineLabel || null,
        rowData.sat || null,
        info,
        rowData.itemLabel || null,
        ...computedCells,
      ])
    }
  }

  const aoa = [headerRow, dayRow, itemHeaderRow, ...dataRows]
  const pivotWorksheet = XLSX.utils.aoa_to_sheet(aoa, { cellDates: true })

  const TGL_ROW_INDEX = 0
  for (const colDef of columnDefs) {
    if (colDef.kind !== "date") {
      continue
    }

    const address = XLSX.utils.encode_cell({ r: TGL_ROW_INDEX, c: colDef.outCol })
    pivotWorksheet[address] = {
      ...(pivotWorksheet[address] ?? {}),
      t: "d",
      v: colDef.date,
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

export function buildBpRekapBsPreviewTableModel(preview: SanitizedSheetPreview): import("./bp-rekap-bs-helpers").BpRekapBsPreviewTableModel {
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
