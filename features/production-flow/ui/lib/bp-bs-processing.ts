import type { CellValue } from "@/features/production-flow/ui/lib/dashboard-utils"

export type BpDisplayMode = "all" | "values" | "percent"
export type BpSectionMode = "all" | "total" | "gramasi"

const ALLU_THRESHOLD = 3
const NON_ALLU_THRESHOLD = 0.5
const NON_ALLU_KEYWORDS = ["kotak", "karton", "kaleng", "bucket", "sealware"] as const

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

export function getBpEstimasiPercent(itemLabel: string): number | null {
  const normalized = normalizeItemLabel(itemLabel)
  if (!normalized.startsWith("persentase")) return null
  if (normalized.includes("allu")) return ALLU_THRESHOLD
  if (NON_ALLU_KEYWORDS.some((keyword) => normalized.includes(keyword))) return NON_ALLU_THRESHOLD
  return null
}

export function formatPercentLabel(value: number | null): string {
  if (value === null) return ""
  return Number.isInteger(value) ? `${value}%` : `${value.toFixed(1)}%`
}

export function injectBpEstimasiColumn(aoa: CellValue[][]): CellValue[][] {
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
      value = formatPercentLabel(getBpEstimasiPercent(item))
    }

    row.splice(4, 0, value)
    nextAoa[rowIndex] = row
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
): CellValue[][] {
  return aoa.filter((row, rowIdx) => {
    if (rowIdx < headerRowCount) return true
    if (!row) return false
    const isTotalBlock = String(row[0] ?? "").trim() === "TOTAL"
    const isPersentase = String(row[1] ?? "").trim() === "%"
    const infoVal = String(row[2] ?? "").trim()
    const sectionMode = isTotalBlock ? sectionModeTotal : sectionModeLine

    if (displayMode === "values" && isPersentase) return false
    if (displayMode === "percent" && !isPersentase) return false
    if (sectionMode === "total" && infoVal === "Per Gramasi") return false
    if (sectionMode === "gramasi" && infoVal === "Total") return false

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
