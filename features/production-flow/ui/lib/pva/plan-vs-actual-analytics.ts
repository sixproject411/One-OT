import { type CellValue } from "@/features/production-flow/ui/lib/shared/dashboard-utils"

export type PvaColumnGroupKind = "daily" | "period"
export type PvaProductSource = "awal" | "update" | "lhp"

export interface PvaColumnGroup {
  label: string
  kind: PvaColumnGroupKind
  awalCol: number
  updateCol: number
  actualCol: number
  pctAwalCol?: number
  pctUpdateCol?: number
}

export interface PvaAnalyticsIndex {
  displayGroups: PvaColumnGroup[]
  mergedGroups: PvaColumnGroup[]
  periodGroups: PvaColumnGroup[]
  availableLines: string[]
  displayRowsByLine: Map<string, CellValue[][]>
  visibleMergedRowsByLine: Map<string, CellValue[][]>
  subtotalRowsForAllLines: CellValue[][]
}

export function toNumeric(value: CellValue): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (!trimmed || trimmed === "—") return null
  const normalized = trimmed.replaceAll(",", "")
  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

export function isSummaryLine(line: string): boolean {
  return line === "TOTAL" || line.startsWith("TOTAL LINE")
}

export function extractColumnGroups(aoa: CellValue[][]): PvaColumnGroup[] {
  const row0 = aoa[0] ?? []
  const row2 = aoa[2] ?? []
  const maxCol = Math.min(row0.length, row2.length)
  const groups: PvaColumnGroup[] = []

  for (let col = 0; col < maxCol - 2; col += 1) {
    const c0 = String(row2[col] ?? "").trim().toLowerCase()
    const c1 = String(row2[col + 1] ?? "").trim().toLowerCase()
    const c2 = String(row2[col + 2] ?? "").trim().toLowerCase()
    if (c0 !== "awal" || c1 !== "update" || c2 !== "actual") continue

    const label = String(row0[col] ?? "").trim()
    if (!label) continue

    const c3 = String(row2[col + 3] ?? "").trim().toLowerCase()
    const c4 = String(row2[col + 4] ?? "").trim().toLowerCase()
    const isPeriod = c3 === "% awal" && c4 === "% update"

    groups.push({
      label,
      kind: isPeriod ? "period" : "daily",
      awalCol: col,
      updateCol: col + 1,
      actualCol: col + 2,
      pctAwalCol: isPeriod ? col + 3 : undefined,
      pctUpdateCol: isPeriod ? col + 4 : undefined,
    })

    col += isPeriod ? 4 : 2
  }

  return groups
}

export function rowPassesCrossPairingFilter(
  row: CellValue[],
  hideAwalMeta: boolean,
  hideUpdateMeta: boolean,
  hideLhpMeta: boolean,
): boolean {
  const hasAwal = String(row[1] ?? "") !== "—"
  const hasUpdate = String(row[3] ?? "") !== "—"
  const hasLhp = String(row[5] ?? "") !== "—"

  const showAwal = !hideAwalMeta
  const showUpdate = !hideUpdateMeta
  const showLhp = !hideLhpMeta

  return (showAwal && hasAwal) || (showUpdate && hasUpdate) || (showLhp && hasLhp)
}

export function getProductFields(row: CellValue[], source: PvaProductSource): { itemNo: string; itemName: string } {
  if (source === "awal") {
    return { itemNo: String(row[1] ?? "").trim(), itemName: String(row[2] ?? "").trim() }
  }
  if (source === "update") {
    return { itemNo: String(row[3] ?? "").trim(), itemName: String(row[4] ?? "").trim() }
  }
  return { itemNo: String(row[5] ?? "").trim(), itemName: String(row[6] ?? "").trim() }
}

export function buildProductLabel(row: CellValue[], source: PvaProductSource): string {
  const { itemNo, itemName } = getProductFields(row, source)
  if (!itemNo || itemNo === "—") return "Produk tidak diketahui"
  return `${itemNo} - ${itemName || "(Tanpa nama)"}`
}

export function getPreferredPeriodLabel(periodGroups: PvaColumnGroup[]): string {
  const labels = periodGroups.map((group) => group.label)
  if (labels.includes("GRAND")) return "GRAND"
  const ytdLabel = labels.find((label) => label.startsWith("YTD"))
  if (ytdLabel) return ytdLabel
  const latestPeriod = labels
    .map((label) => {
      const match = label.trim().match(/^P(\d+)$/i)
      return match ? { label, number: Number(match[1]) } : null
    })
    .filter((value): value is { label: string; number: number } => value !== null)
    .sort((a, b) => b.number - a.number)[0]
  if (latestPeriod) return latestPeriod.label
  return labels[0] ?? ""
}

export function extractLineName(summaryLabel: string): string {
  return summaryLabel.replace(/^TOTAL\s+LINE\s+/i, "").trim() || "(Tanpa LINE)"
}

export function buildPlanVsActualAnalyticsIndex(
  displayAoa: CellValue[][],
  mergedAoa: CellValue[][],
  hideAwalMeta: boolean,
  hideUpdateMeta: boolean,
  hideLhpMeta: boolean,
): PvaAnalyticsIndex {
  const displayGroups = extractColumnGroups(displayAoa)
  const mergedGroups = extractColumnGroups(mergedAoa)
  const periodGroups = mergedGroups.filter((group) => group.kind === "period")
  const displayRowsByLine = new Map<string, CellValue[][]>()
  const visibleMergedRowsByLine = new Map<string, CellValue[][]>()
  const subtotalRowsForAllLines: CellValue[][] = []

  for (const row of displayAoa.slice(3)) {
    const line = String(row[0] ?? "").trim()
    if (!line) continue
    if (line.startsWith("TOTAL LINE")) {
      subtotalRowsForAllLines.push(row)
      continue
    }
    if (isSummaryLine(line)) continue
    const rows = displayRowsByLine.get(line)
    if (rows) rows.push(row)
    else displayRowsByLine.set(line, [row])
  }

  for (const row of mergedAoa.slice(3)) {
    const line = String(row[0] ?? "").trim()
    if (!line || isSummaryLine(line)) continue
    if (!rowPassesCrossPairingFilter(row, hideAwalMeta, hideUpdateMeta, hideLhpMeta)) continue
    const rows = visibleMergedRowsByLine.get(line)
    if (rows) rows.push(row)
    else visibleMergedRowsByLine.set(line, [row])
  }

  const availableLines = Array.from(displayRowsByLine.keys()).sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }),
  )

  return {
    displayGroups,
    mergedGroups,
    periodGroups,
    availableLines,
    displayRowsByLine,
    visibleMergedRowsByLine,
    subtotalRowsForAllLines,
  }
}
