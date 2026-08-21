import * as XLSX from "xlsx-js-style"

import type { SanitizedSheetPreview } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { findSheet } from "@/features/production-flow/model/xlsx-sheet-utils"

const REPORT_HEADER_TOKENS = [
  "TRXTGL",
  "TRXHEADERID",
  "KODEMESIN",
  "NAMAMESIN",
  "KODESHIFT",
  "NAMASHIFT",
  "REGU",
  "CALENDARTIME",
  "KODEITEM",
  "DESCRITEM",
  "TOTALGOODQTY",
  "TOTALBSQTY",
  "TOTALINPUT",
  "OEE",
] as const

const MIN_HEADER_MATCH = 10

function normalizeToken(value: unknown): string {
  if (typeof value !== "string") return ""

  return value
    .trim()
    .toUpperCase()
    .replace(/[._:/\\\-\[\]()]+/g, " ")
    .replace(/\s+/g, "")
}

function getCellText(worksheet: XLSX.WorkSheet, rowIndex: number, colIndex: number): string {
  const address = XLSX.utils.encode_cell({ r: rowIndex, c: colIndex })
  const cell = worksheet[address]
  if (!cell) return ""

  if (typeof cell.w === "string" && cell.w.trim()) {
    return cell.w
  }

  return typeof cell.v === "string" ? cell.v : ""
}

function findReportSheetName(workbook: XLSX.WorkBook): string | null {
  if (!Array.isArray(workbook.SheetNames) || workbook.SheetNames.length === 0) {
    return null
  }

  const aliasMatch = workbook.SheetNames.find((sheetName) => {
    const normalized = sheetName.trim().toUpperCase()
    return normalized === "SHEET1" || normalized === "REPORTS" || normalized === "REPORT"
  })
  if (aliasMatch) {
    return aliasMatch
  }

  for (const sheetName of workbook.SheetNames) {
    const worksheet = findSheet(workbook, sheetName)
    if (!worksheet || !worksheet["!ref"]) continue

    const range = XLSX.utils.decode_range(worksheet["!ref"])
    const maxRow = Math.min(range.e.r, 10)
    const maxCol = Math.min(range.e.c, 40)

    for (let rowIndex = range.s.r; rowIndex <= maxRow; rowIndex += 1) {
      const rowTokens = new Set<string>()
      for (let colIndex = range.s.c; colIndex <= maxCol; colIndex += 1) {
        const token = normalizeToken(getCellText(worksheet, rowIndex, colIndex))
        if (token) {
          rowTokens.add(token)
        }
      }

      let matched = 0
      for (const target of REPORT_HEADER_TOKENS) {
        if (rowTokens.has(target)) matched += 1
      }

      if (matched >= MIN_HEADER_MATCH) {
        return sheetName
      }
    }
  }

  return null
}

export function isOeeReportWorkbook(workbook: XLSX.WorkBook): boolean {
  if (!workbook || !Array.isArray(workbook.SheetNames) || workbook.SheetNames.length === 0) {
    return false
  }

  return findReportSheetName(workbook) !== null
}

export function applyOeeReportPreset(
  workbook: XLSX.WorkBook,
  previewsBySheet: Record<string, SanitizedSheetPreview>,
  defaultSheetName: string
): {
  previewsBySheet: Record<string, SanitizedSheetPreview>
  defaultSheetName: string
} {
  const reportSheetName = findReportSheetName(workbook)
  if (!reportSheetName) {
    return {
      previewsBySheet,
      defaultSheetName,
    }
  }

  const reportPreview = previewsBySheet[reportSheetName]
  if (!reportPreview) {
    return {
      previewsBySheet,
      defaultSheetName,
    }
  }

  return {
    previewsBySheet: {
      [reportSheetName]: reportPreview,
    },
    defaultSheetName: reportSheetName,
  }
}
