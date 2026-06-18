import type { CellValue } from "@/features/production-flow/ui/lib/shared/dashboard-utils"

export interface MppTkDisplayModel {
  displayAoa: CellValue[][] | null
  metaCount: number
}

const TKL_INLINE_ITEMS = new Set(["In line HT", "In line HK"])
const BORONGAN_INLINE_ITEMS = new Set(["In line HL"])
const TKL_ALOKASI_ITEMS = new Set(["Alokasi HT", "Alokasi HK"])
const BORONGAN_ALOKASI_ITEMS = new Set(["Alokasi HL"])

function buildSummaryRow(label: string, rows: CellValue[][], colCount: number, metaCount: number): CellValue[] {
  const row: CellValue[] = new Array(colCount).fill(null)
  row[0] = label

  for (let index = 1; index < metaCount; index += 1) {
    row[index] = ""
  }

  const sums = new Array<number>(colCount).fill(0)
  const hasValue = new Array<boolean>(colCount).fill(false)

  for (const sourceRow of rows) {
    for (let colIndex = metaCount; colIndex < colCount; colIndex += 1) {
      const value = sourceRow[colIndex]
      if (value === null || value === "") continue

      const numeric = typeof value === "number" ? value : Number(value)
      if (!Number.isFinite(numeric)) continue

      sums[colIndex] += numeric
      hasValue[colIndex] = true
    }
  }

  for (let colIndex = metaCount; colIndex < colCount; colIndex += 1) {
    row[colIndex] = hasValue[colIndex] ? sums[colIndex] : null
  }

  return row
}

function filterRowsByItems(rows: CellValue[][], items: Set<string>): CellValue[][] {
  return rows.filter((row) => items.has(String(row[2] ?? "").trim()))
}

function appendSummaryIfAny(
  result: CellValue[][],
  label: string,
  rows: CellValue[][],
  colCount: number,
  metaCount: number,
  collector?: CellValue[][],
): void {
  if (rows.length === 0) return
  collector?.push(...rows)
  result.push(buildSummaryRow(label, rows, colCount, metaCount))
}

function appendLineSummaries(
  result: CellValue[][],
  line: string,
  rows: CellValue[][],
  colCount: number,
  metaCount: number,
  allTklInlineRows: CellValue[][],
  allBoronganInlineRows: CellValue[][],
  allTklAlokasiRows: CellValue[][],
  allBoronganAlokasiRows: CellValue[][],
): void {
  const tklInlineRows = filterRowsByItems(rows, TKL_INLINE_ITEMS)
  const boronganInlineRows = filterRowsByItems(rows, BORONGAN_INLINE_ITEMS)
  const tklAlokasiRows = filterRowsByItems(rows, TKL_ALOKASI_ITEMS)
  const boronganAlokasiRows = filterRowsByItems(rows, BORONGAN_ALOKASI_ITEMS)
  const tklTotalRows = [...tklInlineRows, ...tklAlokasiRows]
  const boronganTotalRows = [...boronganInlineRows, ...boronganAlokasiRows]

  appendSummaryIfAny(result, "TKL In Line", tklInlineRows, colCount, metaCount, allTklInlineRows)
  appendSummaryIfAny(result, "Borongan In Line", boronganInlineRows, colCount, metaCount, allBoronganInlineRows)
  appendSummaryIfAny(result, "TKL Alokasi", tklAlokasiRows, colCount, metaCount, allTklAlokasiRows)
  appendSummaryIfAny(result, "Borongan Alokasi", boronganAlokasiRows, colCount, metaCount, allBoronganAlokasiRows)
  appendSummaryIfAny(result, "TKL Total", tklTotalRows, colCount, metaCount)
  appendSummaryIfAny(result, "Borongan Total", boronganTotalRows, colCount, metaCount)

  result.push(buildSummaryRow(`TOTAL LINE ${line}`, rows, colCount, metaCount))
}

export function buildMppTkDisplayAoa(aoa: CellValue[][] | null, metaCount: number = 3): CellValue[][] | null {
  if (!aoa || aoa.length === 0) return null
  if (aoa.length <= 3) return aoa

  const headers = aoa.slice(0, 3)
  const dataRows = aoa.slice(3)
  const colCount = aoa[0]?.length ?? 0
  const result: CellValue[][] = [...headers]
  const allTklInlineRows: CellValue[][] = []
  const allBoronganInlineRows: CellValue[][] = []
  const allTklAlokasiRows: CellValue[][] = []
  const allBoronganAlokasiRows: CellValue[][] = []
  let currentLine = ""
  let currentGroup: CellValue[][] = []

  for (const sourceRow of dataRows) {
    const line = String(sourceRow[0] ?? "").trim()

    if (line !== currentLine && currentGroup.length > 0) {
      result.push(...currentGroup)
      appendLineSummaries(
        result,
        currentLine,
        currentGroup,
        colCount,
        metaCount,
        allTklInlineRows,
        allBoronganInlineRows,
        allTklAlokasiRows,
        allBoronganAlokasiRows,
      )
      currentGroup = []
    }

    currentLine = line
    currentGroup.push(sourceRow)
  }

  if (currentGroup.length > 0) {
    result.push(...currentGroup)
    appendLineSummaries(
      result,
      currentLine,
      currentGroup,
      colCount,
      metaCount,
      allTklInlineRows,
      allBoronganInlineRows,
      allTklAlokasiRows,
      allBoronganAlokasiRows,
    )
  }

  appendSummaryIfAny(result, "TOTAL TKL In Line", allTklInlineRows, colCount, metaCount)
  appendSummaryIfAny(result, "TOTAL Borongan In Line", allBoronganInlineRows, colCount, metaCount)
  appendSummaryIfAny(result, "TOTAL TKL Alokasi", allTklAlokasiRows, colCount, metaCount)
  appendSummaryIfAny(result, "TOTAL Borongan Alokasi", allBoronganAlokasiRows, colCount, metaCount)
  appendSummaryIfAny(result, "TOTAL TKL", [...allTklInlineRows, ...allTklAlokasiRows], colCount, metaCount)
  appendSummaryIfAny(result, "TOTAL Borongan", [...allBoronganInlineRows, ...allBoronganAlokasiRows], colCount, metaCount)

  result.push(buildSummaryRow("TOTAL", dataRows, colCount, metaCount))
  return result
}

export function buildMppTkDisplayModel(aoa: CellValue[][] | null): MppTkDisplayModel {
  return {
    displayAoa: buildMppTkDisplayAoa(aoa, 3),
    metaCount: 3,
  }
}
