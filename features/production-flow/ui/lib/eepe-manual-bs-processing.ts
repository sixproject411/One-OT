import type { CellValue } from "@/features/production-flow/ui/lib/dashboard-utils"

export type EepeManualProcessingDisplayMode = "all" | "values" | "percent"
export type EepeManualRasaMode = "detail" | "total"
export type EepeManualEstimationMode = "total" | "per-metric"

interface EepeManualSchema {
  lineCol: number
  rasaCol: number | null
  metricCol: number
  estimasiCol: number | null
  dataStartCol: number
  headerRows: number
}

interface EepeManualBaselineLine {
  total: number
  metricProfile: Record<string, number>
}

export type EepeManualLineTotals = Record<string, number>
export type EepeManualMetricsByLine = Record<string, Partial<Record<string, number>>>

const HEADER_ROWS = 3
const PERCENT_METRIC_ORDER = [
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
]

const VALUE_METRIC_ORDER = [...PERCENT_METRIC_ORDER, "INPUT", "OUTPUT"]
const BS_METRICS = new Set(PERCENT_METRIC_ORDER)
const VALUE_METRIC_SET = new Set(VALUE_METRIC_ORDER)
const PERCENT_COMPONENT_METRICS = PERCENT_METRIC_ORDER.filter((metric) => metric !== "TOTAL BS")

const EEPE_MANUAL_BASELINE_BY_LINE: Record<string, EepeManualBaselineLine> = {
  "09": {
    total: 15,
    metricProfile: {
      "BS Adonan": 0.25,
      "BS Cream": 0.25,
      "Co Product 1": 1,
      "BS Oven Basah": 2,
      "Co Product Book": 2,
      "Co Product Cutting": 2.3,
      "Co Product Baik Cutting": 3.9,
      "BS Bubuk": 1,
      "Co Product Baik Packing": 2.5,
      "BS Lantai": 1.4,
      "BS Uji Bocor": 0.1,
      "BS Overweight": 2.3,
      "BS Proses": 1,
      "TOTAL BS": 15,
    },
  },
  "18": {
    total: 21,
    metricProfile: {
      "BS Adonan": 0.2,
      "BS Cream": 0.35,
      "Co Product 1": 1.4,
      "BS Oven Basah": 3.2,
      "Co Product Book": 2.5,
      "Co Product Cutting": 3.5,
      "Co Product Baik Cutting": 2.5,
      "BS Bubuk": 0.75,
      "Co Product Baik Packing": 2,
      "BS Lantai": 1.5,
      "BS Uji Bocor": 0.1,
      "BS Overweight": 2,
      "BS Proses": 1,
      "TOTAL BS": 21,
    },
  },
  "19": {
    total: 15,
    metricProfile: {
      "BS Adonan": 0.2,
      "BS Cream": 0.2,
      "Co Product 1": 0.75,
      "BS Oven Basah": 1.4,
      "Co Product Book": 1,
      "Co Product Cutting": 1.4,
      "Co Product Baik Cutting": 1,
      "BS Bubuk": 0.3,
      "Co Product Baik Packing": 0.75,
      "BS Lantai": 0.5,
      "BS Uji Bocor": 0.1,
      "BS Overweight": 0.59,
      "BS Proses": 0.82,
      "TOTAL BS": 15,
    },
  },
  "20": {
    total: 12.01,
    metricProfile: {
      "BS Adonan": 0.2,
      "BS Cream": 0.2,
      "Co Product 1": 1,
      "BS Oven Basah": 3.6,
      "Co Product Book": 1.5,
      "Co Product Cutting": 2.7,
      "Co Product Baik Cutting": 1.2,
      "BS Bubuk": 0.5,
      "Co Product Baik Packing": 1,
      "BS Lantai": 0.7,
      "BS Uji Bocor": 0.1,
      "BS Overweight": 1.3,
      "BS Proses": 1,
      "TOTAL BS": 12.01,
    },
  },
  "21": {
    total: 14,
    metricProfile: {
      "BS Adonan": 0.2,
      "BS Cream": 0.2,
      "Co Product 1": 1.3,
      "BS Oven Basah": 3,
      "Co Product Book": 1.5,
      "Co Product Cutting": 2.4,
      "Co Product Baik Cutting": 1.5,
      "BS Bubuk": 0.5,
      "Co Product Baik Packing": 1,
      "BS Lantai": 0.5,
      "BS Uji Bocor": 0.1,
      "BS Overweight": 0.8,
      "BS Proses": 1,
      "TOTAL BS": 14,
    },
  },
  "22": {
    total: 15.3,
    metricProfile: {
      "BS Adonan": 0.2,
      "BS Cream": 0.2,
      "Co Product 1": 0.8,
      "BS Oven Basah": 2.9,
      "Co Product Book": 1.5,
      "Co Product Cutting": 2.5,
      "Co Product Baik Cutting": 1.55,
      "BS Bubuk": 0.5,
      "Co Product Baik Packing": 1,
      "BS Lantai": 0.75,
      "BS Uji Bocor": 0.1,
      "BS Overweight": 1,
      "BS Proses": 1,
      "TOTAL BS": 15.3,
    },
  },
  "23": {
    total: 12.7,
    metricProfile: {
      "BS Adonan": 0.2,
      "BS Cream": 0.2,
      "Co Product 1": 1,
      "BS Oven Basah": 2.7,
      "Co Product Book": 1.63,
      "Co Product Cutting": 2.3,
      "Co Product Baik Cutting": 1.63,
      "BS Bubuk": 0.75,
      "Co Product Baik Packing": 1.24,
      "BS Lantai": 0.75,
      "BS Uji Bocor": 0.1,
      "BS Overweight": 1.5,
      "BS Proses": 1,
      "TOTAL BS": 12.7,
    },
  },
  "24": {
    total: 11.2,
    metricProfile: {
      "BS Adonan": 0.2,
      "BS Cream": 0.2,
      "Co Product 1": 1,
      "BS Oven Basah": 2.7,
      "Co Product Book": 1.5,
      "Co Product Cutting": 2.3,
      "Co Product Baik Cutting": 1.5,
      "BS Bubuk": 0.75,
      "Co Product Baik Packing": 1.24,
      "BS Lantai": 0.75,
      "BS Uji Bocor": 0.1,
      "BS Overweight": 1.5,
      "BS Proses": 1,
      "TOTAL BS": 11.2,
    },
  },
}

const EEPE_MANUAL_LINE_ORDER = Object.keys(EEPE_MANUAL_BASELINE_BY_LINE)

function parseNumericValue(raw: CellValue): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : null
  }

  if (typeof raw !== "string") {
    return null
  }

  const compact = raw.trim().replace(/\s+/g, "")
  if (!compact) return null

  const hasDot = compact.includes(".")
  const hasComma = compact.includes(",")

  let normalized = compact
  if (hasDot && hasComma) {
    normalized = compact.replace(/\./g, "").replace(/,/g, ".")
  } else if (hasComma && !hasDot) {
    normalized = compact.replace(/,/g, ".")
  } else {
    normalized = compact.replace(/,/g, "")
  }

  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

function formatCalculatedPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return ""
  return `${value.toFixed(2)}%`
}

function calculatePercent(numerator: number | null, denominator: number | null): number | null {
  if (numerator === null || denominator === null) return null
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator)) return null
  if (Math.abs(denominator) < 1e-9) return null
  return (numerator / denominator) * 100
}

function normalizeText(value: CellValue): string {
  return String(value ?? "").trim().toUpperCase().replace(/\s+/g, " ")
}

function isPercentMetric(metricLabel: string) {
  return metricLabel.trim().endsWith("(%)")
}

export function resolveEepeManualSchema(aoa: CellValue[][]): EepeManualSchema {
  const header = aoa[2] ?? []
  const lineCol = 0
  const hasRasa = normalizeText(header[1]) === "RASA"
  const rasaCol = hasRasa ? 1 : null
  const metricCol = hasRasa ? 2 : 1
  const estimasiColCandidate = metricCol + 1
  const hasEstimasi = normalizeText(header[estimasiColCandidate]) === "ESTIMASI"
  const estimasiCol = hasEstimasi ? estimasiColCandidate : null
  const dataStartCol = (estimasiCol ?? metricCol) + 1

  return {
    lineCol,
    rasaCol,
    metricCol,
    estimasiCol,
    dataStartCol,
    headerRows: HEADER_ROWS,
  }
}

function buildLineRasaKey(row: CellValue[], schema: EepeManualSchema) {
  const line = String(row[schema.lineCol] ?? "").trim()
  const rasa = schema.rasaCol === null ? "TOTAL" : String(row[schema.rasaCol] ?? "").trim() || "TOTAL"
  return `${line}|${rasa.toUpperCase()}`
}

export function injectEepeManualPercentRows(aoa: CellValue[][]): CellValue[][] {
  if (aoa.length <= HEADER_ROWS) {
    return aoa.map((row) => row.slice())
  }

  const schema = resolveEepeManualSchema(aoa)
  const nextAoa: CellValue[][] = aoa.slice(0, schema.headerRows).map((row) => row.slice())
  const inputRowByLineRasa = new Map<string, CellValue[]>()

  for (let rowIndex = schema.headerRows; rowIndex < aoa.length; rowIndex += 1) {
    const row = aoa[rowIndex] ?? []
    const metric = String(row[schema.metricCol] ?? "").trim()
    if (metric === "INPUT") {
      inputRowByLineRasa.set(buildLineRasaKey(row, schema), row)
    }
  }

  const flushGroup = (groupRows: CellValue[][]) => {
    if (groupRows.length === 0) {
      return
    }

    const metricRowMap = new Map<string, CellValue[]>()
    const fallbackRows: CellValue[][] = []

    groupRows.forEach((groupRow) => {
      const metric = String(groupRow[schema.metricCol] ?? "").trim()
      if (!metric || isPercentMetric(metric)) {
        return
      }

      if (VALUE_METRIC_SET.has(metric) && !metricRowMap.has(metric)) {
        metricRowMap.set(metric, groupRow)
      } else {
        fallbackRows.push(groupRow)
      }
    })

    VALUE_METRIC_ORDER.forEach((metric) => {
      const row = metricRowMap.get(metric)
      if (row) {
        nextAoa.push(row.slice())
      }
    })

    fallbackRows.forEach((row) => {
      nextAoa.push(row.slice())
    })

    const firstRow = groupRows[0]
    const inputRow = inputRowByLineRasa.get(buildLineRasaKey(firstRow, schema))

    PERCENT_METRIC_ORDER.forEach((metric) => {
      const sourceRow = metricRowMap.get(metric)
      if (!sourceRow || !BS_METRICS.has(metric)) {
        return
      }

      const rowLength = Math.max(sourceRow.length, inputRow?.length ?? 0)
      const percentRow = Array.from<CellValue>({ length: rowLength }).fill("")
      percentRow[schema.lineCol] = sourceRow[schema.lineCol] ?? ""
      if (schema.rasaCol !== null) {
        percentRow[schema.rasaCol] = sourceRow[schema.rasaCol] ?? ""
      }
      percentRow[schema.metricCol] = `${metric} (%)`

      for (let colIndex = schema.dataStartCol; colIndex < rowLength; colIndex += 1) {
        const numerator = parseNumericValue(sourceRow[colIndex] ?? null)
        const denominator = parseNumericValue(inputRow?.[colIndex] ?? null)
        percentRow[colIndex] = formatCalculatedPercent(calculatePercent(numerator, denominator))
      }

      nextAoa.push(percentRow)
    })
  }

  let currentGroupKey: string | null = null
  let currentGroupRows: CellValue[][] = []

  for (let rowIndex = schema.headerRows; rowIndex < aoa.length; rowIndex += 1) {
    const row = aoa[rowIndex] ?? []
    const groupKey = buildLineRasaKey(row, schema)

    if (currentGroupKey === null) {
      currentGroupKey = groupKey
    }

    if (groupKey !== currentGroupKey) {
      flushGroup(currentGroupRows)
      currentGroupRows = []
      currentGroupKey = groupKey
    }

    currentGroupRows.push(row)
  }

  flushGroup(currentGroupRows)

  return nextAoa
}

function roundTo2(value: number) {
  return Math.round(value * 100) / 100
}

function formatEstimation(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return ""
  }
  return `${value.toFixed(2)}%`
}

function getMetricShare(lineLabel: string, metric: string): number | null {
  const baseline = EEPE_MANUAL_BASELINE_BY_LINE[lineLabel]
  if (!baseline) return null
  if (metric === "TOTAL BS") return 1

  const numerator = baseline.metricProfile[metric]
  if (typeof numerator !== "number" || !Number.isFinite(numerator) || numerator <= 0) {
    return null
  }

  const denominator = PERCENT_COMPONENT_METRICS.reduce((sum, name) => {
    const value = baseline.metricProfile[name]
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return sum
    return sum + value
  }, 0)

  if (denominator <= 0) return null
  return numerator / denominator
}

export function getDefaultEepeManualLineTotals(): EepeManualLineTotals {
  const totals: EepeManualLineTotals = {}
  EEPE_MANUAL_LINE_ORDER.forEach((lineLabel) => {
    const baseline = EEPE_MANUAL_BASELINE_BY_LINE[lineLabel]
    if (baseline) {
      totals[lineLabel] = baseline.total
    }
  })
  return totals
}

export function getEepeManualLineOrder() {
  return [...EEPE_MANUAL_LINE_ORDER].sort((a, b) => {
    const na = Number(a)
    const nb = Number(b)
    if (Number.isFinite(na) && Number.isFinite(nb)) {
      return na - nb
    }
    return a.localeCompare(b, undefined, { numeric: true })
  })
}

export function getEepeManualEstimationMetricOrder() {
  return [...PERCENT_COMPONENT_METRICS]
}

export function getDefaultEepeManualMetricsByLine(): EepeManualMetricsByLine {
  const metricsByLine: EepeManualMetricsByLine = {}
  EEPE_MANUAL_LINE_ORDER.forEach((lineLabel) => {
    const baseline = EEPE_MANUAL_BASELINE_BY_LINE[lineLabel]
    if (!baseline) return
    metricsByLine[lineLabel] = {}
    PERCENT_COMPONENT_METRICS.forEach((metric) => {
      const value = baseline.metricProfile[metric]
      if (typeof value === "number" && Number.isFinite(value)) {
        metricsByLine[lineLabel][metric] = value
      }
    })
  })
  return metricsByLine
}

export function injectEepeManualEstimasiColumn(
  aoa: CellValue[][],
  totalsByLine: EepeManualLineTotals,
  mode: EepeManualEstimationMode,
  metricsByLine: EepeManualMetricsByLine,
): { aoa: CellValue[][]; missingBaselineLines: string[] } {
  if (aoa.length === 0) {
    return { aoa: [], missingBaselineLines: [] }
  }

  const schema = resolveEepeManualSchema(aoa)
  const insertCol = schema.metricCol + 1
  const sourceDataStart = schema.dataStartCol
  const missingBaseline = new Set<string>()

  const out = aoa.map((sourceRow, rowIndex) => {
    const row = sourceRow.slice()
    row.splice(insertCol, 0, "")

    if (rowIndex === 2) {
      row[insertCol] = "Estimasi"
      return row
    }

    if (rowIndex < schema.headerRows) {
      return row
    }

    const lineLabel = String(sourceRow[schema.lineCol] ?? "").trim().padStart(2, "0")
    const rasa =
      schema.rasaCol === null
        ? "TOTAL"
        : String(sourceRow[schema.rasaCol] ?? "").trim().toUpperCase() || "TOTAL"
    const metric = String(sourceRow[schema.metricCol] ?? "").trim()
    const baseMetric = metric.endsWith(" (%)") ? metric.slice(0, -4).trim() : metric
    const isPercentRow = metric.endsWith(" (%)")

    if (!isPercentRow || rasa !== "TOTAL" || !BS_METRICS.has(baseMetric)) {
      return row
    }

    const fallbackTotal = EEPE_MANUAL_BASELINE_BY_LINE[lineLabel]?.total
    const targetTotal = totalsByLine[lineLabel] ?? fallbackTotal ?? null

    if (mode === "per-metric") {
      const lineMetrics = metricsByLine[lineLabel] ?? {}
      if (baseMetric === "TOTAL BS") {
        const totalFromMetrics = PERCENT_COMPONENT_METRICS.reduce((sum, metricName) => {
          const value = lineMetrics[metricName]
          if (typeof value !== "number" || !Number.isFinite(value)) return sum
          return sum + value
        }, 0)
        row[insertCol] = totalFromMetrics > 0 ? formatEstimation(roundTo2(totalFromMetrics)) : ""
        return row
      }

      const metricValue = lineMetrics[baseMetric]
      row[insertCol] =
        typeof metricValue === "number" && Number.isFinite(metricValue) ? formatEstimation(roundTo2(metricValue)) : ""
      return row
    }

    const metricShare = getMetricShare(lineLabel, baseMetric)

    if (targetTotal === null || !Number.isFinite(targetTotal) || metricShare === null) {
      if (!EEPE_MANUAL_BASELINE_BY_LINE[lineLabel]) {
        missingBaseline.add(lineLabel)
      }
      row[insertCol] = ""
      return row
    }

    const estimationValue = roundTo2(targetTotal * metricShare)
    row[insertCol] = formatEstimation(estimationValue)

    for (let colIndex = sourceDataStart; colIndex < sourceRow.length; colIndex += 1) {
      const sourceValue = sourceRow[colIndex]
      if (sourceValue === null || sourceValue === undefined || sourceValue === "") {
        row[colIndex + 1] = ""
      }
    }

    return row
  })

  return {
    aoa: out,
    missingBaselineLines: Array.from(missingBaseline).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
  }
}

export function filterEepeManualRows(
  aoa: CellValue[][],
  hideEmpty: boolean,
  displayMode: EepeManualProcessingDisplayMode,
  rasaMode: EepeManualRasaMode,
): CellValue[][] {
  const schema = resolveEepeManualSchema(aoa)

  return aoa.filter((row, rowIndex) => {
    if (rowIndex < schema.headerRows) return true
    if (!row) return false

    const metric = String(row[schema.metricCol] ?? "").trim()
    const isPercentRow = isPercentMetric(metric)

    if (displayMode === "values" && isPercentRow) return false
    if (displayMode === "percent" && !isPercentRow) return false

    if (rasaMode === "total" && schema.rasaCol !== null) {
      const rasa = String(row[schema.rasaCol] ?? "").trim().toUpperCase()
      if (rasa !== "TOTAL") return false
    }

    if (hideEmpty) {
      for (let col = schema.dataStartCol; col < row.length; col += 1) {
        const value = row[col]
        if (value !== null && value !== undefined && value !== "" && value !== 0) return true
      }
      return false
    }

    return true
  })
}
