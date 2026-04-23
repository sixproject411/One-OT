import type { CellValue } from "@/features/production-flow/ui/lib/dashboard-utils"

export interface MppTkDisplayModel {
  displayAoa: CellValue[][] | null
  metaCount: number
}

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

export function buildMppTkDisplayAoa(aoa: CellValue[][] | null, metaCount: number = 3): CellValue[][] | null {
  if (!aoa || aoa.length === 0) return null
  if (aoa.length <= 3) return aoa

  const headers = aoa.slice(0, 3)
  const dataRows = aoa.slice(3)
  const colCount = aoa[0]?.length ?? 0
  const result: CellValue[][] = [...headers]
  let currentLine = ""
  let currentGroup: CellValue[][] = []

  for (const sourceRow of dataRows) {
    const line = String(sourceRow[0] ?? "").trim()

    if (line !== currentLine && currentGroup.length > 0) {
      result.push(...currentGroup)
      result.push(buildSummaryRow(`TOTAL LINE ${currentLine}`, currentGroup, colCount, metaCount))
      currentGroup = []
    }

    currentLine = line
    currentGroup.push(sourceRow)
  }

  if (currentGroup.length > 0) {
    result.push(...currentGroup)
    result.push(buildSummaryRow(`TOTAL LINE ${currentLine}`, currentGroup, colCount, metaCount))
  }

  result.push(buildSummaryRow("TOTAL", dataRows, colCount, metaCount))
  return result
}

export function buildMppTkDisplayModel(aoa: CellValue[][] | null): MppTkDisplayModel {
  return {
    displayAoa: buildMppTkDisplayAoa(aoa, 3),
    metaCount: 3,
  }
}
