import * as XLSX from "xlsx-js-style"

import type { SanitizedSheetPreview, SanitizedSheetReport } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import type { EepeDayRecord } from "@/features/production-flow/model/presets/eepe-pershift-actual-extractor"
import { EEPE_ACTUAL_METRICS } from "@/features/production-flow/model/presets/eepe-pershift-actual-extractor"
import { DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG } from "@/features/production-flow/input/config"

export type EepeWeekMode = "auto" | "custom"

export interface EepeWeeklyOptions {
  mode: EepeWeekMode
  customEndDays?: number[]
}

export interface EepeMonthlyPivotLayoutOptions {
  sheetName?: string
  rowHeaderLabels?: [string, ...string[]]
  buildRowHeaderCells?: (lineLabel: string) => string[]
  includeMetricsWithoutValues?: readonly string[]
}

export const DEFAULT_EEPE_WEEKLY_OPTIONS: EepeWeeklyOptions = {
  mode: "auto",
  customEndDays: [],
}

export function buildEepeMonthlyPivotPreview(
  records: EepeDayRecord[],
  monthKey: string,
  weeklyOptions: EepeWeeklyOptions = DEFAULT_EEPE_WEEKLY_OPTIONS,
  layoutOptions: EepeMonthlyPivotLayoutOptions = {},
): SanitizedSheetPreview {
  const sheetName = layoutOptions.sheetName ?? "EEPE_PERSHIFT_MONTHLY"
  const rowHeaderLabels = layoutOptions.rowHeaderLabels ?? (["LINE", "METRIC"] as [string, ...string[]])
  const buildRowHeaderCells =
    layoutOptions.buildRowHeaderCells ??
    ((lineLabel: string) => {
      const labels = rowHeaderLabels.slice(0, Math.max(0, rowHeaderLabels.length - 1))
      if (labels.length === 0) {
        return []
      }

      const out = new Array(labels.length).fill("") as string[]
      out[0] = lineLabel
      return out
    })
  const rowHeaderPrefixSize = Math.max(0, rowHeaderLabels.length - 1)
  const includeMetricsWithoutValues = new Set(layoutOptions.includeMetricsWithoutValues ?? [])

  const { year, monthOneBased } = parseMonthKey(monthKey)
  const monthIndex = monthOneBased - 1
  const dayCount = new Date(Date.UTC(year, monthOneBased, 0)).getUTCDate()

  const dateKeys: string[] = []
  const dateValues: Date[] = []
  for (let day = 1; day <= dayCount; day += 1) {
    dateKeys.push(`${year}-${String(monthOneBased).padStart(2, "0")}-${String(day).padStart(2, "0")}`)
    dateValues.push(new Date(Date.UTC(year, monthIndex, day)))
  }

  const recordByDate = new Map<string, EepeDayRecord>()
  const lineOrder: string[] = []
  const lineSet = new Set<string>()

  records.forEach((record) => {
    if (!record.dateKey.startsWith(`${monthKey}-`)) {
      return
    }

    recordByDate.set(record.dateKey, record)
    record.lineOrder.forEach((line) => {
      if (!lineSet.has(line)) {
        lineSet.add(line)
        lineOrder.push(line)
      }
    })
  })

  const dateGroups = buildEepeDateGroups(dateValues, normalizeEepeWeeklyOptions(weeklyOptions))
  const columnDefs = buildEepeColumnDefs(dateValues, dateGroups, rowHeaderLabels.length)

  const markers = DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.markers
  const headerRow: Array<string | Date> = [markers.tgl.primary, ...new Array(rowHeaderPrefixSize).fill("")]
  const dayRow: string[] = [markers.hari.primary, ...new Array(rowHeaderPrefixSize).fill("")]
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

  for (const lineLabel of lineOrder) {
    for (const metric of EEPE_ACTUAL_METRICS) {
      const valuesByDate = dateKeys.map((dateKey) => {
        const record = recordByDate.get(dateKey)
        if (!record) {
          return null
        }

        const lineMap = record.values.get(lineLabel)
        const value = lineMap?.get(metric) ?? null
        return typeof value === "number" && Number.isFinite(value) ? value : null
      })

      const hasAnyValue = valuesByDate.some((value) => typeof value === "number")
      if (!hasAnyValue && !includeMetricsWithoutValues.has(metric)) {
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

      dataRows.push([...buildRowHeaderCells(lineLabel), metric, ...computedCells])
    }
  }

  const aoa = [headerRow, dayRow, itemHeaderRow, ...dataRows]
  const worksheet = XLSX.utils.aoa_to_sheet(aoa, { cellDates: true })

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
    visibleRows,
    visibleCols,
    report,
  }
}

interface EepeDateGroup {
  periodIndex: number
  dateIndexes: number[]
}

type EepeColDef =
  | { kind: "date"; outCol: number; date: Date; dateIndex: number; periodIndex: number }
  | { kind: "period"; outCol: number; periodIndex: number }
  | { kind: "ytd"; outCol: number; periodIndex: number }
  | { kind: "grand"; outCol: number }

function buildEepeDateGroups(dateValues: Date[], weeklyOptions: EepeWeeklyOptions) {
  if (dateValues.length === 0) {
    return [] as EepeDateGroup[]
  }

  if (weeklyOptions.mode === "custom") {
    return buildCustomEepeDateGroups(dateValues, weeklyOptions.customEndDays ?? [])
  }

  const groups: EepeDateGroup[] = []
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

  return ensureMaxFiveEepePeriods(groups)
}

function buildCustomEepeDateGroups(dateValues: Date[], customEndDays: number[]) {
  if (dateValues.length === 0) {
    return [] as EepeDateGroup[]
  }

  const maxDay = dateValues[dateValues.length - 1]?.getUTCDate() ?? 1
  const cutoffs = [...customEndDays.filter((day) => day >= 1 && day < maxDay), maxDay]
  const groups: EepeDateGroup[] = []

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

  return ensureMaxFiveEepePeriods(groups)
}

function ensureMaxFiveEepePeriods(groups: EepeDateGroup[]) {
  if (groups.length <= 5) {
    return groups
  }

  const compact = groups.slice(0, 4)
  const mergedLastIndexes = groups.slice(4).flatMap((group) => group.dateIndexes)
  compact.push({ periodIndex: 5, dateIndexes: mergedLastIndexes })
  return compact
}

function buildEepeColumnDefs(
  dateValues: Date[],
  dateGroups: EepeDateGroup[],
  rowHeaderColumnCount: number,
) {
  const defs: EepeColDef[] = []
  let outCol = rowHeaderColumnCount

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

function normalizeEepeWeeklyOptions(options: EepeWeeklyOptions): EepeWeeklyOptions {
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
