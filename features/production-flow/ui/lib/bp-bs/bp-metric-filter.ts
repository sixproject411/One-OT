import type { CellValue } from "@/features/production-flow/ui/lib/shared/dashboard-utils"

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

// Known metric type prefixes to strip when extracting material name
const METRIC_PREFIXES = ["persentase", "bs", "pakai"] as const

// Title/separator row patterns — rows that are titles, not data rows
function isBpTitleOrBlankRow(row: CellValue[]): boolean {
  const line = String(row[LINE_COL] ?? "").trim()
  const info = String(row[INFO_COL] ?? "").trim()
  const item = String(row[ITEM_COL] ?? "").trim()
  if (!line && !info && !item) return true
  if (line && !info && !item) return true
  return false
}

/**
 * Extracts the material name from a metric label by stripping the metric
 * type prefix ("pakai", "bs", "persentase") AND the weight suffix.
 *
 * Examples:
 *   "Pakai Allu"           → "allu"
 *   "BS Allu"              → "allu"
 *   "Persentase Allu"      → "allu"
 *   "Persentase Allu 240g" → "allu"
 *   "Pakai Kotak"          → "kotak"
 *   "Persentase Karton 100g" → "karton"
 */
export function extractBpMaterialKey(metricName: string): string {
  let normalized = metricName.toLowerCase().trim()

  // Strip metric type prefix
  for (const prefix of METRIC_PREFIXES) {
    if (normalized.startsWith(`${prefix} `)) {
      normalized = normalized.slice(prefix.length).trim()
      break
    }
  }

  // Strip weight suffix (e.g. "240g", "22.5g")
  normalized = normalized.replace(/\s*\d+(\.\d+)?\s*g\s*$/i, "").trim()

  return normalized
}

export interface BpMetricGroup {
  /** Display name for the material, e.g. "Allu" */
  displayName: string
  /** Lowercase material key, e.g. "allu" */
  materialKey: string
  /** All metrics belonging to this material (Pakai, BS, Persentase variants) */
  metrics: Array<{
    displayName: string
    metricKey: string
  }>
}

/**
 * Extracts unique metric names from BP AoA (col 3) and groups them by
 * material name so that "Pakai Allu", "BS Allu", and "Persentase Allu 240g"
 * all fall under the same "Allu" group.
 *
 * Excludes BP_ALWAYS_VISIBLE summary metrics.
 */
export function buildBpMetricGroups(
  aoa: CellValue[][],
  headerRowCount: number,
): BpMetricGroup[] {
  const seenKeys = new Set<string>()
  // materialKey → { displayName, metrics in insertion order }
  const materialMap = new Map<string, { displayName: string; metrics: Map<string, string> }>()

  for (let r = headerRowCount; r < aoa.length; r++) {
    const row = aoa[r] ?? []
    if (isBpTitleOrBlankRow(row)) continue

    const rawItem = String(row[ITEM_COL] ?? "").trim()
    if (!rawItem) continue

    const metricKey = rawItem.toLowerCase()
    if (BP_ALWAYS_VISIBLE.has(metricKey)) continue
    if (seenKeys.has(metricKey)) continue
    seenKeys.add(metricKey)

    const materialKey = extractBpMaterialKey(rawItem)
    if (!materialKey) continue

    if (!materialMap.has(materialKey)) {
      const displayName = materialKey.charAt(0).toUpperCase() + materialKey.slice(1)
      materialMap.set(materialKey, { displayName, metrics: new Map() })
    }

    materialMap.get(materialKey)!.metrics.set(metricKey, rawItem)
  }

  return Array.from(materialMap.entries()).map(([materialKey, entry]) => ({
    materialKey,
    displayName: entry.displayName,
    metrics: Array.from(entry.metrics.entries()).map(([metricKey, rawItem]) => ({
      metricKey,
      displayName: rawItem,
    })),
  }))
}

/**
 * Get all unique metric keys across all groups (for Select All / Deselect All).
 */
export function getAllBpMetricKeys(groups: BpMetricGroup[]): string[] {
  return groups.flatMap((g) => g.metrics.map((m) => m.metricKey))
}

/**
 * Filters BP AoA rows by metric visibility settings.
 * Rows in BP_ALWAYS_VISIBLE are never filtered out.
 * Title/blank rows are kept only when their group has at least one visible row.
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

  const result: CellValue[][] = []

  // Keep all header rows — guard against headerRowCount > aoa.length
  for (let r = 0; r < headerRowCount && r < aoa.length; r++) {
    const headerRow = aoa[r]
    if (headerRow) result.push(headerRow)
  }

  // Process data rows — keep title/blank row only when group has visible rows
  let r = headerRowCount
  while (r < aoa.length) {
    const row = aoa[r]
    if (!row) { r++; continue }

    if (isBpTitleOrBlankRow(row)) {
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

      if (groupHasVisible) result.push(row)
      r++
      continue
    }

    if (visibleRowIndexes.has(r)) result.push(row)
    r++
  }

  return result
}
