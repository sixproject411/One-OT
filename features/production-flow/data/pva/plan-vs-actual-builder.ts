import type { ItemMappingByLine } from '@/features/production-flow/data/item-mapping/item-mapping-by-line-firestore'

type CellValue = string | number | Date | null

interface TimestampLike {
  toDate: () => Date
}

interface DateParts {
  day: number
  month: number
  year: number
}

interface DateParseOptions {
  preferredMonth?: number
}

/**
 * Merge RP (plan) and LHP (actual) AoA into a unified horizontal Plan vs Actual view.
 *
 * Output columns:
 *   [0] LINE
 *   [1] Plan ITEM NO  [2] Plan ITEM
 *   [3] Actual ITEM NO [4] Actual ITEM
 *   [5..] interleaved data:
 *     - Daily cols: Plan, Actual (2 sub-cols)
 *     - Period cols (P1+, YTD P1+, GRAND): Plan, Actual, % (3 sub-cols)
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
  mappings: ItemMappingByLine[],
  cutoffDay?: number,
  reportMonthKey?: string,
): CellValue[][] {
  if (rpAoa.length < 3 || lhpAoa.length < 3) return []

  // ── 1. Build column descriptors & headers ─────────────────────────────
  const dataColCount = (rpAoa[0]?.length ?? 40) - 3
  const tglRow = rpAoa[0] ?? []
  const preferredMonth = parseMonthFromMonthKey(reportMonthKey)
  const descriptors = buildColDescriptors(tglRow, dataColCount, cutoffDay, preferredMonth)
  const headers = buildHeaders(rpAoa, descriptors)

  // ── 2. Index data rows by itemNo ──────────────────────────────────────
  const rpRowMap = indexRowsByItemNo(rpAoa)
  const lhpRowMap = indexRowsByItemNo(lhpAoa)
  const rpDateIndexByKey = indexDateColsByKey(rpAoa[0] ?? [], preferredMonth)
  const lhpDateIndexByKey = indexDateColsByKey(lhpAoa[0] ?? [], preferredMonth)
  const rpResolver = createSourceRowResolver(descriptors, rpDateIndexByKey)
  const lhpResolver = createSourceRowResolver(descriptors, lhpDateIndexByKey)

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

  // 3a. From mappings (per-LINE)
  for (const m of mappings) {
    const line = normalizeLineCode(m.lineCode || resolveGroupLine(m))
    const rpItemNos = getSourceItemNos(m, 'rpUpdate')
    const lhpItemNos = getSourceItemNos(m, 'lhp')
    const rpRows = collectRowsByLineAndItemNos(rpRowMap, rpItemNos, line)
    const lhpRows = collectRowsByLineAndItemNos(lhpRowMap, lhpItemNos, line)
    const hasRp = rpRows.length > 0
    const hasLhp = lhpRows.length > 0
    const rank = (hasRp && hasLhp) ? 0 : hasRp ? 1 : 2

    const [rpDisplayNo, rpDisplayName] = buildGroupMetaDisplay(
      rpItemNos,
      getSourceItemNames(m, 'rpUpdate'),
      '—',
      '(Tanpa pasangan)',
    )
    const [lhpDisplayNo, lhpDisplayName] = buildGroupMetaDisplay(
      lhpItemNos,
      getSourceItemNames(m, 'lhp'),
      '—',
      '(Tanpa pasangan)',
    )

    groups.push({
      line,
      rank,
      sortCode: m.groupName || rpItemNos[0] || lhpItemNos[0] || '',
      actualItemName: lhpDisplayName || '',
      row: buildHorizontalRowGroup(
        line,
        rpDisplayNo,
        rpDisplayName,
        lhpDisplayNo,
        lhpDisplayName,
        rpRows,
        lhpRows,
        descriptors,
        rpResolver,
        lhpResolver,
      ),
    })

    rpItemNos.forEach((itemNo) => usedRpNos.add(makeLineItemKey(line, itemNo)))
    lhpItemNos.forEach((itemNo) => usedLhpNos.add(makeLineItemKey(line, itemNo)))
  }

  // 3b. Unmatched RP items
  for (const [itemNo, rows] of rpRowMap) {
    for (const row of rows) {
      const line = normalizeLineCode(String(row[0] ?? '').trim() || 'zzz')
      if (usedRpNos.has(makeLineItemKey(line, itemNo))) continue
      const itemName = String(row[2] ?? '').trim()
      groups.push({
        line, rank: 1, sortCode: itemNo, actualItemName: '',
        row: buildHorizontalRow(
          line,
          itemNo,
          itemName,
          '—',
          '(Tanpa pasangan)',
          row,
          undefined,
          descriptors,
          rpResolver,
          lhpResolver,
        ),
      })
    }
  }

  // 3c. Unmatched LHP items
  for (const [itemNo, rows] of lhpRowMap) {
    for (const row of rows) {
      const line = normalizeLineCode(String(row[0] ?? '').trim() || 'zzz')
      if (usedLhpNos.has(makeLineItemKey(line, itemNo))) continue
      const itemName = String(row[2] ?? '').trim()
      groups.push({
        line, rank: 2, sortCode: itemNo, actualItemName: itemName,
        row: buildHorizontalRow(
          line,
          '—',
          '(Tanpa pasangan)',
          itemNo,
          itemName,
          undefined,
          row,
          descriptors,
          rpResolver,
          lhpResolver,
        ),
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

/**
 * Dual-plan variant:
 * Daily: Awal | Update | Actual
 * Period/YTD/GRAND: Awal | Update | Actual | % Awal | % Update
 */
export function buildPlanVsActualAoaDualPlan(
  rpAwalAoa: CellValue[][],
  rpUpdateAoa: CellValue[][],
  lhpAoa: CellValue[][],
  mappings: ItemMappingByLine[],
  cutoffDay?: number,
  reportMonthKey?: string,
): CellValue[][] {
  const hasRpAwal = rpAwalAoa.length >= 3
  const hasRpUpdate = rpUpdateAoa.length >= 3
  const hasLhp = lhpAoa.length >= 3
  if (!hasRpAwal && !hasRpUpdate && !hasLhp) return []

  const baseAoa = hasRpUpdate ? rpUpdateAoa : hasRpAwal ? rpAwalAoa : lhpAoa
  const dataColCount = Math.max((baseAoa[0]?.length ?? 3) - 3, 0)
  const tglRow = baseAoa[0] ?? []
  const preferredMonth = parseMonthFromMonthKey(reportMonthKey)
  const descriptors = buildColDescriptors(tglRow, dataColCount, cutoffDay, preferredMonth)
  const headers = buildHeadersDual(baseAoa, descriptors)

  const rpAwalRowMap = hasRpAwal ? indexRowsByItemNo(rpAwalAoa) : new Map<string, CellValue[][]>()
  const rpUpdateRowMap = hasRpUpdate ? indexRowsByItemNo(rpUpdateAoa) : new Map<string, CellValue[][]>()
  const lhpRowMap = hasLhp ? indexRowsByItemNo(lhpAoa) : new Map<string, CellValue[][]>()
  const rpAwalDateIndexByKey = hasRpAwal ? indexDateColsByKey(rpAwalAoa[0] ?? [], preferredMonth) : new Map<string, number>()
  const rpUpdateDateIndexByKey = hasRpUpdate ? indexDateColsByKey(rpUpdateAoa[0] ?? [], preferredMonth) : new Map<string, number>()
  const lhpDateIndexByKey = hasLhp ? indexDateColsByKey(lhpAoa[0] ?? [], preferredMonth) : new Map<string, number>()
  const rpAwalResolver = createSourceRowResolver(descriptors, rpAwalDateIndexByKey)
  const rpUpdateResolver = createSourceRowResolver(descriptors, rpUpdateDateIndexByKey)
  const lhpResolver = createSourceRowResolver(descriptors, lhpDateIndexByKey)

  const usedAwalKeys = new Set<string>()
  const usedUpdateKeys = new Set<string>()
  const usedLhpKeys = new Set<string>()

  interface ItemGroup {
    line: string
    rank: number
    sortCode: string
    groupName: string
    actualItemName: string
    row: CellValue[]
  }

  const groups: ItemGroup[] = []

  for (const m of mappings) {
    const line = normalizeLineCode(m.lineCode || resolveGroupLine(m))
    const awalItemNos = getSourceItemNos(m, "rpAwal")
    const updateItemNos = getSourceItemNos(m, "rpUpdate")
    const lhpItemNos = getSourceItemNos(m, "lhp")
    const awalRows = collectRowsByLineAndItemNos(rpAwalRowMap, awalItemNos, line)
    const updateRows = collectRowsByLineAndItemNos(rpUpdateRowMap, updateItemNos, line)
    const lhpRows = collectRowsByLineAndItemNos(lhpRowMap, lhpItemNos, line)

    const hasPlan = awalRows.length > 0 || updateRows.length > 0
    const hasActual = lhpRows.length > 0
    const rank = hasPlan && hasActual ? 0 : hasPlan ? 1 : 2

    const [awalDisplayNo, awalDisplayName] = buildGroupMetaDisplay(
      awalItemNos,
      getSourceItemNames(m, "rpAwal"),
      "—",
      "(Tanpa pasangan)",
    )
    const [updateDisplayNo, updateDisplayName] = buildGroupMetaDisplay(
      updateItemNos,
      getSourceItemNames(m, "rpUpdate"),
      "—",
      "(Tanpa pasangan)",
    )
    const [lhpDisplayNo, lhpDisplayName] = buildGroupMetaDisplay(
      lhpItemNos,
      getSourceItemNames(m, "lhp"),
      "—",
      "(Tanpa pasangan)",
    )

    groups.push({
      line,
      rank,
      sortCode: m.groupName || updateItemNos[0] || awalItemNos[0] || lhpItemNos[0] || "",
      groupName: m.groupName || "Group",
      actualItemName: lhpDisplayName || "",
      row: buildHorizontalRowDualGroup(
        line,
        awalDisplayNo,
        awalDisplayName,
        updateDisplayNo,
        updateDisplayName,
        lhpDisplayNo,
        lhpDisplayName,
        awalRows,
        updateRows,
        lhpRows,
        descriptors,
        rpAwalResolver,
        rpUpdateResolver,
        lhpResolver,
      ),
    })

    awalItemNos.forEach((itemNo) => usedAwalKeys.add(makeLineItemKey(line, itemNo)))
    updateItemNos.forEach((itemNo) => usedUpdateKeys.add(makeLineItemKey(line, itemNo)))
    lhpItemNos.forEach((itemNo) => usedLhpKeys.add(makeLineItemKey(line, itemNo)))
  }

  for (const [itemNo, rows] of rpAwalRowMap) {
    for (const row of rows) {
      const line = normalizeLineCode(String(row[0] ?? "").trim() || "zzz")
      if (usedAwalKeys.has(makeLineItemKey(line, itemNo))) continue
      const itemName = String(row[2] ?? "").trim()
      groups.push({
        line,
        rank: 1,
        sortCode: itemNo,
        groupName: "",
        actualItemName: "",
        row: buildHorizontalRowDual(
          line,
          itemNo,
          itemName,
          "—",
          "(Tanpa pasangan)",
          "—",
          "(Tanpa pasangan)",
          row,
          undefined,
          undefined,
          descriptors,
          rpAwalResolver,
          rpUpdateResolver,
          lhpResolver,
        ),
      })
    }
  }

  for (const [itemNo, rows] of rpUpdateRowMap) {
    for (const row of rows) {
      const line = normalizeLineCode(String(row[0] ?? "").trim() || "zzz")
      if (usedUpdateKeys.has(makeLineItemKey(line, itemNo))) continue
      const itemName = String(row[2] ?? "").trim()
      groups.push({
        line,
        rank: 1,
        sortCode: itemNo,
        groupName: "",
        actualItemName: "",
        row: buildHorizontalRowDual(
          line,
          "—",
          "(Tanpa pasangan)",
          itemNo,
          itemName,
          "—",
          "(Tanpa pasangan)",
          undefined,
          row,
          undefined,
          descriptors,
          rpAwalResolver,
          rpUpdateResolver,
          lhpResolver,
        ),
      })
    }
  }

  for (const [itemNo, rows] of lhpRowMap) {
    for (const row of rows) {
      const line = normalizeLineCode(String(row[0] ?? "").trim() || "zzz")
      if (usedLhpKeys.has(makeLineItemKey(line, itemNo))) continue
      const itemName = String(row[2] ?? "").trim()
      groups.push({
        line,
        rank: 2,
        sortCode: itemNo,
        groupName: "",
        actualItemName: itemName,
        row: buildHorizontalRowDual(
          line,
          "—",
          "(Tanpa pasangan)",
          "—",
          "(Tanpa pasangan)",
          itemNo,
          itemName,
          undefined,
          undefined,
          row,
          descriptors,
          rpAwalResolver,
          rpUpdateResolver,
          lhpResolver,
        ),
      })
    }
  }

  groups.sort((a, b) => {
    const lineCmp = a.line.localeCompare(b.line, undefined, { numeric: true })
    if (lineCmp !== 0) return lineCmp
    const groupCmp = a.groupName.localeCompare(b.groupName, undefined, { numeric: true, sensitivity: "base" })
    if (groupCmp !== 0) return groupCmp
    const aHasActual = a.actualItemName !== ""
    const bHasActual = b.actualItemName !== ""
    if (aHasActual !== bHasActual) return aHasActual ? -1 : 1
    if (aHasActual && bHasActual) {
      const nameCmp = a.actualItemName.localeCompare(b.actualItemName, undefined, { sensitivity: "base" })
      if (nameCmp !== 0) return nameCmp
    }
    if (a.rank !== b.rank) return a.rank - b.rank
    return a.sortCode.localeCompare(b.sortCode)
  })

  const result: CellValue[][] = [...headers]
  for (const group of groups) result.push(group.row)
  return result
}

// ── Types & Constants ──────────────────────────────────────────────────────

interface ColDescriptor {
  originalIndex: number
  type: 'daily' | 'period' | 'ytd' | 'grand'
  day?: number
  dateKey?: string
  include: boolean
  /** Original data-col indices of dailies to sum (only populated when cutoff is active). */
  recalcDailyIndices: number[]
}

function isPeriodLabel(label: string): boolean {
  return /^P\d+$/i.test(label.trim())
}

// ── Helpers ────────────────────────────────────────────────────────────────

/** Parse day number from TGL header value like "22/2/2026" → 22. Returns null for non-date labels. */
function parseDayFromTgl(tglVal: CellValue, options?: DateParseOptions): number | null {
  const parts = getDatePartsFromTgl(tglVal, options)
  return parts?.day ?? null
}

/** Parse date key from TGL cell like "28/2/2026" -> "2026-02-28". */
function parseDateKeyFromTgl(tglVal: CellValue, options?: DateParseOptions): string | null {
  const parts = getDatePartsFromTgl(tglVal, options)
  if (!parts) return null
  return `${String(parts.year).padStart(4, '0')}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`
}

function getDatePartsFromTgl(tglVal: CellValue, options?: DateParseOptions): DateParts | null {
  if (tglVal == null) return null

  const fromDate = asValidDate(tglVal)
  if (fromDate) {
    return {
      day: fromDate.getDate(),
      month: fromDate.getMonth() + 1,
      year: fromDate.getFullYear(),
    }
  }

  const s = String(tglVal).trim()
  if (!s) return null

  const slash = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (slash) {
    const left = Number(slash[1])
    const right = Number(slash[2])
    const year = Number(slash[3])
    const parsed = parseSlashDateParts(left, right, year, options)
    if (parsed) return parsed
  }

  const ymd = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (ymd) {
    const year = Number(ymd[1])
    const month = Number(ymd[2])
    const day = Number(ymd[3])
    return isValidDateParts(day, month, year) ? { day, month, year } : null
  }

  return null
}

function isTimestampLike(value: unknown): value is TimestampLike {
  return typeof value === 'object' && value !== null && 'toDate' in value && typeof value.toDate === 'function'
}

function asValidDate(value: unknown): Date | null {
  if (value instanceof Date) {
    return Number.isFinite(value.getTime()) ? value : null
  }

  if (isTimestampLike(value)) {
    const parsed = value.toDate()
    return parsed instanceof Date && Number.isFinite(parsed.getTime()) ? parsed : null
  }

  return null
}

function isValidDateParts(day: number, month: number, year: number): boolean {
  if (!Number.isFinite(day) || !Number.isFinite(month) || !Number.isFinite(year)) return false
  if (day < 1 || day > 31 || month < 1 || month > 12) return false
  return true
}

function parseSlashDateParts(left: number, right: number, year: number, options?: DateParseOptions): DateParts | null {
  const asDmy: DateParts = { day: left, month: right, year }
  const asMdy: DateParts = { day: right, month: left, year }
  const dmyValid = isValidDateParts(asDmy.day, asDmy.month, asDmy.year)
  const mdyValid = isValidDateParts(asMdy.day, asMdy.month, asMdy.year)

  if (!dmyValid && !mdyValid) return null
  if (dmyValid && !mdyValid) return asDmy
  if (!dmyValid && mdyValid) return asMdy

  const preferredMonth = options?.preferredMonth
  if (preferredMonth != null) {
    const dmyMonthMatch = asDmy.month === preferredMonth
    const mdyMonthMatch = asMdy.month === preferredMonth
    if (dmyMonthMatch && !mdyMonthMatch) return asDmy
    if (!dmyMonthMatch && mdyMonthMatch) return asMdy
  }

  return asMdy
}

function parseMonthFromMonthKey(monthKey?: string): number | undefined {
  if (!monthKey) return undefined
  const match = monthKey.match(/^\d{4}-(\d{2})$/)
  if (!match) return undefined
  const month = Number(match[1])
  if (!Number.isFinite(month) || month < 1 || month > 12) return undefined
  return month
}

/** Index daily data columns by date key for a source AOA header row. */
function indexDateColsByKey(tglRow: CellValue[], preferredMonth?: number): Map<string, number> {
  const map = new Map<string, number>()
  for (let i = 3; i < tglRow.length; i += 1) {
    const dateKey = parseDateKeyFromTgl(tglRow[i] ?? null, { preferredMonth })
    if (!dateKey) continue
    const originalIndex = i - 3
    if (!map.has(dateKey)) {
      map.set(dateKey, originalIndex)
    }
  }
  return map
}

function resolveSourceDataIndex(desc: ColDescriptor, dateIndexByKey: Map<string, number>): number {
  if (desc.dateKey) {
    const mapped = dateIndexByKey.get(desc.dateKey)
    if (mapped != null) return mapped
  }
  return desc.originalIndex
}

interface SourceRowValueCache {
  directValuesByOriginalIndex: Map<number, number | null>
  sumByDailyKey: Map<string, number | null>
}

interface SourceRowResolver {
  getValue: (sourceRow: CellValue[] | undefined, desc: ColDescriptor) => CellValue
  getSum: (sourceRow: CellValue[] | undefined, dailyIndices: number[]) => CellValue
}

function createSourceRowResolver(
  descriptors: ColDescriptor[],
  dateIndexByKey: Map<string, number>,
): SourceRowResolver {
  const resolvedSourceIndexByOriginalIndex = new Map<number, number>()
  const rowCache = new WeakMap<CellValue[], SourceRowValueCache>()

  for (const desc of descriptors) {
    resolvedSourceIndexByOriginalIndex.set(desc.originalIndex, resolveSourceDataIndex(desc, dateIndexByKey))
  }

  function getOrCreateCache(sourceRow: CellValue[]): SourceRowValueCache {
    const existing = rowCache.get(sourceRow)
    if (existing) return existing

    const next: SourceRowValueCache = {
      directValuesByOriginalIndex: new Map<number, number | null>(),
      sumByDailyKey: new Map<string, number | null>(),
    }
    rowCache.set(sourceRow, next)
    return next
  }

  function getValue(sourceRow: CellValue[] | undefined, desc: ColDescriptor): CellValue {
    if (!sourceRow) return null
    const cache = getOrCreateCache(sourceRow)
    const cached = cache.directValuesByOriginalIndex.get(desc.originalIndex)
    if (cached !== undefined) return cached

    const sourceDataIndex = resolvedSourceIndexByOriginalIndex.get(desc.originalIndex) ?? desc.originalIndex
    const value = toFiniteNumber(sourceRow[3 + sourceDataIndex])
    cache.directValuesByOriginalIndex.set(desc.originalIndex, value)
    return value
  }

  function getSum(sourceRow: CellValue[] | undefined, dailyIndices: number[]): CellValue {
    if (!sourceRow || dailyIndices.length === 0) return null
    const cache = getOrCreateCache(sourceRow)
    const cacheKey = dailyIndices.join(",")
    const cached = cache.sumByDailyKey.get(cacheKey)
    if (cached !== undefined) return cached

    let sum = 0
    let hasAnyValue = false
    for (const baseDailyIndex of dailyIndices) {
      const dailyDesc = descriptors[baseDailyIndex]
      if (!dailyDesc || dailyDesc.type !== "daily") continue
      const numericValue = getValue(sourceRow, dailyDesc)
      if (typeof numericValue === "number") {
        sum += numericValue
        hasAnyValue = true
      }
    }

    const result = hasAnyValue ? sum : null
    cache.sumByDailyKey.set(cacheKey, result)
    return result
  }

  return { getValue, getSum }
}

/**
 * Build column descriptors that determine which data columns to include and
 * whether period/ytd/grand values need recalculation.
 *
 * When cutoffDay is null/undefined: all cols included, P/YTD/GRAND are still
 * recalculated from daily values to avoid cross-source period-layout drift.
 * When cutoffDay is set: dailies > cutoff excluded, P/YTD/GRAND recalculated from included dailies.
 */
function buildColDescriptors(tglRow: CellValue[], dataColCount: number, cutoffDay?: number, preferredMonth?: number): ColDescriptor[] {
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
        recalcDailyIndices: [...allIncludedDailies],
      })
    } else if (label.startsWith('YTD')) {
      // YTD follows its P — include if the preceding P was included
      const lastDesc = descriptors[descriptors.length - 1]
      const include = !hasCutoff || (lastDesc?.type === 'period' ? lastDesc.include : false)
      descriptors.push({
        originalIndex: i,
        type: 'ytd',
        include,
        recalcDailyIndices: [...allIncludedDailies],
      })
      currentPeriodDailies.length = 0
    } else if (isPeriodLabel(label)) {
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
          recalcDailyIndices: [...currentPeriodDailies],
        })
      }
    } else {
      // Daily column
      const rawTgl = tglRow[3 + i]
      const day = parseDayFromTgl(rawTgl, { preferredMonth })
      const include = !hasCutoff || (day != null && day <= cutoffDay)
      descriptors.push({
        originalIndex: i,
        type: 'daily',
        day: day ?? undefined,
        dateKey: parseDateKeyFromTgl(rawTgl, { preferredMonth }) ?? undefined,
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

function buildHeadersDual(baseAoa: CellValue[][], descriptors: ColDescriptor[]): CellValue[][] {
  const meta0: CellValue[] = ["TGL", "", "", "", "", "", ""]
  const meta1: CellValue[] = ["HARI", "", "", "", "", "", ""]
  const meta2: CellValue[] = [
    "LINE",
    "Awal ITEM NO",
    "Awal ITEM",
    "Update ITEM NO",
    "Update ITEM",
    "Actual ITEM NO",
    "Actual ITEM",
  ]

  const data0: CellValue[] = []
  const data1: CellValue[] = []
  const data2: CellValue[] = []

  for (const desc of descriptors) {
    if (!desc.include) continue
    const tglVal = baseAoa[0]?.[3 + desc.originalIndex] ?? null
    const hariVal = baseAoa[1]?.[3 + desc.originalIndex] ?? null

    data0.push(tglVal, tglVal, tglVal, tglVal, tglVal)
    data1.push(hariVal, hariVal, hariVal, hariVal, hariVal)
    data2.push("Awal", "Update", "Actual", "% Awal", "% Update")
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
 * P/YTD/GRAND are recalculated when recalcDailyIndices is available.
 * This keeps totals consistent even when source tables have different period columns.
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
  rpResolver: SourceRowResolver,
  lhpResolver: SourceRowResolver,
): CellValue[] {
  const row: CellValue[] = [line, rpItemNo, rpItemName, lhpItemNo, lhpItemName]

  for (const desc of descriptors) {
    if (!desc.include) continue

    let rpVal: CellValue
    let lhpVal: CellValue

    if (desc.type === 'daily') {
      rpVal = rpResolver.getValue(rpSourceRow, desc)
      lhpVal = lhpResolver.getValue(lhpSourceRow, desc)
    } else if (desc.recalcDailyIndices.length > 0) {
      rpVal = rpResolver.getSum(rpSourceRow, desc.recalcDailyIndices)
      lhpVal = lhpResolver.getSum(lhpSourceRow, desc.recalcDailyIndices)
    } else {
      rpVal = rpResolver.getValue(rpSourceRow, desc)
      lhpVal = lhpResolver.getValue(lhpSourceRow, desc)
    }

    row.push(rpVal, lhpVal)

    if (desc.type !== 'daily') {
      row.push(calcPercentage(rpVal, lhpVal))
    }
  }

  return row
}

function buildHorizontalRowGroup(
  line: string,
  rpItemNo: string,
  rpItemName: string,
  lhpItemNo: string,
  lhpItemName: string,
  rpSourceRows: CellValue[][],
  lhpSourceRows: CellValue[][],
  descriptors: ColDescriptor[],
  rpResolver: SourceRowResolver,
  lhpResolver: SourceRowResolver,
): CellValue[] {
  const row: CellValue[] = [line, rpItemNo, rpItemName, lhpItemNo, lhpItemName]

  for (const desc of descriptors) {
    if (!desc.include) continue

    let rpVal: CellValue
    let lhpVal: CellValue

    if (desc.type === 'daily') {
      rpVal = getAggregatedSourceValue(rpSourceRows, desc, rpResolver)
      lhpVal = getAggregatedSourceValue(lhpSourceRows, desc, lhpResolver)
    } else if (desc.recalcDailyIndices.length > 0) {
      rpVal = getAggregatedSourceSum(rpSourceRows, desc.recalcDailyIndices, rpResolver)
      lhpVal = getAggregatedSourceSum(lhpSourceRows, desc.recalcDailyIndices, lhpResolver)
    } else {
      rpVal = getAggregatedSourceValue(rpSourceRows, desc, rpResolver)
      lhpVal = getAggregatedSourceValue(lhpSourceRows, desc, lhpResolver)
    }

    row.push(rpVal, lhpVal)

    if (desc.type !== 'daily') {
      row.push(calcPercentage(rpVal, lhpVal))
    }
  }

  return row
}

function buildHorizontalRowDual(
  line: string,
  awalItemNo: string,
  awalItemName: string,
  updateItemNo: string,
  updateItemName: string,
  lhpItemNo: string,
  lhpItemName: string,
  awalSourceRow: CellValue[] | undefined,
  updateSourceRow: CellValue[] | undefined,
  lhpSourceRow: CellValue[] | undefined,
  descriptors: ColDescriptor[],
  awalResolver: SourceRowResolver,
  updateResolver: SourceRowResolver,
  lhpResolver: SourceRowResolver,
): CellValue[] {
  const row: CellValue[] = [
    line,
    awalItemNo,
    awalItemName,
    updateItemNo,
    updateItemName,
    lhpItemNo,
    lhpItemName,
  ]

  for (const desc of descriptors) {
    if (!desc.include) continue

    let awalVal: CellValue
    let updateVal: CellValue
    let actualVal: CellValue

    if (desc.type === "daily") {
      awalVal = awalResolver.getValue(awalSourceRow, desc)
      updateVal = updateResolver.getValue(updateSourceRow, desc)
      actualVal = lhpResolver.getValue(lhpSourceRow, desc)
    } else if (desc.recalcDailyIndices.length > 0) {
      awalVal = awalResolver.getSum(awalSourceRow, desc.recalcDailyIndices)
      updateVal = updateResolver.getSum(updateSourceRow, desc.recalcDailyIndices)
      actualVal = lhpResolver.getSum(lhpSourceRow, desc.recalcDailyIndices)
    } else {
      awalVal = awalResolver.getValue(awalSourceRow, desc)
      updateVal = updateResolver.getValue(updateSourceRow, desc)
      actualVal = lhpResolver.getValue(lhpSourceRow, desc)
    }

    row.push(
      awalVal,
      updateVal,
      actualVal,
      calcPercentage(awalVal, actualVal),
      calcPercentage(updateVal, actualVal),
    )
  }

  return row
}

function buildHorizontalRowDualGroup(
  line: string,
  awalItemNo: string,
  awalItemName: string,
  updateItemNo: string,
  updateItemName: string,
  lhpItemNo: string,
  lhpItemName: string,
  awalSourceRows: CellValue[][],
  updateSourceRows: CellValue[][],
  lhpSourceRows: CellValue[][],
  descriptors: ColDescriptor[],
  awalResolver: SourceRowResolver,
  updateResolver: SourceRowResolver,
  lhpResolver: SourceRowResolver,
): CellValue[] {
  const row: CellValue[] = [
    line,
    awalItemNo,
    awalItemName,
    updateItemNo,
    updateItemName,
    lhpItemNo,
    lhpItemName,
  ]

  for (const desc of descriptors) {
    if (!desc.include) continue

    let awalVal: CellValue
    let updateVal: CellValue
    let actualVal: CellValue

    if (desc.type === "daily") {
      awalVal = getAggregatedSourceValue(awalSourceRows, desc, awalResolver)
      updateVal = getAggregatedSourceValue(updateSourceRows, desc, updateResolver)
      actualVal = getAggregatedSourceValue(lhpSourceRows, desc, lhpResolver)
    } else if (desc.recalcDailyIndices.length > 0) {
      awalVal = getAggregatedSourceSum(awalSourceRows, desc.recalcDailyIndices, awalResolver)
      updateVal = getAggregatedSourceSum(updateSourceRows, desc.recalcDailyIndices, updateResolver)
      actualVal = getAggregatedSourceSum(lhpSourceRows, desc.recalcDailyIndices, lhpResolver)
    } else {
      awalVal = getAggregatedSourceValue(awalSourceRows, desc, awalResolver)
      updateVal = getAggregatedSourceValue(updateSourceRows, desc, updateResolver)
      actualVal = getAggregatedSourceValue(lhpSourceRows, desc, lhpResolver)
    }

    row.push(
      awalVal,
      updateVal,
      actualVal,
      calcPercentage(awalVal, actualVal),
      calcPercentage(updateVal, actualVal),
    )
  }

  return row
}

function getAggregatedSourceValue(
  sourceRows: CellValue[][],
  desc: ColDescriptor,
  resolver: SourceRowResolver,
): CellValue {
  let total = 0
  let hasValue = false

  for (const sourceRow of sourceRows) {
    const value = resolver.getValue(sourceRow, desc)
    const numeric = toFiniteNumber(value)
    if (numeric === null) continue
    total += numeric
    hasValue = true
  }

  return hasValue ? total : null
}

function getAggregatedSourceSum(
  sourceRows: CellValue[][],
  dailyIndices: number[],
  resolver: SourceRowResolver,
): CellValue {
  let total = 0
  let hasValue = false

  for (const sourceRow of sourceRows) {
    const value = resolver.getSum(sourceRow, dailyIndices)
    const numeric = toFiniteNumber(value)
    if (numeric === null) continue
    total += numeric
    hasValue = true
  }

  return hasValue ? total : null
}

function collectRowsByLineAndItemNos(
  rowMap: Map<string, CellValue[][]>,
  itemNos: string[],
  lineCode: string,
): CellValue[][] {
  return itemNos.flatMap((itemNo) =>
    (rowMap.get(itemNo) ?? []).filter((row) => normalizeLineCode(String(row[0] ?? "")) === lineCode),
  )
}

function getSourceItemNos(mapping: ItemMappingByLine, source: "rpAwal" | "rpUpdate" | "lhp"): string[] {
  if (source === "rpAwal") return mapping.rpAwalItemNos?.filter(Boolean) ?? (mapping.rpAwalItemNo ? [mapping.rpAwalItemNo] : [])
  if (source === "rpUpdate") return mapping.rpItemNos?.filter(Boolean) ?? (mapping.rpItemNo ? [mapping.rpItemNo] : [])
  return mapping.lhpItemNos?.filter(Boolean) ?? (mapping.lhpItemNo ? [mapping.lhpItemNo] : [])
}

function getSourceItemNames(mapping: ItemMappingByLine, source: "rpAwal" | "rpUpdate" | "lhp"): string[] {
  if (source === "rpAwal") return mapping.rpAwalItemNames?.filter(Boolean) ?? (mapping.rpAwalItemName ? [mapping.rpAwalItemName] : [])
  if (source === "rpUpdate") return mapping.rpItemNames?.filter(Boolean) ?? (mapping.rpItemName ? [mapping.rpItemName] : [])
  return mapping.lhpItemNames?.filter(Boolean) ?? (mapping.lhpItemName ? [mapping.lhpItemName] : [])
}

function buildGroupMetaDisplay(
  itemNos: string[],
  itemNames: string[],
  emptyNo: string,
  emptyName: string,
): [string, string] {
  if (itemNos.length === 0 && itemNames.length === 0) return [emptyNo, emptyName]

  const firstNo = itemNos[0] ?? emptyNo
  const firstName = itemNames[0] ?? emptyName
  const extraCount = Math.max(itemNos.length, itemNames.length) - 1

  if (extraCount <= 0) return [firstNo, firstName]
  return [`${firstNo} (+${extraCount})`, `${firstName} (+${extraCount})`]
}

function resolveGroupLine(m: ItemMappingByLine): string {
  if (m.rpLines && m.rpLines.length > 0) return m.rpLines[0]
  if (m.lhpLines && m.lhpLines.length > 0) return m.lhpLines[0]
  return 'zzz'
}

function normalizeLineCode(value: string): string {
  const normalized = value.trim().toUpperCase()
  const match = normalized.match(/LINE\s*0*(\d{1,2})/) ?? normalized.match(/^0*(\d{1,2})$/)
  if (!match) return normalized || 'zzz'
  return String(Number(match[1])).padStart(2, '0')
}

function makeLineItemKey(lineCode: string, itemNo: string): string {
  return `${normalizeLineCode(lineCode)}::${String(itemNo ?? '').trim()}`
}

function calcPercentage(plan: CellValue, actual: CellValue): CellValue {
  const p = toFiniteNumber(plan)
  const a = toFiniteNumber(actual)
  if (p === null || a === null || p === 0) return ''
  return `${(a / p) * 100}%`
}

function toFiniteNumber(value: CellValue): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null
  }

  if (typeof value !== 'string') {
    return null
  }

  const trimmed = value.trim()
  if (!trimmed || trimmed === '—') {
    return null
  }

  const normalized = trimmed.replaceAll(',', '')
  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : null
}
