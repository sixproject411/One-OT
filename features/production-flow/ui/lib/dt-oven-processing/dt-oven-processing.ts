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
export const DT_OVEN_DATA_START_COL = 3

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

export function buildDtOvenProcessingPivotAoA(
  rows: DtOvenProcessingRow[],
  options: { cutoffDay?: number | null } = {},
): CellValue[][] {
  if (rows.length === 0) return []

  const dates = [...new Set(rows.map((row) => row.dateKey))]
    .sort()
    .filter((dateKey) => {
      if (options.cutoffDay === null || options.cutoffDay === undefined) return true
      return Number(dateKey.slice(-2)) <= options.cutoffDay
    })
  if (dates.length === 0) return []

  const lines = [...new Set(rows.map((row) => row.line))].sort((left, right) => left - right)
  const rowByLineAndDate = new Map(rows.map((row) => [`${row.line}:${row.dateKey}`, row]))
  const dateHeaders = dates.map((dateKey) => `${dateKey.slice(-2)}/${dateKey.slice(5, 7)}`)
  const monthHeaders = dates.map((dateKey) => dateKey.slice(0, 7))
  const dayHeaders = dates.map((dateKey) => Number(dateKey.slice(-2)))

  const titleColumnCount = 4 + dates.length
  const title1: CellValue[] = Array.from({ length: titleColumnCount }, () => "")
  const title2: CellValue[] = Array.from({ length: titleColumnCount }, () => "")
  title1[3] = "DOWN TIME OVEN"
  title2[3] = "SITE: PANDAAN"

  const dataRows = lines.flatMap((line) => {
    const estimation = rows.find((row) => row.line === line)?.estimationPercent ?? null
    return METRICS.map((metric, metricIndex) => [
      metricIndex === 0 ? line : "",
      metric.label,
      metric.unit,
      estimation,
      ...dates.map((dateKey) => metric.getValue(rowByLineAndDate.get(`${line}:${dateKey}`) ?? {
        dateKey,
        line,
        rencanaProduksiMinutes: 0,
        downtimeMinutes: 0,
        effectiveProductionMinutes: 0,
        downtimePercent: 0,
        estimationPercent: estimation,
      })),
    ])
  })

  return [
    ["Line", "Metric", "Satuan", "Estimasi", ...dateHeaders],
    ["", "", "", "", ...monthHeaders],
    title1,
    title2,
    ["", "", "", "", ...dayHeaders],
    ...dataRows,
  ]
}

export type DtOvenRowTint = "none" | "header-light" | "header-medium" | "subtotal" | "total"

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

export function getDtOvenPercentTint(actualPercent: number, estimationPercent: number | null): "pct-good" | "pct-bad" | null {
  if (estimationPercent === null) return null
  return actualPercent > estimationPercent ? "pct-bad" : "pct-good"
}
