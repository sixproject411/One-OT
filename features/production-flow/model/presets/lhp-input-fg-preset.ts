import * as XLSX from "xlsx-js-style"

import { DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG, markerMatches } from "@/features/production-flow/input/config"
import { findSheet } from "@/features/production-flow/model/xlsx-sheet-utils"

const INPUT_FG_SHEET_NAME = "Input FG"
const REQUIRED_HEADER_KEYS = ["tgl", "line", "item-no", "description", "actual-qty"] as const

type RequiredHeaderKey = (typeof REQUIRED_HEADER_KEYS)[number]

export interface LhpInputFgLayout {
  headerRowIndex: number
  dataStartRowIndex: number
  dateCol: number
  lineCol: number
  itemNoCol: number
  descriptionCol: number
  actualQtyCol: number
  detectedHeaders: string[]
}

export interface LhpInputFgDebugInfo {
  matched: boolean
  sheetName: string | null
  reasons: string[]
  warnings: string[]
  detectedHeaders: string[]
  layout: LhpInputFgLayout | null
}

export function isLhpInputFgWorkbook(workbook: XLSX.WorkBook) {
  return inspectLhpInputFgWorkbook(workbook).matched
}

export function inspectLhpInputFgWorkbook(workbook: XLSX.WorkBook): LhpInputFgDebugInfo {
  const worksheet = findSheet(workbook, INPUT_FG_SHEET_NAME)
  if (!worksheet) {
    return {
      matched: false,
      sheetName: null,
      reasons: [`Sheet \"${INPUT_FG_SHEET_NAME}\" tidak ditemukan`],
      warnings: [],
      detectedHeaders: [],
      layout: null,
    }
  }

  const layout = resolveLhpInputFgLayout(worksheet)
  if (!layout) {
    return {
      matched: false,
      sheetName: INPUT_FG_SHEET_NAME,
      reasons: [
        `Header wajib LHP tidak lengkap pada sheet \"${INPUT_FG_SHEET_NAME}\"`,
        `Wajib ada: ${REQUIRED_HEADER_KEYS.map(formatRequiredHeaderLabel).join(", ")}`,
      ],
      warnings: [],
      detectedHeaders: collectDetectedHeaders(worksheet),
      layout: null,
    }
  }

  return {
    matched: true,
    sheetName: INPUT_FG_SHEET_NAME,
    reasons: [],
    warnings: [],
    detectedHeaders: layout.detectedHeaders,
    layout,
  }
}

export function resolveLhpInputFgLayout(worksheet: XLSX.WorkSheet): LhpInputFgLayout | null {
  const range = XLSX.utils.decode_range(worksheet["!ref"] ?? "A1:A1")
  const maxScanRow = Math.min(range.e.r, 5)
  let bestMatch: { rowIndex: number; colMap: Map<RequiredHeaderKey, number>; detectedHeaders: string[] } | null = null

  for (let rowIndex = 0; rowIndex <= maxScanRow; rowIndex += 1) {
    const colMap = new Map<RequiredHeaderKey, number>()
    const detectedHeaders: string[] = []

    for (let colIndex = 0; colIndex <= range.e.c; colIndex += 1) {
      const raw = readCellString(worksheet, rowIndex, colIndex)
      if (!raw) {
        continue
      }

      detectedHeaders.push(`${XLSX.utils.encode_col(colIndex)}${rowIndex + 1}=${raw}`)
      const key = classifyHeaderLabel(raw)
      if (key && !colMap.has(key)) {
        colMap.set(key, colIndex)
      }
    }

    if (REQUIRED_HEADER_KEYS.every((key) => colMap.has(key))) {
      return {
        headerRowIndex: rowIndex,
        dataStartRowIndex: rowIndex + 3,
        dateCol: colMap.get("tgl")!,
        lineCol: colMap.get("line")!,
        itemNoCol: colMap.get("item-no")!,
        descriptionCol: colMap.get("description")!,
        actualQtyCol: colMap.get("actual-qty")!,
        detectedHeaders,
      }
    }

    if (!bestMatch || colMap.size > bestMatch.colMap.size) {
      bestMatch = { rowIndex, colMap, detectedHeaders }
    }
  }

  return null
}

export function formatLhpInputFgDebugInfo(info: LhpInputFgDebugInfo): string {
  const lines: string[] = []
  lines.push(`Debug LHP Input FG:`)
  lines.push(`- Sheet: ${info.sheetName ?? "tidak ditemukan"}`)

  if (info.layout) {
    lines.push(`- Header row: ${info.layout.headerRowIndex + 1}`)
    lines.push(`- Kolom TGL: ${XLSX.utils.encode_col(info.layout.dateCol)}`)
    lines.push(`- Kolom LINE: ${XLSX.utils.encode_col(info.layout.lineCol)}`)
    lines.push(`- Kolom ITEM NO: ${XLSX.utils.encode_col(info.layout.itemNoCol)}`)
    lines.push(`- Kolom DESCRIPTION: ${XLSX.utils.encode_col(info.layout.descriptionCol)}`)
    lines.push(`- Kolom ACTUAL QTY: ${XLSX.utils.encode_col(info.layout.actualQtyCol)}`)
  }

  if (info.reasons.length > 0) {
    for (const reason of info.reasons) {
      lines.push(`- ${reason}`)
    }
  }

  if (info.detectedHeaders.length > 0) {
    lines.push(`- Header terdeteksi: ${info.detectedHeaders.join(", ")}`)
  }

  if (info.warnings.length > 0) {
    for (const warning of info.warnings) {
      lines.push(`- Warning: ${warning}`)
    }
  }

  return lines.join("\n")
}

function collectDetectedHeaders(worksheet: XLSX.WorkSheet): string[] {
  const range = XLSX.utils.decode_range(worksheet["!ref"] ?? "A1:A1")
  const maxScanRow = Math.min(range.e.r, 5)
  const detectedHeaders: string[] = []

  for (let rowIndex = 0; rowIndex <= maxScanRow; rowIndex += 1) {
    for (let colIndex = 0; colIndex <= range.e.c; colIndex += 1) {
      const raw = readCellString(worksheet, rowIndex, colIndex)
      if (!raw) {
        continue
      }

      detectedHeaders.push(`${XLSX.utils.encode_col(colIndex)}${rowIndex + 1}=${raw}`)
    }
  }

  return detectedHeaders
}

function readCellString(worksheet: XLSX.WorkSheet, rowIndex: number, colIndex: number) {
  const raw = worksheet[XLSX.utils.encode_cell({ r: rowIndex, c: colIndex })]?.v
  if (raw === null || raw === undefined) {
    return ""
  }
  return String(raw).trim().toUpperCase()
}

function classifyHeaderLabel(value: string): RequiredHeaderKey | null {
  const normalized = normalizeHeaderToken(value)
  if (!normalized) {
    return null
  }

  if (matchesTglLabel(value, normalized)) {
    return "tgl"
  }

  if (normalized === "LINE") {
    return "line"
  }

  if (normalized === "ITEMNO") {
    return "item-no"
  }

  if (normalized === "DESCRIPTION") {
    return "description"
  }

  if (normalized === "ACTUALQTY") {
    return "actual-qty"
  }

  return null
}

function matchesTglLabel(raw: string, normalized: string) {
  if (normalized === "TGL" || normalized === "TANGGAL") {
    return true
  }

  return markerMatches(raw, DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.markers.tgl)
}

function normalizeHeaderToken(value: string) {
  return value.trim().toUpperCase().replace(/[^A-Z0-9]+/g, "")
}

function formatRequiredHeaderLabel(key: RequiredHeaderKey) {
  switch (key) {
    case "tgl":
      return "TGL"
    case "line":
      return "LINE"
    case "item-no":
      return "ITEM NO"
    case "description":
      return "DESCRIPTION"
    case "actual-qty":
      return "ACTUAL QTY"
  }
}
