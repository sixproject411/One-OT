import fs from "node:fs"
import * as XLSX from "xlsx-js-style"
import { sanitizeWorkbookForPreview, buildSanitizedSheetAoA } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { applyPresetPostFilter } from "@/features/production-flow/model/presets/preset-registry"

const filePath = "features/production-flow/input/3. OEE & EPE Report - UPA - WF - Analysis Format Maret 2026 Pandaan.xlsx"
const buf = fs.readFileSync(filePath)
const wb = XLSX.read(buf, { type: "buffer", cellDates: true, cellNF: true, cellStyles: true })

console.log("=== BEFORE SANITIZATION ===")
const entrySheet = wb.Sheets["Entry"]
const entryRange = XLSX.utils.decode_range(entrySheet["!ref"] || "A1:A1")
console.log(`Entry sheet: ${entryRange.e.r + 1} rows x ${entryRange.e.c + 1} cols`)

// Check actual data density - how many rows have content in first 20 cols
console.log("\n=== DATA DENSITY (first 20 cols) ===")
let lastDataRow = 0
for (let r = 0; r <= entryRange.e.r; r++) {
  let hasContent = false
  for (let c = 0; c < Math.min(20, entryRange.e.c + 1); c++) {
    const addr = XLSX.utils.encode_cell({ r, c })
    const cell = entrySheet[addr]
    if (cell && cell.v !== null && cell.v !== undefined && String(cell.v).trim() !== "") {
      hasContent = true
      break
    }
  }
  if (hasContent) lastDataRow = r
}
console.log(`Last row with data in first 20 cols: ${lastDataRow}`)

// Check rows 30-50 for content
console.log("\n=== ROWS 25-55 (first 15 cols) ===")
for (let r = 25; r <= 55; r++) {
  const row: (string | number | null)[] = []
  for (let c = 0; c < Math.min(15, entryRange.e.c + 1); c++) {
    const addr = XLSX.utils.encode_cell({ r, c })
    const cell = entrySheet[addr]
    row.push(cell ? (cell.w ?? cell.v ?? null) : null)
  }
  const hasData = row.some(v => v !== null && String(v).trim() !== "")
  if (hasData || r < 35) {
    console.log(`  [${r}] ${JSON.stringify(row)}`)
  }
}

// Now run sanitization
console.log("\n=== AFTER SANITIZATION ===")
const sanitized = sanitizeWorkbookForPreview(wb)
console.log(`Default sheet: ${sanitized.defaultSheetName}`)
console.log(`Sheets after sanitization: ${Object.keys(sanitized.previewsBySheet).join(", ")}`)

for (const [name, preview] of Object.entries(sanitized.previewsBySheet)) {
  const aoa = buildSanitizedSheetAoA(preview)
  console.log(`\n"${name}": ${aoa.length} rows`)
  // Print first 3 and last 3 rows
  for (let i = 0; i < Math.min(3, aoa.length); i++) {
    console.log(`  [${i}] ${JSON.stringify(aoa[i]?.slice(0, 10))}`)
  }
  if (aoa.length > 6) {
    console.log(`  ...`)
    for (let i = aoa.length - 3; i < aoa.length; i++) {
      console.log(`  [${i}] ${JSON.stringify(aoa[i]?.slice(0, 10))}`)
    }
  }
}

// Post-filter
const postFiltered = applyPresetPostFilter({
  workbook: wb,
  previewsBySheet: sanitized.previewsBySheet,
  defaultSheetName: sanitized.defaultSheetName,
  mode: "oee-entry",
})
console.log(`\n=== POST-FILTER ===`)
console.log(`Default sheet: ${postFiltered.defaultSheetName}`)
const postPreview = postFiltered.previewsBySheet[postFiltered.defaultSheetName]
if (postPreview) {
  const postAoA = buildSanitizedSheetAoA(postPreview)
  console.log(`Filtered preview rows: ${postAoA.length}`)
}
