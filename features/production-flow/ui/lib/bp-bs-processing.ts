import type { CellValue } from "@/features/production-flow/ui/lib/dashboard-utils"

export type BpDisplayMode = "all" | "values" | "percent"
export type BpSectionMode = "all" | "total" | "gramasi"

export interface BpBsThresholds {
  allu: number
  nonAllu: number
}

const DEFAULT_BP_BS_THRESHOLDS: BpBsThresholds = {
  allu: 3,
  nonAllu: 0.5,
}
const NON_ALLU_KEYWORDS = ["kotak", "karton", "kaleng", "bucket", "sealware"] as const
const META_COL_COUNT_WITH_ESTIMASI = 5
const BP_SUMMARY_METRICS = new Set([
  "total pakai",
  "total bs",
  "total % bs (overall)",
  "persentase bs total allu",
  "persentase bs total non-allu",
])

function parseNumericValue(raw: CellValue): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : null
  }

  if (typeof raw !== "string") {
    return null
  }

  const compact = raw.trim().replace(/\s+/g, "")
  if (!compact) return null

  const hasDot = compact.includes(".")
  const hasComma = compact.includes(",")

  let normalized = compact
  if (hasDot && hasComma) {
    normalized = compact.replace(/\./g, "").replace(/,/g, ".")
  } else if (hasComma && !hasDot) {
    normalized = compact.replace(/,/g, ".")
  } else {
    normalized = compact.replace(/,/g, "")
  }

  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

function formatCalculatedPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return ""
  return `${value}%`
}

function sumAtColumn(rowIndexes: number[], aoa: CellValue[][], colIndex: number): number {
  let total = 0
  for (const rowIndex of rowIndexes) {
    const parsed = parseNumericValue(aoa[rowIndex]?.[colIndex] ?? null)
    if (parsed !== null) total += parsed
  }
  return total
}

function calculatePercent(numerator: number, denominator: number): number | null {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator)) return null
  if (Math.abs(denominator) < 1e-9) return null
  return (numerator / denominator) * 100
}

export function parsePercentValue(raw: CellValue): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : null
  }

  if (typeof raw !== "string") {
    return null
  }

  const normalized = raw.trim().replaceAll("%", "").replaceAll(" ", "").replace(",", ".")
  if (!normalized) return null
  const parsed = Number.parseFloat(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

function normalizeItemLabel(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").toLowerCase()
}

export function getBpEstimasiPercent(
  itemLabel: string,
  thresholds: BpBsThresholds = DEFAULT_BP_BS_THRESHOLDS,
): number | null {
  const normalized = normalizeItemLabel(itemLabel)
  if (!normalized.startsWith("persentase")) return null
  if (normalized.includes("allu")) return thresholds.allu
  if (NON_ALLU_KEYWORDS.some((keyword) => normalized.includes(keyword))) return thresholds.nonAllu
  return null
}

export function formatPercentLabel(value: number | null): string {
  if (value === null) return ""
  return `${value}%`
}

export function injectBpEstimasiColumn(
  aoa: CellValue[][],
  thresholds: BpBsThresholds = DEFAULT_BP_BS_THRESHOLDS,
): CellValue[][] {
  if (aoa.length === 0) return []
  const nextAoa = aoa.map((row) => row.slice())

  for (let rowIndex = 0; rowIndex < nextAoa.length; rowIndex += 1) {
    const row = nextAoa[rowIndex] ?? []
    const item = String(row[3] ?? "")
    const sat = String(row[1] ?? "").trim()

    let value: CellValue = ""
    if (rowIndex === 2) {
      value = "Estimasi"
    } else if (rowIndex > 2 && sat === "%") {
      value = formatPercentLabel(getBpEstimasiPercent(item, thresholds))
    }

    row.splice(4, 0, value)
    nextAoa[rowIndex] = row
  }

  return nextAoa
}

export function injectBpAggregateRows(
  aoaWithEstimasi: CellValue[][],
  thresholds: BpBsThresholds = DEFAULT_BP_BS_THRESHOLDS,
): CellValue[][] {
  if (aoaWithEstimasi.length <= 3) return aoaWithEstimasi.map((row) => row.slice())

  const nextAoa: CellValue[][] = []

  for (let rowIndex = 0; rowIndex < aoaWithEstimasi.length; rowIndex += 1) {
    const row = aoaWithEstimasi[rowIndex] ?? []
    if (rowIndex < 3) {
      nextAoa.push(row.slice())
      continue
    }

    const lineLabel = String(row[0] ?? "").trim()
    const infoLabel = String(row[2] ?? "").trim()
    if (!lineLabel || !infoLabel) {
      nextAoa.push(row.slice())
      continue
    }

    let groupEnd = rowIndex
    while (groupEnd + 1 < aoaWithEstimasi.length) {
      const nextRow = aoaWithEstimasi[groupEnd + 1] ?? []
      if (String(nextRow[0] ?? "").trim() !== lineLabel) break
      if (String(nextRow[2] ?? "").trim() !== infoLabel) break
      groupEnd += 1
    }

    const groupStartInOutput = nextAoa.length
    for (let sourceIndex = rowIndex; sourceIndex <= groupEnd; sourceIndex += 1) {
      nextAoa.push((aoaWithEstimasi[sourceIndex] ?? []).slice())
    }

    const groupRowIndexes = Array.from({ length: groupEnd - rowIndex + 1 }, (_, idx) => rowIndex + idx)
    const pakaiRows = groupRowIndexes.filter((idx) => {
      const sourceRow = aoaWithEstimasi[idx] ?? []
      const itemLabel = normalizeItemLabel(String(sourceRow[3] ?? ""))
      return itemLabel.startsWith("pakai ")
    })
    const bsRows = groupRowIndexes.filter((idx) => {
      const sourceRow = aoaWithEstimasi[idx] ?? []
      const itemLabel = normalizeItemLabel(String(sourceRow[3] ?? ""))
      return itemLabel.startsWith("bs ")
    })

    if (pakaiRows.length === 0 && bsRows.length === 0) {
      rowIndex = groupEnd
      continue
    }

    const pakaiAlluRows = pakaiRows.filter((idx) => normalizeItemLabel(String(aoaWithEstimasi[idx]?.[3] ?? "")).includes("allu"))
    const bsAlluRows = bsRows.filter((idx) => normalizeItemLabel(String(aoaWithEstimasi[idx]?.[3] ?? "")).includes("allu"))

    const pakaiNonAlluRows = pakaiRows.filter((idx) => {
      const itemLabel = normalizeItemLabel(String(aoaWithEstimasi[idx]?.[3] ?? ""))
      return NON_ALLU_KEYWORDS.some((keyword) => itemLabel.includes(keyword))
    })
    const bsNonAlluRows = bsRows.filter((idx) => {
      const itemLabel = normalizeItemLabel(String(aoaWithEstimasi[idx]?.[3] ?? ""))
      return NON_ALLU_KEYWORDS.some((keyword) => itemLabel.includes(keyword))
    })

    const rowLength = Math.max(...(aoaWithEstimasi.slice(rowIndex, groupEnd + 1).map((item) => item.length)), META_COL_COUNT_WITH_ESTIMASI)
    const buildRow = (sat: string, item: string, estimasi: string): CellValue[] => {
      const base = Array.from<CellValue>({ length: rowLength }).fill("")
      base[0] = lineLabel
      base[1] = sat
      base[2] = infoLabel
      base[3] = item
      base[4] = estimasi
      return base
    }

    const totalPakaiRow = buildRow("", "Total Pakai", "")
    const totalBsRow = buildRow("", "Total BS", "")
    const totalPercentOverallRow = buildRow("%", "Total % BS (Overall)", "")
    const totalPercentAlluRow = buildRow("%", "Persentase BS Total Allu", formatPercentLabel(thresholds.allu))
    const totalPercentNonAlluRow = buildRow("%", "Persentase BS Total Non-Allu", formatPercentLabel(thresholds.nonAllu))

    for (let col = META_COL_COUNT_WITH_ESTIMASI; col < rowLength; col += 1) {
      const totalPakai = sumAtColumn(pakaiRows, aoaWithEstimasi, col)
      const totalBs = sumAtColumn(bsRows, aoaWithEstimasi, col)
      const pakaiAllu = sumAtColumn(pakaiAlluRows, aoaWithEstimasi, col)
      const bsAllu = sumAtColumn(bsAlluRows, aoaWithEstimasi, col)
      const pakaiNonAllu = sumAtColumn(pakaiNonAlluRows, aoaWithEstimasi, col)
      const bsNonAllu = sumAtColumn(bsNonAlluRows, aoaWithEstimasi, col)

      totalPakaiRow[col] = totalPakai
      totalBsRow[col] = totalBs
      totalPercentOverallRow[col] = formatCalculatedPercent(calculatePercent(totalBs, totalPakai + totalBs))
      totalPercentAlluRow[col] = formatCalculatedPercent(calculatePercent(bsAllu, pakaiAllu + bsAllu))
      totalPercentNonAlluRow[col] = formatCalculatedPercent(calculatePercent(bsNonAllu, pakaiNonAllu + bsNonAllu))
    }

    nextAoa.splice(groupStartInOutput + (groupEnd - rowIndex + 1), 0, totalPakaiRow, totalBsRow, totalPercentOverallRow, totalPercentAlluRow, totalPercentNonAlluRow)
    rowIndex = groupEnd
  }

  return nextAoa
}

export function filterBpRows(
  aoa: CellValue[][],
  headerRowCount: number,
  metaColCount: number,
  hideEmpty: boolean,
  displayMode: BpDisplayMode,
  sectionModeLine: BpSectionMode,
  sectionModeTotal: BpSectionMode,
  showSummaryMetrics = true,
): CellValue[][] {
  return aoa.filter((row, rowIdx) => {
    if (rowIdx < headerRowCount) return true
    if (!row) return false
    const isTotalBlock = String(row[0] ?? "").trim() === "TOTAL"
    const isPersentase = String(row[1] ?? "").trim() === "%"
    const infoVal = String(row[2] ?? "").trim()
    const itemVal = String(row[3] ?? "").trim().toLowerCase()
    const sectionMode = isTotalBlock ? sectionModeTotal : sectionModeLine

    if (displayMode === "values" && isPersentase) return false
    if (displayMode === "percent" && !isPersentase) return false
    if (sectionMode === "total" && infoVal === "Per Gramasi") return false
    if (sectionMode === "gramasi" && infoVal === "Total") return false
    if (!showSummaryMetrics && BP_SUMMARY_METRICS.has(itemVal)) return false

    if (hideEmpty) {
      for (let col = metaColCount; col < row.length; col += 1) {
        const value = row[col]
        if (value !== null && value !== undefined && value !== "" && value !== 0) return true
      }
      return false
    }

    return true
  })
}
