import fs from "node:fs"
import path from "node:path"

import * as XLSX from "xlsx-js-style"

import { sanitizeWorkbookForPreview } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { isOeeEntryWorkbook } from "@/features/production-flow/model/presets/oee-entry-preset"
import { applyPresetPostFilter, detectPreset } from "@/features/production-flow/model/presets/preset-registry"
import { buildOeeEntryAoAFromPreview, buildSanitizedCsv } from "@/features/production-flow/ui/lib/shared/dashboard-utils"

interface AnalysisResult {
  inputPath: string
  outputPath: string
  detectedPreset: string
  isOeeEntryWorkbook: boolean
  defaultSheetName: string
  expectedRowCount: number
  expectedColCount: number
  generatedRowCount: number
  generatedColCount: number
  rawCsvExactMatch: boolean
  normalizedCsvExactMatch: boolean
  mismatchCount: number
  mismatches: CellMismatch[]
}

interface CellMismatch {
  row: number
  column: number
  generated: string
  expected: string
}

const DEFAULT_INPUT_PATH = "features/production-flow/input/3. OEE & EPE Report - UPA - WF - Analysis Format Maret 2026 Pandaan.xlsx"
const DEFAULT_OUTPUT_PATH = "features/production-flow/output/3. OEE & EPE Report - UPA - WF - Analysis Format Maret 2026 Pandaan__Entry__sanitized.csv"
const MAX_MISMATCHES = 20

function main(): void {
  const inputPath = path.resolve(DEFAULT_INPUT_PATH)
  const outputPath = path.resolve(DEFAULT_OUTPUT_PATH)

  const workbook = XLSX.readFile(inputPath, {
    cellDates: true,
    cellFormula: true,
    cellNF: true,
    cellStyles: true,
    dense: false,
  })

  const detectedPreset = detectPreset(workbook)
  const sanitized = sanitizeWorkbookForPreview(workbook)
  const postFiltered = applyPresetPostFilter({
    workbook,
    previewsBySheet: sanitized.previewsBySheet,
    defaultSheetName: sanitized.defaultSheetName,
    mode: "oee-entry",
  })

  const preview = postFiltered.previewsBySheet[postFiltered.defaultSheetName]
  if (!preview) {
    throw new Error(`Preview sheet not found: ${postFiltered.defaultSheetName}`)
  }

  const generatedAoA = buildOeeEntryAoAFromPreview(preview).aoa
  const generatedCsv = buildSanitizedCsv(generatedAoA)
  const expectedCsv = fs.readFileSync(outputPath, "utf8")

  const normalizedGeneratedCsv = normalizeCsvText(generatedCsv)
  const normalizedExpectedCsv = normalizeCsvText(expectedCsv)
  const generatedRows = parseCsvRows(normalizedGeneratedCsv)
  const expectedRows = parseCsvRows(normalizedExpectedCsv)
  const mismatches = collectMismatches(generatedRows, expectedRows)

  const result: AnalysisResult = {
    inputPath,
    outputPath,
    detectedPreset,
    isOeeEntryWorkbook: isOeeEntryWorkbook(workbook),
    defaultSheetName: postFiltered.defaultSheetName,
    expectedRowCount: expectedRows.length,
    expectedColCount: getMaxColCount(expectedRows),
    generatedRowCount: generatedRows.length,
    generatedColCount: getMaxColCount(generatedRows),
    rawCsvExactMatch: generatedCsv === expectedCsv,
    normalizedCsvExactMatch: normalizedGeneratedCsv === normalizedExpectedCsv,
    mismatchCount: mismatches.length,
    mismatches: mismatches.slice(0, MAX_MISMATCHES),
  }

  printResult(result)
}

function normalizeCsvText(value: string): string {
  return value.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").trimEnd()
}

function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let index = 0
  let inQuotes = false

  while (index < csvText.length) {
    const current = csvText[index]
    const next = csvText[index + 1]

    if (current === '"') {
      if (inQuotes && next === '"') {
        cell += '"'
        index += 2
        continue
      }

      inQuotes = !inQuotes
      index += 1
      continue
    }

    if (!inQuotes && current === ",") {
      row.push(cell)
      cell = ""
      index += 1
      continue
    }

    if (!inQuotes && current === "\n") {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ""
      index += 1
      continue
    }

    cell += current
    index += 1
  }

  row.push(cell)
  rows.push(row)

  return rows
}

function collectMismatches(generatedRows: string[][], expectedRows: string[][]): CellMismatch[] {
  const mismatches: CellMismatch[] = []
  const maxRows = Math.max(generatedRows.length, expectedRows.length)

  for (let rowIndex = 0; rowIndex < maxRows; rowIndex += 1) {
    const generatedRow = generatedRows[rowIndex] ?? []
    const expectedRow = expectedRows[rowIndex] ?? []
    const maxCols = Math.max(generatedRow.length, expectedRow.length)

    for (let colIndex = 0; colIndex < maxCols; colIndex += 1) {
      const generated = generatedRow[colIndex] ?? ""
      const expected = expectedRow[colIndex] ?? ""

      if (generated !== expected) {
        mismatches.push({
          row: rowIndex + 1,
          column: colIndex + 1,
          generated,
          expected,
        })
      }
    }
  }

  return mismatches
}

function getMaxColCount(rows: string[][]): number {
  return rows.reduce((max, row) => Math.max(max, row.length), 0)
}

function printResult(result: AnalysisResult): void {
  console.log("OEE Entry analysis")
  console.log(`- input: ${result.inputPath}`)
  console.log(`- output: ${result.outputPath}`)
  console.log(`- detected preset: ${result.detectedPreset}`)
  console.log(`- is OEE Entry workbook: ${result.isOeeEntryWorkbook}`)
  console.log(`- default sheet: ${result.defaultSheetName}`)
  console.log(`- expected shape: ${result.expectedRowCount} x ${result.expectedColCount}`)
  console.log(`- generated shape: ${result.generatedRowCount} x ${result.generatedColCount}`)
  console.log(`- raw exact match: ${result.rawCsvExactMatch}`)
  console.log(`- normalized exact match: ${result.normalizedCsvExactMatch}`)
  console.log(`- mismatch count: ${result.mismatchCount}`)

  if (result.mismatches.length > 0) {
    console.log("- first mismatches:")
    result.mismatches.forEach((mismatch) => {
      console.log(
        `  row ${mismatch.row}, col ${mismatch.column}: generated=${JSON.stringify(mismatch.generated)} expected=${JSON.stringify(mismatch.expected)}`,
      )
    })
  }

  console.log("RESULT_JSON_START")
  console.log(JSON.stringify(result, null, 2))
  console.log("RESULT_JSON_END")
}

main()
