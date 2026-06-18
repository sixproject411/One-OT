import type { CellValue } from "@/features/production-flow/ui/lib/shared/dashboard-utils"

function extractGramasi(itemName: CellValue): string | null {
  if (typeof itemName !== "string") return null
  const match = itemName.match(/(\d+)\s*(?:g|GR)\b/i)
  if (!match) return null
  return `${match[1]} g`
}

function toNumeric(cell: CellValue): number | null {
  if (typeof cell === "number" && Number.isFinite(cell)) return cell
  if (typeof cell !== "string") return null

  const trimmed = cell.trim()
  if (!trimmed || trimmed === "—") return null

  const parsed = Number(trimmed.replaceAll(",", "").replace("%", ""))
  return Number.isFinite(parsed) ? parsed : null
}

interface GramasiBucket {
  row: CellValue[]
  sums: number[]
  hasValue: boolean[]
  hasAwalData: boolean
  hasUpdateData: boolean
  hasActualData: boolean
}

type PvaSourceKind = "awal" | "update" | "actual"

function createBucket(line: string, gramasi: string, colCount: number): GramasiBucket {
  const row: CellValue[] = new Array(colCount).fill(null)
  row[0] = line
  row[1] = gramasi
  row[2] = gramasi
  row[3] = gramasi
  row[4] = gramasi
  row[5] = gramasi
  row[6] = gramasi

  return {
    row,
    sums: new Array(colCount).fill(0),
    hasValue: new Array(colCount).fill(false),
    hasAwalData: false,
    hasUpdateData: false,
    hasActualData: false,
  }
}

function applySourceValues(
  bucket: GramasiBucket,
  sourceRow: CellValue[],
  headerRow: CellValue[],
  sourceKind: PvaSourceKind,
): void {
  for (let colIndex = 7; colIndex < sourceRow.length; colIndex += 1) {
    const label = String(headerRow[colIndex] ?? "").trim()
    if (
      (sourceKind === "awal" && label !== "Awal") ||
      (sourceKind === "update" && label !== "Update") ||
      (sourceKind === "actual" && label !== "Actual")
    ) {
      continue
    }

    const numeric = toNumeric(sourceRow[colIndex] ?? null)
    if (numeric === null) continue

    bucket.sums[colIndex] += numeric
    bucket.hasValue[colIndex] = true
    if (sourceKind === "awal") bucket.hasAwalData = true
    if (sourceKind === "update") bucket.hasUpdateData = true
    if (sourceKind === "actual") bucket.hasActualData = true
  }
}

function finalizeBucket(bucket: GramasiBucket, headerRow: CellValue[]): CellValue[] {
  const { row, sums, hasValue, hasAwalData, hasUpdateData, hasActualData } = bucket
  const colCount = row.length

  if (!hasAwalData) {
    row[1] = null
    row[2] = null
  }

  if (!hasUpdateData) {
    row[3] = null
    row[4] = null
  }

  if (!hasActualData) {
    row[5] = null
    row[6] = null
  }

  for (let colIndex = 7; colIndex < colCount; colIndex += 1) {
    const label = String(headerRow[colIndex] ?? "").trim()

    if (label === "% Awal") {
      const totalAwal = sums[colIndex - 3] ?? 0
      const totalActual = sums[colIndex - 1] ?? 0
      row[colIndex] =
        totalAwal === 0 || (!hasValue[colIndex - 3] && !hasValue[colIndex - 1])
          ? ""
          : `${(totalActual / totalAwal) * 100}%`
      continue
    }

    if (label === "% Update") {
      const totalUpdate = sums[colIndex - 3] ?? 0
      const totalActual = sums[colIndex - 2] ?? 0
      row[colIndex] =
        totalUpdate === 0 || (!hasValue[colIndex - 3] && !hasValue[colIndex - 2])
          ? ""
          : `${(totalActual / totalUpdate) * 100}%`
      continue
    }

    row[colIndex] = hasValue[colIndex] ? sums[colIndex] : null
  }

  return row
}

function sortRows(a: CellValue[], b: CellValue[]): number {
  const lineCompare = String(a[0] ?? "").localeCompare(String(b[0] ?? ""), undefined, {
    numeric: true,
    sensitivity: "base",
  })
  if (lineCompare !== 0) return lineCompare

  const aGramasi = String(a[2] ?? "")
  const bGramasi = String(b[2] ?? "")
  const aNum = Number.parseInt(aGramasi, 10)
  const bNum = Number.parseInt(bGramasi, 10)
  if (Number.isFinite(aNum) && Number.isFinite(bNum) && aNum !== bNum) return aNum - bNum

  return aGramasi.localeCompare(bGramasi, undefined, { numeric: true, sensitivity: "base" })
}

export function buildGramasiAggregatedAoa(
  mergedAoa: CellValue[][] | null,
  metaCount: number,
): CellValue[][] | null {
  if (!mergedAoa || mergedAoa.length <= 3) return mergedAoa

  const headers = mergedAoa.slice(0, 3)
  const dataRows = mergedAoa.slice(3)
  const headerRow = mergedAoa[2] ?? []
  const colCount = mergedAoa[0]?.length ?? 0
  const buckets = new Map<string, GramasiBucket>()

  for (const sourceRow of dataRows) {
    const line = String(sourceRow[0] ?? "").trim()
    const sourceDefinitions: Array<{ kind: PvaSourceKind; gramasi: string | null }> = [
      { kind: "awal", gramasi: extractGramasi(sourceRow[2] ?? null) },
      { kind: "update", gramasi: extractGramasi(sourceRow[4] ?? null) },
      { kind: "actual", gramasi: extractGramasi(sourceRow[6] ?? null) },
    ]

    for (const sourceDefinition of sourceDefinitions) {
      if (!sourceDefinition.gramasi) continue

      const key = `${line}::${sourceDefinition.gramasi}`
      let bucket = buckets.get(key)
      if (!bucket) {
        bucket = createBucket(line, sourceDefinition.gramasi, colCount)
        buckets.set(key, bucket)
      }

      applySourceValues(bucket, sourceRow, headerRow, sourceDefinition.kind)
    }
  }

  const aggregatedRows = Array.from(buckets.values())
    .map((bucket) => finalizeBucket(bucket, headerRow))
    .sort(sortRows)

  if (aggregatedRows.length === 0) return headers

  const outputHeaderRow = [...headers[2]]
  if (metaCount >= 7) {
    outputHeaderRow[1] = "Awal GRAMASI"
    outputHeaderRow[2] = "Awal GRAMASI"
    outputHeaderRow[3] = "Update GRAMASI"
    outputHeaderRow[4] = "Update GRAMASI"
    outputHeaderRow[5] = "Actual GRAMASI"
    outputHeaderRow[6] = "Actual GRAMASI"
  }

  return [headers[0] ?? [], headers[1] ?? [], outputHeaderRow, ...aggregatedRows]
}

export { extractGramasi }
