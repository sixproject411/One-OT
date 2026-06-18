import fs from "node:fs"
import path from "node:path"

import * as XLSX from "xlsx-js-style"

import { extractInputFgValuesSnapshot } from "@/features/production-flow/model/presets/lhp-input-fg-extractor"
import { isLhpInputFgWorkbook } from "@/features/production-flow/model/presets/lhp-input-fg-preset"
import { detectPreset } from "@/features/production-flow/model/presets/preset-registry"
import { buildSanitizedCsv } from "@/features/production-flow/ui/lib/shared/dashboard-utils"

interface AnalysisResult {
  inputPath: string
  outputPath: string
  detectedPreset: string
  isLhpWorkbook: boolean
  rawSnapshotFound: boolean
  rawRowCount: number
  rawColCount: number
  outputFileExists: boolean
  outputRowCount: number
  outputColCount: number
  outputLooksLikePivot: boolean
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

const DEFAULT_INPUT_PATH = "features/production-flow/input/3. LHP Oracle All - Pandaan Maret 2026.xlsx"
const DEFAULT_OUTPUT_PATH = "features/production-flow/output/3. LHP Oracle All - Pandaan Maret 2026__Input FG__sanitized.csv"
const MAX_MISMATCHES = 20

async function main(): Promise<void> {
  Reflect.set(globalThis, "window", globalThis)

  const inputPath = path.resolve(process.argv[2] ?? DEFAULT_INPUT_PATH)
  const outputPath = path.resolve(process.argv[3] ?? DEFAULT_OUTPUT_PATH)

  const workbook = XLSX.readFile(inputPath, {
    cellDates: true,
    cellFormula: true,
    cellNF: true,
    cellStyles: true,
    dense: false,
  })

  const snapshot = await extractInputFgValuesSnapshot(workbook)
  const generatedCsv = snapshot ? buildSanitizedCsv(snapshot.aoa) : ""
  const outputFileExists = fs.existsSync(outputPath)
  const expectedCsv = outputFileExists ? fs.readFileSync(outputPath, "utf8") : ""

  const normalizedGeneratedCsv = normalizeCsvText(generatedCsv)
  const normalizedExpectedCsv = normalizeCsvText(expectedCsv)
  const generatedRows = parseCsvRows(normalizedGeneratedCsv)
  const expectedRows = parseCsvRows(normalizedExpectedCsv)
  const mismatches = collectMismatches(generatedRows, expectedRows)
  const outputLooksLikePivot = looksLikePivotOutput(expectedRows)

  const result: AnalysisResult = {
    inputPath,
    outputPath,
    detectedPreset: detectPreset(workbook),
    isLhpWorkbook: isLhpInputFgWorkbook(workbook),
    rawSnapshotFound: Boolean(snapshot),
    rawRowCount: snapshot?.rowCount ?? 0,
    rawColCount: snapshot?.colCount ?? 0,
    outputFileExists,
    outputRowCount: expectedRows.length,
    outputColCount: getMaxColCount(expectedRows),
    outputLooksLikePivot,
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
  if (!csvText) {
    return []
  }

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

function looksLikePivotOutput(rows: string[][]): boolean {
  const firstRow = rows[0] ?? []
  const secondRow = rows[1] ?? []
  const thirdRow = rows[2] ?? []

  return firstRow[0] === "TGL" && secondRow[0] === "HARI" && thirdRow[0] === "LINE"
}

function printResult(result: AnalysisResult): void {
  console.log("LHP Input FG Raw analysis")
  console.log(`- input: ${result.inputPath}`)
  console.log(`- output: ${result.outputPath}`)
  console.log(`- detected preset: ${result.detectedPreset}`)
  console.log(`- is LHP workbook: ${result.isLhpWorkbook}`)
  console.log(`- raw snapshot found: ${result.rawSnapshotFound}`)
  console.log(`- raw snapshot shape: ${result.rawRowCount} x ${result.rawColCount}`)
  console.log(`- output file exists: ${result.outputFileExists}`)
  console.log(`- output shape: ${result.outputRowCount} x ${result.outputColCount}`)
  console.log(`- output looks like pivot LHP Input FG: ${result.outputLooksLikePivot}`)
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

void main()
