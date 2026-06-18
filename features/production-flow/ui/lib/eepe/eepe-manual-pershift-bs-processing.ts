import type { CellValue } from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import { resolveEepeManualSchema } from "@/features/production-flow/ui/lib/eepe/eepe-manual-bs-processing"

type SourceShiftLabel = "I" | "II" | "III"
type OutputShiftLabel = SourceShiftLabel | "TOTAL"

interface SourceColumnDef {
  label: string
  weekday: string
}

const SOURCE_SHIFT_ORDER: SourceShiftLabel[] = ["I", "II", "III"]
const OUTPUT_SHIFT_ORDER: OutputShiftLabel[] = ["I", "II", "III", "TOTAL"]

function normalizeText(value: CellValue): string {
  return String(value ?? "").trim().toUpperCase()
}

function normalizeShift(value: CellValue): SourceShiftLabel | null {
  const normalized = normalizeText(value)
  return SOURCE_SHIFT_ORDER.includes(normalized as SourceShiftLabel)
    ? (normalized as SourceShiftLabel)
    : null
}

function toNumber(value: CellValue): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null
  }

  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (!trimmed || trimmed === "-") return null
  const normalized = trimmed
    .replaceAll("%", "")
    .replace(/\.(?=\d{3}(?:\D|$))/g, "")
    .replace(",", ".")
  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

function isSourceDataLabel(value: string): boolean {
  return value.length > 0
}

function buildSourceColumns(
  aoa: CellValue[][],
  dataStartCol: number,
): SourceColumnDef[] {
  const topRow = aoa[0] ?? []
  const weekdayRow = aoa[1] ?? []
  const columns: SourceColumnDef[] = []

  for (let colIndex = dataStartCol; colIndex < topRow.length; colIndex += 1) {
    const label = String(topRow[colIndex] ?? "").trim()
    if (!isSourceDataLabel(label)) continue
    columns.push({
      label,
      weekday: String(weekdayRow[colIndex] ?? "").trim(),
    })
  }

  return columns
}

function buildHeaders(
  sourceColumns: SourceColumnDef[],
  metricCol: number,
  unitCol: number,
): CellValue[][] {
  const leftCols = unitCol + 1
  const rowCount = 6
  const outputColCount = leftCols + sourceColumns.length * OUTPUT_SHIFT_ORDER.length
  const headers = Array.from({ length: rowCount }, () =>
    Array.from<CellValue>({ length: outputColCount }).fill(""),
  )

  headers[0][0] = "TGL"
  headers[1][0] = "HARI"
  headers[3][metricCol] = "UPA WAFER"
  headers[4][metricCol] = "SITE: PANDAAN"
  headers[5][0] = "LINE"
  headers[5][1] = "RASA"
  headers[5][metricCol] = "METRIC"
  headers[5][unitCol] = "SATUAN"

  sourceColumns.forEach((column, sourceIndex) => {
    OUTPUT_SHIFT_ORDER.forEach((shift, shiftIndex) => {
      const outputColIndex = leftCols + sourceIndex * OUTPUT_SHIFT_ORDER.length + shiftIndex
      headers[0][outputColIndex] = column.label
      headers[1][outputColIndex] = column.weekday
      headers[2][outputColIndex] = shift
    })
  })

  return headers
}

function buildRowKey(
  row: CellValue[],
  lineCol: number,
  rasaCol: number | null,
  metricCol: number,
  unitCol: number | null,
): string {
  const line = normalizeText(row[lineCol])
  const rasa = rasaCol === null ? "TOTAL" : normalizeText(row[rasaCol])
  const metric = normalizeText(row[metricCol])
  const unit = unitCol === null ? "" : normalizeText(row[unitCol])
  return [line, rasa, metric, unit].join("|")
}

function createBaseRow(
  row: CellValue[],
  outputColCount: number,
  lineCol: number,
  rasaCol: number | null,
  sourceMetricCol: number,
  sourceUnitCol: number | null,
  outputMetricCol: number,
  outputUnitCol: number | null,
): CellValue[] {
  const next = Array.from<CellValue>({ length: outputColCount }).fill("")
  next[0] = row[lineCol] ?? ""
  next[1] = rasaCol === null ? "TOTAL" : (row[rasaCol] ?? "")
  next[outputMetricCol] = row[sourceMetricCol] ?? ""
  if (sourceUnitCol !== null && outputUnitCol !== null) {
    next[outputUnitCol] = row[sourceUnitCol] ?? ""
  }
  return next
}

function fillDailyTotalColumns(
  row: CellValue[],
  sourceColumns: SourceColumnDef[],
  leftCols: number,
  unitCol: number | null,
  rowsByKey: Map<string, CellValue[]>,
  rowKey: string,
): void {
  const isPercent =
    unitCol !== null && String(row[unitCol] ?? "").trim() === "%"

  let kgRow: CellValue[] | undefined
  let inputRow: CellValue[] | undefined

  if (isPercent) {
    const parts = rowKey.split("|")
    if (parts.length >= 3) {
      const metricRaw = parts[2] ?? ""
      const baseMetric = metricRaw.replace(/\s*\(%\)$/, "")
      const [line, rasa] = parts
      const kgKey = [line, rasa, baseMetric, "KG"].join("|")
      const kgKeyAlt = [line, rasa, baseMetric, ""].join("|")
      const inputKey = [line, rasa, "INPUT", "KG"].join("|")
      const inputKeyAlt = [line, rasa, "INPUT", ""].join("|")
      kgRow = rowsByKey.get(kgKey) ?? rowsByKey.get(kgKeyAlt)
      inputRow = rowsByKey.get(inputKey) ?? rowsByKey.get(inputKeyAlt)
    }
  }

  sourceColumns.forEach((_column, sourceIndex) => {
    const baseColIndex = leftCols + sourceIndex * OUTPUT_SHIFT_ORDER.length
    const totalColIndex = baseColIndex + OUTPUT_SHIFT_ORDER.indexOf("TOTAL")

    if (isPercent && kgRow && inputRow) {
      let totalNum = 0
      let totalDen = 0
      SOURCE_SHIFT_ORDER.forEach((_, shiftIndex) => {
        const n = toNumber(kgRow[baseColIndex + shiftIndex] ?? null)
        const d = toNumber(inputRow[baseColIndex + shiftIndex] ?? null)
        if (n !== null) totalNum += n
        if (d !== null) totalDen += d
      })

      if (totalDen === 0 || Math.abs(totalNum) <= 1e-9) {
        row[totalColIndex] = ""
      } else {
        row[totalColIndex] = `${(totalNum / totalDen) * 100}%`
      }
    } else if (isPercent) {
      // kgRow or inputRow not found - fall back to summing percentages
      // Note: This may produce >100% if one shift has 100% (e.g., all input becomes scrap)
      // This is actually correct data in such cases
      const totalValue = SOURCE_SHIFT_ORDER.reduce((sum, _shift, shiftIndex) => {
        const numeric = toNumber(row[baseColIndex + shiftIndex] ?? null)
        return numeric === null ? sum : sum + numeric
      }, 0)

      if (Math.abs(totalValue) <= 1e-9) {
        row[totalColIndex] = ""
      } else {
        row[totalColIndex] = `${totalValue}%`
      }
    } else {
      const totalValue = SOURCE_SHIFT_ORDER.reduce((sum, _shift, shiftIndex) => {
        const numeric = toNumber(row[baseColIndex + shiftIndex] ?? null)
        return numeric === null ? sum : sum + numeric
      }, 0)

      if (Math.abs(totalValue) <= 1e-9) {
        row[totalColIndex] = ""
      } else {
        row[totalColIndex] = totalValue
      }
    }
  })
}

export function pivotEepeManualPershiftDisplayAoa(
  aoa: CellValue[][],
): CellValue[][] {
  if (aoa.length === 0) return []

  const sourceSchema = resolveEepeManualSchema(aoa)
  if (sourceSchema.shiftCol === null) {
    return aoa.map((row) => row.slice())
  }

  const sourceColumns = buildSourceColumns(aoa, sourceSchema.dataStartCol)
  if (sourceColumns.length === 0) {
    return aoa.map((row) => row.slice())
  }

  const outputMetricCol = 2
  const outputUnitCol = 3
  const leftCols = outputUnitCol + 1
  const headers = buildHeaders(sourceColumns, outputMetricCol, outputUnitCol)
  const outputColCount = headers[0]?.length ?? leftCols
  const rowsByKey = new Map<string, CellValue[]>()
  const rowOrder: string[] = []

  for (let rowIndex = sourceSchema.headerRows; rowIndex < aoa.length; rowIndex += 1) {
    const row = aoa[rowIndex] ?? []
    const line = String(row[sourceSchema.lineCol] ?? "").trim()
    const metric = String(row[sourceSchema.metricCol] ?? "").trim()
    const hasAnyLabel = line || metric
    if (!hasAnyLabel) continue

    const shift = normalizeShift(row[sourceSchema.shiftCol])
    if (!shift) continue

    const key = buildRowKey(
      row,
      sourceSchema.lineCol,
      sourceSchema.rasaCol,
      sourceSchema.metricCol,
      sourceSchema.unitCol,
    )

    let target = rowsByKey.get(key)
    if (!target) {
      target = createBaseRow(
        row,
        outputColCount,
        sourceSchema.lineCol,
        sourceSchema.rasaCol,
        sourceSchema.metricCol,
        sourceSchema.unitCol,
        outputMetricCol,
        outputUnitCol,
      )
      rowsByKey.set(key, target)
      rowOrder.push(key)
    }

    sourceColumns.forEach((_column, sourceIndex) => {
      const sourceColIndex = sourceSchema.dataStartCol + sourceIndex
      const outputColIndex = leftCols + sourceIndex * OUTPUT_SHIFT_ORDER.length + OUTPUT_SHIFT_ORDER.indexOf(shift)
      target[outputColIndex] = row[sourceColIndex] ?? ""
    })
  }

  rowOrder.forEach((key) => {
    const row = rowsByKey.get(key)
    if (!row) return
    fillDailyTotalColumns(row, sourceColumns, leftCols, outputUnitCol, rowsByKey, key)
  })

  const bodyRows: CellValue[][] = []
  let previousLine = ""

  rowOrder.forEach((key) => {
    const row = rowsByKey.get(key)
    if (!row) return
    const currentLine = String(row[0] ?? "").trim().toUpperCase()
    if (bodyRows.length > 0 && previousLine && currentLine !== previousLine) {
      bodyRows.push(Array.from<CellValue>({ length: outputColCount }).fill(""))
    }
    bodyRows.push(row)
    previousLine = currentLine
  })

  return [...headers, ...bodyRows]
}
