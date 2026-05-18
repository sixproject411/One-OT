import { config } from "dotenv"
import { readFileSync } from "fs"
import { resolve } from "path"

config({ path: resolve(__dirname, "../../.env.local") })

import { OeePortalClient, DowntimeEntry } from "./lib/oee-portal-client"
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
  }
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

function generateTestDowntimeRecords(
  dateFrom: string,
  dateTo: string,
  lines?: number[],
): DowntimeRecord[] {
  return [
    {
      dateKey: "2026-05-04",
      line: 20,
      shift: 1,
      keterangan: "Tunggu bahan baku wafer habis",
      stopKarena: "Material tidak tersedia",
      noMesin: "LINE20",
      jamMulai: "08:30",
      jamSelesai: "09:00",
      lineStopMinutes: 30,
    },
    {
      dateKey: "2026-05-04",
      line: 19,
      shift: 2,
      keterangan: "RH ruang packing diatas 55%",
      stopKarena: "Kelembaban tinggi",
      noMesin: "LINE19",
      jamMulai: "14:00",
      jamSelesai: "14:30",
      lineStopMinutes: 30,
    },
    {
      dateKey: "2026-05-05",
      line: 23,
      shift: 1,
      keterangan: "Ganti produk dari CH ke VA",
      stopKarena: "Change over item",
      noMesin: "LINE23",
      jamMulai: "08:00",
      jamSelesai: "08:45",
      lineStopMinutes: 45,
    },
    {
      dateKey: "2026-05-05",
      line: 20,
      shift: 2,
      keterangan: "PLN mati 30 menit",
      stopKarena: "Pemadaman listrik",
      noMesin: "LINE20",
      jamMulai: "14:15",
      jamSelesai: "14:45",
      lineStopMinutes: 30,
    },
    {
      dateKey: "2026-05-05",
      line: 21,
      shift: 3,
      keterangan: "Setup mesin untuk produksi baru",
      stopKarena: "Persiapan",
      noMesin: "LINE21",
      jamMulai: "22:00",
      jamSelesai: "22:50",
      lineStopMinutes: 50,
    },
    {
      dateKey: "2026-05-01",
      line: 9,
      shift: 1,
      keterangan: "Tidak ada produksi",
      stopKarena: "",
      noMesin: "LINE09",
      jamMulai: "08:00",
      jamSelesai: "08:30",
      lineStopMinutes: 30,
    },
    {
      dateKey: "2026-05-06",
      line: 21,
      shift: 2,
      keterangan: "Mesin breakdown conveyor macet",
      stopKarena: "Kerusakan mesin",
      noMesin: "LINE21",
      jamMulai: "10:00",
      jamSelesai: "11:00",
      lineStopMinutes: 60,
    },
    {
      dateKey: "2026-05-13",
      line: 9,
      shift: 1,
      keterangan: "Proses issue quality check gagal",
      stopKarena: "Quality issue",
      noMesin: "LINE09",
      jamMulai: "08:00",
      jamSelesai: "08:20",
      lineStopMinutes: 20,
    },
    {
      dateKey: "2026-05-13",
      line: 23,
      shift: 3,
      keterangan: "Ganti produk dari CH ke VA",
      stopKarena: "Change over item",
      noMesin: "LINE23",
      jamMulai: "22:00",
      jamSelesai: "22:10",
      lineStopMinutes: 10,
    },
    {
      dateKey: "2026-05-13",
      line: 24,
      shift: 3,
      keterangan: "RH ruang packing tinggi",
      stopKarena: "Kelembaban",
      noMesin: "LINE24",
      jamMulai: "22:30",
      jamSelesai: "22:40",
      lineStopMinutes: 10,
    },
  ]
    .filter((r) => r.dateKey >= dateFrom && r.dateKey <= dateTo)
    .filter((r) => !lines || lines.includes(r.line))
}

async function runDryRun(
  records: DowntimeRecord[],
  reguLookup: ReturnType<typeof buildReguLookupTable>,
  productLookup: ReturnType<typeof buildProductLookupTable>,
) {
  console.log("\n" + "=".repeat(70))
  console.log("DRY RUN — Preview entries that would be submitted")
  console.log("=".repeat(70))

  let successCount = 0
  let skipCount = 0

  for (const record of records) {
    const enriched = enrichDowntimeRecord(record, reguLookup, productLookup)

    console.log(`\n--- LINE ${record.line} | ${record.dateKey} | Shift ${record.shift} ---`)
    console.log(`  Keterangan: "${record.keterangan}"`)
    console.log(`  Stop Karena: "${record.stopKarena}"`)
    console.log(`  Time: ${record.jamMulai} - ${record.jamSelesai} (${record.lineStopMinutes} min)`)

    if (!enriched.canSubmit) {
      console.log(`  ❌ SKIP: ${enriched.skipReason}`)
      skipCount++
      continue
    }

    const portalEntry = toPortalEntry(enriched)
    console.log(`  ✓ Regu: ${portalEntry.regu}`)
    console.log(`  ✓ Product: ${portalEntry.itemDescription}`)
    console.log(`  ✓ Category: ${enriched.kategori.path}`)
    console.log(`  ✓ Masuk OEE: ${portalEntry.masukOee ? "Ya" : "Tidak"}`)
    successCount++
  }

  console.log("\n" + "-".repeat(70))
  console.log(`SUMMARY: ${successCount} would submit, ${skipCount} would skip`)
}

async function runLiveSync(
  records: DowntimeRecord[],
  reguLookup: ReturnType<typeof buildReguLookupTable>,
  productLookup: ReturnType<typeof buildProductLookupTable>,
  nik: string,
  password: string,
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

    const uniqueDates = Array.from(new Set(records.map((r) => r.dateKey))).sort()

    for (const date of uniqueDates) {
      console.log(`\n--- Processing date: ${date} ---`)
      await client.navigateToDowntimeEntry(date)

      const dateRecords = records.filter((r) => r.dateKey === date)

      for (const record of dateRecords) {
        const enriched = enrichDowntimeRecord(record, reguLookup, productLookup)

        console.log(`\n  LINE ${record.line} | Shift ${record.shift}`)

        if (!enriched.canSubmit) {
          console.log(`  ❌ SKIP: ${enriched.skipReason}`)
          skipCount++
          continue
        }

        try {
          await client.openDowntimeFormForLine(record.line)

          const portalEntry = toPortalEntry(enriched)
          await client.fillDowntimeForm(portalEntry)
          const result = await client.submitForm()

          if (result.success) {
            console.log(`  ✓ Submitted: ${enriched.kategori.path}`)
            successCount++
            // submitForm() already redirects to list page — no need to re-navigate
          } else {
            console.log(`  ❌ Failed: ${result.message}`)
            failCount++
            // Still on form page — go back to list page for next record
            await client.goBack()
          }
        } catch (error) {
          console.log(`  ❌ Error: ${(error as Error).message}`)
          failCount++
          // May still be on form page — go back to list page for next record
          await client.goBack()
        }
      }
    }

    console.log("\n" + "=".repeat(70))
    console.log(`SYNC COMPLETE: ${successCount} submitted, ${skipCount} skipped, ${failCount} failed`)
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

  const records = generateTestDowntimeRecords(args.dateFrom, args.dateTo, args.lines)
  console.log(`\nDowntime records to process: ${records.length}`)

  if (args.dryRun) {
    await runDryRun(records, reguLookup, productLookup)
  } else {
    await runLiveSync(records, reguLookup, productLookup, args.nik, args.password)
  }
}

main().catch(console.error)
