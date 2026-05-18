import { config } from "dotenv"
import { readFileSync, writeFileSync } from "fs"
import { resolve } from "path"

config({ path: resolve(__dirname, "../../.env.local") })

import { OeePortalClient, PortalDowntimeEntry } from "./lib/oee-portal-client"
import { buildReguLookupTable } from "./lib/regu-resolver"
import { buildProductLookupTable } from "./lib/product-resolver"
import {
  enrichDowntimeRecord,
  DowntimeRecord,
} from "./lib/form-filler"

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
}

interface RawCsvRow {
  dateKey: string
  lineNumber: number
  shift: number
  itemNo: string
  description: string
  cols: string[]
}

const SHIFT_START_TIMES: Record<number, string> = {
  1: "06:00",
  2: "14:00",
  3: "22:00",
}

const DOWNTIME_COLUMNS: { colIndex: number; keyword: string; label: string }[] = [
  { colIndex: 14, keyword: "setup", label: "Set Up" },
  { colIndex: 15, keyword: "change over", label: "Change Over" },
  { colIndex: 16, keyword: "shutdown", label: "Shutdown" },
  { colIndex: 17, keyword: "machine downtime", label: "Machine Downtime" },
  { colIndex: 18, keyword: "production downtime", label: "Production Downtime" },
  { colIndex: 19, keyword: "material downtime", label: "Material Downtime" },
  { colIndex: 20, keyword: "other downtime", label: "Other Downtime" },
]

export interface AuditMismatch {
  field: string
  expected: string
  actual: string
}

export interface AuditResult {
  dateKey: string
  line: number
  shift: number
  csvKeterangan: string
  csvDurasi: number
  csvItem: string
  csvMasukOee: boolean
  portalKeterangan: string
  portalDurasi: number
  portalItem: string
  portalMasukOee: boolean
  status: "MATCH" | "MISMATCH" | "MISSING_IN_PORTAL" | "EXTRA_IN_PORTAL"
  mismatches: AuditMismatch[]
}

function parseArgs() {
  const args = process.argv.slice(2)
  const parsed: Record<string, string> = {}

  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith("--")) {
      const key = args[i].replace("--", "")
      parsed[key] = args[i + 1] || ""
    }
  }

  const linesStr = parsed["lines"] || ""
  const lines = linesStr
    ? linesStr.split(",").map((s) => parseInt(s.trim(), 10)).filter((n) => !isNaN(n))
    : undefined

  return {
    dateFrom: parsed["date-from"] || "2026-05-01",
    dateTo: parsed["date-to"] || "2026-05-14",
    nik: process.env.OEE_PORTAL_NIK || "",
    password: process.env.OEE_PORTAL_PASSWORD || "",
    lines,
    output: parsed["output"] || "",
  }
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

function parseOeeEntryCsv(filePath: string): OeeEntryRow[] {
  const content = readFileSync(filePath, "utf-8")
  const lines = content.split("\n")

  const rows: OeeEntryRow[] = []
  for (let i = 5; i < lines.length; i++) {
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

    if (!tanggal || !lineStr || isNaN(shift)) continue

    const dateKey = formatDateKey(tanggal)
    const lineNumber = parseInt(lineStr.replace("LINE", ""), 10)
    if (isNaN(lineNumber)) continue

    rows.push({ dateKey, lineNumber, shift, regu, itemNo, description })
  }

  return rows
}

function parseRawCsv(filePath: string): RawCsvRow[] {
  const content = readFileSync(filePath, "utf-8")
  const lines = content.split("\n")

  const rows: RawCsvRow[] = []
  for (let i = 5; i < lines.length; i++) {
    const line = lines[i].trim()
    if (!line) continue

    const cols = parseCsvLine(line)
    if (cols.length < 8) continue

    const tanggal = cols[1]?.trim()
    const lineStr = cols[2]?.trim()
    const shift = parseInt(cols[6]?.trim(), 10)
    const itemNo = cols[3]?.trim() ?? "None"
    const description = cols[4]?.trim() ?? "None"

    if (!tanggal || !lineStr || isNaN(shift)) continue

    const dateKey = formatDateKey(tanggal)
    const lineNumber = parseInt(lineStr.replace("LINE", ""), 10)
    if (isNaN(lineNumber)) continue

    rows.push({ dateKey, lineNumber, shift, itemNo, description, cols })
  }

  return rows
}

function addMinutes(time: string, minutes: number): string {
  const [h, m] = time.split(":").map(Number)
  const totalMinutes = h * 60 + m + minutes
  const newH = Math.floor(totalMinutes / 60) % 24
  const newM = totalMinutes % 60
  return `${String(newH).padStart(2, "0")}:${String(newM).padStart(2, "0")}`
}

function parseDowntimeFromCsv(
  filePath: string,
  dateFrom: string,
  dateTo: string,
  lines?: number[],
): DowntimeRecord[] {
  const rawRows = parseRawCsv(filePath)
  const records: DowntimeRecord[] = []

  for (const row of rawRows) {
    if (row.dateKey < dateFrom || row.dateKey > dateTo) continue
    if (lines && !lines.includes(row.lineNumber)) continue

    const shiftStart = SHIFT_START_TIMES[row.shift]
    if (!shiftStart) continue

    for (const col of DOWNTIME_COLUMNS) {
      const rawValue = row.cols[col.colIndex]?.trim() ?? ""
      if (!rawValue || rawValue === "0") continue

      const minutes = parseFloat(rawValue)
      if (isNaN(minutes) || minutes <= 0) continue

      records.push({
        dateKey: row.dateKey,
        line: row.lineNumber,
        shift: row.shift,
        keterangan: col.label,
        stopKarena: col.keyword,
        noMesin: `LINE${String(row.lineNumber).padStart(2, "0")}`,
        jamMulai: shiftStart,
        jamSelesai: addMinutes(shiftStart, minutes),
        lineStopMinutes: minutes,
      })
    }
  }

  return records
}

function compareEntries(
  csvRecord: DowntimeRecord,
  portalEntry: PortalDowntimeEntry,
  enriched: ReturnType<typeof enrichDowntimeRecord>,
): AuditResult {
  const mismatches: AuditMismatch[] = []

  if (csvRecord.lineStopMinutes !== portalEntry.durasi) {
    mismatches.push({
      field: "Durasi",
      expected: `${csvRecord.lineStopMinutes} min`,
      actual: `${portalEntry.durasi} min`,
    })
  }

  if (csvRecord.keterangan.toLowerCase() !== portalEntry.keterangan.toLowerCase()) {
    mismatches.push({
      field: "Keterangan",
      expected: csvRecord.keterangan,
      actual: portalEntry.keterangan,
    })
  }

  if (enriched.product && enriched.product.description !== portalEntry.itemDescription) {
    mismatches.push({
      field: "Item/Produk",
      expected: enriched.product.description,
      actual: portalEntry.itemDescription,
    })
  }

  const expectedMasukOee = enriched.kategori.masukOee
  if (expectedMasukOee !== portalEntry.termasukHitunganDt) {
    mismatches.push({
      field: "Termasuk Hitungan DT",
      expected: expectedMasukOee ? "Ya" : "Tidak",
      actual: portalEntry.termasukHitunganDt ? "Ya" : "Tidak",
    })
  }

  return {
    dateKey: csvRecord.dateKey,
    line: csvRecord.line,
    shift: csvRecord.shift,
    csvKeterangan: csvRecord.keterangan,
    csvDurasi: csvRecord.lineStopMinutes,
    csvItem: enriched.product?.description ?? "N/A",
    csvMasukOee: enriched.kategori.masukOee,
    portalKeterangan: portalEntry.keterangan,
    portalDurasi: portalEntry.durasi,
    portalItem: portalEntry.itemDescription,
    portalMasukOee: portalEntry.termasukHitunganDt,
    status: mismatches.length === 0 ? "MATCH" : "MISMATCH",
    mismatches,
  }
}

async function runAudit(
  records: DowntimeRecord[],
  reguLookup: ReturnType<typeof buildReguLookupTable>,
  productLookup: ReturnType<typeof buildProductLookupTable>,
  nik: string,
  password: string,
  linesFilter?: number[],
  outputFile?: string,
) {
  if (!nik || !password) {
    console.error("Error: OEE_PORTAL_NIK and OEE_PORTAL_PASSWORD env vars required")
    process.exit(1)
  }

  const client = new OeePortalClient({
    baseUrl: "https://otlink.ot.id",
    nik,
    password,
  })

  try {
    console.log("\nLaunching browser...")
    await client.init()

    console.log("Logging in...")
    await client.login()
    console.log("✓ Logged in")

    const allResults: AuditResult[] = []
    let matchCount = 0
    let mismatchCount = 0
    let missingCount = 0
    let extraCount = 0

    const uniqueDates = Array.from(new Set(records.map((r) => r.dateKey))).sort()

    for (const date of uniqueDates) {
      console.log(`\n${"=".repeat(70)}`)
      console.log(`AUDIT REPORT — ${date}`)
      console.log("=".repeat(70))

      await client.navigateToDowntimeEntry(date)

      const portalEntries = await client.getAllEntriesForDate(date)
      const dateRecords = records.filter((r) => r.dateKey === date)

      const linesInCsv = Array.from(new Set(dateRecords.map((r) => r.line))).sort((a, b) => a - b)
      const linesInPortal = Array.from(portalEntries.keys()).sort((a, b) => a - b)
      let allLines = Array.from(new Set([...linesInCsv, ...linesInPortal])).sort((a, b) => a - b)

      if (linesFilter) {
        allLines = allLines.filter((line) => linesFilter.includes(line))
      }

      for (const line of allLines) {
        const lineRecords = dateRecords.filter((r) => r.line === line)
        const linePortalEntries = portalEntries.get(line) || []

        console.log(`\nLINE ${line}`)

        if (lineRecords.length === 0 && linePortalEntries.length > 0) {
          for (const pe of linePortalEntries) {
            console.log(`  ❌ EXTRA di portal: Shift ${pe.shift} | ${pe.keterangan} | ${pe.durasi} min | ${pe.itemDescription}`)
            allResults.push({
              dateKey: date,
              line,
              shift: pe.shift,
              csvKeterangan: "N/A",
              csvDurasi: 0,
              csvItem: "N/A",
              csvMasukOee: false,
              portalKeterangan: pe.keterangan,
              portalDurasi: pe.durasi,
              portalItem: pe.itemDescription,
              portalMasukOee: pe.termasukHitunganDt,
              status: "EXTRA_IN_PORTAL",
              mismatches: [],
            })
            extraCount++
          }
          continue
        }

        for (const record of lineRecords) {
          const enriched = enrichDowntimeRecord(record, reguLookup, productLookup)

          if (!enriched.canSubmit) {
            console.log(`  ⏭ SKIP (not submittable): ${enriched.skipReason}`)
            continue
          }

          const matchingPortal = linePortalEntries.find(
            (pe) =>
              pe.shift === record.shift &&
              pe.keterangan.toLowerCase() === record.keterangan.toLowerCase() &&
              pe.durasi === Math.round(record.lineStopMinutes),
          )

          if (!matchingPortal) {
            console.log(`  ❌ MISSING di portal: Shift ${record.shift} | ${record.keterangan} | ${record.lineStopMinutes} min`)
            allResults.push({
              dateKey: date,
              line: record.line,
              shift: record.shift,
              csvKeterangan: record.keterangan,
              csvDurasi: record.lineStopMinutes,
              csvItem: enriched.product?.description ?? "N/A",
              csvMasukOee: enriched.kategori.masukOee,
              portalKeterangan: "N/A",
              portalDurasi: 0,
              portalItem: "N/A",
              portalMasukOee: false,
              status: "MISSING_IN_PORTAL",
              mismatches: [],
            })
            missingCount++
            continue
          }

          const result = compareEntries(record, matchingPortal, enriched)

          if (result.status === "MATCH") {
            console.log(`  ✅ Shift ${record.shift} | ${record.keterangan} | ${record.lineStopMinutes} min | ${enriched.product?.description ?? "N/A"} → MATCH`)
            matchCount++
          } else {
            console.log(`  ⚠️  MISMATCH: Shift ${record.shift} | ${record.keterangan} | ${record.lineStopMinutes} min`)
            for (const m of result.mismatches) {
              console.log(`     → ${m.field}: expected="${m.expected}", actual="${m.actual}"`)
            }
            mismatchCount++
          }

          allResults.push(result)
        }
      }
    }

    console.log("\n" + "=".repeat(70))
    console.log("AUDIT SUMMARY")
    console.log("=".repeat(70))
    console.log(`  ✅ MATCH: ${matchCount}`)
    console.log(`  ⚠️  MISMATCH: ${mismatchCount}`)
    console.log(`  ❌ MISSING di portal: ${missingCount}`)
    console.log(`  ❌ EXTRA di portal: ${extraCount}`)
    console.log(`  TOTAL: ${allResults.length}`)

    if (outputFile) {
      const outputPath = resolve(process.cwd(), outputFile)
      writeFileSync(outputPath, JSON.stringify(allResults, null, 2), "utf-8")
      console.log(`\n📄 Results exported to: ${outputPath}`)
    }
  } finally {
    await client.close()
  }
}

async function main() {
  const args = parseArgs()

  console.log("=".repeat(70))
  console.log("OEE Sync — Audit Mode")
  console.log("=".repeat(70))
  console.log(`Date range: ${args.dateFrom} to ${args.dateTo}`)
  if (args.lines) {
    console.log(`Lines filter: ${args.lines.join(", ")}`)
  }
  if (args.output) {
    console.log(`Output file: ${args.output}`)
  }

  const csvPath = resolve(
    INPUT_DIR,
    "5. OEE & EPE Report - UPA - WF - Analysis Format Mei 2026 Pandaan__Entry__sanitized.csv",
  )

  console.log(`\nParsing OEE Entry CSV...`)
  const oeeRows = parseOeeEntryCsv(csvPath)
  console.log(`Parsed ${oeeRows.length} OEE Entry rows`)

  const reguLookup = buildReguLookupTable(oeeRows)
  const productLookup = buildProductLookupTable(oeeRows)

  console.log(`Regu lookup: ${reguLookup.size} entries`)
  console.log(`Product lookup: ${productLookup.size} entries`)

  const records = parseDowntimeFromCsv(csvPath, args.dateFrom, args.dateTo, args.lines)
  console.log(`\nDowntime records parsed from CSV: ${records.length}`)

  await runAudit(records, reguLookup, productLookup, args.nik, args.password, args.lines, args.output || undefined)
}

main().catch(console.error)
