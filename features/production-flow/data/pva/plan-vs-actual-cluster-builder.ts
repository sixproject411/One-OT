import type { ItemMappingByLine } from "@/features/production-flow/data/item-mapping/item-mapping-by-line-firestore"
import type { ItemMappingCluster } from "@/features/production-flow/data/item-mapping/item-mapping-cluster-firestore"
import type { CellValue } from "@/features/production-flow/ui/lib/shared/dashboard-utils"

// Column index constants for dual-plan horizontal rows
// These map to the 7-meta columns produced by the horizontal builders
const COL_LINE = 0
const COL_RP_AWAL_NO = 1
const COL_RP_AWAL_NAME = 2
const COL_RP_UPDATE_NO = 3
const COL_RP_UPDATE_NAME = 4
const COL_LHP_NO = 5
const COL_LHP_NAME = 6
const DATA_START_INDEX = 7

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

/**
 * Normalize item numbers for stable matching and display.
 * - convert to string and trim
 * - replace NBSP with space
 * - normalize dash variants to '-'
 * - uppercase
 * - return empty string for placeholder-like values
 */
export function normalizeItemNo(value: CellValue): string {
  if (value == null) return ""
  let s = String(value).trim()
  if (!s) return ""
  // Replace NBSP with space
  s = s.replaceAll('\u00A0', " ")
  // Normalize dash variants to hyphen-minus
  s = s.replaceAll('\u2013', '-').replaceAll('\u2014', '-').replaceAll('\u2015', '-')
  // collapse multiple spaces
  s = s.replaceAll(/\s+/g, ' ')
  s = s.toUpperCase()
  if (s === "" || s === "-" || s === "—" || s === "NULL" || s === "UNDEFINED") return ""
  return s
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

function rowContributesToMetric(row: CellValue[], metricLabel: string): boolean {
  if (metricLabel === "Awal") return hasMetaValue(row[COL_RP_AWAL_NO])
  if (metricLabel === "Update") return hasMetaValue(row[COL_RP_UPDATE_NO])
  if (metricLabel === "Actual") return hasMetaValue(row[COL_LHP_NO])
  return true
}

function createLookupKey(lineCode: string, itemNo: CellValue): string {
  const normalizedItemNo = normalizeItemNo(itemNo)
  if (!normalizedItemNo) return ""
  return `${normalizeLineCode(lineCode)}::${normalizedItemNo}`
}

function rowPassesCrossPairingFilter(
  row: CellValue[],
  hideAwalMeta: boolean,
  hideUpdateMeta: boolean,
  hideLhpMeta: boolean,
): boolean {
  const hasAwal = hasMetaValue(row[COL_RP_AWAL_NO])
  const hasUpdate = hasMetaValue(row[COL_RP_UPDATE_NO])
  const hasLhp = hasMetaValue(row[COL_LHP_NO])

  const showAwal = !hideAwalMeta
  const showUpdate = !hideUpdateMeta
  const showLhp = !hideLhpMeta

  return (showAwal && hasAwal) || (showUpdate && hasUpdate) || (showLhp && hasLhp)
}

function setRowLookupEntry(map: Map<string, CellValue[]>, itemNo: CellValue, row: CellValue[]): void {
  const normalized = createLookupKey(String(row[COL_LINE] ?? ""), itemNo)
  if (!normalized) return
  // Detect duplicates: if the key already exists we will overwrite (last-seen-wins)
  // but emit a console warning so callers can diagnose ambiguous mappings.
  if (map.has(normalized)) {
    // Log the duplicate key and the previously stored vs new row identifiers (line + raw item values)
    try {
      const prev = map.get(normalized)
      const prevId = prev ? String(prev[COL_LINE] ?? "(unknown line)") : "(unknown)"
      const newId = String(row[COL_LINE] ?? "(unknown line)")
      console.warn(`Duplicate normalized item no detected: "${normalized}" — previous row line ${prevId}, new row line ${newId}. Using last-seen (new) entry.`)
    } catch (_e) {
      console.warn(`Duplicate normalized item no detected: "${normalized}" — using last-seen (new) entry.`)
    }
  }
  map.set(normalized, row)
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
  const rowByRpItemNo = new Map<string, CellValue[]>()
  const rowByLhpItemNo = new Map<string, CellValue[]>()
  dataRows.forEach((row) => {
    setRowLookupEntry(rowByRpItemNo, row[COL_RP_AWAL_NO], row)
    setRowLookupEntry(rowByRpItemNo, row[COL_RP_UPDATE_NO], row)
    setRowLookupEntry(rowByLhpItemNo, row[COL_LHP_NO], row)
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

        // Prefer explicit Awal mapping when available, then RP, then LHP fallback
        // mapping may carry rpAwalItemNo (single value) or rpAwalItemNos (array). Prefer explicit rpAwalItemNo, else first of rpAwalItemNos
        const rawRpAwal = mapping.rpAwalItemNo || (Array.isArray(mapping.rpAwalItemNos) ? mapping.rpAwalItemNos[0] ?? "" : "")
        const rpAwalItemNo = createLookupKey(lineCode, rawRpAwal)
        const rpItemNo = createLookupKey(lineCode, mapping.rpItemNo)
        const lhpItemNo = createLookupKey(lineCode, mapping.lhpItemNo)

        if (rpAwalItemNo) {
          const rpAwalRow = rowByRpItemNo.get(rpAwalItemNo)
          if (rpAwalRow) return rpAwalRow
        }

        if (rpItemNo) {
          const rpRow = rowByRpItemNo.get(rpItemNo)
          if (rpRow) return rpRow
        }

        if (lhpItemNo) {
          const lhpRow = rowByLhpItemNo.get(lhpItemNo)
          if (lhpRow) return lhpRow
        }

        // Neither RP nor LHP resolved to a row — warn with mapping id and raw values
        console.warn(
          `Unmatched mapping: id=${groupId} rpItemNo="${String(mapping.rpItemNo ?? "")}" lhpItemNo="${String(mapping.lhpItemNo ?? "")}" — no matching data row found for normalized keys rp="${rpItemNo}" lhp="${lhpItemNo}"`
        )
        return null
      })
      .filter((row): row is CellValue[] => Boolean(row))
      .filter((row) => rowPassesCrossPairingFilter(row, hideAwalMeta, hideUpdateMeta, hideLhpMeta))

    if (groupedRows.length === 0) continue

    const hasAwal = groupedRows.some((groupedRow) => hasMetaValue(groupedRow[COL_RP_AWAL_NO]))
    const hasUpdate = groupedRows.some((groupedRow) => hasMetaValue(groupedRow[COL_RP_UPDATE_NO]))
    const hasLhp = groupedRows.some((groupedRow) => hasMetaValue(groupedRow[COL_LHP_NO]))

    const row: CellValue[] = new Array(colCount).fill(null)
    row[COL_LINE] = lineCode
    row[COL_RP_AWAL_NO] = hasAwal ? cluster.clusterName : "—"
    row[COL_RP_AWAL_NAME] = hasAwal ? cluster.clusterName : "(Tanpa pasangan)"
    row[COL_RP_UPDATE_NO] = hasUpdate ? cluster.clusterName : "—"
    row[COL_RP_UPDATE_NAME] = hasUpdate ? cluster.clusterName : "(Tanpa pasangan)"
    row[COL_LHP_NO] = hasLhp ? cluster.clusterName : "—"
    row[COL_LHP_NAME] = hasLhp ? cluster.clusterName : "(Tanpa pasangan)"

    const sums: number[] = new Array(colCount).fill(0)
    const hasVal: boolean[] = new Array(colCount).fill(false)

    for (const groupedRow of groupedRows) {
      for (let colIndex = DATA_START_INDEX; colIndex < colCount; colIndex += 1) {
        const labelValue = String(headerRow2[colIndex] ?? "")
        if (labelValue === "% Awal" || labelValue === "% Update") continue
        if (!rowContributesToMetric(groupedRow, labelValue)) continue
        const numeric = toFiniteNumber(groupedRow[colIndex] ?? null)
        if (numeric === null) continue
        sums[colIndex] += numeric
        hasVal[colIndex] = true
      }
    }

    for (let colIndex = DATA_START_INDEX; colIndex < colCount; colIndex += 1) {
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
