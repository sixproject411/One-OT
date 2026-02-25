import type { ItemMapping } from './item-mapping-firestore'

type CellValue = string | number | null

/**
 * Merge RP (plan) and LHP (actual) AoA into a unified horizontal Plan vs Actual view.
 *
 * Output columns (5 + 37×2 = 79 total):
 *   [0] LINE
 *   [1] RP ITEM NO  [2] RP ITEM
 *   [3] LHP ITEM NO [4] LHP ITEM
 *   [5..78] interleaved data: RP val, LHP val for each of the 37 original data columns
 *
 * Each mapped pair produces 1 row with RP and LHP data side by side.
 * Unmatched items show '—' and '(Tanpa pasangan)' on the missing side.
 */
export function buildPlanVsActualAoa(
  rpAoa: CellValue[][],
  lhpAoa: CellValue[][],
  mappings: ItemMapping[],
): CellValue[][] {
  if (rpAoa.length < 3 || lhpAoa.length < 3) return []

  // ── 1. Build header rows (3 rows) ──────────────────────────────────────
  const dataColCount = (rpAoa[0]?.length ?? 40) - 3 // cols 3..end from original
  const headers = buildHeaders(rpAoa, dataColCount)

  // ── 2. Index data rows by itemNo ───────────────────────────────────────
  const rpRowMap = indexRowsByItemNo(rpAoa)
  const lhpRowMap = indexRowsByItemNo(lhpAoa)

  // ── 3. Build item groups ───────────────────────────────────────────────
  const usedRpNos = new Set<string>()
  const usedLhpNos = new Set<string>()

  interface ItemGroup {
    line: string
    rank: number // 0=matched, 1=rp-only, 2=lhp-only
    sortCode: string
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
      // Both sides empty (mapping exists but no data) — use resolved line
      const line = resolveGroupLine(m)
      const rank = (m.rpItemNo && m.lhpItemNo) ? 0 : m.rpItemNo ? 1 : 2
      groups.push({
        line,
        rank,
        sortCode: m.rpItemNo || m.lhpItemNo || '',
        row: buildHorizontalRow(
          line,
          m.rpItemNo || '—', m.rpItemName || '(Tanpa pasangan)',
          m.lhpItemNo || '—', m.lhpItemName || '(Tanpa pasangan)',
          undefined, undefined, dataColCount,
        ),
      })
    } else {
      // Create a group per LINE
      for (const line of allLines) {
        const rpDataRow = rpByLine.get(line)
        const lhpDataRow = lhpByLine.get(line)

        const hasRp = !!rpDataRow
        const hasLhp = !!lhpDataRow
        const rank = (hasRp && hasLhp) ? 0 : hasRp ? 1 : 2

        groups.push({
          line,
          rank,
          sortCode: m.rpItemNo || m.lhpItemNo || '',
          row: buildHorizontalRow(
            line,
            m.rpItemNo || '—', m.rpItemName || '(Tanpa pasangan)',
            m.lhpItemNo || '—', m.lhpItemName || '(Tanpa pasangan)',
            hasRp ? rpDataRow : undefined,
            hasLhp ? lhpDataRow : undefined,
            dataColCount,
          ),
        })
      }
    }

    if (m.rpItemNo) usedRpNos.add(m.rpItemNo)
    if (m.lhpItemNo) usedLhpNos.add(m.lhpItemNo)
  }

  // 3b. Unmatched RP items (not in any mapping) — expand per row
  for (const [itemNo, rows] of rpRowMap) {
    if (usedRpNos.has(itemNo)) continue
    for (const row of rows) {
      const line = String(row[0] ?? '').trim() || 'zzz'
      const itemName = String(row[2] ?? '').trim()
      groups.push({
        line, rank: 1, sortCode: itemNo,
        row: buildHorizontalRow(line, itemNo, itemName, '—', '(Tanpa pasangan)', row, undefined, dataColCount),
      })
    }
  }

  // 3c. Unmatched LHP items (not in any mapping) — expand per row
  for (const [itemNo, rows] of lhpRowMap) {
    if (usedLhpNos.has(itemNo)) continue
    for (const row of rows) {
      const line = String(row[0] ?? '').trim() || 'zzz'
      const itemName = String(row[2] ?? '').trim()
      groups.push({
        line, rank: 2, sortCode: itemNo,
        row: buildHorizontalRow(line, '—', '(Tanpa pasangan)', itemNo, itemName, undefined, row, dataColCount),
      })
    }
  }

  // ── 4. Sort groups ─────────────────────────────────────────────────────
  groups.sort((a, b) => {
    const lineCmp = a.line.localeCompare(b.line, undefined, { numeric: true })
    if (lineCmp !== 0) return lineCmp
    if (a.rank !== b.rank) return a.rank - b.rank
    return a.sortCode.localeCompare(b.sortCode)
  })

  // ── 5. Flatten (1 row per group) ───────────────────────────────────────
  const result: CellValue[][] = [...headers]
  for (const g of groups) {
    result.push(g.row)
  }

  return result
}

// ── Helpers ────────────────────────────────────────────────────────────────

/**
 * Build 3 header rows for horizontal interleaved layout.
 *
 * Row 0 (TGL):  "", "", "", "", "", date1, date1, date2, date2, ...
 * Row 1 (HARI): "", "", "", "", "", day1,  day1,  day2,  day2,  ...
  * Row 2 (Labels): LINE, Plan ITEM NO, Plan ITEM, Actual ITEM NO, Actual ITEM, Plan, Actual, Plan, Actual, ...
  */
function buildHeaders(rpAoa: CellValue[][], dataColCount: number): CellValue[][] {
  const meta0: CellValue[] = ['TGL', '', '', '', '']
  const meta1: CellValue[] = ['HARI', '', '', '', '']
  const meta2: CellValue[] = ['LINE', 'Plan ITEM NO', 'Plan ITEM', 'Actual ITEM NO', 'Actual ITEM']

  const data0: CellValue[] = []
  const data1: CellValue[] = []
  const data2: CellValue[] = []

  for (let i = 0; i < dataColCount; i++) {
    const tglVal = rpAoa[0]?.[3 + i] ?? null
    const hariVal = rpAoa[1]?.[3 + i] ?? null

    // Each original data col becomes 2 sub-cols: RP, LHP
    data0.push(tglVal, tglVal)
    data1.push(hariVal, hariVal)
    data2.push('RP', 'LHP')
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
 *
 * Layout: [LINE, rpItemNo, rpItemName, lhpItemNo, lhpItemName, rpD1, lhpD1, rpD2, lhpD2, ...]
 */
function buildHorizontalRow(
  line: string,
  rpItemNo: string,
  rpItemName: string,
  lhpItemNo: string,
  lhpItemName: string,
  rpSourceRow: CellValue[] | undefined,
  lhpSourceRow: CellValue[] | undefined,
  dataColCount: number,
): CellValue[] {
  const row: CellValue[] = [line, rpItemNo, rpItemName, lhpItemNo, lhpItemName]

  for (let i = 0; i < dataColCount; i++) {
    const rpVal = rpSourceRow ? (rpSourceRow[3 + i] ?? null) : null
    const lhpVal = lhpSourceRow ? (lhpSourceRow[3 + i] ?? null) : null
    row.push(rpVal, lhpVal)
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
