import * as XLSX from "xlsx-js-style"

import { inspectMppWorkbook } from "@/features/production-flow/model/presets/mpp-preset"

const FIXTURES: Array<{ file: string; expected: boolean }> = [
  { file: "features/production-flow/input/fixtures/mpp-missing-month-sheet.xlsx", expected: false },
  { file: "features/production-flow/input/fixtures/mpp-broken-date-headers.xlsx", expected: false },
]

function main() {
  let failed = false

  for (const fixture of FIXTURES) {
    const workbook = XLSX.readFile(fixture.file)
    const info = inspectMppWorkbook(workbook)
    const pass = info.matched === fixture.expected

    if (pass) {
      console.log(`PASS ${fixture.file}`)
      continue
    }

    failed = true
    console.log(`FAIL ${fixture.file}`)
    console.log(`  expected=${fixture.expected} actual=${info.matched}`)
    for (const reason of info.reasons) {
      console.log(`  reason=${reason}`)
    }
  }

  process.exitCode = failed ? 1 : 0
}

main()
