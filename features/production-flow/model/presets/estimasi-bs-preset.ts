import * as XLSX from "xlsx-js-style"

import type { SanitizedSheetPreview } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { findSheet } from "@/features/production-flow/model/xlsx-sheet-utils"

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const ISI_SHEET = "Estimasi BS ISI"
const HEADER_MARKER = "PLANT"
const HEADER_SCAN_ROW_LIMIT = 10
const REQUIRED_HEADER_MARKERS = ["tonase kg", "tonase bs"] as const
const SUPPORTING_HEADER_MARKERS = ["line pakai", "kategori", "coding", "karton", "bs line"] as const

// Columns C-J (0-indexed: 2-9)
const DATA_START_COL = 2
const DATA_END_COL = 9

// ---------------------------------------------------------------------------
// Detection
// ---------------------------------------------------------------------------

function findSheetName(workbook: XLSX.WorkBook, expectedName: string): string | null {
  const lower = expectedName.toLowerCase()
  for (const name of workbook.SheetNames) {
    if (name.toLowerCase() === lower) return name
  }
  return null
}

function readCellText(sheet: XLSX.WorkSheet, row: number, col: number): string {
  const cell = sheet[XLSX.utils.encode_cell({ r: row, c: col })]
  return String(cell?.v ?? cell?.w ?? "").trim()
}

function findHeaderRow(sheet: XLSX.WorkSheet): number | null {
  const range = XLSX.utils.decode_range(sheet["!ref"] ?? "A1")
  const maxRow = Math.min(range.e.r, HEADER_SCAN_ROW_LIMIT - 1)

  for (let row = range.s.r; row <= maxRow; row += 1) {
    const marker = readCellText(sheet, row, DATA_START_COL).toUpperCase()
    if (marker !== HEADER_MARKER) continue

    const rowText = Array.from({ length: DATA_END_COL - DATA_START_COL + 1 }, (_, index) =>
      readCellText(sheet, row, DATA_START_COL + index).toLowerCase(),
    ).join("|")

    const hasRequiredMarkers = REQUIRED_HEADER_MARKERS.every((header) => rowText.includes(header))
    const supportingMarkerCount = SUPPORTING_HEADER_MARKERS.filter((header) => rowText.includes(header)).length
    if (hasRequiredMarkers && supportingMarkerCount >= 3) {
      return row
    }
  }

  return null
}

export function isEstimasiBsWorkbook(workbook: XLSX.WorkBook): boolean {
  const sheetName = findSheetName(workbook, ISI_SHEET)
  if (!sheetName) return false

  const sheet = findSheet(workbook, sheetName)
  if (!sheet) return false

  return findHeaderRow(sheet) !== null
}

// ---------------------------------------------------------------------------
// Post-filter preset
// ---------------------------------------------------------------------------

interface ApplyEstimasiBsPresetResult {
  previewsBySheet: Record<string, SanitizedSheetPreview>
  defaultSheetName: string
}

export function applyEstimasiBsPreset(
  workbook: XLSX.WorkBook,
  previewsBySheet: Record<string, SanitizedSheetPreview>,
  defaultSheetName: string,
): ApplyEstimasiBsPresetResult {
  const sheetName = findSheetName(workbook, ISI_SHEET)
  if (!sheetName) {
    return { previewsBySheet, defaultSheetName }
  }

  const preview = previewsBySheet[sheetName]
  if (!preview) {
    return { previewsBySheet, defaultSheetName }
  }

  return {
    previewsBySheet: { [sheetName]: preview },
    defaultSheetName: sheetName,
  }
}

// ---------------------------------------------------------------------------
// AoA extraction
// ---------------------------------------------------------------------------

export function buildEstimasiBsAoA(
  workbook: XLSX.WorkBook,
): (string | number | null)[][] | null {
  const sheetName = findSheetName(workbook, ISI_SHEET)
  if (!sheetName) return null

  const sheet = findSheet(workbook, sheetName)
  if (!sheet) return null

  const range = XLSX.utils.decode_range(sheet["!ref"] ?? "A1")
  const headerRow = findHeaderRow(sheet)
  if (headerRow === null) return null
  const dataStartRow = headerRow + 1

  const headers: string[] = []
  for (let col = DATA_START_COL; col <= DATA_END_COL; col += 1) {
    const cell = sheet[XLSX.utils.encode_cell({ r: headerRow, c: col })]
    const value = cell ? String(cell.v ?? cell.w ?? "") : ""
    headers.push(value)
  }

  const rows: (string | number | null)[][] = [headers]

  for (let r = dataStartRow; r <= range.e.r; r += 1) {
    const plantCell = sheet[XLSX.utils.encode_cell({ r, c: DATA_START_COL })]
    const plantValue = plantCell?.v
    if (plantValue === null || plantValue === undefined || String(plantValue).trim() === "") {
      continue
    }

    const row: (string | number | null)[] = []
    for (let col = DATA_START_COL; col <= DATA_END_COL; col += 1) {
      const cell = sheet[XLSX.utils.encode_cell({ r, c: col })]
      if (!cell) {
        row.push(null)
        continue
      }
      const v = cell.v
      if (v === null || v === undefined) {
        row.push(null)
      } else if (typeof v === "number") {
        row.push(Number.isFinite(v) ? v : null)
      } else if (typeof v === "string") {
        row.push(v)
      } else {
        row.push(String(v))
      }
    }
    rows.push(row)
  }

  return rows.length > 1 ? rows : null
}

function parseEstimasiBsNumber(value: unknown): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0
  if (typeof value !== "string") return 0
  const normalized = value.trim().replace(/\s/g, "").replace(/,/g, ".")
  if (!normalized) return 0
  const parsed = Number.parseFloat(normalized)
  return Number.isFinite(parsed) ? parsed : 0
}

function normalizeEstimasiBsLineLabel(value: unknown): string | null {
  if (value === null || value === undefined) return null
  const raw = String(value).trim()
  if (!raw) return null
  const numeric = Number.parseInt(raw.replace(/\.0+$/, ""), 10)
  if (Number.isFinite(numeric)) {
    return numeric < 10 ? `0${numeric}` : String(numeric)
  }
  return raw
}

export function aggregateEstimasiBsTotalsByLine(
  aoa: (string | number | null)[][],
): Record<string, number> {
  const totals = new Map<string, { kg: number; bs: number }>()

  aoa.slice(1).forEach((row) => {
    const lineLabel = normalizeEstimasiBsLineLabel(row[1])
    if (!lineLabel) return

    const tonaseKg = parseEstimasiBsNumber(row[5])
    const tonaseBs = parseEstimasiBsNumber(row[7])
    const current = totals.get(lineLabel) ?? { kg: 0, bs: 0 }
    totals.set(lineLabel, {
      kg: current.kg + tonaseKg,
      bs: current.bs + tonaseBs,
    })
  })

  const result: Record<string, number> = {}
  totals.forEach(({ kg, bs }, lineLabel) => {
    result[lineLabel] = kg > 0 ? (bs / kg) * 100 : 0
  })

  return result
}

const PND_SITE_LABELS = new Set(["PND", "PDN"])

export function aggregateEstimasiBsWeightedPndTotal(
  aoa: (string | number | null)[][],
): number | null {
  let totalKg = 0
  let totalBs = 0

  aoa.slice(1).forEach((row) => {
    const site = String(row[0] ?? "").trim().toUpperCase()
    if (!PND_SITE_LABELS.has(site)) return

    totalKg += parseEstimasiBsNumber(row[5])
    totalBs += parseEstimasiBsNumber(row[7])
  })

  return totalKg > 0 ? (totalBs / totalKg) * 100 : null
}
