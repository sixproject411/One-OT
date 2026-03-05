import type { CellValue } from "@/features/production-flow/ui/lib/dashboard-utils"

export type EepeManualProcessingDisplayMode = "all" | "values" | "percent"
export type EepeManualRasaMode = "detail" | "total"

interface EepeManualSchema {
  lineCol: number
  rasaCol: number | null
  metricCol: number
  dataStartCol: number
  headerRows: number
}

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
  const dataStartCol = hasRasa ? 3 : 2

  return {
    lineCol,
    rasaCol,
    metricCol,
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
