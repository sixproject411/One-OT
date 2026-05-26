import { config } from "dotenv"
import { readFileSync, writeFileSync } from "fs"
import { resolve } from "path"

config({ path: resolve(__dirname, "../../.env.local") })

import { OeePortalClient } from "./lib/oee-portal-client"
import { buildReguLookupTable } from "./lib/regu-resolver"
import { buildProductLookupTable } from "./lib/product-resolver"
import {
  enrichDowntimeRecord,
  toPortalEntry,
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

interface SyncResultEntry {
  dateKey: string
  line: number
  shift: number
  status: string
  reason?: string
  item?: string
  kategori?: string
  durasi: number
  mulaiJam: string
  selesaiJam: string
  regu?: number
  masukOee?: boolean
}

interface SyncOutput {
  syncDate: string
  dateFrom: string
  dateTo: string
  mode: "DRY_RUN" | "LIVE_SYNC"
  summary: {
    submitted: number
    skipped: number
    failed: number
    total: number
  }
  entries: SyncResultEntry[]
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
    dryRun: parsed["dry-run"] !== undefined,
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

function makeBaseEntry(record: DowntimeRecord, enriched: ReturnType<typeof enrichDowntimeRecord>): Omit<SyncResultEntry, 'status'> {
  return {
    dateKey: record.dateKey,
    line: record.line,
    shift: record.shift,
    item: enriched.product?.description ?? "N/A",
    kategori: enriched.kategori.path,
    durasi: record.lineStopMinutes,
    mulaiJam: record.jamMulai,
    selesaiJam: record.jamSelesai,
    regu: enriched.regu ?? undefined,
    masukOee: enriched.kategori.masukOee,
  }
}

function saveOutput(output: SyncOutput, outputFile: string) {
  const outputPath = resolve(process.cwd(), outputFile)
  writeFileSync(outputPath, JSON.stringify(output, null, 2), "utf-8")
  console.log(`\n📄 Output saved to: ${outputPath}`)
}

async function runDryRun(
  records: DowntimeRecord[],
  reguLookup: ReturnType<typeof buildReguLookupTable>,
  productLookup: ReturnType<typeof buildProductLookupTable>,
  outputFile?: string,
) {
  console.log("\n" + "=".repeat(70))
  console.log("DRY RUN — Preview entries that would be submitted")
  console.log("=".repeat(70))

  let successCount = 0
  let skipCount = 0
  const entries: SyncResultEntry[] = []

  for (const record of records) {
    const enriched = enrichDowntimeRecord(record, reguLookup, productLookup)
    const base = makeBaseEntry(record, enriched)

    console.log(`\n--- LINE ${record.line} | ${record.dateKey} | Shift ${record.shift} ---`)
    console.log(`  Keterangan: "${record.keterangan}"`)
    console.log(`  Stop Karena: "${record.stopKarena}"`)
    console.log(`  Time: ${record.jamMulai} - ${record.jamSelesai} (${record.lineStopMinutes} min)`)

    if (!enriched.canSubmit) {
      console.log(`  ❌ SKIP: ${enriched.skipReason}`)
      entries.push({ ...base, status: "skipped", reason: enriched.skipReason })
      skipCount++
      continue
    }

    const portalEntry = toPortalEntry(enriched)
    console.log(`  ✓ Regu: ${portalEntry.regu}`)
    console.log(`  ✓ Product: ${portalEntry.itemDescription}`)
    console.log(`  ✓ Category: ${enriched.kategori.path}`)
    console.log(`  ✓ Masuk OEE: ${portalEntry.masukOee ? "Ya" : "Tidak"}`)
    entries.push({ ...base, status: "would_submit" })
    successCount++
  }

  console.log("\n" + "-".repeat(70))
  console.log(`SUMMARY: ${successCount} would submit, ${skipCount} would skip`)

  if (outputFile) {
    const output: SyncOutput = {
      syncDate: new Date().toISOString(),
      dateFrom: records[0]?.dateKey ?? "",
      dateTo: records[records.length - 1]?.dateKey ?? "",
      mode: "DRY_RUN",
      summary: {
        submitted: successCount,
        skipped: skipCount,
        failed: 0,
        total: records.length,
      },
      entries,
    }
    saveOutput(output, outputFile)
  }
}

async function runLiveSync(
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
    console.error("Add to .env.local:")
    console.error("  OEE_PORTAL_NIK=your_nik")
    console.error("  OEE_PORTAL_PASSWORD=your_password")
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

    let successCount = 0
    let skipCount = 0
    let failCount = 0
    const entries: SyncResultEntry[] = []

    const uniqueDates = Array.from(new Set(records.map((r) => r.dateKey))).sort()

    for (const date of uniqueDates) {
      console.log(`\n--- Processing date: ${date} ---`)
      await client.navigateToDowntimeEntry(date)

      const lineCounts = await client.getLineCounts()
      let linesWithEntries = Array.from(lineCounts.entries())
        .filter(([, count]) => count > 0)
        .map(([line]) => line)

      if (linesFilter) {
        linesWithEntries = linesWithEntries.filter((line) => linesFilter.includes(line))
      }

      const existingCache = new Map<number, { dateKey: string; shift: number; keterangan: string; durasi: number }[]>()
      for (const line of linesWithEntries) {
        console.log(`  Checking existing entries for Line ${line}...`)
        const entries = await client.getExistingEntries(line, date)
        existingCache.set(line, entries)
        console.log(`    Found ${entries.length} existing entries`)
      }

      const dateRecords = records.filter((r) => r.dateKey === date)

      for (const record of dateRecords) {
        const enriched = enrichDowntimeRecord(record, reguLookup, productLookup)
        const base = makeBaseEntry(record, enriched)

        console.log(`\n  LINE ${record.line} | Shift ${record.shift}`)

        if (!enriched.canSubmit) {
          console.log(`  ❌ SKIP: ${enriched.skipReason}`)
          entries.push({ ...base, status: "skipped", reason: enriched.skipReason })
          skipCount++
          continue
        }

        const existing = existingCache.get(record.line) || []
        const alreadyExists = existing.some(
          (e) =>
            e.dateKey === record.dateKey &&
            e.shift === record.shift &&
            e.durasi === record.lineStopMinutes
        )

        if (alreadyExists) {
          console.log(`  ⏭ SKIP: Already exists (${record.keterangan}, ${record.lineStopMinutes} min)`)
          entries.push({ ...base, status: "skipped", reason: `Already exists (${record.keterangan}, ${record.lineStopMinutes} min)` })
          skipCount++
          continue
        }

        try {
          await client.openDowntimeFormForLine(record.line)

          const portalEntry = toPortalEntry(enriched)
          const fillResult = await client.fillDowntimeForm(portalEntry)

          if (!fillResult.success) {
            console.log(`  ⏭ SKIP: ${fillResult.reason}`)
            console.log(`    → Admin OT Link perlu menambahkan item ini di OEE Portal`)
            entries.push({ ...base, status: "skipped", reason: fillResult.reason })
            skipCount++
            await client.goBack()
            continue
          }

          const result = await client.submitForm()

          if (result.success) {
            console.log(`  ✓ Submitted: ${enriched.kategori.path}`)
            entries.push({ ...base, status: "submitted" })
            successCount++
          } else {
            console.log(`  ❌ Failed: ${result.message}`)
            entries.push({ ...base, status: "failed", reason: result.message })
            failCount++
            await client.goBack()
          }
        } catch (error) {
          console.log(`  ❌ Error: ${(error as Error).message}`)
          entries.push({ ...base, status: "failed", reason: (error as Error).message })
          failCount++
          await client.goBack()
        }
      }
    }

    console.log("\n" + "=".repeat(70))
    console.log(`SYNC COMPLETE: ${successCount} submitted, ${skipCount} skipped, ${failCount} failed`)

    if (outputFile) {
      const output: SyncOutput = {
        syncDate: new Date().toISOString(),
        dateFrom: records[0]?.dateKey ?? "",
        dateTo: records[records.length - 1]?.dateKey ?? "",
        mode: "LIVE_SYNC",
        summary: {
          submitted: successCount,
          skipped: skipCount,
          failed: failCount,
          total: records.length,
        },
        entries,
      }
      saveOutput(output, outputFile)
    }
  } finally {
    await client.close()
  }
}

async function main() {
  const args = parseArgs()

  console.log("=".repeat(70))
  console.log("OEE Sync — Downtime Entry Automation")
  console.log("=".repeat(70))
  console.log(`Date range: ${args.dateFrom} to ${args.dateTo}`)
  console.log(`Mode: ${args.dryRun ? "DRY RUN" : "LIVE SYNC"}`)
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

  if (args.dryRun) {
    await runDryRun(records, reguLookup, productLookup, args.output || undefined)
  } else {
    await runLiveSync(records, reguLookup, productLookup, args.nik, args.password, args.lines, args.output || undefined)
  }
}

main().catch(console.error)
