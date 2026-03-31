import fs from "node:fs"
import * as XLSX from "xlsx-js-style"
import { sanitizeWorkbookForPreview, buildSanitizedSheetAoA } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { applyPresetPostFilter } from "@/features/production-flow/model/presets/preset-registry"

const filePath = "features/production-flow/input/3. OEE & EPE Report - UPA - WF - Analysis Format Maret 2026 Pandaan.xlsx"
const buf = fs.readFileSync(filePath)
const wb = XLSX.read(buf, { type: "buffer", cellDates: true, cellNF: true, cellStyles: true })

const sanitized = sanitizeWorkbookForPreview(wb)

console.log("=== ALL SHEET REPORTS ===")
for (const report of sanitized.sheetReports) {
  console.log(`"${report.sheetName}": rowsWritten=${report.rowsWritten}, colsWritten=${report.colsWritten}, effectiveMaxRow=${report.effectiveMaxRow}, formulaNoValue=${report.formulaCellsWithoutCachedValue}`)
}

console.log(`\nDefault sheet: "${sanitized.defaultSheetName}"`)

// Post-filter for oee-entry
const postFiltered = applyPresetPostFilter({
  workbook: wb,
  previewsBySheet: sanitized.previewsBySheet,
  defaultSheetName: sanitized.defaultSheetName,
  mode: "oee-entry",
})

console.log(`Post-filter default: "${postFiltered.defaultSheetName}"`)
console.log(`Post-filter sheets: ${Object.keys(postFiltered.previewsBySheet).join(", ")}`)

const entryPreview = postFiltered.previewsBySheet["Entry"]
if (entryPreview) {
  const aoa = buildSanitizedSheetAoA(entryPreview)
  console.log(`\nEntry AOA: ${aoa.length} rows x ${aoa[0]?.length || 0} cols`)
  console.log(`visibleRows: ${entryPreview.visibleRows.length}`)
  console.log(`visibleCols: ${entryPreview.visibleCols.length} (range: ${entryPreview.visibleCols[0]}-${entryPreview.visibleCols[entryPreview.visibleCols.length-1]})`)
  
  // Check what rows are in visibleRows
  console.log(`\nFirst 10 visible row indices: ${entryPreview.visibleRows.slice(0, 10).join(", ")}`)
  console.log(`Last 10 visible row indices: ${entryPreview.visibleRows.slice(-10).join(", ")}`)
  
  // Check which rows got dropped
  const allRowIndices = Array.from({ length: 735 }, (_, i) => i)
  const visibleSet = new Set(entryPreview.visibleRows)
  const droppedRows = allRowIndices.filter(r => !visibleSet.has(r))
  console.log(`\nDropped rows count: ${droppedRows.length}`)
  if (droppedRows.length > 0 && droppedRows.length <= 50) {
    console.log(`Dropped row indices: ${droppedRows.join(", ")}`)
  } else if (droppedRows.length > 50) {
    console.log(`First 20 dropped: ${droppedRows.slice(0, 20).join(", ")}`)
    console.log(`Last 20 dropped: ${droppedRows.slice(-20).join(", ")}`)
  }
  
  // Check if rows have data in cols 0-9
  console.log(`\n=== ROW CONTENT CHECK (cols 0-9) ===`)
  for (let i = 0; i < Math.min(40, aoa.length); i++) {
    const row = aoa[i]
    const first10 = row.slice(0, 10)
    const hasData = first10.some(v => v !== null && String(v).trim() !== "")
    console.log(`  [${i}] hasData=${hasData} | ${JSON.stringify(first10)}`)
  }
}
