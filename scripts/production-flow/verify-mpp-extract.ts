import * as XLSX from "xlsx-js-style"

import { extractMppMonthlyRows } from "@/features/production-flow/model/presets/mpp-preset"

interface CliOptions {
  input: string
  month: string
  assertScope: boolean
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = { input: "", month: "", assertScope: false }

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === "--input") {
      options.input = argv[index + 1] ?? ""
      index += 1
      continue
    }
    if (arg === "--month") {
      options.month = argv[index + 1] ?? ""
      index += 1
      continue
    }
    if (arg === "--assert-scope") {
      options.assertScope = true
    }
  }

  return options
}

function main() {
  const options = parseArgs(process.argv.slice(2))
  if (!options.input || !options.month) {
    console.log("FAIL missing required args: --input <xlsx> --month YYYY-MM")
    process.exitCode = 1
    return
  }

  const workbook = XLSX.readFile(options.input)
  const result = extractMppMonthlyRows(workbook, options.month)
  if (!result) {
    console.log(`FAIL ${options.input}`)
    process.exitCode = 1
    return
  }

  console.log(`sheet=${result.sheetName}`)
  console.log(`month=${result.monthKey}`)
  console.log(`dataset=MPP Rencana rows=${result.datasets["MPP Rencana"].length}`)
  console.log(`dataset=MPP Real rows=${result.datasets["MPP Real"].length}`)
  console.log(`rows=${result.rows.length}`)

  if (!options.assertScope) {
    return
  }

  const outOfScope = result.rows.filter((row) => {
    return (
      row.metricLabel.trim().toUpperCase() !== "NJP (KARTON)" ||
      !row.lineLabel.trim().toUpperCase().startsWith("LINE ") ||
      (row.datasetName !== "MPP Rencana" && row.datasetName !== "MPP Real")
    )
  })

  if (outOfScope.length > 0) {
    console.log(`FAIL scope leakage count=${outOfScope.length}`)
    process.exitCode = 1
    return
  }

  console.log("PASS scope")
}

main()
