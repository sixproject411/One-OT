import * as XLSX from "xlsx-js-style"

import { buildAoAFromPreview } from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import type { CellValue, PreviewTableModel } from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import type { SanitizedSheetPreview } from "@/features/production-flow/model/xlsx-preview-sanitizer"

const MASTER_CAPACITY_COLUMN_TOKENS: string[] = [
  "NAMA LINE",
  "NAMA ITEM",
  "SPEED OVEN",
  "JUMLAH SHEET",
  "BERAT BOOK",
  "GRAMASI",
  "KONSTANTA",
  "KAPASITAS TERPASANG",
]

const MASTER_CAPACITY_COLUMN_HEADERS: string[] = [
  "Nama Line",
  "Nama Item",
  "Speed Oven",
  "Sheet/Book",
  "Berat Book (g)",
  "Gramasi (g)",
  "Konstanta",
  "Kapasitas Terpasang (kg/menit)",
]

function normalizeMasterCapacityHeader(value: unknown): string {
  if (typeof value !== "string") return ""
  return value
    .trim()
    .toUpperCase()
    .replace(/[\n\r]+/g, " ")
    .replace(/\s+/g, " ")
}

export function buildOeeMasterCapacityAoAFromPreview(preview: SanitizedSheetPreview): PreviewTableModel {
  const ws = preview.worksheet
  const range = XLSX.utils.decode_range(ws["!ref"] ?? "A1")

  // Find header row (first row with "Nama Line" or "Nama Item" text)
  let headerRow = -1
  for (let r = 0; r <= Math.min(range.e.r, 10); r += 1) {
    for (let c = 0; c <= Math.min(range.e.c, 20); c += 1) {
      const addr = XLSX.utils.encode_cell({ r, c })
      const val = ws[addr]?.v
      const norm = normalizeMasterCapacityHeader(val)
      if (norm.includes("NAMA LINE") || norm.includes("NAMA ITEM")) {
        headerRow = r
        break
      }
    }
    if (headerRow >= 0) break
  }
  if (headerRow < 0) {
    // Fallback to sanitized AoA if we can't find header
    return buildAoAFromPreview(preview)
  }

  // Find target column positions directly from raw worksheet header row
  const targetColIndices: (number | null)[] = MASTER_CAPACITY_COLUMN_TOKENS.map((token) => {
    for (let c = 0; c <= Math.min(range.e.c, 20); c += 1) {
      const addr = XLSX.utils.encode_cell({ r: headerRow, c })
      const val = ws[addr]?.v
      if (normalizeMasterCapacityHeader(val).includes(token)) return c
    }
    return null
  })

  const validTokens = targetColIndices.filter((c) => c !== null).length
  if (validTokens < 3) {
    return buildAoAFromPreview(preview)
  }

  // Build filtered AoA: header row with clean names
  const filteredAoa: (string | number | null)[][] = [
    MASTER_CAPACITY_COLUMN_HEADERS.filter((_, i) => targetColIndices[i] !== null),
  ]

  // Extract data rows from raw worksheet directly
  let emptyStreak = 0
  const maxRow = Math.min(range.e.r, headerRow + 2000)
  for (let r = headerRow + 1; r <= maxRow; r += 1) {
    const firstTargetCol = targetColIndices.find((c) => c !== null) ?? -1
    if (firstTargetCol < 0) continue
    const addr = XLSX.utils.encode_cell({ r, c: firstTargetCol })
    const firstCell = ws[addr]?.v
    if (firstCell === null || firstCell === undefined || String(firstCell).trim() === "") {
      emptyStreak += 1
      if (emptyStreak >= 10) break
      continue
    }
    emptyStreak = 0

    const row: (string | number | null)[] = []
    for (let t = 0; t < MASTER_CAPACITY_COLUMN_TOKENS.length; t += 1) {
      const colIdx = targetColIndices[t]
      if (colIdx === null) continue
      const cellAddr = XLSX.utils.encode_cell({ r, c: colIdx })
      row.push((ws[cellAddr]?.v ?? null) as string | number | null)
    }
    filteredAoa.push(row)
  }

  // Rebuild PreviewTableModel with new column mapping
  const rowPosByActual = new Map<number, number>()
  const colPosByActual = new Map<number, number>()
  filteredAoa.forEach((_, i) => rowPosByActual.set(i, i))
  filteredAoa[0]?.forEach((_, i) => colPosByActual.set(i, i))

  return {
    aoa: filteredAoa as CellValue[][],
    rowPosByActual,
    colPosByActual,
  }
}
