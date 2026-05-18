import { readFileSync } from "fs"
import { resolve } from "path"
import { CATEGORY_MAPPINGS } from "./config/category-mapping"
import { mapCategory, getCategoryPath } from "./lib/category-mapper"
import {
  buildReguLookupTable,
  reguLetterToNumber,
} from "./lib/regu-resolver"
import { buildProductLookupTable } from "./lib/product-resolver"

const INPUT_DIR = resolve(
  __dirname,
  "../../features/production-flow/input",
)

interface OeeEntryRow {
  dateKey: string
  lineNumber: number
  shift: number
  regu: string
  itemNo: string
  description: string
  kaShift: string
}

function parseOeeEntryCsv(filePath: string): OeeEntryRow[] {
  const content = readFileSync(filePath, "utf-8")
  const lines = content.split("\n")

  const dataStartIndex = 5

  const rows: OeeEntryRow[] = []
  for (let i = dataStartIndex; i < lines.length; i++) {
    const line = lines[i].trim()
    if (!line) continue

    const cols = parseCsvLine(line)
    if (cols.length < 8) continue

    const tanggal = cols[1]?.trim()
    const lineStr = cols[2]?.trim()
    const shift = parseInt(cols[6]?.trim(), 10)
    const regu = cols[7]?.trim() ?? ""
    const itemNo = cols[3]?.trim() ?? "None"
    const description = cols[4]?.trim() ?? "None"
    const kaShift = cols[8]?.trim() ?? ""

    if (!tanggal || !lineStr || isNaN(shift)) continue

    const dateKey = formatDateKey(tanggal)
    const lineNumber = parseInt(lineStr.replace("LINE", ""), 10)
    if (isNaN(lineNumber)) continue

    rows.push({
      dateKey,
      lineNumber,
      shift,
      regu,
      itemNo,
      description,
      kaShift,
    })
  }

  return rows
}

function parseCsvLine(line: string): string[] {
  const result: string[] = []
  let current = ""
  let inQuotes = false

  for (let i = 0; i < line.length; i++) {
    const char = line[i]
    if (inQuotes) {
      if (char === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        current += char
      }
    } else {
      if (char === '"') {
        inQuotes = true
      } else if (char === ",") {
        result.push(current)
        current = ""
      } else {
        current += char
      }
    }
  }
  result.push(current)
  return result
}

function formatDateKey(ddmmyyyy: string): string {
  const parts = ddmmyyyy.split("/")
  if (parts.length !== 3) return ddmmyyyy
  const [dd, mm, yyyy] = parts
  return `${yyyy}-${mm}-${dd}`
}

interface DowntimeTestRecord {
  tanggal: string
  shift: number
  line: number
  keterangan: string
  stopKarena: string
  noMesin: string
}

function generateTestDowntimeRecords(): DowntimeTestRecord[] {
  return [
    {
      tanggal: "2026-05-04",
      shift: 1,
      line: 20,
      keterangan: "Tunggu bahan baku wafer habis",
      stopKarena: "Material tidak tersedia",
      noMesin: "LINE20",
    },
    {
      tanggal: "2026-05-04",
      shift: 2,
      line: 19,
      keterangan: "RH ruang packing diatas 55%",
      stopKarena: "Kelembaban tinggi",
      noMesin: "LINE19",
    },
    {
      tanggal: "2026-05-05",
      shift: 1,
      line: 23,
      keterangan: "Ganti produk dari CH ke VA",
      stopKarena: "Change over item",
      noMesin: "LINE23",
    },
    {
      tanggal: "2026-05-05",
      shift: 2,
      line: 20,
      keterangan: "PLN mati 30 menit",
      stopKarena: "Pemadaman listrik",
      noMesin: "LINE20",
    },
    {
      tanggal: "2026-05-05",
      shift: 3,
      line: 21,
      keterangan: "Setup mesin untuk produksi baru",
      stopKarena: "Persiapan",
      noMesin: "LINE21",
    },
    {
      tanggal: "2026-05-01",
      shift: 1,
      line: 9,
      keterangan: "Tidak ada produksi",
      stopKarena: "",
      noMesin: "LINE09",
    },
  ]
}

function main() {
  console.log("=".repeat(70))
  console.log("OEE Sync — Mapping Configuration Test")
  console.log("=".repeat(70))

  const csvPath = resolve(
    INPUT_DIR,
    "5. OEE & EPE Report - UPA - WF - Analysis Format Mei 2026 Pandaan__Entry__sanitized.csv",
  )

  console.log(`\nParsing OEE Entry CSV: ${csvPath}`)
  const oeeRows = parseOeeEntryCsv(csvPath)
  console.log(`Parsed ${oeeRows.length} OEE Entry rows`)

  const reguLookup = buildReguLookupTable(oeeRows)
  console.log(`Regu lookup table: ${reguLookup.size} entries`)

  const productLookup = buildProductLookupTable(oeeRows)
  console.log(`Product lookup table: ${productLookup.size} entries (non-None items)`)

  console.log("\n" + "-".repeat(70))
  console.log("CATEGORY MAPPING TABLE")
  console.log("-".repeat(70))

  for (const m of CATEGORY_MAPPINGS) {
    const path = [m.level0, m.level1, m.level2, m.level3]
      .filter(Boolean)
      .join(" > ")
    const kw = m.keywords.length > 0 ? m.keywords.join(", ") : "(fallback)"
    console.log(`  [${m.masukOee ? "✓" : "✗"}] ${kw}`)
    console.log(`       → ${path}`)
  }

  console.log("\n" + "-".repeat(70))
  console.log("REGU MAPPING TEST (G/H/I → 1/2/3)")
  console.log("-".repeat(70))

  for (const letter of ["G", "H", "I"]) {
    const num = reguLetterToNumber(letter)
    console.log(`  ${letter} → ${num}`)
  }

  console.log("\nSample lookups from OEE Entry data:")
  const sampleLookups = [
    { dateKey: "2026-05-04", line: 20, shift: 1 },
    { dateKey: "2026-05-04", line: 19, shift: 2 },
    { dateKey: "2026-05-05", line: 21, shift: 1 },
    { dateKey: "2026-05-01", line: 9, shift: 1 },
  ]
  for (const key of sampleLookups) {
    const regu = reguLookup.get(key)
    console.log(
      `  ${key.dateKey} | Line ${key.line} | Shift ${key.shift} → Regu ${regu ?? "NOT FOUND"}`,
    )
  }

  console.log("\n" + "-".repeat(70))
  console.log("PRODUCT LOOKUP TEST")
  console.log("-".repeat(70))

  const sampleProducts = [
    { dateKey: "2026-05-04", line: 20, shift: 1 },
    { dateKey: "2026-05-04", line: 19, shift: 2 },
    { dateKey: "2026-05-05", line: 23, shift: 1 },
    { dateKey: "2026-05-01", line: 9, shift: 1 },
  ]
  for (const key of sampleProducts) {
    const product = productLookup.get(key.dateKey, key.line, key.shift)
    console.log(
      `  ${key.dateKey} | Line ${key.line} | Shift ${key.shift}`,
    )
    if (product) {
      console.log(`    → ${product.description}`)
      console.log(`    → Item No: ${product.itemNo}`)
    } else {
      console.log(`    → NO PRODUCT (would skip entry)`)
    }
  }

  console.log("\n" + "-".repeat(70))
  console.log("DOWNTIME CATEGORY MAPPING TEST")
  console.log("-".repeat(70))

  const testRecords = generateTestDowntimeRecords()
  for (const record of testRecords) {
    const mapped = mapCategory(record.keterangan, record.stopKarena)
    const categoryPath = getCategoryPath(mapped)

    const product = productLookup.get(record.tanggal, record.line, record.shift)
    const regu = reguLookup.get({
      dateKey: record.tanggal,
      line: record.line,
      shift: record.shift,
    })

    console.log(`\n  [${record.noMesin}] ${record.tanggal} Shift ${record.shift}`)
    console.log(`    Keterangan: "${record.keterangan}"`)
    console.log(`    Stop Karena: "${record.stopKarena}"`)
    console.log(`    → Category: ${categoryPath}`)
    console.log(`    → Matched: ${mapped.matchedKeywords.join(", ") || "(default fallback)"}`)
    console.log(`    → Masuk OEE: ${mapped.masukOee ? "Ya" : "Tidak"}`)
    console.log(`    → Regu: ${regu ?? "NOT FOUND"}`)
    console.log(`    → Product: ${product?.description ?? "NOT FOUND (skip)"}`)
  }

  console.log("\n" + "=".repeat(70))
  console.log("SUMMARY")
  console.log("=".repeat(70))
  console.log(`  OEE Entry rows parsed: ${oeeRows.length}`)
  console.log(`  Regu lookup entries: ${reguLookup.size}`)
  console.log(`  Product lookup entries: ${productLookup.size}`)
  console.log(`  Category mappings: ${CATEGORY_MAPPINGS.length}`)
  console.log(`  Test records processed: ${testRecords.length}`)
  console.log("\nFiles created:")
  console.log("  scripts/oee-sync/config/category-mapping.ts")
  console.log("  scripts/oee-sync/lib/category-mapper.ts")
  console.log("  scripts/oee-sync/lib/regu-resolver.ts")
  console.log("  scripts/oee-sync/lib/product-resolver.ts")
  console.log("  scripts/oee-sync/index.ts")
  console.log("\nNext: Review mapping table and adjust keywords as needed.")
}

main()
