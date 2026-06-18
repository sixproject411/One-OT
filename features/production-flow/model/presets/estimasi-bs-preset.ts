import * as XLSX from "xlsx-js-style"

import type { SanitizedSheetPreview } from "@/features/production-flow/model/xlsx-preview-sanitizer"

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const ISI_SHEET = "Estimasi BS ISI"
const HEADER_MARKER = "PLANT"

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

function readString(sheet: XLSX.WorkSheet, address: string): string {
  const cell = sheet[address]
  if (!cell) return ""
  if (typeof cell.v === "string") return cell.v
  if (typeof cell.w === "string") return cell.w
  return String(cell.v ?? "")
}

export function isEstimasiBsWorkbook(workbook: XLSX.WorkBook): boolean {
  const sheetName = findSheetName(workbook, ISI_SHEET)
  if (!sheetName) return false

  const sheet = workbook.Sheets[sheetName]
  if (!sheet) return false

  const header = readString(sheet, "C4")
  return header.toUpperCase().includes(HEADER_MARKER)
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

  const sheet = workbook.Sheets[sheetName]
  if (!sheet) return null

  const range = XLSX.utils.decode_range(sheet["!ref"] ?? "A1")
  const headerRow = 4 // 1-indexed
  const dataStartRow = 5 // 1-indexed

  const headers: string[] = []
  for (let col = DATA_START_COL; col <= DATA_END_COL; col += 1) {
    const cell = sheet[XLSX.utils.encode_cell({ r: headerRow - 1, c: col })]
    const value = cell ? String(cell.v ?? cell.w ?? "") : ""
    headers.push(value)
  }

  const rows: (string | number | null)[][] = [headers]

  for (let r = dataStartRow - 1; r <= range.e.r; r += 1) {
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
