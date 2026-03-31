import fs from "node:fs"
import path from "node:path"
import * as XLSX from "xlsx-js-style"

const inputDir = "features/production-flow/input"
const files = fs.readdirSync(inputDir).filter(f => f.endsWith(".xlsx") || f.endsWith(".xls"))

for (const file of files) {
  const filePath = path.join(inputDir, file)
  const buf = fs.readFileSync(filePath)
  const wb = XLSX.read(buf, { type: "buffer", cellDates: true, cellNF: true, cellStyles: true })

  console.log(`\n${"=".repeat(80)}`)
  console.log(`FILE: ${file}`)
  console.log(`${"=".repeat(80)}`)
  console.log(`Sheets: ${wb.SheetNames.join(", ")}`)

  for (const sheetName of wb.SheetNames) {
    const sheet = wb.Sheets[sheetName]
    const range = XLSX.utils.decode_range(sheet["!ref"] || "A1:A1")
    const rowCount = range.e.r + 1
    const colCount = range.e.c + 1

    console.log(`\n--- Sheet: "${sheetName}" (${rowCount} rows x ${colCount} cols) ---`)

    // Print first 5 rows (headers + sample data)
    for (let r = 0; r < Math.min(5, rowCount); r++) {
      const row: (string | number | null)[] = []
      for (let c = 0; c < Math.min(colCount, 25); c++) {
        const addr = XLSX.utils.encode_cell({ r, c })
        const cell = sheet[addr]
        row.push(cell ? (cell.w ?? cell.v ?? null) : null)
      }
      console.log(`  [${r}] ${JSON.stringify(row)}`)
    }

    // Count non-empty rows
    let nonEmptyRows = 0
    for (let r = 0; r < rowCount; r++) {
      let hasContent = false
      for (let c = 0; c < colCount; c++) {
        const addr = XLSX.utils.encode_cell({ r, c })
        const cell = sheet[addr]
        if (cell && cell.v !== null && cell.v !== undefined && String(cell.v).trim() !== "") {
          hasContent = true
          break
        }
      }
      if (hasContent) nonEmptyRows++
    }
    console.log(`  Non-empty rows: ${nonEmptyRows}/${rowCount}`)
  }
}
