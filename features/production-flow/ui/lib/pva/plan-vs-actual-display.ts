import type { CellValue } from "@/features/production-flow/ui/lib/shared/dashboard-utils"

export interface PlanVsActualDisplayOptions {
  hideAwalMeta: boolean
  hideUpdateMeta: boolean
  hideLhpMeta: boolean
}

export interface PlanVsActualDisplayModel {
  filteredAoa: CellValue[][] | null
  displayAoa: CellValue[][] | null
  metaCount: number
}

function rowPassesCrossPairingFilter(
  row: CellValue[],
  hideAwalMeta: boolean,
  hideUpdateMeta: boolean,
  hideLhpMeta: boolean,
): boolean {
  const hasAwal = !["", "—"].includes(String(row[1] ?? "").trim())
  const hasUpdate = !["", "—"].includes(String(row[3] ?? "").trim())
  const hasLhp = !["", "—"].includes(String(row[5] ?? "").trim())

  const showAwal = !hideAwalMeta
  const showUpdate = !hideUpdateMeta
  const showLhp = !hideLhpMeta

  return (showAwal && hasAwal) || (showUpdate && hasUpdate) || (showLhp && hasLhp)
}

function getPvaMetaCount(hideAwalMeta: boolean, hideUpdateMeta: boolean, hideLhpMeta: boolean): number {
  return 1 + (hideAwalMeta ? 0 : 2) + (hideUpdateMeta ? 0 : 2) + (hideLhpMeta ? 0 : 2)
}

function buildPlanVsActualFilteredAoa(
  mergedAoa: CellValue[][],
  options: PlanVsActualDisplayOptions,
): CellValue[][] {
  const { hideAwalMeta, hideUpdateMeta, hideLhpMeta } = options
  const headers = mergedAoa.slice(0, 3)
  const dataRows = mergedAoa
    .slice(3)
    .filter((row) => rowPassesCrossPairingFilter(row, hideAwalMeta, hideUpdateMeta, hideLhpMeta))

  const rowFiltered = [...headers, ...dataRows]
  const hideCols = new Set<number>()

  if (hideAwalMeta) {
    hideCols.add(1)
    hideCols.add(2)
  }
  if (hideUpdateMeta) {
    hideCols.add(3)
    hideCols.add(4)
  }
  if (hideLhpMeta) {
    hideCols.add(5)
    hideCols.add(6)
  }

  if (hideCols.size === 0) return rowFiltered

  return rowFiltered.map((row) => row.filter((_, colIdx) => !hideCols.has(colIdx)))
}

function buildSummaryRow(label: string, rows: CellValue[][], colCount: number, headerRow2: CellValue[], metaCount: number): CellValue[] {
  const row: CellValue[] = new Array(colCount).fill(null)
  row[0] = label
  for (let i = 1; i < metaCount; i += 1) row[i] = ""

  const sums: number[] = new Array(colCount).fill(0)
  const hasVal: boolean[] = new Array(colCount).fill(false)

  for (const sourceRow of rows) {
    for (let colIndex = metaCount; colIndex < colCount; colIndex += 1) {
      const labelValue = String(headerRow2[colIndex] ?? "")
      if (labelValue === "% Awal" || labelValue === "% Update") continue
      const value = sourceRow[colIndex]
      if (value == null || value === "") continue
      const numeric = typeof value === "number" ? value : Number(value)
      if (!Number.isNaN(numeric)) {
        sums[colIndex] += numeric
        hasVal[colIndex] = true
      }
    }
  }

  for (let colIndex = metaCount; colIndex < colCount; colIndex += 1) {
    const labelValue = String(headerRow2[colIndex] ?? "")
    if (labelValue === "% Awal") {
      const totalAwal = sums[colIndex - 3] ?? 0
      const totalActual = sums[colIndex - 1] ?? 0
      row[colIndex] =
        totalAwal === 0 || (!hasVal[colIndex - 3] && !hasVal[colIndex - 1])
          ? ""
          : `${(totalActual / totalAwal) * 100}%`
    } else if (labelValue === "% Update") {
      const totalUpdate = sums[colIndex - 3] ?? 0
      const totalActual = sums[colIndex - 2] ?? 0
      row[colIndex] =
        totalUpdate === 0 || (!hasVal[colIndex - 3] && !hasVal[colIndex - 2])
          ? ""
          : `${(totalActual / totalUpdate) * 100}%`
    } else {
      row[colIndex] = hasVal[colIndex] ? sums[colIndex] : null
    }
  }

  return row
}

function buildPlanVsActualDisplayAoa(filteredAoa: CellValue[][], metaCount: number): CellValue[][] {
  if (filteredAoa.length <= 3) return filteredAoa

  const colCount = filteredAoa[0]?.length ?? 0
  const headerRow2 = filteredAoa[2] ?? []
  const dataRows = filteredAoa.slice(3)
  const result: CellValue[][] = [...filteredAoa.slice(0, 3)]
  let currentLine = ""
  let currentGroup: CellValue[][] = []

  for (const sourceRow of dataRows) {
    const line = String(sourceRow[0] ?? "").trim()
    if (line !== currentLine && currentGroup.length > 0) {
      result.push(...currentGroup)
      result.push(buildSummaryRow(`TOTAL LINE ${currentLine}`, currentGroup, colCount, headerRow2, metaCount))
      currentGroup = []
    }
    currentLine = line
    currentGroup.push(sourceRow)
  }

  if (currentGroup.length > 0) {
    result.push(...currentGroup)
    result.push(buildSummaryRow(`TOTAL LINE ${currentLine}`, currentGroup, colCount, headerRow2, metaCount))
  }

  result.push(buildSummaryRow("TOTAL", dataRows, colCount, headerRow2, metaCount))
  return result
}

export function buildPlanVsActualDisplayModel(
  mergedAoa: CellValue[][] | null,
  options: PlanVsActualDisplayOptions,
): PlanVsActualDisplayModel {
  const metaCount = getPvaMetaCount(options.hideAwalMeta, options.hideUpdateMeta, options.hideLhpMeta)

  if (!mergedAoa || mergedAoa.length === 0) {
    return {
      filteredAoa: null,
      displayAoa: null,
      metaCount,
    }
  }

  const filteredAoa = buildPlanVsActualFilteredAoa(mergedAoa, options)
  return {
    filteredAoa,
    displayAoa: buildPlanVsActualDisplayAoa(filteredAoa, metaCount),
    metaCount,
  }
}

export { getPvaMetaCount, rowPassesCrossPairingFilter }
