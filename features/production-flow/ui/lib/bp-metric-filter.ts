import type { CellValue } from "@/features/production-flow/ui/lib/dashboard-utils"

// Column indexes in BP AoA
const LINE_COL = 0
const INFO_COL = 2
const ITEM_COL = 3

// These summary rows are never hidden by metric visibility settings
const BP_ALWAYS_VISIBLE = new Set([
  "total pakai",
  "total bs",
  "total % bs (overall)",
  "persentase bs total allu",
  "persentase bs total non-allu",
])

// Title/separator row patterns — rows that are titles, not data rows
function isBpTitleOrBlankRow(row: CellValue[]): boolean {
  const line = String(row[LINE_COL] ?? "").trim()
  const info = String(row[INFO_COL] ?? "").trim()
  const item = String(row[ITEM_COL] ?? "").trim()
  // Blank separator row
  if (!line && !info && !item) return true
  // Title rows injected by filterBpTitleRows (e.g. "UPA WAFER", "SITE: PANDAAN")
  if (line && !info && !item) return true
  return false
}

/**
 * Removes category weight suffix to get the parent category name.
 * "Persentase allu 240g" → "persentase allu"
 * "Persentase karton 22.5g" → "persentase karton"
 * "Persentase kotak" → "persentase kotak"
 */
export function extractBpMetricCategory(metricName: string): string {
  return metricName
    .toLowerCase()
    .trim()
    .replace(/\s*\d+(\.\d+)?\s*g\s*$/i, "")
    .trim()
}

/**
 * Returns true if metricName has a weight suffix (is a per-gramasi variant).
 * "Persentase allu 240g" → true
 * "Persentase allu" → false
 */
export function isBpPerGramasiMetric(metricName: string): boolean {
  return /\d+(\.\d+)?\s*g\s*$/i.test(metricName.trim())
}

export interface BpMetricGroup {
  /** e.g. "Persentase allu" — display name */
  displayName: string
  /** lowercase category key, e.g. "persentase allu" */
  categoryKey: string
  /** child metric names (per-gramasi variants) */
  children: Array<{
    displayName: string
    metricKey: string
  }>
  /** true if this category also has a "total" (non-gramasi) row */
  hasParentRow: boolean
}

/**
 * Extracts unique metric names from BP AoA (col 3) after the header rows,
 * groups them by category, and builds a structured group list.
 *
 * Excludes BP_ALWAYS_VISIBLE summary metrics since those are not toggleable.
 */
export function buildBpMetricGroups(
  aoa: CellValue[][],
  headerRowCount: number,
): BpMetricGroup[] {
  const seenKeys = new Set<string>()
  // category key → { displayName, children: Map<metricKey, displayName>, hasParentRow }
  const categoryMap = new Map<
    string,
    {
      displayName: string
      children: Map<string, string>
      hasParentRow: boolean
    }
  >()

  for (let r = headerRowCount; r < aoa.length; r++) {
    const row = aoa[r] ?? []
    if (isBpTitleOrBlankRow(row)) continue

    const rawItem = String(row[ITEM_COL] ?? "").trim()
    if (!rawItem) continue

    const metricKey = rawItem.toLowerCase()
    if (BP_ALWAYS_VISIBLE.has(metricKey)) continue
    if (seenKeys.has(metricKey)) continue
    seenKeys.add(metricKey)

    const categoryKey = extractBpMetricCategory(rawItem)
    const isPerGramasi = isBpPerGramasiMetric(rawItem)

    if (!categoryMap.has(categoryKey)) {
      // Display name: capitalize first letter
      const displayName = categoryKey.charAt(0).toUpperCase() + categoryKey.slice(1)
      categoryMap.set(categoryKey, {
        displayName,
        children: new Map(),
        hasParentRow: false,
      })
    }

    const entry = categoryMap.get(categoryKey)!

    if (isPerGramasi) {
      // Extract variant suffix for display: "Persentase allu 240g" → "240g"
      const variant = rawItem.replace(new RegExp(`^${rawItem.slice(0, categoryKey.length)}\\s*`, "i"), "").trim()
      entry.children.set(metricKey, variant || rawItem)
    } else {
      // This is the "total" row for this category (no weight suffix)
      entry.hasParentRow = true
    }
  }

  // Build final structure, preserving insertion order
  const groups: BpMetricGroup[] = []
  for (const [categoryKey, entry] of categoryMap) {
    groups.push({
      displayName: entry.displayName,
      categoryKey,
      hasParentRow: entry.hasParentRow,
      children: Array.from(entry.children.entries()).map(([metricKey, variantDisplay]) => ({
        displayName: variantDisplay,
        metricKey,
      })),
    })
  }

  return groups
}

/**
 * Filters BP AoA rows by metric visibility settings.
 * Only applied to data rows (after headerRowCount).
 * Rows in BP_ALWAYS_VISIBLE are never filtered out.
 * Title/blank rows are kept as long as there are visible data rows in their group.
 */
export function filterBpRowsByMetricVisibility(
  aoa: CellValue[][],
  headerRowCount: number,
  disabledMetrics: Set<string>,
): CellValue[][] {
  if (disabledMetrics.size === 0) return aoa

  // Pass 1: determine which data rows are visible
  const visibleRowIndexes = new Set<number>()
  for (let r = headerRowCount; r < aoa.length; r++) {
    const row = aoa[r] ?? []
    if (isBpTitleOrBlankRow(row)) continue
    const metricKey = String(row[ITEM_COL] ?? "").trim().toLowerCase()
    if (!metricKey) continue
    if (BP_ALWAYS_VISIBLE.has(metricKey)) {
      visibleRowIndexes.add(r)
      continue
    }
    if (!disabledMetrics.has(metricKey)) {
      visibleRowIndexes.add(r)
    }
  }

  // Pass 2: for each title/blank row, keep it if its group (same LINE + INFO) has visible rows
  const result: CellValue[][] = []

  // Keep all header rows
  for (let r = 0; r < headerRowCount; r++) {
    result.push(aoa[r]!)
  }

  // Process data rows
  let r = headerRowCount
  while (r < aoa.length) {
    const row = aoa[r] ?? []

    if (isBpTitleOrBlankRow(row)) {
      // Check if any following row in this group is visible
      // A group ends when LINE or INFO changes
      const lineLabel = String(row[LINE_COL] ?? "").trim()
      const infoLabel = String(row[INFO_COL] ?? "").trim()

      let groupHasVisible = false
      for (let lookahead = r + 1; lookahead < aoa.length; lookahead++) {
        const lookaheadRow = aoa[lookahead] ?? []
        if (isBpTitleOrBlankRow(lookaheadRow)) break
        const lookaheadLine = String(lookaheadRow[LINE_COL] ?? "").trim()
        const lookaheadInfo = String(lookaheadRow[INFO_COL] ?? "").trim()
        if (lookaheadLine !== lineLabel || lookaheadInfo !== infoLabel) break
        if (visibleRowIndexes.has(lookahead)) {
          groupHasVisible = true
          break
        }
      }

      if (groupHasVisible) {
        result.push(row)
      }
      r++
      continue
    }

    if (visibleRowIndexes.has(r)) {
      result.push(row)
    }
    r++
  }

  return result
}

/**
 * Get all unique metric keys from groups (flattened, for Select All / Deselect All).
 */
export function getAllBpMetricKeys(groups: BpMetricGroup[]): string[] {
  const keys: string[] = []
  for (const group of groups) {
    if (group.hasParentRow) {
      keys.push(group.categoryKey)
    }
    for (const child of group.children) {
      keys.push(child.metricKey)
    }
  }
  return keys
}
