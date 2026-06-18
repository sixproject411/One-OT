import type { ItemMappingByLine } from "@/features/production-flow/data/item-mapping/item-mapping-by-line-firestore"
import type { ItemMappingCluster } from "@/features/production-flow/data/item-mapping/item-mapping-cluster-firestore"
import type { CellValue } from "@/features/production-flow/ui/lib/shared/dashboard-utils"

// ─── Constants ───────────────────────────────────────────────────────────────

const META_COUNT = 3
const OUTLINE_LABEL = "OUTLINE"

const TKL_INLINE_ITEMS = new Set(["In line HT", "In line HK"])
const BORONGAN_INLINE_ITEMS = new Set(["In line HL"])
const TKL_ALOKASI_ITEMS = new Set(["Alokasi HT", "Alokasi HK"])
const BORONGAN_ALOKASI_ITEMS = new Set(["Alokasi HL"])

// ─── Line code normalization ──────────────────────────────────────────────────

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

// ─── Date parsing ─────────────────────────────────────────────────────────────

function parseDayFromCellValue(value: CellValue): number | null {
  if (value == null) return null

  if (value instanceof Date) {
    const d = value.getUTCDate()
    return Number.isFinite(d) && d >= 1 && d <= 31 ? d : null
  }

  const str = String(value).trim()
  if (!str) return null

  // Firestore JSON round-trip serializes Date headers into full ISO timestamps.
  const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (isoMatch) {
    const d = Number(isoMatch[3])
    return d >= 1 && d <= 31 ? d : null
  }

  const slashMatch = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (slashMatch) {
    const left = Number(slashMatch[1])
    const right = Number(slashMatch[2])
    if (left >= 1 && left <= 31 && right >= 1 && right <= 12) return left
    if (right >= 1 && right <= 31 && left >= 1 && left <= 12) return right
    return null
  }

  const n = Number(str)
  if (Number.isFinite(n) && n >= 1 && n <= 31) return n

  return null
}

function buildDayToColIndex(headerRow: CellValue[]): Map<number, number> {
  const map = new Map<number, number>()
  for (let col = META_COUNT; col < headerRow.length; col += 1) {
    const day = parseDayFromCellValue(headerRow[col])
    if (day === null) continue
    if (!map.has(day)) {
      map.set(day, col)
    }
  }
  return map
}

// ─── PvA actual extraction ────────────────────────────────────────────────────

function buildPvaActualIndex(
  mergedAoa: CellValue[][],
): Map<string, Map<number, number>> {
  const index = new Map<string, Map<number, number>>()
  if (mergedAoa.length < 4) return index

  const tglRow = mergedAoa[0]
  const labelRow = mergedAoa[2]
  if (!tglRow || !labelRow) return index

  const actualDailyCols = new Map<number, number>()
  for (let col = 7; col < labelRow.length; col += 1) {
    const day = parseDayFromCellValue(tglRow[col])
    if (day === null) continue
    if (String(labelRow[col] ?? "").trim() !== "Actual") continue
    if (!actualDailyCols.has(day)) {
      actualDailyCols.set(day, col)
    }
  }

  for (let rowIdx = 3; rowIdx < mergedAoa.length; rowIdx += 1) {
    const row = mergedAoa[rowIdx]
    if (!row) continue

    const lineCode = normalizeLineCode(String(row[0] ?? ""))
    const itemNo = String(row[5] ?? "").trim()
    if (!lineCode || !itemNo) continue

    const key = `${lineCode}::${itemNo}`
    let dayMap = index.get(key)
    if (!dayMap) {
      dayMap = new Map()
      index.set(key, dayMap)
    }

    for (const [day, col] of actualDailyCols) {
      const raw = row[col]
      if (raw === null || raw === "") continue
      const qty = typeof raw === "number" ? raw : Number(raw)
      if (!Number.isFinite(qty)) continue
      dayMap.set(day, (dayMap.get(day) ?? 0) + qty)
    }
  }

  return index
}

function getDailyDays(mppTkHeaderRow: CellValue[]): number[] {
  const days: number[] = []
  for (let col = META_COUNT; col < mppTkHeaderRow.length; col += 1) {
    const day = parseDayFromCellValue(mppTkHeaderRow[col])
    if (day !== null) days.push(day)
  }
  return days
}

// ─── Weight computation ───────────────────────────────────────────────────────

interface ClusterWeight {
  weights: Map<number, number | null>
}

function formatNumericDiagnosticValue(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2)
}

function formatExpectedItems(items: string[]): string {
  if (items.length === 0) return "no mapping"
  if (items.length <= 3) return items.join(", ")
  return `${items.slice(0, 3).join(", ")}, +${items.length - 3} lagi`
}

function buildMppTkLineDayTotals(
  rowsByLine: Map<string, CellValue[][]>,
  dayToCol: Map<number, number>,
): Map<string, Map<number, number>> {
  const totals = new Map<string, Map<number, number>>()

  for (const [lineCode, rows] of rowsByLine) {
    const dayTotals = new Map<number, number>()

    for (const [day, col] of dayToCol) {
      let sum = 0
      for (const row of rows) {
        const raw = row[col]
        if (raw === null || raw === "") continue
        const numeric = typeof raw === "number" ? raw : Number(raw)
        if (!Number.isFinite(numeric)) continue
        sum += numeric
      }
      dayTotals.set(day, sum)
    }

    totals.set(lineCode, dayTotals)
  }

  return totals
}

function computeClusterWeights(
  clusters: ItemMappingCluster[],
  mappings: ItemMappingByLine[],
  pvaActualIndex: Map<string, Map<number, number>>,
  dailyDays: number[],
  mppTkLineDayTotals: Map<string, Map<number, number>>,
): { weightsByClusterId: Map<string, ClusterWeight>; warnings: string[] } {
  const mappingById = new Map(mappings.map((m) => [m.id, m]))
  const warnings: string[] = []

  const clustersByLine = new Map<string, ItemMappingCluster[]>()
  for (const cluster of clusters) {
    const lineCode = normalizeLineCode(cluster.lineCode)
    if (!lineCode || lineCode === OUTLINE_LABEL) continue
    const list = clustersByLine.get(lineCode) ?? []
    list.push(cluster)
    clustersByLine.set(lineCode, list)
  }

  const weightsByClusterId = new Map<string, ClusterWeight>()

  for (const [lineCode, lineClusters] of clustersByLine) {
    const clusterLhpItems: Map<string, string[]> = new Map()
    for (const cluster of lineClusters) {
      const itemNos: string[] = []
      for (const groupId of cluster.groupIds) {
        const mapping = mappingById.get(groupId)
        if (!mapping) continue
        const lhpNos = mapping.lhpItemNos?.length ? mapping.lhpItemNos : (mapping.lhpItemNo ? [mapping.lhpItemNo] : [])
        itemNos.push(...lhpNos)
      }
      clusterLhpItems.set(cluster.id, itemNos)
    }

    for (const day of dailyDays) {
      const clusterActuals = new Map<string, number>()
      let lineTotal = 0

      for (const cluster of lineClusters) {
        const itemNos = clusterLhpItems.get(cluster.id) ?? []
        let clusterSum = 0
        for (const itemNo of itemNos) {
            const key = `${lineCode}::${itemNo}`
            const dayMap = pvaActualIndex.get(key)
            clusterSum += dayMap?.get(day) ?? 0
          }
        clusterActuals.set(cluster.id, clusterSum)
        lineTotal += clusterSum
      }

      if (lineTotal === 0) {
        const lineMppTkTotal = mppTkLineDayTotals.get(lineCode)?.get(day) ?? 0
        for (const cluster of lineClusters) {
          const cw = weightsByClusterId.get(cluster.id) ?? { weights: new Map() }
          cw.weights.set(day, lineMppTkTotal > 0 ? null : 0)
          weightsByClusterId.set(cluster.id, cw)
        }
        if (lineMppTkTotal > 0) {
          const expectedItems = Array.from(new Set(lineClusters.flatMap((cluster) => clusterLhpItems.get(cluster.id) ?? []))).filter(Boolean)
          warnings.push(
            `LINE ${lineCode} hari ${day}: TK=${formatNumericDiagnosticValue(lineMppTkTotal)}, PvA actual=0 (items: ${formatExpectedItems(expectedItems)})`,
          )
        }
      } else {
        for (const cluster of lineClusters) {
          const actual = clusterActuals.get(cluster.id) ?? 0
          const weight = actual / lineTotal
          const cw = weightsByClusterId.get(cluster.id) ?? { weights: new Map() }
          cw.weights.set(day, weight)
          weightsByClusterId.set(cluster.id, cw)
        }
      }
    }
  }

  return { weightsByClusterId, warnings }
}

// ─── Row building ─────────────────────────────────────────────────────────────

function filterRowsByItems(rows: CellValue[][], items: Set<string>): CellValue[][] {
  return rows.filter((row) => items.has(String(row[2] ?? "").trim()))
}

function buildWeightedSumRow(
  lineLabel: string,
  clusterName: string,
  itemLabel: string,
  sourceRows: CellValue[][],
  colCount: number,
  dayToCol: Map<number, number>,
  dayWeights: Map<number, number | null>,
): CellValue[] {
  const row: CellValue[] = new Array(colCount).fill(null)
  row[0] = lineLabel
  row[1] = clusterName
  row[2] = itemLabel

  for (const [day, col] of dayToCol) {
    const weight = dayWeights.get(day)
    if (weight === null || weight === undefined) {
      row[col] = null
      continue
    }

    let sum = 0
    let hasValue = false
    for (const sourceRow of sourceRows) {
      const raw = sourceRow[col]
      if (raw === null || raw === "") continue
      const n = typeof raw === "number" ? raw : Number(raw)
      if (!Number.isFinite(n)) continue
      sum += n
      hasValue = true
    }

    row[col] = hasValue ? sum * weight : null
  }

  return row
}

function buildLineCategoryRows(
  lineLabel: string,
  clusterName: string,
  rows: CellValue[][],
  colCount: number,
  dayToCol: Map<number, number>,
  dayWeights: Map<number, number | null>,
): CellValue[][] {
  const tklInlineRows = filterRowsByItems(rows, TKL_INLINE_ITEMS)
  const boronganInlineRows = filterRowsByItems(rows, BORONGAN_INLINE_ITEMS)
  const tklAlokasiRows = filterRowsByItems(rows, TKL_ALOKASI_ITEMS)
  const boronganAlokasiRows = filterRowsByItems(rows, BORONGAN_ALOKASI_ITEMS)

  return [
    buildWeightedSumRow(lineLabel, clusterName, "TKL In Line", tklInlineRows, colCount, dayToCol, dayWeights),
    buildWeightedSumRow(lineLabel, clusterName, "Borongan In Line", boronganInlineRows, colCount, dayToCol, dayWeights),
    buildWeightedSumRow(lineLabel, clusterName, "TKL Alokasi", tklAlokasiRows, colCount, dayToCol, dayWeights),
    buildWeightedSumRow(lineLabel, clusterName, "Borongan Alokasi", boronganAlokasiRows, colCount, dayToCol, dayWeights),
    buildWeightedSumRow(lineLabel, clusterName, "TKL Total", [...tklInlineRows, ...tklAlokasiRows], colCount, dayToCol, dayWeights),
    buildWeightedSumRow(lineLabel, clusterName, "Borongan Total", [...boronganInlineRows, ...boronganAlokasiRows], colCount, dayToCol, dayWeights),
  ]
}

// ─── OUTLINE (no weight) ──────────────────────────────────────────────────────

function sumOutlineRows(
  lineLabel: string,
  clusterName: string,
  itemLabel: string,
  sourceRows: CellValue[][],
  colCount: number,
): CellValue[] {
  const row: CellValue[] = new Array(colCount).fill(null)
  row[0] = lineLabel
  row[1] = clusterName
  row[2] = itemLabel

  for (let col = META_COUNT; col < colCount; col += 1) {
    let sum = 0
    let hasValue = false
    for (const sourceRow of sourceRows) {
      const raw = sourceRow[col]
      if (raw === null || raw === "") continue
      const n = typeof raw === "number" ? raw : Number(raw)
      if (!Number.isFinite(n)) continue
      sum += n
      hasValue = true
    }
    row[col] = hasValue ? sum : null
  }

  return row
}

function buildOutlineCategoryRows(rows: CellValue[][], colCount: number): CellValue[][] {
  const tklInlineRows = filterRowsByItems(rows, TKL_INLINE_ITEMS)
  const boronganInlineRows = filterRowsByItems(rows, BORONGAN_INLINE_ITEMS)
  const tklAlokasiRows = filterRowsByItems(rows, TKL_ALOKASI_ITEMS)
  const boronganAlokasiRows = filterRowsByItems(rows, BORONGAN_ALOKASI_ITEMS)

  return [
    sumOutlineRows(OUTLINE_LABEL, "-", "TKL In Line", tklInlineRows, colCount),
    sumOutlineRows(OUTLINE_LABEL, "-", "Borongan In Line", boronganInlineRows, colCount),
    sumOutlineRows(OUTLINE_LABEL, "-", "TKL Alokasi", tklAlokasiRows, colCount),
    sumOutlineRows(OUTLINE_LABEL, "-", "Borongan Alokasi", boronganAlokasiRows, colCount),
    sumOutlineRows(OUTLINE_LABEL, "-", "TKL Total", [...tklInlineRows, ...tklAlokasiRows], colCount),
    sumOutlineRows(OUTLINE_LABEL, "-", "Borongan Total", [...boronganInlineRows, ...boronganAlokasiRows], colCount),
  ]
}

// ─── Public API ───────────────────────────────────────────────────────────────

export interface MppTkClusterBuildResult {
  aoa: CellValue[][] | null
  warnings: string[]
}

export function buildMppTkClusterAoa(
  mppTkAoa: CellValue[][] | null,
  mappings: ItemMappingByLine[],
  clusters: ItemMappingCluster[],
  mergedAoa: CellValue[][] | null,
  _reportMonthKey: string,
): MppTkClusterBuildResult {
  const empty: MppTkClusterBuildResult = { aoa: null, warnings: [] }

  if (!mppTkAoa || mppTkAoa.length < 4 || clusters.length === 0 || mappings.length === 0) return empty

  const mppTkHeaderRow = mppTkAoa[0]
  if (!mppTkHeaderRow) return empty

  const dataRows = mppTkAoa.slice(3)
  const colCount = mppTkHeaderRow.length
  if (colCount === 0) return empty

  const headers = mppTkAoa.slice(0, 3).map((row) => [...row])
  headers[2] = ["LINE", "CLUSTER", "ITEM", ...headers[2].slice(META_COUNT)]

  const rowsByLine = new Map<string, CellValue[][]>()
  for (const row of dataRows) {
    const lineCode = normalizeLineCode(String(row[0] ?? ""))
    if (!lineCode) continue
    const current = rowsByLine.get(lineCode) ?? []
    current.push(row)
    rowsByLine.set(lineCode, current)
  }

  const pvaActualIndex = mergedAoa ? buildPvaActualIndex(mergedAoa) : new Map<string, Map<number, number>>()
  const dayToCol = buildDayToColIndex(mppTkHeaderRow)
  const dailyDays = getDailyDays(mppTkHeaderRow)
  const mppTkLineDayTotals = buildMppTkLineDayTotals(rowsByLine, dayToCol)

  const { weightsByClusterId, warnings } = computeClusterWeights(
    clusters,
    mappings,
    pvaActualIndex,
    dailyDays,
    mppTkLineDayTotals,
  )

  const mappingById = new Map(mappings.map((m) => [m.id, m]))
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

    const clusterWeight = weightsByClusterId.get(cluster.id)
    const dayWeights: Map<number, number | null> = clusterWeight?.weights ?? new Map(dailyDays.map((d) => [d, 1]))

    clusterRows.push(...buildLineCategoryRows(
      formatLineLabel(lineCode),
      cluster.clusterName,
      lineRows,
      colCount,
      dayToCol,
      dayWeights,
    ))
  }

  const outlineRows = rowsByLine.get(OUTLINE_LABEL) ?? []
  if (outlineRows.length > 0) {
    clusterRows.push(...buildOutlineCategoryRows(outlineRows, colCount))
  }

  if (clusterRows.length === 0) return empty

  return {
    aoa: [...headers, ...clusterRows],
    warnings,
  }
}
