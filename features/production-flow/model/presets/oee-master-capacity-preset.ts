import * as XLSX from "xlsx-js-style"

import type { SanitizedSheetPreview } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { findSheet } from "@/features/production-flow/model/xlsx-sheet-utils"

const MASTER_CAPACITY_SHEET_NAME = "KAPASITAS WF"

const REQUIRED_HEADER_TOKENS = [
  "NAMA LINE",
  "NAMA ITEM",
  "SPEED OVEN",
  "JUMLAH SHEET",
  "BERAT BOOK",
  "GRAMASI",
  "KONSTANTA",
  "KAPASITAS TERPASANG",
] as const

interface ApplyOeeMasterCapacityPresetResult {
  previewsBySheet: Record<string, SanitizedSheetPreview>
  defaultSheetName: string
}

function findMatchingHeaderTokens(headerValues: unknown[]): Set<string> {
  const matched = new Set<string>()
  for (const val of headerValues) {
    if (typeof val !== "string") continue
    const normalized = val
      .trim()
      .toUpperCase()
      .replace(/[\n\r]+/g, " ")
      .replace(/\s+/g, " ")
    for (const token of REQUIRED_HEADER_TOKENS) {
      if (normalized.includes(token)) {
        matched.add(token)
      }
    }
  }
  return matched
}

export function isOeeMasterCapacityWorkbook(workbook: XLSX.WorkBook): boolean {
  const sheetName = findMasterCapacitySheetName(workbook)
  if (!sheetName) return false

  const worksheet = findSheet(workbook, sheetName)
  if (!worksheet) return false

  const range = XLSX.utils.decode_range(worksheet["!ref"] ?? "A1")
  const maxHeaderRows = Math.min(range.e.r, 20)
  const maxHeaderCols = Math.min(range.e.c, 80)

  for (let row = 0; row <= maxHeaderRows; row += 1) {
    const headerValues: unknown[] = []
    for (let col = 0; col <= maxHeaderCols; col += 1) {
      const addr = XLSX.utils.encode_cell({ r: row, c: col })
      const cell = worksheet[addr]
      if (cell) {
        headerValues.push(cell.v)
      }
    }

    const matched = findMatchingHeaderTokens(headerValues)
    const requiredCount = REQUIRED_HEADER_TOKENS.length
    if (matched.size >= Math.ceil(requiredCount * 0.75)) {
      return true
    }
  }

  return false
}

export function applyOeeMasterCapacityPreset(
  workbook: XLSX.WorkBook,
  previewsBySheet: Record<string, SanitizedSheetPreview>,
  defaultSheetName: string,
): ApplyOeeMasterCapacityPresetResult {
  const sheetName = findMasterCapacitySheetName(workbook)
  if (!sheetName) {
    return {
      previewsBySheet,
      defaultSheetName,
    }
  }

  const preview = previewsBySheet[sheetName]
  if (!preview) {
    return {
      previewsBySheet,
      defaultSheetName,
    }
  }

  return {
    previewsBySheet: { [sheetName]: preview },
    defaultSheetName: sheetName,
  }
}

export function findMasterCapacitySheetName(workbook: XLSX.WorkBook): string | null {
  const exact = workbook.SheetNames.find(
    (sheetName) => sheetName.trim().toUpperCase() === MASTER_CAPACITY_SHEET_NAME,
  )
  return exact ?? null
}
