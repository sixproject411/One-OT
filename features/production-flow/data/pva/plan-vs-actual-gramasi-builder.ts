import type { PvaVariantMappingConfig } from "@/features/production-flow/input/config"
import type { CellValue } from "@/features/production-flow/ui/lib/shared/dashboard-utils"

export interface PlanVsActualGramasiBuilderOptions {
  hideAwalMeta: boolean
  hideUpdateMeta: boolean
  hideLhpMeta: boolean
  allowedGramasis: string[]
  variantMappings: PvaVariantMappingConfig[]
}

interface GramasiBucket {
  row: CellValue[]
  sums: number[]
  hasVal: boolean[]
}

const UNKNOWN_VARIANT_LABEL = "Unknown"

function toFiniteNumber(value: CellValue): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null
  }
  if (typeof value !== "string") return null
  const parsed = Number.parseFloat(value.replaceAll(",", "").replace("%", "").trim())
  return Number.isFinite(parsed) ? parsed : null
}

function calcPercentage(plan: CellValue, actual: CellValue): CellValue {
  const p = toFiniteNumber(plan)
  const a = toFiniteNumber(actual)
  if (p === null || a === null || p === 0) return ""
  return `${(a / p) * 100}%`
}

function normalizeLineCode(value: string): string {
  const normalized = value.trim().toUpperCase()
  const match = normalized.match(/LINE\s*0*(\d{1,2})/) ?? normalized.match(/^0*(\d{1,2})$/)
  if (!match) return normalized || ""
  return String(Number(match[1])).padStart(2, "0")
}

function hasMetaValue(value: CellValue): boolean {
  const normalized = String(value ?? "").trim()
  return normalized !== "" && normalized !== "—"
}

function rowPassesCrossPairingFilter(
  row: CellValue[],
  hideAwalMeta: boolean,
  hideUpdateMeta: boolean,
  hideLhpMeta: boolean,
): boolean {
  const hasAwal = hasMetaValue(row[1])
  const hasUpdate = hasMetaValue(row[3])
  const hasLhp = hasMetaValue(row[5])

  const showAwal = !hideAwalMeta
  const showUpdate = !hideUpdateMeta
  const showLhp = !hideLhpMeta

  return (showAwal && hasAwal) || (showUpdate && hasUpdate) || (showLhp && hasLhp)
}

function extractGramasi(itemName: CellValue): string | null {
  if (typeof itemName !== "string") return null
  const match = itemName.match(/(\d+)\s*(?:g|gr)\b/i)
  if (!match) return null
  const num = Number.parseInt(match[1], 10)
  return Number.isFinite(num) ? `${num} g` : null
}

function detectVariant(itemName: CellValue, variantMappings: PvaVariantMappingConfig[]): string | null {
  if (typeof itemName !== "string") return null
  const normalized = itemName.toUpperCase()

  for (const variant of variantMappings) {
    const variantName = variant.name.trim()
    if (!variantName) continue
    for (const keyword of variant.keywords) {
      const token = keyword.trim()
      if (!token) continue
      if (normalized.includes(token.toUpperCase())) {
        return variantName
      }
    }
  }

  return null
}

function pickGramasiByPriority(row: CellValue[]): string | null {
  return extractGramasi(row[6]) ?? extractGramasi(row[4]) ?? extractGramasi(row[2])
}

function pickVariantByPriority(row: CellValue[], variantMappings: PvaVariantMappingConfig[]): string | null {
  return (
    detectVariant(row[6], variantMappings) ??
    detectVariant(row[4], variantMappings) ??
    detectVariant(row[2], variantMappings)
  )
}

function createBucket(lineCode: string, label: string, colCount: number): GramasiBucket {
  const row: CellValue[] = new Array(colCount).fill(null)
  row[0] = lineCode
  row[1] = label
  row[2] = label
  row[3] = label
  row[4] = label
  row[5] = label
  row[6] = label

  return {
    row,
    sums: new Array(colCount).fill(0),
    hasVal: new Array(colCount).fill(false),
  }
}

export function buildPlanVsActualGramasiAoa(
  mergedAoa: CellValue[][] | null,
  options: PlanVsActualGramasiBuilderOptions,
): CellValue[][] | null {
  if (!mergedAoa || mergedAoa.length < 3) return null

  const headers = mergedAoa.slice(0, 3)
  const dataRows = mergedAoa
    .slice(3)
    .filter((row) => rowPassesCrossPairingFilter(row, options.hideAwalMeta, options.hideUpdateMeta, options.hideLhpMeta))

  if (dataRows.length === 0) return null

  const colCount = headers[0]?.length ?? 0
  if (colCount === 0) return null

  const headerRow2 = headers[2] ?? []
  const allowedGramasiSet = new Set(
    options.allowedGramasis
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean),
  )

  const buckets = new Map<string, GramasiBucket>()

  for (const sourceRow of dataRows) {
    const lineCode = normalizeLineCode(String(sourceRow[0] ?? ""))
    if (!lineCode) continue

    const gramasi = pickGramasiByPriority(sourceRow)
    if (!gramasi) continue
    if (!allowedGramasiSet.has(gramasi.toLowerCase())) continue

    const variant = pickVariantByPriority(sourceRow, options.variantMappings) ?? UNKNOWN_VARIANT_LABEL

    const label = `${gramasi} ${variant}`
    const key = `${lineCode}::${label.toLowerCase()}`
    let bucket = buckets.get(key)
    if (!bucket) {
      bucket = createBucket(lineCode, label, colCount)
      buckets.set(key, bucket)
    }

    for (let colIndex = 7; colIndex < colCount; colIndex += 1) {
      const labelValue = String(headerRow2[colIndex] ?? "")
      if (labelValue === "% Awal" || labelValue === "% Update") continue
      const numeric = toFiniteNumber(sourceRow[colIndex] ?? null)
      if (numeric === null) continue
      bucket.sums[colIndex] += numeric
      bucket.hasVal[colIndex] = true
    }
  }

  const rows = Array.from(buckets.values()).map((bucket) => {
    const row = bucket.row
    for (let colIndex = 7; colIndex < colCount; colIndex += 1) {
      const labelValue = String(headerRow2[colIndex] ?? "")
      if (labelValue === "% Awal") {
        row[colIndex] = calcPercentage(row[colIndex - 3], row[colIndex - 1])
        continue
      }
      if (labelValue === "% Update") {
        row[colIndex] = calcPercentage(row[colIndex - 3], row[colIndex - 2])
        continue
      }
      row[colIndex] = bucket.hasVal[colIndex] ? bucket.sums[colIndex] : null
    }
    return row
  })

  if (rows.length === 0) return null

  rows.sort((left, right) => {
    const lineCompare = String(left[0] ?? "").localeCompare(String(right[0] ?? ""), undefined, { numeric: true })
    if (lineCompare !== 0) return lineCompare

    const leftLabel = String(left[2] ?? "")
    const rightLabel = String(right[2] ?? "")

    const leftMatch = leftLabel.match(/^(\d+)\s*g\s+(.+)$/i)
    const rightMatch = rightLabel.match(/^(\d+)\s*g\s+(.+)$/i)

    if (leftMatch && rightMatch) {
      const gramasiCompare = Number(leftMatch[1]) - Number(rightMatch[1])
      if (gramasiCompare !== 0) return gramasiCompare
      return leftMatch[2].localeCompare(rightMatch[2], undefined, { sensitivity: "base" })
    }

    return leftLabel.localeCompare(rightLabel, undefined, { sensitivity: "base", numeric: true })
  })

  return [...headers, ...rows]
}
