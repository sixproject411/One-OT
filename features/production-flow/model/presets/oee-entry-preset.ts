import * as XLSX from "xlsx-js-style"

import type { SanitizedSheetPreview } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { findSheet } from "@/features/production-flow/model/xlsx-sheet-utils"

const ENTRY_SHEET_NAME = "ENTRY"
const CAPACITY_SHEET_NAME = "CAPACITY"

const REQUIRED_HEADER_TOKENS = [
  "TANGGAL",
  "LINE",
  "SHIFT",
  "REGU",
  "ITEM NO",
  "DESCRIPTION",
  "OEE",
] as const

interface ApplyOeeEntryPresetResult {
  previewsBySheet: Record<string, SanitizedSheetPreview>
  defaultSheetName: string
}

export function isOeeEntryWorkbook(workbook: XLSX.WorkBook): boolean {
  const entrySheetName = findEntrySheetName(workbook)
  if (!entrySheetName) {
    return false
  }

  const worksheet = findSheet(workbook, entrySheetName)
  if (!worksheet) {
    return false
  }

  return hasOeeEntryHeaderSignature(worksheet)
}

export function applyOeeEntryPreset(
  workbook: XLSX.WorkBook,
  previewsBySheet: Record<string, SanitizedSheetPreview>,
  defaultSheetName: string,
): ApplyOeeEntryPresetResult {
  const entrySheetName = findEntrySheetName(workbook)
  if (!entrySheetName) {
    return {
      previewsBySheet,
      defaultSheetName,
    }
  }

  const entryPreview = previewsBySheet[entrySheetName]
  if (!entryPreview) {
    return {
      previewsBySheet,
      defaultSheetName,
    }
  }

  const filteredPreviews: Record<string, SanitizedSheetPreview> = {
    [entrySheetName]: entryPreview,
  }

  // Also include Capacity sheet if present in the same workbook
  const capacitySheetName = findCapacitySheetName(workbook)
  if (capacitySheetName) {
    const capacityPreview = previewsBySheet[capacitySheetName]
    if (capacityPreview) {
      filteredPreviews[capacitySheetName] = capacityPreview
    }
  }

  return {
    previewsBySheet: filteredPreviews,
    defaultSheetName: entrySheetName,
  }
}

export function findCapacitySheetName(workbook: XLSX.WorkBook): string | null {
  const exact = workbook.SheetNames.find(
    (sheetName) => sheetName.trim().toUpperCase() === CAPACITY_SHEET_NAME,
  )
  return exact ?? null
}

function findEntrySheetName(workbook: XLSX.WorkBook): string | null {
  const exact = workbook.SheetNames.find((sheetName) => sheetName.trim().toUpperCase() === ENTRY_SHEET_NAME)
  if (exact) {
    return exact
  }

  const includesEntry = workbook.SheetNames.find((sheetName) =>
    sheetName.trim().toUpperCase().includes(ENTRY_SHEET_NAME),
  )
  return includesEntry ?? null
}

function hasOeeEntryHeaderSignature(worksheet: XLSX.WorkSheet): boolean {
  const range = XLSX.utils.decode_range(worksheet["!ref"] ?? "A1:A1")
  const maxRow = Math.min(range.e.r, 20)
  const maxCol = Math.min(range.e.c, 80)

  for (let row = range.s.r; row <= maxRow; row += 1) {
    const headerTokens = new Set<string>()

    for (let col = range.s.c; col <= maxCol; col += 1) {
      const address = XLSX.utils.encode_cell({ r: row, c: col })
      const raw = worksheet[address]?.v
      const normalized = normalizeHeaderValue(raw)
      if (!normalized) {
        continue
      }

      headerTokens.add(normalized)
    }

    const requiredMatchCount = REQUIRED_HEADER_TOKENS.filter((token) =>
      Array.from(headerTokens).some((header) => header.includes(token)),
    ).length

    if (requiredMatchCount >= 6) {
      return true
    }
  }

  return false
}

function normalizeHeaderValue(value: unknown): string {
  if (typeof value !== "string") {
    return ""
  }

  return value
    .trim()
    .toUpperCase()
    .replace(/[._:/\\-]+/g, " ")
    .replace(/\s+/g, " ")
}
