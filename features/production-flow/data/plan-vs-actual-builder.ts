import type { ItemMapping } from './item-mapping-firestore'

type CellValue = string | number | null

/**
 * Merge RP (plan) and LHP (actual) AoA into a unified horizontal Plan vs Actual view.
 *
 * Output columns:
 *   [0] LINE
 *   [1] Plan ITEM NO  [2] Plan ITEM
 *   [3] Actual ITEM NO [4] Actual ITEM
 *   [5..] interleaved data:
 *     - Daily cols: Plan, Actual (2 sub-cols)
 *     - Period cols (P1-P4, YTD P1-P4, GRAND): Plan, Actual, % (3 sub-cols)
 *
 * When cutoffDay is set, daily cols beyond the cutoff are removed.
 * Period subtotals (P/YTD) are recalculated from included dailies (partial periods kept).
 * Periods with zero included dailies are hidden entirely.
 * GRAND is always recalculated as sum of all included dailies.
 *
 * Each mapped pair produces 1 row with Plan and Actual data side by side.
 * Unmatched items show '—' and '(Tanpa pasangan)' on the missing side.
 */
export function buildPlanVsActualAoa(
  rpAoa: CellValue[][],
  lhpAoa: CellValue[][],
  mappings: ItemMapping[],
  cutoffDay?: number,
): CellValue[][] {
  if (rpAoa.length < 3 || lhpAoa.length < 3) return []

  // ── 1. Build column descriptors & headers ─────────────────────────────
  const dataColCount = (rpAoa[0]?.length ?? 40) - 3
  const tglRow = rpAoa[0] ?? []
  const descriptors = buildColDescriptors(tglRow, dataColCount, cutoffDay)
  const headers = buildHeaders(rpAoa, descriptors)

  // ── 2. Index data rows by itemNo ──────────────────────────────────────
  const rpRowMap = indexRowsByItemNo(rpAoa)
  const lhpRowMap = indexRowsByItemNo(lhpAoa)

  // ── 3. Build item groups ──────────────────────────────────────────────
  const usedRpNos = new Set<string>()
  const usedLhpNos = new Set<string>()

  interface ItemGroup {
    line: string
    rank: number // 0=matched, 1=rp-only, 2=lhp-only
    sortCode: string
    actualItemName: string
    row: CellValue[]
  }

  const groups: ItemGroup[] = []

  // 3a. From mappings — expand multi-line items per LINE
  for (const m of mappings) {
    const rpRows = m.rpItemNo ? rpRowMap.get(m.rpItemNo) ?? [] : []
    const lhpRows = m.lhpItemNo ? lhpRowMap.get(m.lhpItemNo) ?? [] : []

    const rpByLine = groupRowsByLine(rpRows)
    const lhpByLine = groupRowsByLine(lhpRows)

    const allLines = new Set([...rpByLine.keys(), ...lhpByLine.keys()])

    if (allLines.size === 0) {
      const line = resolveGroupLine(m)
      const rank = (m.rpItemNo && m.lhpItemNo) ? 0 : m.rpItemNo ? 1 : 2
      groups.push({
        line, rank,
        sortCode: m.rpItemNo || m.lhpItemNo || '',
        actualItemName: m.lhpItemName || '',
        row: buildHorizontalRow(
          line,
          m.rpItemNo || '—', m.rpItemName || '(Tanpa pasangan)',
          m.lhpItemNo || '—', m.lhpItemName || '(Tanpa pasangan)',
          undefined, undefined, descriptors,
        ),
      })
    } else {
      for (const line of allLines) {
        const rpDataRow = rpByLine.get(line)
        const lhpDataRow = lhpByLine.get(line)
        const hasRp = !!rpDataRow
        const hasLhp = !!lhpDataRow
        const rank = (hasRp && hasLhp) ? 0 : hasRp ? 1 : 2

        groups.push({
          line, rank,
          sortCode: m.rpItemNo || m.lhpItemNo || '',
          actualItemName: m.lhpItemName || '',
          row: buildHorizontalRow(
            line,
            m.rpItemNo || '—', m.rpItemName || '(Tanpa pasangan)',
            m.lhpItemNo || '—', m.lhpItemName || '(Tanpa pasangan)',
            hasRp ? rpDataRow : undefined,
            hasLhp ? lhpDataRow : undefined,
            descriptors,
          ),
        })
      }
    }

    if (m.rpItemNo) usedRpNos.add(m.rpItemNo)
    if (m.lhpItemNo) usedLhpNos.add(m.lhpItemNo)
  }

  // 3b. Unmatched RP items
  for (const [itemNo, rows] of rpRowMap) {
    if (usedRpNos.has(itemNo)) continue
    for (const row of rows) {
      const line = String(row[0] ?? '').trim() || 'zzz'
      const itemName = String(row[2] ?? '').trim()
      groups.push({
        line, rank: 1, sortCode: itemNo, actualItemName: '',
        row: buildHorizontalRow(line, itemNo, itemName, '—', '(Tanpa pasangan)', row, undefined, descriptors),
      })
    }
  }

  // 3c. Unmatched LHP items
  for (const [itemNo, rows] of lhpRowMap) {
    if (usedLhpNos.has(itemNo)) continue
    for (const row of rows) {
      const line = String(row[0] ?? '').trim() || 'zzz'
      const itemName = String(row[2] ?? '').trim()
      groups.push({
        line, rank: 2, sortCode: itemNo, actualItemName: itemName,
        row: buildHorizontalRow(line, '—', '(Tanpa pasangan)', itemNo, itemName, undefined, row, descriptors),
      })
    }
  }

  // ── 4. Sort groups ────────────────────────────────────────────────────
  groups.sort((a, b) => {
    const lineCmp = a.line.localeCompare(b.line, undefined, { numeric: true })
    if (lineCmp !== 0) return lineCmp
    const aHasActual = a.actualItemName !== ''
    const bHasActual = b.actualItemName !== ''
    if (aHasActual !== bHasActual) return aHasActual ? -1 : 1
    if (aHasActual && bHasActual) {
      const nameCmp = a.actualItemName.localeCompare(b.actualItemName, undefined, { sensitivity: 'base' })
      if (nameCmp !== 0) return nameCmp
    }
    if (a.rank !== b.rank) return a.rank - b.rank
    return a.sortCode.localeCompare(b.sortCode)
  })

  // ── 5. Flatten ────────────────────────────────────────────────────────
  const result: CellValue[][] = [...headers]
  for (const g of groups) {
    result.push(g.row)
  }

  return result
}

// ── Types & Constants ──────────────────────────────────────────────────────

interface ColDescriptor {
  originalIndex: number
  type: 'daily' | 'period' | 'ytd' | 'grand'
  day?: number
  include: boolean
  /** Original data-col indices of dailies to sum (only populated when cutoff is active). */
  recalcDailyIndices: number[]
}

const PERIOD_ONLY_LABELS = new Set(['P1', 'P2', 'P3', 'P4'])

// ── Helpers ────────────────────────────────────────────────────────────────

/** Parse day number from TGL header value like "22/2/2026" → 22. Returns null for non-date labels. */
function parseDayFromTgl(tglVal: CellValue): number | null {
  if (tglVal == null) return null
  const s = String(tglVal).trim()
  const match = s.match(/^(\d{1,2})\//)
  if (!match) return null
  return parseInt(match[1], 10)
}

/**
 * Build column descriptors that determine which data columns to include and
 * whether period/ytd/grand values need recalculation.
 *
 * When cutoffDay is null/undefined: all cols included, P/YTD/GRAND use original values.
 * When cutoffDay is set: dailies > cutoff excluded, P/YTD/GRAND recalculated from included dailies.
 */
function buildColDescriptors(tglRow: CellValue[], dataColCount: number, cutoffDay?: number): ColDescriptor[] {
  const hasCutoff = cutoffDay != null
  const descriptors: ColDescriptor[] = []
  const currentPeriodDailies: number[] = []
  const allIncludedDailies: number[] = []

  for (let i = 0; i < dataColCount; i++) {
    const label = String(tglRow[3 + i] ?? '').trim()

    if (label === 'GRAND') {
      descriptors.push({
        originalIndex: i,
        type: 'grand',
        include: !hasCutoff || allIncludedDailies.length > 0,
        recalcDailyIndices: hasCutoff ? [...allIncludedDailies] : [],
      })
    } else if (label.startsWith('YTD')) {
      // YTD follows its P — include if the preceding P was included
      const lastDesc = descriptors[descriptors.length - 1]
      const include = !hasCutoff || (lastDesc?.type === 'period' ? lastDesc.include : false)
      descriptors.push({
        originalIndex: i,
        type: 'ytd',
        include,
        recalcDailyIndices: hasCutoff ? [...allIncludedDailies] : [],
      })
      currentPeriodDailies.length = 0
    } else if (PERIOD_ONLY_LABELS.has(label)) {
      if (hasCutoff) {
        const includedInPeriod = currentPeriodDailies.filter(idx => descriptors[idx].include)
        descriptors.push({
          originalIndex: i,
          type: 'period',
          include: includedInPeriod.length > 0,
          recalcDailyIndices: includedInPeriod,
        })
      } else {
        descriptors.push({
          originalIndex: i,
          type: 'period',
          include: true,
          recalcDailyIndices: [],
        })
      }
    } else {
      // Daily column
      const day = parseDayFromTgl(tglRow[3 + i])
      const include = !hasCutoff || (day != null && day <= cutoffDay)
      descriptors.push({
        originalIndex: i,
        type: 'daily',
        day: day ?? undefined,
        include,
        recalcDailyIndices: [],
      })
      currentPeriodDailies.push(i)
      if (include) allIncludedDailies.push(i)
    }
  }

  return descriptors
}

/** Build 3 header rows based on included column descriptors. */
function buildHeaders(rpAoa: CellValue[][], descriptors: ColDescriptor[]): CellValue[][] {
  const meta0: CellValue[] = ['TGL', '', '', '', '']
  const meta1: CellValue[] = ['HARI', '', '', '', '']
  const meta2: CellValue[] = ['LINE', 'Plan ITEM NO', 'Plan ITEM', 'Actual ITEM NO', 'Actual ITEM']

  const data0: CellValue[] = []
  const data1: CellValue[] = []
  const data2: CellValue[] = []

  for (const desc of descriptors) {
    if (!desc.include) continue
    const tglVal = rpAoa[0]?.[3 + desc.originalIndex] ?? null
    const hariVal = rpAoa[1]?.[3 + desc.originalIndex] ?? null

    if (desc.type !== 'daily') {
      // 3 sub-cols: Plan, Actual, %
      data0.push(tglVal, tglVal, tglVal)
      data1.push(hariVal, hariVal, hariVal)
      data2.push('Plan', 'Actual', '%')
    } else {
      // 2 sub-cols: Plan, Actual
      data0.push(tglVal, tglVal)
      data1.push(hariVal, hariVal)
      data2.push('Plan', 'Actual')
    }
  }

  return [
    [...meta0, ...data0],
    [...meta1, ...data1],
    [...meta2, ...data2],
  ]
}

function indexRowsByItemNo(aoa: CellValue[][]): Map<string, CellValue[][]> {
  const map = new Map<string, CellValue[][]>()
  for (let i = 3; i < aoa.length; i++) {
    const row = aoa[i]
    if (!row) continue
    const itemNo = String(row[1] ?? '').trim()
    if (!itemNo) continue
    const existing = map.get(itemNo)
    if (existing) {
      existing.push(row)
    } else {
      map.set(itemNo, [row])
    }
  }
  return map
}

/**
 * Build a single horizontal row with RP and LHP data interleaved.
 * Daily cols: [Plan, Actual]. Period cols: [Plan, Actual, %].
 * When cutoff is active (recalcDailyIndices populated), recalculate P/YTD/GRAND.
 * When no cutoff (recalcDailyIndices empty), use original values from source row.
 */
function buildHorizontalRow(
  line: string,
  rpItemNo: string,
  rpItemName: string,
  lhpItemNo: string,
  lhpItemName: string,
  rpSourceRow: CellValue[] | undefined,
  lhpSourceRow: CellValue[] | undefined,
  descriptors: ColDescriptor[],
): CellValue[] {
  const row: CellValue[] = [line, rpItemNo, rpItemName, lhpItemNo, lhpItemName]

  for (const desc of descriptors) {
    if (!desc.include) continue

    let rpVal: CellValue
    let lhpVal: CellValue

    if (desc.type === 'daily' || desc.recalcDailyIndices.length === 0) {
      // Daily col or no-cutoff period/ytd/grand: use original value
      rpVal = rpSourceRow ? (rpSourceRow[3 + desc.originalIndex] ?? null) : null
      lhpVal = lhpSourceRow ? (lhpSourceRow[3 + desc.originalIndex] ?? null) : null
    } else {
      // Cutoff active: recalculate from included dailies
      rpVal = sumDailies(rpSourceRow, desc.recalcDailyIndices)
      lhpVal = sumDailies(lhpSourceRow, desc.recalcDailyIndices)
    }

    row.push(rpVal, lhpVal)

    if (desc.type !== 'daily') {
      row.push(calcPercentage(rpVal, lhpVal))
    }
  }

  return row
}

/** Group an array of source rows by their LINE value (col 0). */
function groupRowsByLine(rows: CellValue[][]): Map<string, CellValue[]> {
  const map = new Map<string, CellValue[]>()
  for (const row of rows) {
    const line = String(row[0] ?? '').trim() || 'zzz'
    map.set(line, row)
  }
  return map
}

function resolveGroupLine(m: ItemMapping): string {
  if (m.rpLines && m.rpLines.length > 0) return m.rpLines[0]
  if (m.lhpLines && m.lhpLines.length > 0) return m.lhpLines[0]
  return 'zzz'
}

/** Sum daily values at specified original data-col indices from a source row. */
function sumDailies(sourceRow: CellValue[] | undefined, dailyIndices: number[]): CellValue {
  if (!sourceRow || dailyIndices.length === 0) return null
  let sum = 0
  let hasAnyValue = false
  for (const idx of dailyIndices) {
    const val = sourceRow[3 + idx]
    if (val == null || val === '') continue
    const n = typeof val === 'number' ? val : Number(val)
    if (!isNaN(n)) {
      sum += n
      hasAnyValue = true
    }
  }
  return hasAnyValue ? sum : null
}

function calcPercentage(plan: CellValue, actual: CellValue): CellValue {
  const p = typeof plan === 'number' ? plan : Number(plan)
  const a = typeof actual === 'number' ? actual : Number(actual)
  if (isNaN(p) || isNaN(a) || p === 0) return ''
  return `${((a / p) * 100).toFixed(2)}%`
}
