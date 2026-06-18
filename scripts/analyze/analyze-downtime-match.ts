import fs from "node:fs"
import path from "node:path"

import * as XLSX from "xlsx-js-style"

import {
  buildDowntimeAoA,
  extractAllDowntimeData,
  getAvailableDowntimeSheets,
  isDowntimeWorkbook,
  parseMonthFromFilename,
} from "@/features/production-flow/model/presets/downtime-utils"
import { detectPreset } from "@/features/production-flow/model/presets/preset-registry"
import { hasMonthlyDataRows } from "@/features/production-flow/input/config"
import { buildSanitizedCsv } from "@/features/production-flow/ui/lib/shared/dashboard-utils"

interface CellMismatch {
  row: number
  column: number
  generated: string
  expected: string
}

interface SheetAnalysisResult {
  sheetName: string
  recordCount: number
  generatedRowCount: number
  generatedColCount: number
  outputFileName: string
  outputFileExists: boolean
  expectedRowCount: number
  expectedColCount: number
  rawCsvExactMatch: boolean
  normalizedCsvExactMatch: boolean
  mismatchCount: number
  mismatches: CellMismatch[]
}

interface AnalysisResult {
  inputPath: string
  outputDir: string
  detectedPreset: string
  isDowntimeWorkbook: boolean
  monthKey: string | null
  availableSheets: string[]
  extractedSheets: string[]
  sheetsWithData: string[]
  missingExpectedOutputs: string[]
  unexpectedOutputFiles: string[]
  allSheetsMatch: boolean
  sheetResults: SheetAnalysisResult[]
}

const DEFAULT_INPUT_PATH = "features/production-flow/input/Daftar Riwayat Mesin F.007.TN.CO Maret 2026.xlsx"
const DEFAULT_OUTPUT_DIR = "features/production-flow/output"
const MAX_MISMATCHES = 20

function main(): void {
  const inputPath = path.resolve(DEFAULT_INPUT_PATH)
  const outputDir = path.resolve(DEFAULT_OUTPUT_DIR)
  const inputFileName = path.basename(inputPath)
  const inputFileStem = path.basename(inputPath, path.extname(inputPath))

  const workbook = XLSX.readFile(inputPath, {
    cellDates: true,
    cellFormula: true,
    cellNF: true,
    cellStyles: true,
    dense: false,
  })

  const detectedPreset = detectPreset(workbook)
  const availableSheets = getAvailableDowntimeSheets(workbook)
  const extractedSheetsData = extractAllDowntimeData(workbook, inputFileName)
  const sheetResults: SheetAnalysisResult[] = extractedSheetsData
    .map((sheetData) => analyzeSheet(sheetData.sheetName, sheetData.records, outputDir, inputFileStem))
    .filter((sheetResult) => sheetResult !== null)

  const sheetsWithData = sheetResults.map((result) => result.sheetName)
  const expectedOutputFileNames = new Set(sheetResults.map((result) => result.outputFileName))
  const actualOutputFileNames = new Set(
    fs
      .readdirSync(outputDir)
      .filter((entry) => entry.startsWith(`${inputFileStem}__`) && entry.endsWith("__sanitized.csv")),
  )

  const missingExpectedOutputs = Array.from(expectedOutputFileNames).filter((fileName) => !actualOutputFileNames.has(fileName))
  const unexpectedOutputFiles = Array.from(actualOutputFileNames).filter((fileName) => !expectedOutputFileNames.has(fileName))

  const result: AnalysisResult = {
    inputPath,
    outputDir,
    detectedPreset,
    isDowntimeWorkbook: isDowntimeWorkbook(workbook),
    monthKey: parseMonthFromFilename(inputFileName),
    availableSheets,
    extractedSheets: extractedSheetsData.map((sheetData) => sheetData.sheetName),
    sheetsWithData,
    missingExpectedOutputs,
    unexpectedOutputFiles,
    allSheetsMatch:
      missingExpectedOutputs.length === 0 &&
      unexpectedOutputFiles.length === 0 &&
      sheetResults.every((sheetResult) => sheetResult.normalizedCsvExactMatch),
    sheetResults,
  }

  printResult(result)
}

function analyzeSheet(
  sheetName: string,
  records: ReturnType<typeof extractAllDowntimeData>[number]["records"],
  outputDir: string,
  inputFileStem: string,
): SheetAnalysisResult | null {
  const generatedAoA = buildDowntimeAoA(records)
  if (!hasMonthlyDataRows("downtime", generatedAoA)) {
    return null
  }

  const outputFileName = `${inputFileStem}__${sheetName}__sanitized.csv`
  const outputPath = path.join(outputDir, outputFileName)
  const outputFileExists = fs.existsSync(outputPath)
  const generatedCsv = buildSanitizedCsv(generatedAoA)
  const expectedCsv = outputFileExists ? fs.readFileSync(outputPath, "utf8") : ""

  const normalizedGeneratedCsv = normalizeCsvText(generatedCsv)
  const normalizedExpectedCsv = normalizeCsvText(expectedCsv)
  const generatedRows = parseCsvRows(normalizedGeneratedCsv)
  const expectedRows = outputFileExists ? parseCsvRows(normalizedExpectedCsv) : []
  const mismatches = outputFileExists ? collectMismatches(generatedRows, expectedRows) : []

  return {
    sheetName,
    recordCount: records.length,
    generatedRowCount: generatedRows.length,
    generatedColCount: getMaxColCount(generatedRows),
    outputFileName,
    outputFileExists,
    expectedRowCount: expectedRows.length,
    expectedColCount: getMaxColCount(expectedRows),
    rawCsvExactMatch: outputFileExists ? generatedCsv === expectedCsv : false,
    normalizedCsvExactMatch: outputFileExists ? normalizedGeneratedCsv === normalizedExpectedCsv : false,
    mismatchCount: mismatches.length,
    mismatches: mismatches.slice(0, MAX_MISMATCHES),
  }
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

function printResult(result: AnalysisResult): void {
  console.log("Downtime analysis")
  console.log(`- input: ${result.inputPath}`)
  console.log(`- output dir: ${result.outputDir}`)
  console.log(`- detected preset: ${result.detectedPreset}`)
  console.log(`- is Downtime workbook: ${result.isDowntimeWorkbook}`)
  console.log(`- month key: ${result.monthKey ?? "(none)"}`)
  console.log(`- available sheets: ${result.availableSheets.join(", ") || "(none)"}`)
  console.log(`- extracted sheets: ${result.extractedSheets.join(", ") || "(none)"}`)
  console.log(`- sheets with data: ${result.sheetsWithData.join(", ") || "(none)"}`)
  console.log(`- all sheets match: ${result.allSheetsMatch}`)

  if (result.missingExpectedOutputs.length > 0) {
    console.log(`- missing expected outputs: ${result.missingExpectedOutputs.join(", ")}`)
  }

  if (result.unexpectedOutputFiles.length > 0) {
    console.log(`- unexpected output files: ${result.unexpectedOutputFiles.join(", ")}`)
  }

  result.sheetResults.forEach((sheetResult) => {
    console.log(`- sheet ${sheetResult.sheetName}:`)
    console.log(
      `  records=${sheetResult.recordCount}, generated=${sheetResult.generatedRowCount}x${sheetResult.generatedColCount}, expected=${sheetResult.expectedRowCount}x${sheetResult.expectedColCount}`,
    )
    console.log(
      `  output=${sheetResult.outputFileName}, exists=${sheetResult.outputFileExists}, rawExact=${sheetResult.rawCsvExactMatch}, normalizedExact=${sheetResult.normalizedCsvExactMatch}, mismatches=${sheetResult.mismatchCount}`,
    )

    sheetResult.mismatches.forEach((mismatch) => {
      console.log(
        `    row ${mismatch.row}, col ${mismatch.column}: generated=${JSON.stringify(mismatch.generated)} expected=${JSON.stringify(mismatch.expected)}`,
      )
    })
  })

  console.log("RESULT_JSON_START")
  console.log(JSON.stringify(result, null, 2))
  console.log("RESULT_JSON_END")
}

main()
