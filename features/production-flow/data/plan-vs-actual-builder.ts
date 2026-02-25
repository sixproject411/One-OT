import type { ItemMapping } from './item-mapping-firestore'

type CellValue = string | number | null

/**
 * Merge RP (plan) and LHP (actual) AoA into a unified Plan vs Actual view.
 *
 * Output columns (41 total):
 *   [0] LINE  [1] TYPE  [2] ITEM NO  [3] ITEM  [4..40] date/P/YTD/GRAND values (from original cols 3-39)
 *
 * Each mapped pair produces 2 rows: RP row + LHP row.
 * Unmatched items also appear with their counterpart row filled with nulls.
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
    rpRow: CellValue[]
    lhpRow: CellValue[]
  }

  const groups: ItemGroup[] = []

  // 3a. From mappings — expand multi-line items per LINE
  for (const m of mappings) {
    const rpRows = m.rpItemNo ? rpRowMap.get(m.rpItemNo) ?? [] : []
    const lhpRows = m.lhpItemNo ? lhpRowMap.get(m.lhpItemNo) ?? [] : []

    // Group source rows by LINE
    const rpByLine = groupRowsByLine(rpRows)
    const lhpByLine = groupRowsByLine(lhpRows)

    // Union all LINEs from both sides
    const allLines = new Set([...rpByLine.keys(), ...lhpByLine.keys()])

    if (allLines.size === 0) {
      // Both sides empty (mapping exists but no data) — use resolved line
      const line = resolveGroupLine(m)
      const rank = (m.rpItemNo && m.lhpItemNo) ? 0 : m.rpItemNo ? 1 : 2
      groups.push({
        line,
        rank,
        sortCode: m.rpItemNo || m.lhpItemNo || '',
        rpRow: buildOutputRow(line, 'RP', m.rpItemNo || '—', m.rpItemName || '(Tanpa pasangan)', undefined, dataColCount),
        lhpRow: buildOutputRow(line, 'LHP', m.lhpItemNo || '—', m.lhpItemName || '(Tanpa pasangan)', undefined, dataColCount),
      })
    } else {
      // Create a group per LINE
      for (const line of allLines) {
        const rpDataRow = rpByLine.get(line)
        const lhpDataRow = lhpByLine.get(line)

        const hasRp = !!rpDataRow
        const hasLhp = !!lhpDataRow
        const rank = (hasRp && hasLhp) ? 0 : hasRp ? 1 : 2

        const rpRow = hasRp
          ? buildOutputRow(line, 'RP', m.rpItemNo || '—', m.rpItemName || '(Tanpa pasangan)', rpDataRow, dataColCount)
          : buildOutputRow(line, 'RP', m.rpItemNo || '—', m.rpItemName || '(Tanpa pasangan)', undefined, dataColCount)
        const lhpRow = hasLhp
          ? buildOutputRow(line, 'LHP', m.lhpItemNo || '—', m.lhpItemName || '(Tanpa pasangan)', lhpDataRow, dataColCount)
          : buildOutputRow(line, 'LHP', m.lhpItemNo || '—', m.lhpItemName || '(Tanpa pasangan)', undefined, dataColCount)

        groups.push({ line, rank, sortCode: m.rpItemNo || m.lhpItemNo || '', rpRow, lhpRow })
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
      const rpRow = buildOutputRow(line, 'RP', itemNo, itemName, row, dataColCount)
      const lhpRow = buildEmptyRow(line, 'LHP', dataColCount)
      groups.push({ line, rank: 1, sortCode: itemNo, rpRow, lhpRow })
    }
  }

  // 3c. Unmatched LHP items (not in any mapping) — expand per row
  for (const [itemNo, rows] of lhpRowMap) {
    if (usedLhpNos.has(itemNo)) continue
    for (const row of rows) {
      const line = String(row[0] ?? '').trim() || 'zzz'
      const itemName = String(row[2] ?? '').trim()
      const rpRow = buildEmptyRow(line, 'RP', dataColCount)
      const lhpRow = buildOutputRow(line, 'LHP', itemNo, itemName, row, dataColCount)
      groups.push({ line, rank: 2, sortCode: itemNo, rpRow, lhpRow })
    }
  }

  // ── 4. Sort groups ─────────────────────────────────────────────────────
  groups.sort((a, b) => {
    // Primary: LINE terkecil
    const lineCmp = a.line.localeCompare(b.line, undefined, { numeric: true })
    if (lineCmp !== 0) return lineCmp
    // Secondary: matched → rp-only → lhp-only
    if (a.rank !== b.rank) return a.rank - b.rank
    // Tertiary: by item code
    return a.sortCode.localeCompare(b.sortCode)
  })

  // ── 5. Flatten ─────────────────────────────────────────────────────────
  const result: CellValue[][] = [...headers]
  for (const g of groups) {
    result.push(g.rpRow)
    result.push(g.lhpRow)
  }

  return result
}

// ── Helpers ────────────────────────────────────────────────────────────────

function buildHeaders(rpAoa: CellValue[][], dataColCount: number): CellValue[][] {
  const dataCols = (startCol: number) =>
    Array.from({ length: dataColCount }, (_, i) => rpAoa[0]?.[startCol + i] ?? null)

  // Row 0: TGL row
  const row0: CellValue[] = ['TGL', '', '', '', ...dataCols(3)]
  // Row 1: HARI row
  const row1: CellValue[] = ['HARI', '', '', '', ...(rpAoa[1]?.slice(3, 3 + dataColCount) ?? Array(dataColCount).fill(null))]
  // Row 2: Labels
  const row2: CellValue[] = ['LINE', 'TYPE', 'ITEM NO', 'ITEM', ...Array(dataColCount).fill('')]

  return [row0, row1, row2]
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

function buildOutputRow(
  line: string,
  type: 'RP' | 'LHP',
  itemNo: string,
  itemName: string,
  sourceRow: CellValue[] | undefined,
  dataColCount: number,
): CellValue[] {
  const row: CellValue[] = [line, type, itemNo, itemName]
  if (sourceRow) {
    for (let i = 3; i < 3 + dataColCount; i++) {
      row.push(sourceRow[i] ?? null)
    }
  } else {
    for (let i = 0; i < dataColCount; i++) {
      row.push(null)
    }
  }
  return row
}

function buildEmptyRow(line: string, type: 'RP' | 'LHP', dataColCount: number): CellValue[] {
  return [line, type, '—', '(Tanpa pasangan)', ...Array(dataColCount).fill(null)]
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
