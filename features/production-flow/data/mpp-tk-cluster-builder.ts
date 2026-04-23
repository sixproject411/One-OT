import type { ItemMappingByLine } from "@/features/production-flow/data/item-mapping-by-line-firestore"
import type { ItemMappingCluster } from "@/features/production-flow/data/item-mapping-cluster-firestore"
import type { CellValue } from "@/features/production-flow/ui/lib/dashboard-utils"

const META_COUNT = 3
const OUTLINE_LABEL = "OUTLINE"
const TKL_INLINE_ITEMS = new Set(["In line HT", "In line HK"])
const BORONGAN_INLINE_ITEMS = new Set(["In line HL"])
const TKL_ALOKASI_ITEMS = new Set(["Alokasi HT", "Alokasi HK"])
const BORONGAN_ALOKASI_ITEMS = new Set(["Alokasi HL"])

function normalizeLineCode(value: string): string {
  const normalized = value.trim().toUpperCase()
  if (normalized === OUTLINE_LABEL) return OUTLINE_LABEL
  const match = normalized.match(/LINE\s*0*(\d{1,2})/) ?? normalized.match(/^0*(\d{1,2})$/)
  if (!match) return normalized
  return String(Number(match[1])).padStart(2, "0")
}

function formatLineLabel(lineCode: string): string {
  return lineCode === OUTLINE_LABEL ? OUTLINE_LABEL : `LINE ${lineCode}`
}

function sumRows(lineLabel: string, clusterName: string, itemLabel: string, rows: CellValue[][], colCount: number): CellValue[] {
  const row: CellValue[] = new Array(colCount).fill(null)
  row[0] = lineLabel
  row[1] = clusterName
  row[2] = itemLabel

  const sums = new Array<number>(colCount).fill(0)
  const hasValue = new Array<boolean>(colCount).fill(false)

  for (const sourceRow of rows) {
    for (let colIndex = META_COUNT; colIndex < colCount; colIndex += 1) {
      const value = sourceRow[colIndex]
      if (value === null || value === "") continue

      const numeric = typeof value === "number" ? value : Number(value)
      if (!Number.isFinite(numeric)) continue

      sums[colIndex] += numeric
      hasValue[colIndex] = true
    }
  }

  for (let colIndex = META_COUNT; colIndex < colCount; colIndex += 1) {
    row[colIndex] = hasValue[colIndex] ? sums[colIndex] : null
  }

  return row
}

function filterRowsByItems(rows: CellValue[][], items: Set<string>): CellValue[][] {
  return rows.filter((row) => items.has(String(row[2] ?? "").trim()))
}

function buildLineCategoryRows(lineLabel: string, clusterName: string, rows: CellValue[][], colCount: number): CellValue[][] {
  const tklInlineRows = filterRowsByItems(rows, TKL_INLINE_ITEMS)
  const boronganInlineRows = filterRowsByItems(rows, BORONGAN_INLINE_ITEMS)
  const tklAlokasiRows = filterRowsByItems(rows, TKL_ALOKASI_ITEMS)
  const boronganAlokasiRows = filterRowsByItems(rows, BORONGAN_ALOKASI_ITEMS)

  return [
    sumRows(lineLabel, clusterName, "TKL In Line", tklInlineRows, colCount),
    sumRows(lineLabel, clusterName, "Borongan In Line", boronganInlineRows, colCount),
    sumRows(lineLabel, clusterName, "TKL Alokasi", tklAlokasiRows, colCount),
    sumRows(lineLabel, clusterName, "Borongan Alokasi", boronganAlokasiRows, colCount),
    sumRows(lineLabel, clusterName, "TKL Total", [...tklInlineRows, ...tklAlokasiRows], colCount),
    sumRows(lineLabel, clusterName, "Borongan Total", [...boronganInlineRows, ...boronganAlokasiRows], colCount),
  ]
}

export function buildMppTkClusterAoa(
  mppTkAoa: CellValue[][] | null,
  mappings: ItemMappingByLine[],
  clusters: ItemMappingCluster[],
): CellValue[][] | null {
  if (!mppTkAoa || mppTkAoa.length < 4 || clusters.length === 0 || mappings.length === 0) return null

  const headers = mppTkAoa.slice(0, 3).map((row) => [...row])
  const dataRows = mppTkAoa.slice(3)
  const colCount = mppTkAoa[0]?.length ?? 0
  if (colCount === 0) return null

  headers[2] = ["LINE", "CLUSTER", "ITEM", ...headers[2].slice(META_COUNT)]

  const rowsByLine = new Map<string, CellValue[][]>()
  for (const row of dataRows) {
    const lineCode = normalizeLineCode(String(row[0] ?? ""))
    if (!lineCode) continue
    const current = rowsByLine.get(lineCode) ?? []
    current.push(row)
    rowsByLine.set(lineCode, current)
  }

  const mappingById = new Map(mappings.map((mapping) => [mapping.id, mapping]))
  const clusterRows: CellValue[][] = []

  for (const cluster of clusters) {
    const lineCode = normalizeLineCode(cluster.lineCode)
    if (!lineCode || lineCode === OUTLINE_LABEL) continue

    const hasValidGroup = Array.from(new Set(cluster.groupIds)).some((groupId) => {
      const mapping = mappingById.get(groupId)
      return Boolean(mapping) && normalizeLineCode(mapping?.lineCode ?? "") === lineCode
    })
    if (!hasValidGroup) continue

    const lineRows = rowsByLine.get(lineCode) ?? []
    if (lineRows.length === 0) continue

    clusterRows.push(...buildLineCategoryRows(formatLineLabel(lineCode), cluster.clusterName, lineRows, colCount))
  }

  const outlineRows = rowsByLine.get(OUTLINE_LABEL) ?? []
  if (outlineRows.length > 0) {
    clusterRows.push(...buildLineCategoryRows(OUTLINE_LABEL, "-", outlineRows, colCount))
  }

  if (clusterRows.length === 0) return null
  return [...headers, ...clusterRows]
}
