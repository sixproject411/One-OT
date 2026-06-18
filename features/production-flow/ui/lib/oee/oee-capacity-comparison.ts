import type { CellValue } from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import type { ProductionItem } from "@/features/production-flow/data/master/production-items-firestore"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type OeeCapacityComparisonStatus =
  | "ok"
  | "mismatch"
  | "missing-master"
  | "missing-capacity"
  | "missing-both"

export type OeeCapacityComparisonThresholdKey =
  | "speed"
  | "sheet"
  | "beratBook"
  | "gramasi"
  | "konstanta"
  | "kapasitas"

export interface OeeCapacityComparisonThresholds {
  speed: number
  sheet: number
  beratBook: number
  gramasi: number
  konstanta: number
  kapasitas: number
}

export const DEFAULT_OEE_CAPACITY_COMPARISON_THRESHOLDS: OeeCapacityComparisonThresholds = {
  speed: 1,
  sheet: 0,
  beratBook: 1,
  gramasi: 1,
  konstanta: 0.01,
  kapasitas: 0.5,
}

export const OEE_CAPACITY_THRESHOLD_KEYS: OeeCapacityComparisonThresholdKey[] = [
  "speed",
  "sheet",
  "beratBook",
  "gramasi",
  "konstanta",
  "kapasitas",
]

export const OEE_CAPACITY_THRESHOLD_LABELS: Record<OeeCapacityComparisonThresholdKey, string> = {
  speed: "Speed",
  sheet: "Sheet/Book",
  beratBook: "Berat Book",
  gramasi: "Gramasi",
  konstanta: "Konstanta",
  kapasitas: "Kapasitas Terpasang",
}

export const OEE_CAPACITY_THRESHOLD_UNITS: Record<OeeCapacityComparisonThresholdKey, string> = {
  speed: "pcs/mnt",
  sheet: "sheet",
  beratBook: "g",
  gramasi: "g",
  konstanta: "",
  kapasitas: "kg/mnt",
}

export interface OeeCapacityMetricDetail {
  key: OeeCapacityComparisonThresholdKey
  label: string
  unit: string
  capacityValue: number | null
  masterValue: number | null
  gapValue: number | null
  threshold: number
  outcome: "match" | "mismatch" | "missing-capacity" | "missing-master" | "both-missing"
}

export interface OeeCapacityComparisonRow {
  key: string
  lineLabel: string
  lineNormalized: number
  itemNo: string
  item: string
  itemNormalized: string
  // Capacity (bulanan)
  capacitySpeed: number | null
  capacitySheet: number | null
  capacityBeratBook: number | null
  capacityGramasi: number | null
  capacityKonstanta: number | null
  capacityKapasitas: number | null
  // Master Capacity
  masterSpeed: number | null
  masterSheet: number | null
  masterBeratBook: number | null
  masterGramasi: number | null
  masterKonstanta: number | null
  masterKapasitas: number | null
  // Gaps
  gapSpeed: number | null
  gapSheet: number | null
  gapBeratBook: number | null
  gapGramasi: number | null
  gapKonstanta: number | null
  gapKapasitas: number | null
  // Status
  status: OeeCapacityComparisonStatus
  metricDetails: OeeCapacityMetricDetail[]
  notes: string[]
}

export interface OeeCapacityComparisonSummary {
  totalCount: number
  okCount: number
  mismatchCount: number
  missingMasterCount: number
  missingMonthlyCount: number
  missingBothCount: number
  lhpFilteredCount: number
}

export interface BuildOeeCapacityComparisonResult {
  rows: OeeCapacityComparisonRow[]
  summary: OeeCapacityComparisonSummary
}

// ---------------------------------------------------------------------------
// Normalization helpers
// ---------------------------------------------------------------------------

export function normalizeLineLabelToNumber(lineLabel: unknown): number | null {
  if (lineLabel === null || lineLabel === undefined) return null
  const str = String(lineLabel)
    .trim()
    .toUpperCase()
    .replace(/^LINE\s*/i, "")
    .replace(/^LINE/i, "")
    .replace(/\s+/g, "")
  const n = parseInt(str, 10)
  return Number.isFinite(n) ? n : null
}

export function normalizeItemName(item: unknown): string {
  if (item === null || item === undefined) return ""
  return String(item)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
}

function buildMatchKey(lineNorm: number | null, itemNorm: string): string {
  return `${lineNorm ?? "?"}::${itemNorm}`
}

function toNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null
  const n = typeof val === "number" ? val : parseFloat(String(val))
  return Number.isFinite(n) ? n : null
}

function computeGap(a: number | null, b: number | null): number | null {
  if (a === null || b === null) return null
  return parseFloat((a - b).toFixed(6))
}

// ---------------------------------------------------------------------------
// AoA column header detection helpers
// ---------------------------------------------------------------------------

function normalizeHeader(val: unknown): string {
  if (!val) return ""
  return String(val)
    .trim()
    .toUpperCase()
    .replace(/[\n\r]+/g, " ")
    .replace(/\s+/g, " ")
}

interface CapacityAoaColMap {
  lineCol: number
  itemCol: number
  speedCol: number
  sheetCol: number
  beratBookCol: number
  gramasiCol: number
  konstantaCol: number
  kapasitasCol: number
}

function detectCapacityAoaCols(headerRow: CellValue[]): CapacityAoaColMap | null {
  let lineCol = -1
  let itemCol = -1
  let speedCol = -1
  let sheetCol = -1
  let beratBookCol = -1
  let gramasiCol = -1
  let konstantaCol = -1
  let kapasitasCol = -1

  headerRow.forEach((val, i) => {
    const h = normalizeHeader(val)
    if (h === "MACHINE" || h === "NAMA LINE") lineCol = i
    else if (h === "ITEM" || h === "NAMA ITEM") itemCol = i
    else if (h === "SPEED" || h === "SPEED OVEN") speedCol = i
    else if (h.includes("SHEET")) sheetCol = i
    else if (h.includes("BERAT BOOK")) beratBookCol = i
    else if (h.includes("GRAMASI")) gramasiCol = i
    else if (h.includes("KONSTANTA")) konstantaCol = i
    else if (h.includes("KAPASITAS")) kapasitasCol = i
  })

  if (lineCol < 0 || itemCol < 0) return null
  return { lineCol, itemCol, speedCol, sheetCol, beratBookCol, gramasiCol, konstantaCol, kapasitasCol }
}

// ---------------------------------------------------------------------------
// Parse AoA into a map keyed by matchKey
// ---------------------------------------------------------------------------

interface ParsedCapacityEntry {
  lineLabel: string
  lineNormalized: number | null
  item: string
  itemNormalized: string
  speed: number | null
  sheet: number | null
  beratBook: number | null
  gramasi: number | null
  konstanta: number | null
  kapasitas: number | null
}

function parseCapacityAoa(
  aoa: CellValue[][],
  lhpItemNormSet: Set<string>,
): Map<string, ParsedCapacityEntry> {
  const result = new Map<string, ParsedCapacityEntry>()
  if (aoa.length < 2) return result

  const cols = detectCapacityAoaCols(aoa[0])
  if (!cols) return result

  for (let r = 1; r < aoa.length; r += 1) {
    const row = aoa[r]
    const lineRaw = row[cols.lineCol] ?? null
    const itemRaw = row[cols.itemCol] ?? null

    const lineLabel = lineRaw !== null ? String(lineRaw) : ""
    const lineNorm = normalizeLineLabelToNumber(lineRaw)
    const itemNorm = normalizeItemName(itemRaw)

    if (!itemNorm || lineNorm === null) continue

    // Only include items that are in LHP Input FG
    if (!lhpItemNormSet.has(itemNorm)) continue

    const key = buildMatchKey(lineNorm, itemNorm)

    // First occurrence wins (no aggregation needed for master data)
    if (!result.has(key)) {
      result.set(key, {
        lineLabel,
        lineNormalized: lineNorm,
        item: itemRaw !== null ? String(itemRaw) : "",
        itemNormalized: itemNorm,
        speed: toNumber(cols.speedCol >= 0 ? row[cols.speedCol] : null),
        sheet: toNumber(cols.sheetCol >= 0 ? row[cols.sheetCol] : null),
        beratBook: toNumber(cols.beratBookCol >= 0 ? row[cols.beratBookCol] : null),
        gramasi: toNumber(cols.gramasiCol >= 0 ? row[cols.gramasiCol] : null),
        konstanta: toNumber(cols.konstantaCol >= 0 ? row[cols.konstantaCol] : null),
        kapasitas: toNumber(cols.kapasitasCol >= 0 ? row[cols.kapasitasCol] : null),
      })
    }
  }

  return result
}

// ---------------------------------------------------------------------------
// Metric detail builder
// ---------------------------------------------------------------------------

function buildMetricDetails(
  capacity: ParsedCapacityEntry | undefined,
  master: ParsedCapacityEntry | undefined,
  thresholds: OeeCapacityComparisonThresholds,
): OeeCapacityMetricDetail[] {
  const metricDefs: Array<{
    key: OeeCapacityComparisonThresholdKey
    cVal: number | null
    mVal: number | null
  }> = [
    { key: "speed", cVal: capacity?.speed ?? null, mVal: master?.speed ?? null },
    { key: "sheet", cVal: capacity?.sheet ?? null, mVal: master?.sheet ?? null },
    { key: "beratBook", cVal: capacity?.beratBook ?? null, mVal: master?.beratBook ?? null },
    { key: "gramasi", cVal: capacity?.gramasi ?? null, mVal: master?.gramasi ?? null },
    { key: "konstanta", cVal: capacity?.konstanta ?? null, mVal: master?.konstanta ?? null },
    { key: "kapasitas", cVal: capacity?.kapasitas ?? null, mVal: master?.kapasitas ?? null },
  ]

  return metricDefs.map(({ key, cVal, mVal }) => {
    const gap = computeGap(cVal, mVal)
    const threshold = thresholds[key]

    let outcome: OeeCapacityMetricDetail["outcome"]
    if (cVal === null && mVal === null) {
      outcome = "both-missing"
    } else if (cVal === null) {
      outcome = "missing-capacity"
    } else if (mVal === null) {
      outcome = "missing-master"
    } else if (gap !== null && Math.abs(gap) > threshold) {
      outcome = "mismatch"
    } else {
      outcome = "match"
    }

    return {
      key,
      label: OEE_CAPACITY_THRESHOLD_LABELS[key],
      unit: OEE_CAPACITY_THRESHOLD_UNITS[key],
      capacityValue: cVal,
      masterValue: mVal,
      gapValue: gap,
      threshold,
      outcome,
    }
  })
}

// ---------------------------------------------------------------------------
// Status determination
// ---------------------------------------------------------------------------

function determineStatus(
  capacity: ParsedCapacityEntry | undefined,
  master: ParsedCapacityEntry | undefined,
  metricDetails: OeeCapacityMetricDetail[],
): OeeCapacityComparisonStatus {
  if (!capacity && !master) return "missing-both"
  if (!master) return "missing-master"
  if (!capacity) return "missing-capacity"
  const hasMismatch = metricDetails.some(
    (d) => d.outcome === "mismatch" || d.outcome === "missing-capacity" || d.outcome === "missing-master",
  )
  return hasMismatch ? "mismatch" : "ok"
}

// ---------------------------------------------------------------------------
// Main comparison engine
// ---------------------------------------------------------------------------

export function buildOeeCapacityComparison({
  capacityAoa,
  masterCapacityAoa,
  lhpItems,
  thresholds: thresholdsInput,
}: {
  capacityAoa: CellValue[][]
  masterCapacityAoa: CellValue[][]
  lhpItems: ProductionItem[]
  thresholds?: Partial<OeeCapacityComparisonThresholds>
}): BuildOeeCapacityComparisonResult {
  const thresholds: OeeCapacityComparisonThresholds = {
    ...DEFAULT_OEE_CAPACITY_COMPARISON_THRESHOLDS,
    ...thresholdsInput,
  }

  // Parse both AOAs into maps (no LHP filter here — filter happens during row build)
  const capacityMap = parseCapacityAoa(capacityAoa, new Set<string>(lhpItems.map((it) => normalizeItemName(it.item))))
  const masterMap = parseCapacityAoa(masterCapacityAoa, new Set<string>(lhpItems.map((it) => normalizeItemName(it.item))))

  // Build rows by iterating LHP items as the universe
  const rows: OeeCapacityComparisonRow[] = []

  lhpItems.forEach((lhpItem) => {
    const itemNorm = normalizeItemName(lhpItem.item)

    // Check each line associated with this LHP item
    lhpItem.lines.forEach((lineRaw) => {
      const lineNorm = normalizeLineLabelToNumber(lineRaw)
      if (lineNorm === null) return

      const matchKey = buildMatchKey(lineNorm, itemNorm)
      const cap = capacityMap.get(matchKey)
      const mst = masterMap.get(matchKey)

      // Skip if neither Capacity nor Master has this item on this line
      if (!cap && !mst) {
        // Still add row: item exists in LHP but in neither Capacity nor Master
        rows.push({
          key: matchKey,
          lineLabel: `Line ${lineNorm}`,
          lineNormalized: lineNorm,
          itemNo: lhpItem.itemNo,
          item: lhpItem.item,
          itemNormalized: itemNorm,
          capacitySpeed: null,
          capacitySheet: null,
          capacityBeratBook: null,
          capacityGramasi: null,
          capacityKonstanta: null,
          capacityKapasitas: null,
          masterSpeed: null,
          masterSheet: null,
          masterBeratBook: null,
          masterGramasi: null,
          masterKonstanta: null,
          masterKapasitas: null,
          gapSpeed: null,
          gapSheet: null,
          gapBeratBook: null,
          gapGramasi: null,
          gapKonstanta: null,
          gapKapasitas: null,
          status: "missing-both",
          metricDetails: [],
          notes: ["Item tidak ditemukan di OEE Capacity dan OEE Master Capacity"],
        })
        return
      }

      const entry = cap ?? mst
      const metricDetails = buildMetricDetails(cap, mst, thresholds)
      const status = determineStatus(cap, mst, metricDetails)
      const notes: string[] = []

      if (status === "missing-master") notes.push("Item tidak ditemukan di OEE Master Capacity")
      if (status === "missing-capacity") notes.push("Item tidak ditemukan di OEE Capacity bulanan")
      if (status === "missing-both") notes.push("Item tidak ditemukan di OEE Capacity dan OEE Master Capacity")

      rows.push({
        key: matchKey,
        lineLabel: entry?.lineLabel ?? `Line ${lineNorm}`,
        lineNormalized: entry?.lineNormalized ?? lineNorm,
        itemNo: lhpItem.itemNo,
        item: entry?.item ?? lhpItem.item,
        itemNormalized: itemNorm,
        capacitySpeed: cap?.speed ?? null,
        capacitySheet: cap?.sheet ?? null,
        capacityBeratBook: cap?.beratBook ?? null,
        capacityGramasi: cap?.gramasi ?? null,
        capacityKonstanta: cap?.konstanta ?? null,
        capacityKapasitas: cap?.kapasitas ?? null,
        masterSpeed: mst?.speed ?? null,
        masterSheet: mst?.sheet ?? null,
        masterBeratBook: mst?.beratBook ?? null,
        masterGramasi: mst?.gramasi ?? null,
        masterKonstanta: mst?.konstanta ?? null,
        masterKapasitas: mst?.kapasitas ?? null,
        gapSpeed: computeGap(cap?.speed ?? null, mst?.speed ?? null),
        gapSheet: computeGap(cap?.sheet ?? null, mst?.sheet ?? null),
        gapBeratBook: computeGap(cap?.beratBook ?? null, mst?.beratBook ?? null),
        gapGramasi: computeGap(cap?.gramasi ?? null, mst?.gramasi ?? null),
        gapKonstanta: computeGap(cap?.konstanta ?? null, mst?.konstanta ?? null),
        gapKapasitas: computeGap(cap?.kapasitas ?? null, mst?.kapasitas ?? null),
        status,
        metricDetails,
        notes,
      })
    })
  })

  // Sort: by lineNormalized, then item alphabetically
  rows.sort((a, b) => {
    if (a.lineNormalized !== b.lineNormalized) return a.lineNormalized - b.lineNormalized
    return a.item.localeCompare(b.item)
  })

  const summary: OeeCapacityComparisonSummary = {
    totalCount: rows.length,
    okCount: rows.filter((r) => r.status === "ok").length,
    mismatchCount: rows.filter((r) => r.status === "mismatch").length,
    missingMasterCount: rows.filter((r) => r.status === "missing-master").length,
    missingMonthlyCount: rows.filter((r) => r.status === "missing-capacity").length,
    missingBothCount: rows.filter((r) => r.status === "missing-both").length,
    lhpFilteredCount: lhpItems.length,
  }

  return { rows, summary }
}

// ---------------------------------------------------------------------------
// Filter helper
// ---------------------------------------------------------------------------

export interface FilterOeeCapacityComparisonOptions {
  hideMismatched?: boolean
  hideOk?: boolean
  statusFilter?: Set<OeeCapacityComparisonStatus>
}

export function filterOeeCapacityComparisonRows(
  rows: OeeCapacityComparisonRow[],
  options: FilterOeeCapacityComparisonOptions,
): OeeCapacityComparisonRow[] {
  return rows.filter((row) => {
    if (options.hideOk && row.status === "ok") return false
    if (options.hideMismatched && row.status === "mismatch") return false
    if (options.statusFilter && options.statusFilter.size > 0) {
      if (!options.statusFilter.has(row.status)) return false
    }
    return true
  })
}

// ---------------------------------------------------------------------------
// Threshold sanitizer
// ---------------------------------------------------------------------------

export function sanitizeOeeCapacityThresholds(
  input?: Partial<OeeCapacityComparisonThresholds>,
): OeeCapacityComparisonThresholds {
  if (!input) return { ...DEFAULT_OEE_CAPACITY_COMPARISON_THRESHOLDS }
  return OEE_CAPACITY_THRESHOLD_KEYS.reduce<OeeCapacityComparisonThresholds>(
    (acc, key) => {
      const val = input[key]
      const fallback = DEFAULT_OEE_CAPACITY_COMPARISON_THRESHOLDS[key]
      acc[key] =
        typeof val === "number" && Number.isFinite(val) && val >= 0 ? val : fallback
      return acc
    },
    { ...DEFAULT_OEE_CAPACITY_COMPARISON_THRESHOLDS },
  )
}

// ---------------------------------------------------------------------------
// Export helpers
// ---------------------------------------------------------------------------

export function buildOeeCapacityComparisonCsvRows(rows: OeeCapacityComparisonRow[]): string[][] {
  const header = [
    "No",
    "Line",
    "Item No",
    "Item",
    "Speed (C)",
    "Speed (M)",
    "Δ Speed",
    "Sheet/Book (C)",
    "Sheet/Book (M)",
    "Δ Sheet",
    "Berat Book (C)",
    "Berat Book (M)",
    "Δ Berat Book",
    "Gramasi (C)",
    "Gramasi (M)",
    "Δ Gramasi",
    "Konstanta (C)",
    "Konstanta (M)",
    "Δ Konstanta",
    "Kapasitas (C)",
    "Kapasitas (M)",
    "Δ Kapasitas",
    "Status",
  ]

  const dataRows = rows.map((r, i) => [
    String(i + 1),
    r.lineLabel,
    r.itemNo || "",
    r.item,
    r.capacitySpeed !== null ? String(r.capacitySpeed) : "",
    r.masterSpeed !== null ? String(r.masterSpeed) : "",
    r.gapSpeed !== null ? String(r.gapSpeed) : "",
    r.capacitySheet !== null ? String(r.capacitySheet) : "",
    r.masterSheet !== null ? String(r.masterSheet) : "",
    r.gapSheet !== null ? String(r.gapSheet) : "",
    r.capacityBeratBook !== null ? String(r.capacityBeratBook) : "",
    r.masterBeratBook !== null ? String(r.masterBeratBook) : "",
    r.gapBeratBook !== null ? String(r.gapBeratBook) : "",
    r.capacityGramasi !== null ? String(r.capacityGramasi) : "",
    r.masterGramasi !== null ? String(r.masterGramasi) : "",
    r.gapGramasi !== null ? String(r.gapGramasi) : "",
    r.capacityKonstanta !== null ? String(r.capacityKonstanta) : "",
    r.masterKonstanta !== null ? String(r.masterKonstanta) : "",
    r.gapKonstanta !== null ? String(r.gapKonstanta) : "",
    r.capacityKapasitas !== null ? String(r.capacityKapasitas) : "",
    r.masterKapasitas !== null ? String(r.masterKapasitas) : "",
    r.gapKapasitas !== null ? String(r.gapKapasitas) : "",
    r.status,
  ])

  return [header, ...dataRows]
}
