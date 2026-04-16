import type { ItemMappingByLine } from "@/features/production-flow/data/item-mapping-by-line-firestore"
import type { ItemMappingCluster } from "@/features/production-flow/data/item-mapping-cluster-firestore"
import type { CellValue } from "@/features/production-flow/ui/lib/dashboard-utils"

interface ClusterFilterOptions {
  hideAwalMeta: boolean
  hideUpdateMeta: boolean
  hideLhpMeta: boolean
}

function normalizeLineCode(value: string): string {
  const normalized = value.trim().toUpperCase()
  const match = normalized.match(/LINE\s*0*(\d{1,2})/) ?? normalized.match(/^0*(\d{1,2})$/)
  if (!match) return normalized || ""
  return String(Number(match[1])).padStart(2, "0")
}

function toFiniteNumber(value: CellValue): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null
  }
  if (typeof value !== "string") return null
  const parsed = Number.parseFloat(value.replaceAll(",", "").replace("%", "").trim())
  return Number.isFinite(parsed) ? parsed : null
}

function calcPercentage(plan: CellValue, actual: CellValue): CellValue {
  const p = toFiniteNumber(plan)
  const a = toFiniteNumber(actual)
  if (p === null || a === null || p === 0) return ""
  return `${(a / p) * 100}%`
}

function hasMetaValue(value: CellValue): boolean {
  const normalized = String(value ?? "").trim()
  return normalized !== "" && normalized !== "—"
}

function rowPassesCrossPairingFilter(
  row: CellValue[],
  hideAwalMeta: boolean,
  hideUpdateMeta: boolean,
  hideLhpMeta: boolean,
): boolean {
  const hasAwal = hasMetaValue(row[1])
  const hasUpdate = hasMetaValue(row[3])
  const hasLhp = hasMetaValue(row[5])

  const showAwal = !hideAwalMeta
  const showUpdate = !hideUpdateMeta
  const showLhp = !hideLhpMeta

  return (showAwal && hasAwal) || (showUpdate && hasUpdate) || (showLhp && hasLhp)
}

export function buildPlanVsActualClusterAoa(
  mergedAoa: CellValue[][] | null,
  mappings: ItemMappingByLine[],
  clusters: ItemMappingCluster[],
  options: ClusterFilterOptions,
): CellValue[][] | null {
  if (!mergedAoa || mergedAoa.length < 3 || mappings.length === 0 || clusters.length === 0) return null

  const { hideAwalMeta, hideUpdateMeta, hideLhpMeta } = options

  const headers = mergedAoa.slice(0, 3)
  const dataRows = mergedAoa.slice(3)
  const colCount = headers[0]?.length ?? 0
  if (colCount === 0) return null

  const headerRow2 = headers[2] ?? []
  const rowByGroupId = new Map<string, CellValue[]>()
  mappings.forEach((mapping, index) => {
    const row = dataRows[index]
    if (!row) return
    rowByGroupId.set(mapping.id, row)
  })

  const mappingById = new Map(mappings.map((mapping) => [mapping.id, mapping]))
  const clusterRows: CellValue[][] = []

  for (const cluster of clusters) {
    const lineCode = normalizeLineCode(cluster.lineCode)
    const clusterGroupIds = Array.from(new Set(cluster.groupIds))

    const groupedRows = clusterGroupIds
      .map((groupId) => {
        const mapping = mappingById.get(groupId)
        if (!mapping) return null
        if (normalizeLineCode(mapping.lineCode) !== lineCode) return null
        return rowByGroupId.get(groupId) ?? null
      })
      .filter((row): row is CellValue[] => Boolean(row))
      .filter((row) => rowPassesCrossPairingFilter(row, hideAwalMeta, hideUpdateMeta, hideLhpMeta))

    if (groupedRows.length === 0) continue

    const hasAwal = groupedRows.some((groupedRow) => hasMetaValue(groupedRow[1]))
    const hasUpdate = groupedRows.some((groupedRow) => hasMetaValue(groupedRow[3]))
    const hasLhp = groupedRows.some((groupedRow) => hasMetaValue(groupedRow[5]))

    const row: CellValue[] = new Array(colCount).fill(null)
    row[0] = lineCode
    row[1] = hasAwal ? cluster.clusterName : "—"
    row[2] = hasAwal ? cluster.clusterName : "(Tanpa pasangan)"
    row[3] = hasUpdate ? cluster.clusterName : "—"
    row[4] = hasUpdate ? cluster.clusterName : "(Tanpa pasangan)"
    row[5] = hasLhp ? cluster.clusterName : "—"
    row[6] = hasLhp ? cluster.clusterName : "(Tanpa pasangan)"

    const sums: number[] = new Array(colCount).fill(0)
    const hasVal: boolean[] = new Array(colCount).fill(false)

    for (const groupedRow of groupedRows) {
      for (let colIndex = 7; colIndex < colCount; colIndex += 1) {
        const labelValue = String(headerRow2[colIndex] ?? "")
        if (labelValue === "% Awal" || labelValue === "% Update") continue
        const numeric = toFiniteNumber(groupedRow[colIndex] ?? null)
        if (numeric === null) continue
        sums[colIndex] += numeric
        hasVal[colIndex] = true
      }
    }

    for (let colIndex = 7; colIndex < colCount; colIndex += 1) {
      const labelValue = String(headerRow2[colIndex] ?? "")
      if (labelValue === "% Awal") {
        row[colIndex] = calcPercentage(row[colIndex - 3], row[colIndex - 1])
        continue
      }
      if (labelValue === "% Update") {
        row[colIndex] = calcPercentage(row[colIndex - 3], row[colIndex - 2])
        continue
      }
      row[colIndex] = hasVal[colIndex] ? sums[colIndex] : null
    }

    clusterRows.push(row)
  }

  if (clusterRows.length === 0) return null
  clusterRows.sort((left, right) => {
    const lineCompare = String(left[0] ?? "").localeCompare(String(right[0] ?? ""), undefined, { numeric: true })
    if (lineCompare !== 0) return lineCompare
    return String(left[1] ?? "").localeCompare(String(right[1] ?? ""), undefined, {
      numeric: true,
      sensitivity: "base",
    })
  })

  return [...headers, ...clusterRows]
}
