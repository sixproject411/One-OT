import fs from "node:fs"
import * as XLSX from "xlsx-js-style"

const filePath = "features/production-flow/input/3. OEE & EPE Report - UPA - WF - Analysis Format Maret 2026 Pandaan.xlsx"
const buf = fs.readFileSync(filePath)
const wb = XLSX.read(buf, { type: "buffer", cellDates: true, cellNF: true, cellStyles: true })

console.log("Sheets:", wb.SheetNames)

for (const sheetName of wb.SheetNames) {
  const sheet = wb.Sheets[sheetName]
  const range = XLSX.utils.decode_range(sheet["!ref"] || "A1:A1")
  const rowCount = range.e.r + 1
  const colCount = range.e.c + 1
  console.log(`\nSheet "${sheetName}": ${rowCount} rows x ${colCount} cols`)
  
  // Print first 5 rows
  for (let r = 0; r < Math.min(5, rowCount); r++) {
    const row: (string | number | null)[] = []
    for (let c = 0; c < Math.min(colCount, 15); c++) {
      const addr = XLSX.utils.encode_cell({ r, c })
      const cell = sheet[addr]
      row.push(cell ? (cell.w ?? cell.v ?? null) : null)
    }
    console.log(`  [${r}] ${JSON.stringify(row)}`)
  }
}
