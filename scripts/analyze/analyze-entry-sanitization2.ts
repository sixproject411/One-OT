import fs from "node:fs"
import * as XLSX from "xlsx-js-style"
import { sanitizeWorkbookForPreview, buildSanitizedSheetAoA } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { applyPresetPostFilter } from "@/features/production-flow/model/presets/preset-registry"

const filePath = "features/production-flow/input/3. OEE & EPE Report - UPA - WF - Analysis Format Maret 2026 Pandaan.xlsx"
const buf = fs.readFileSync(filePath)
const wb = XLSX.read(buf, { type: "buffer", cellDates: true, cellNF: true, cellStyles: true })

const sanitized = sanitizeWorkbookForPreview(wb)

console.log("=== DENSITY SCORES ===")
for (const [name, preview] of Object.entries(sanitized.previewsBySheet)) {
  const aoa = buildSanitizedSheetAoA(preview)
  console.log(`"${name}": ${aoa.length} rows, ${aoa[0]?.length || 0} cols`)
}

console.log(`\nDefault sheet: "${sanitized.defaultSheetName}"`)

// Now post-filter for oee-entry mode
const postFiltered = applyPresetPostFilter({
  workbook: wb,
  previewsBySheet: sanitized.previewsBySheet,
  defaultSheetName: sanitized.defaultSheetName,
  mode: "oee-entry",
})

console.log(`\n=== POST-FILTER (oee-entry mode) ===`)
console.log(`Default sheet: "${postFiltered.defaultSheetName}"`)
console.log(`Available sheets: ${Object.keys(postFiltered.previewsBySheet).join(", ")}`)

const entryPreview = postFiltered.previewsBySheet["Entry"]
if (entryPreview) {
  const aoa = buildSanitizedSheetAoA(entryPreview)
  console.log(`\nEntry preview: ${aoa.length} rows`)
  console.log(`First 5 rows:`)
  for (let i = 0; i < Math.min(5, aoa.length); i++) {
    console.log(`  [${i}] ${JSON.stringify(aoa[i]?.slice(0, 12))}`)
  }
  console.log(`Last 3 rows:`)
  for (let i = Math.max(0, aoa.length - 3); i < aoa.length; i++) {
    console.log(`  [${i}] ${JSON.stringify(aoa[i]?.slice(0, 12))}`)
  }
} else {
  console.log("\nEntry preview NOT FOUND after post-filter!")
}
