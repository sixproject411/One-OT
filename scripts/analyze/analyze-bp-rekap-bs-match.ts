import fs from "node:fs"
import path from "node:path"

import * as XLSX from "xlsx-js-style"

import {
  buildBpRekapBsPreviewTableModel,
  buildPivotPreviewFromBpRekapBs,
  DEFAULT_BP_WEEKLY_OPTIONS,
  isBpRekapBsWorkbook,
} from "@/features/production-flow/model/presets/bp-rekap-bs-preset"
import { detectPreset } from "@/features/production-flow/model/presets/preset-registry"
import { buildSanitizedCsv } from "@/features/production-flow/ui/lib/shared/dashboard-utils"

interface AnalysisResult {
  inputPath: string
  outputPath: string
  detectedPreset: string
  isBpWorkbook: boolean
  selectedMonth: string
  expectedRowCount: number
  expectedColCount: number
  variants: VariantComparison[]
}

interface VariantComparison {
  label: string
  weekMode: "auto" | "custom"
  customEndDays: number[]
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

const DEFAULT_INPUT_PATH = "features/production-flow/input/BP Pandaan Maret 2026.xlsx"
const DEFAULT_OUTPUT_PATH = "features/production-flow/output/BP Pandaan Maret 2026__REKAP_BS__sanitized.csv"
const DEFAULT_MONTH_KEY = "2026-03"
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

  const expectedCsv = fs.readFileSync(outputPath, "utf8")
  const normalizedExpectedCsv = normalizeCsvText(expectedCsv)
  const expectedRows = parseCsvRows(normalizedExpectedCsv)

  const variants: VariantComparison[] = [
    analyzeVariant({
      label: "auto",
      weekMode: "auto",
      customEndDays: [],
      workbook,
      monthKey: DEFAULT_MONTH_KEY,
      expectedCsv,
      expectedRows,
    }),
    analyzeVariant({
      label: "custom-8-15-22",
      weekMode: "custom",
      customEndDays: [8, 15, 22],
      workbook,
      monthKey: DEFAULT_MONTH_KEY,
      expectedCsv,
      expectedRows,
    }),
    analyzeVariant({
      label: "custom-8-15-22-29",
      weekMode: "custom",
      customEndDays: [8, 15, 22, 29],
      workbook,
      monthKey: DEFAULT_MONTH_KEY,
      expectedCsv,
      expectedRows,
    }),
  ]

  const result: AnalysisResult = {
    inputPath,
    outputPath,
    detectedPreset: detectPreset(workbook),
    isBpWorkbook: isBpRekapBsWorkbook(workbook),
    selectedMonth: DEFAULT_MONTH_KEY,
    expectedRowCount: expectedRows.length,
    expectedColCount: getMaxColCount(expectedRows),
    variants,
  }

  printResult(result)
}

function analyzeVariant(params: {
  label: string
  weekMode: "auto" | "custom"
  customEndDays: number[]
  workbook: XLSX.WorkBook
  monthKey: string
  expectedCsv: string
  expectedRows: string[][]
}): VariantComparison {
  const preview = buildPivotPreviewFromBpRekapBs(params.workbook, params.monthKey, {
    ...DEFAULT_BP_WEEKLY_OPTIONS,
    mode: params.weekMode,
    customEndDays: params.customEndDays,
  })

  if (!preview) {
    throw new Error("Failed to build BP REKAP_BS preview")
  }

  const generatedCsv = buildSanitizedCsv(buildBpRekapBsPreviewTableModel(preview).aoa)
  const rawCsvExactMatch = generatedCsv === params.expectedCsv
  const normalizedGeneratedCsv = normalizeCsvText(generatedCsv)
  const normalizedExpectedCsv = normalizeCsvText(params.expectedCsv)
  const normalizedCsvExactMatch = normalizedGeneratedCsv === normalizedExpectedCsv
  const generatedRows = parseCsvRows(normalizedGeneratedCsv)
  const mismatches = collectMismatches(generatedRows, params.expectedRows)

  return {
    label: params.label,
    weekMode: params.weekMode,
    customEndDays: params.customEndDays,
    generatedRowCount: generatedRows.length,
    generatedColCount: getMaxColCount(generatedRows),
    rawCsvExactMatch,
    normalizedCsvExactMatch,
    mismatchCount: mismatches.length,
    mismatches: mismatches.slice(0, MAX_MISMATCHES),
  }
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
  console.log("BP Rekap BS analysis")
  console.log(`- input: ${result.inputPath}`)
  console.log(`- output: ${result.outputPath}`)
  console.log(`- detected preset: ${result.detectedPreset}`)
  console.log(`- is BP workbook: ${result.isBpWorkbook}`)
  console.log(`- selected month: ${result.selectedMonth}`)
  console.log(`- expected shape: ${result.expectedRowCount} x ${result.expectedColCount}`)
  result.variants.forEach((variant) => {
    console.log(`- variant ${variant.label}:`)
    console.log(`  week mode: ${variant.weekMode}`)
    console.log(`  custom end days: ${variant.customEndDays.join(", ") || "(none)"}`)
    console.log(`  generated shape: ${variant.generatedRowCount} x ${variant.generatedColCount}`)
    console.log(`  raw exact match: ${variant.rawCsvExactMatch}`)
    console.log(`  normalized exact match: ${variant.normalizedCsvExactMatch}`)
    console.log(`  mismatch count: ${variant.mismatchCount}`)

    if (variant.mismatches.length > 0) {
      console.log("  first mismatches:")
      variant.mismatches.forEach((mismatch) => {
        console.log(
          `    row ${mismatch.row}, col ${mismatch.column}: generated=${JSON.stringify(mismatch.generated)} expected=${JSON.stringify(mismatch.expected)}`,
        )
      })
    }
  })

  console.log("RESULT_JSON_START")
  console.log(JSON.stringify(result, null, 2))
  console.log("RESULT_JSON_END")
}

main()
