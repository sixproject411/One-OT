import type { CellValue } from "@/features/production-flow/ui/lib/shared/dashboard-utils"

export interface DtOvenProcessingRow {
  dateKey: string
  line: number
  rencanaProduksiMinutes: number
  downtimeMinutes: number
  effectiveProductionMinutes: number
  downtimePercent: number
  estimationPercent: number | null
}

export const DT_OVEN_HEADER_ROW_COUNT = 5
export const DT_OVEN_DATA_START_COL = 4

export type DtOvenProcessingDisplayMode = "all" | "values" | "percent"
export type DtOvenColumnLayout = "interleaved" | "flat"

export interface DtOvenFixedColumnVisibility {
  metric: boolean
  satuan: boolean
}

export const DEFAULT_DT_OVEN_FIXED_COLUMN_VISIBILITY: DtOvenFixedColumnVisibility = {
  metric: true,
  satuan: true,
}

export interface DtOvenDateGroup {
  periodIndex: number
  dateIndexes: number[]
}

type DtOvenColumnDef =
  | { kind: "date"; dateIndex: number }
  | { kind: "period"; periodIndex: number; dateIndexes: number[] }
  | { kind: "ytd"; periodIndex: number; dateIndexes: number[] }
  | { kind: "grand"; dateIndexes: number[] }

const METRICS = [
  {
    label: "Rencana Produksi",
    unit: "mnt",
    getValue: (row: DtOvenProcessingRow) => row.rencanaProduksiMinutes,
  },
  {
    label: "Waktu Down Time",
    unit: "mnt",
    getValue: (row: DtOvenProcessingRow) => row.downtimeMinutes,
  },
  {
    label: "Jam Produksi Efektif",
    unit: "mnt",
    getValue: (row: DtOvenProcessingRow) => row.effectiveProductionMinutes,
  },
  {
    label: "% Down Time",
    unit: "%",
    getValue: (row: DtOvenProcessingRow) => row.downtimePercent,
  },
] as const

function asNumber(value: CellValue | undefined): number {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string") {
    const parsed = Number(value.replace(",", "."))
    return Number.isFinite(parsed) ? parsed : 0
  }
  return 0
}

function asDateKey(value: CellValue | undefined): string | null {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null
}

export function buildDtOvenProcessingRows(
  sourceAoa: CellValue[][],
  estimationsByLine: Record<number, number>,
): DtOvenProcessingRow[] {
  return sourceAoa.slice(1).flatMap((sourceRow) => {
    const dateKey = asDateKey(sourceRow[0])
    const line = asNumber(sourceRow[1])
    if (!dateKey || line <= 0) return []

    const rencanaProduksiMinutes = asNumber(sourceRow[2])
    const downtimeMinutes = asNumber(sourceRow[3])
    return [{
      dateKey,
      line,
      rencanaProduksiMinutes,
      downtimeMinutes,
      effectiveProductionMinutes: asNumber(sourceRow[4]),
      downtimePercent: rencanaProduksiMinutes > 0 ? downtimeMinutes / rencanaProduksiMinutes * 100 : 0,
      estimationPercent: estimationsByLine[line] ?? null,
    }]
  })
}

export function buildDtOvenDateGroups(dateKeys: string[]): DtOvenDateGroup[] {
  const groups: DtOvenDateGroup[] = []
  let currentIndexes: number[] = []

  for (const [index, dateKey] of dateKeys.entries()) {
    currentIndexes.push(index)
    const date = new Date(`${dateKey}T00:00:00Z`)
    const isSunday = date.getUTCDay() === 0
    const isLast = index === dateKeys.length - 1
    if (isSunday || isLast) {
      groups.push({ periodIndex: groups.length + 1, dateIndexes: currentIndexes })
      currentIndexes = []
    }
  }

  if (groups.length <= 5) return groups
  return [
    ...groups.slice(0, 4),
    { periodIndex: 5, dateIndexes: groups.slice(4).flatMap((group) => group.dateIndexes) },
  ]
}

function buildDtOvenColumnDefs(dateGroups: DtOvenDateGroup[], columnLayout: DtOvenColumnLayout): DtOvenColumnDef[] {
  const defs: DtOvenColumnDef[] = []
  const includedDateIndexes: number[] = []

  if (columnLayout === "flat") {
    for (const group of dateGroups) {
      for (const dateIndex of group.dateIndexes) {
        defs.push({ kind: "date", dateIndex })
        includedDateIndexes.push(dateIndex)
      }
    }
    for (const group of dateGroups) {
      defs.push({ kind: "period", periodIndex: group.periodIndex, dateIndexes: group.dateIndexes })
    }
    const ytdDateIndexes: number[] = []
    for (const group of dateGroups) {
      ytdDateIndexes.push(...group.dateIndexes)
      defs.push({ kind: "ytd", periodIndex: group.periodIndex, dateIndexes: [...ytdDateIndexes] })
    }
    defs.push({ kind: "grand", dateIndexes: includedDateIndexes })
    return defs
  }

  for (const group of dateGroups) {
    for (const dateIndex of group.dateIndexes) {
      defs.push({ kind: "date", dateIndex })
      includedDateIndexes.push(dateIndex)
    }
    defs.push({ kind: "period", periodIndex: group.periodIndex, dateIndexes: group.dateIndexes })
    defs.push({ kind: "ytd", periodIndex: group.periodIndex, dateIndexes: [...includedDateIndexes] })
  }

  defs.push({ kind: "grand", dateIndexes: includedDateIndexes })
  return defs
}

function sumValues(rows: DtOvenProcessingRow[], dateIndexes: number[], getValue: (row: DtOvenProcessingRow) => number): number {
  return dateIndexes.reduce((sum, dateIndex) => sum + getValue(rows[dateIndex]!), 0)
}

function buildDtOvenAggregateValue(
  metricIndex: number,
  lineRows: DtOvenProcessingRow[],
  dateIndexes: number[],
): number {
  if (metricIndex === 3) {
    const totalRencana = sumValues(lineRows, dateIndexes, (row) => row.rencanaProduksiMinutes)
    if (totalRencana <= 0) return 0
    return sumValues(lineRows, dateIndexes, (row) => row.downtimeMinutes) / totalRencana * 100
  }

  return sumValues(lineRows, dateIndexes, METRICS[metricIndex].getValue)
}

function formatLineLabel(line: number): string {
  return `Line ${String(line).padStart(2, "0")}`
}

function getLineNumber(value: CellValue | undefined): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value !== "string") return null
  const match = value.match(/^Line\s+(\d{1,2})$/i)
  return match ? Number(match[1]) : null
}

function mapDayCode(dateKey: string): string {
  const day = new Date(`${dateKey}T00:00:00Z`).getUTCDay()
  return ["MG", "SN", "SL", "RB", "KM", "JM", "SB"][day] ?? ""
}

function formatMonthYearHeader(dateKey: string): string {
  const date = new Date(`${dateKey}T00:00:00Z`)
  const month = ["JAN", "FEB", "MAR", "APR", "MEI", "JUN", "JUL", "AGU", "SEP", "OKT", "NOV", "DES"][date.getUTCMonth()]
  return `${month}'${String(date.getUTCFullYear()).slice(-2)}`
}

export function buildDtOvenProcessingPivotAoA(
  rows: DtOvenProcessingRow[],
  options: { cutoffDay?: number | null; totalEstimation?: number | null; columnLayout?: DtOvenColumnLayout } = {},
): CellValue[][] {
  if (rows.length === 0) return []

  const dates = [...new Set(rows.map((row) => row.dateKey))]
    .sort()
    .filter((dateKey) => {
      if (options.cutoffDay === null || options.cutoffDay === undefined) return true
      return Number(dateKey.slice(-2)) <= options.cutoffDay
    })
  if (dates.length === 0) return []

  const dateGroups = buildDtOvenDateGroups(dates)
  const columnDefs = buildDtOvenColumnDefs(dateGroups, options.columnLayout ?? "interleaved")
  const lines = [...new Set(rows.map((row) => row.line))].sort((left, right) => left - right)
  const rowByLineAndDate = new Map(rows.map((row) => [`${row.line}:${row.dateKey}`, row]))
  const dateHeaders = columnDefs.map((def) => {
    if (def.kind === "date") {
      const dateKey = dates[def.dateIndex]!
      return new Date(`${dateKey}T00:00:00Z`)
    }
    if (def.kind === "period") return `P${def.periodIndex}`
    if (def.kind === "ytd") return ""
    return "GRAND"
  })
  const dayHeaders = columnDefs.map((def) => {
    if (def.kind === "date") return mapDayCode(dates[def.dateIndex]!)
    if (def.kind === "ytd") return `YTD P${def.periodIndex}`
    return def.kind === "grand" ? "TOTAL" : ""
  })

  const titleColumnCount = DT_OVEN_DATA_START_COL + columnDefs.length
  const title1: CellValue[] = Array.from({ length: titleColumnCount }, () => "")
  const title2: CellValue[] = Array.from({ length: titleColumnCount }, () => "")
  title1[0] = "UPA WAFER"
  title2[0] = "SITE : PANDAAN"
  const categoryRow: CellValue[] = Array.from({ length: titleColumnCount }, () => "")
  categoryRow[0] = "Downtime Tidak Terencana"

  const dataRows = lines.flatMap((line) => {
    const estimation = rows.find((row) => row.line === line)?.estimationPercent ?? null
    const lineRows = dates.map((dateKey) => rowByLineAndDate.get(`${line}:${dateKey}`) ?? {
      dateKey,
      line,
      rencanaProduksiMinutes: 0,
      downtimeMinutes: 0,
      effectiveProductionMinutes: 0,
      downtimePercent: 0,
      estimationPercent: estimation,
    })
    return METRICS.map((metric, metricIndex) => [
      formatLineLabel(line),
      metric.label,
      metric.unit,
      estimation,
      ...columnDefs.map((def) => def.kind === "date"
        ? metric.getValue(lineRows[def.dateIndex]!)
        : buildDtOvenAggregateValue(metricIndex, lineRows, def.dateIndexes)),
    ])
  })
  const totalRows = dates.map((dateKey) => {
    const rowsForDate = rows.filter((row) => row.dateKey === dateKey)
    const rencanaProduksiMinutes = rowsForDate.reduce((sum, row) => sum + row.rencanaProduksiMinutes, 0)
    const downtimeMinutes = rowsForDate.reduce((sum, row) => sum + row.downtimeMinutes, 0)
    return {
      dateKey,
      line: 0,
      rencanaProduksiMinutes,
      downtimeMinutes,
      effectiveProductionMinutes: rowsForDate.reduce((sum, row) => sum + row.effectiveProductionMinutes, 0),
      downtimePercent: rencanaProduksiMinutes > 0 ? downtimeMinutes / rencanaProduksiMinutes * 100 : 0,
      estimationPercent: options.totalEstimation ?? null,
    }
  })
  const totalMetricRows = METRICS.map((metric, metricIndex) => [
    "Total",
    metric.label,
    metric.unit,
    metricIndex === METRICS.length - 1 ? options.totalEstimation ?? "" : "",
    ...columnDefs.map((def) => def.kind === "date"
      ? metric.getValue(totalRows[def.dateIndex]!)
      : buildDtOvenAggregateValue(metricIndex, totalRows, def.dateIndexes)),
  ])

  return [
    ["KPI", "", "", formatMonthYearHeader(dates[0]!), ...dateHeaders],
    ["KPI", "METRIC", "SATUAN", "ESTIMASI", ...dayHeaders],
    title1,
    title2,
    categoryRow,
    ...dataRows,
    ...totalMetricRows,
  ]
}

export function filterDtOvenProcessingDisplayMode(
  aoa: CellValue[][],
  displayMode: DtOvenProcessingDisplayMode,
): CellValue[][] {
  if (displayMode === "all" || aoa.length <= DT_OVEN_HEADER_ROW_COUNT) return aoa

  return [
    ...aoa.slice(0, DT_OVEN_HEADER_ROW_COUNT),
    ...aoa.slice(DT_OVEN_HEADER_ROW_COUNT).flatMap((row) => {
      const isPercentRow = String(row[1] ?? "") === "% Down Time"
      const keep = displayMode === "percent" ? isPercentRow : !isPercentRow
      if (!keep) return []
      return [row]
    }),
  ]
}

export function filterDtOvenProcessingPivotByLine(aoa: CellValue[][], line: number): CellValue[][] {
  return [
    ...aoa.slice(0, DT_OVEN_HEADER_ROW_COUNT),
    ...aoa.slice(DT_OVEN_HEADER_ROW_COUNT).filter((row) => row[0] === "Total" || getLineNumber(row[0]) === line),
  ]
}

export function getDtOvenVisibleColumnIndexes(
  aoa: CellValue[][],
  visibility: DtOvenFixedColumnVisibility,
): number[] {
  const columnCount = Math.max(...aoa.map((row) => row.length), 0)
  return Array.from({ length: columnCount }, (_, index) => index).filter((index) => {
    if (index === 1) return visibility.metric
    if (index === 2) return visibility.satuan
    return true
  })
}

export function applyDtOvenFixedColumnVisibility(
  aoa: CellValue[][],
  visibility: DtOvenFixedColumnVisibility,
): CellValue[][] {
  const visibleIndexes = new Set(getDtOvenVisibleColumnIndexes(aoa, visibility))
  return aoa.map((row) => row.filter((_, index) => visibleIndexes.has(index)))
}

export function buildDtOvenExportAoA(aoa: CellValue[][], dateDisplayMode: "full" | "day" | "month"): CellValue[][] {
  if (dateDisplayMode === "full") return aoa
  return aoa.map((row, rowIndex) => row.map((value) => {
    if (rowIndex !== 0) return value
    if (value instanceof Date) {
      return dateDisplayMode === "day" ? String(value.getUTCDate()) : String(value.getUTCMonth() + 1).padStart(2, "0")
    }
    if (typeof value !== "string") return value
    const dateMatch = value.match(/^(\d{2})\/(\d{2})$/)
    if (!dateMatch) return value
    return dateDisplayMode === "day" ? String(Number(dateMatch[1])) : dateMatch[2]
  }))
}

export type DtOvenRowTint = "none" | "header-light" | "header-medium" | "subtotal" | "total"
export type DtOvenCellTint = "none" | "total" | "period" | "ytd" | "grand" | "pct-zero" | "pct-good" | "pct-equal" | "pct-bad"

export function getDtOvenRowTintClass(tint: DtOvenRowTint): string {
  switch (tint) {
    case "header-light":
      return "[background-color:var(--dt-row-header-light-bg)] [color:var(--dt-row-header-light-text)]"
    case "header-medium":
      return "[background-color:var(--dt-row-header-medium-bg)] [color:var(--dt-row-header-medium-text)] font-medium"
    case "total":
      return "[background-color:var(--dt-row-total-bg)] [color:var(--dt-row-total-text)] font-semibold"
    case "subtotal":
      return "[background-color:var(--dt-row-subtotal-bg)] [color:var(--dt-row-subtotal-text)] font-medium"
    default:
      return ""
  }
}

export function getDtOvenPercentTint(actualPercent: number, estimationPercent: number | null): "pct-zero" | "pct-good" | "pct-equal" | "pct-bad" | null {
  if (Math.abs(actualPercent) < 1e-9) return "pct-zero"
  if (estimationPercent === null) return null
  if (Math.abs(actualPercent - estimationPercent) < 1e-9) return "pct-equal"
  return actualPercent > estimationPercent ? "pct-bad" : "pct-good"
}

function getAggregateColumnTint(label: string): DtOvenCellTint {
  if (/^P\d+$/i.test(label)) return "period"
  if (label.startsWith("YTD")) return "ytd"
  return label === "GRAND" ? "grand" : "none"
}

export function getDtOvenCellTint(aoa: CellValue[][], rowIndex: number, columnIndex: number): DtOvenCellTint {
  const row = aoa[rowIndex]
  const isTotalPercentRow = row?.[0] === "Total" && String(row[1] ?? "") === "% Down Time"
  if (row?.[0] === "Total" && (!isTotalPercentRow || columnIndex < DT_OVEN_DATA_START_COL)) return "total"
  if (columnIndex < DT_OVEN_DATA_START_COL) return "none"
  const headerLabel = String(aoa[0]?.[columnIndex] ?? "").trim()
  if (rowIndex < DT_OVEN_HEADER_ROW_COUNT) return getAggregateColumnTint(headerLabel)

  if (String(row?.[1] ?? "") === "% Down Time") {
    const actual = row?.[columnIndex]
    const estimation = row?.[3]
    if (typeof actual === "number" && typeof estimation === "number") {
      return getDtOvenPercentTint(actual, estimation) ?? "none"
    }
  }
  return getAggregateColumnTint(headerLabel)
}
