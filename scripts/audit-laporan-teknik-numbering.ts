/**
 * Audit read-only penomoran Input Laporan Teknik.
 *
 * Melaporkan:
 *   - nomor dobel antar laporan;
 *   - laporan yang tidak punya nomor yang bisa dibaca;
 *   - counter yang tidak sama dengan `nomor terbesar + 1`;
 *   - laporan yang belum ada di Google Sheet (mis. kalah saat baris ditimpa);
 *   - baris Sheet lama yang belum punya ID laporan.
 *
 *   pnpm tsx scripts/audit-laporan-teknik-numbering.ts
 *   pnpm tsx scripts/audit-laporan-teknik-numbering.ts --strict
 *
 * `--strict` membuat exit code 1 bila ada temuan, berguna setelah deploy.
 * Script ini tidak menulis ke Firestore maupun Sheet.
 */

import { getApps, initializeApp, cert } from "firebase-admin/app"
import { getFirestore, type QueryDocumentSnapshot } from "firebase-admin/firestore"
import { google } from "googleapis"

import {
  REPORT_ID_HEADER,
  SHEET_HEADERS,
  SHEET_TITLES,
  sheetDocumentNumber,
  sheetForRecordType,
  type SheetTitle,
  type SyncReport,
} from "../lib/google/laporan-teknik-sync"
import {
  CANONICAL_PREFIX,
  NUMBER_FIELDS,
  loadEnvFile,
  numberIdentity,
  parseStoredNumber,
} from "./laporan-teknik-numbering"

loadEnvFile(".env")
loadEnvFile(".env.local")

const strict = process.argv.includes("--strict")

interface AuditReport {
  id: string
  nomorLaporan: string
  recordType: string
  createdAtMillis: number
  sheetRowNumber: number | null
  syncStatus: string
  numbers: Array<{ field: string; value: string; prefix: string; sequence: number }>
}

interface SheetIndex {
  tab: SheetTitle
  ids: Set<string>
  numbers: Map<string, number>
  rowsWithoutId: number
  totalRows: number
  numberColumn: number
  idColumn: number
}

function toMillis(value: unknown): number {
  if (!value) return 0
  if (value instanceof Date) return value.getTime()
  if (typeof value === "object" && "toMillis" in value) {
    return (value as { toMillis: () => number }).toMillis()
  }
  return 0
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value : value === null || value === undefined ? "" : String(value)
}

async function readSheetIndex(auth: InstanceType<typeof google.auth.JWT>): Promise<SheetIndex[]> {
  const sheets = google.sheets({ version: "v4", auth })
  const spreadsheetId = process.env.GOOGLE_SHEET_ID
  if (!spreadsheetId) throw new Error("GOOGLE_SHEET_ID belum dikonfigurasi.")

  const result: SheetIndex[] = []
  for (const tab of SHEET_TITLES) {
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `'${tab}'!A:ZZ`,
      valueRenderOption: "UNFORMATTED_VALUE",
    })
    const rows = (response.data.values ?? []).slice(1)
      .filter((row) => row.some((cell) => stringValue(cell).trim()))
    const numberColumn = SHEET_HEADERS[tab].indexOf(
      tab === "LKM" || tab === "PM" || tab === "LKT" ? "Nomor Dokumen" : "Nomor Meter"
    )
    const idColumn = SHEET_HEADERS[tab].indexOf(REPORT_ID_HEADER)
    const ids = new Set<string>()
    const numbers = new Map<string, number>()
    let rowsWithoutId = 0

    for (const row of rows) {
      const id = idColumn >= 0 ? stringValue(row[idColumn]).trim() : ""
      if (id) ids.add(id)
      else rowsWithoutId += 1
      const number = numberColumn >= 0 ? stringValue(row[numberColumn]).trim() : ""
      if (number) numbers.set(number, (numbers.get(number) ?? 0) + 1)
    }

    result.push({ tab, ids, numbers, rowsWithoutId, totalRows: rows.length, numberColumn, idColumn })
  }
  return result
}

async function main() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY || process.env.GOOGLE_SERVICE_ACCOUNT_JSON
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT_KEY / GOOGLE_SERVICE_ACCOUNT_JSON belum dikonfigurasi.")

  const app = getApps().length > 0 ? getApps()[0]! : initializeApp({ credential: cert(JSON.parse(raw)) })
  const db = getFirestore(app)
  const reportsRef = db.collection("projects").doc("input-laporan-teknik").collection("reports")
  const countersRef = db.collection("projects").doc("input-laporan-teknik").collection("counters")

  const reports: AuditReport[] = []
  let cursor: QueryDocumentSnapshot | null = null
  while (true) {
    let pageQuery = reportsRef.orderBy("__name__").limit(400).select(
      "recordData", "recordType", "createdAt", "sheetRowNumber", "syncStatus", "nomorLaporan"
    )
    if (cursor) pageQuery = pageQuery.startAfter(cursor)
    const snapshot = await pageQuery.get()
    if (snapshot.empty) break

    for (const document of snapshot.docs) {
      const recordData = (document.get("recordData") ?? {}) as Record<string, unknown>
      const numbers: AuditReport["numbers"] = []
      for (const field of NUMBER_FIELDS) {
        const stored = parseStoredNumber(recordData[field])
        if (stored) {
          numbers.push({ field, value: String(recordData[field]).trim(), ...stored })
        }
      }
      reports.push({
        id: document.id,
        nomorLaporan: String(document.get("nomorLaporan") ?? ""),
        recordType: String(document.get("recordType") ?? ""),
        createdAtMillis: toMillis(document.get("createdAt")),
        sheetRowNumber: Number.isFinite(Number(document.get("sheetRowNumber")))
          ? Number(document.get("sheetRowNumber"))
          : null,
        syncStatus: String(document.get("syncStatus") ?? ""),
        numbers,
      })
    }
    cursor = snapshot.docs[snapshot.docs.length - 1]!
  }

  // --- Duplikat & nomor tidak terbaca --------------------------------------
  const byNumber = new Map<string, Array<{ report: AuditReport; value: string }>>()
  for (const report of reports) {
    for (const number of report.numbers) {
      const key = numberIdentity(number, number.value)
      const holders = byNumber.get(key) ?? []
      holders.push({ report, value: number.value })
      byNumber.set(key, holders)
    }
  }

  const duplicates = [...byNumber.entries()].filter(([, holders]) => holders.length > 1)
  const missingNumbers = reports.filter((report) => report.numbers.length === 0 && report.recordType !== "")
  const legacyWithoutNumber = reports.filter((report) => report.numbers.length === 0 && report.recordType === "")

  // --- Counter --------------------------------------------------------------
  const maxStored = new Map<string, number>()
  for (const report of reports) {
    for (const number of report.numbers) {
      maxStored.set(number.prefix, Math.max(maxStored.get(number.prefix) ?? 0, number.sequence))
    }
  }

  const counterSnapshot = await countersRef.get()
  const counterRows: Array<{ prefix: string; current: number; target: number; status: string }> = []
  for (const document of counterSnapshot.docs) {
    if (!CANONICAL_PREFIX.test(document.id)) continue
    const current = Number(document.get("value") ?? 0)
    const highest = maxStored.get(document.id) ?? 0
    const target = highest > 0 ? highest + 1 : 1
    counterRows.push({
      prefix: document.id,
      current: Number.isSafeInteger(current) ? current : 0,
      target,
      status: current === target ? "ok" : "SELISIH",
    })
  }
  for (const [prefix, highest] of maxStored) {
    if (counterSnapshot.docs.some((document) => document.id === prefix)) continue
    if (!CANONICAL_PREFIX.test(prefix)) continue
    counterRows.push({ prefix, current: 0, target: highest + 1, status: "TIDAK ADA" })
  }
  counterRows.sort((a, b) => a.prefix.localeCompare(b.prefix))

  // --- Bandingkan dengan Sheet ---------------------------------------------
  const parsed = JSON.parse(raw) as { client_email: string; private_key: string }
  const auth = new google.auth.JWT({
    email: parsed.client_email,
    key: parsed.private_key.replace(/\\n/g, "\n"),
    scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
  })
  const sheetIndexes = await readSheetIndex(auth)
  const sheetsByTab = new Map(sheetIndexes.map((index) => [index.tab, index]))
  const reportIds = new Set(reports.map((report) => report.id))

  const missingInSheet: Array<{ report: AuditReport; tab: SheetTitle; number: string }> = []
  const reportsPerTab = new Map<SheetTitle, number>()

  for (const report of [...reports].sort((a, b) => a.createdAtMillis - b.createdAtMillis)) {
    const syncReport: SyncReport = {
      id: report.id,
      nomorLaporan: report.nomorLaporan,
      recordType: report.recordType,
      recordData: Object.fromEntries(report.numbers.map((number) => [number.field, number.value])),
    }
    const tab = sheetForRecordType(report.recordType)
    const index = sheetsByTab.get(tab)
    if (!index) continue
    reportsPerTab.set(tab, (reportsPerTab.get(tab) ?? 0) + 1)

    if (index.ids.has(report.id)) continue
    const number = sheetDocumentNumber(tab, syncReport)
    const remaining = index.numbers.get(number) ?? 0
    if (number && remaining > 0) {
      // Baris lama tanpa ID masih cocok lewat nomor; hitung sekali saja.
      index.numbers.set(number, remaining - 1)
      continue
    }
    missingInSheet.push({ report, tab, number })
  }

  // --- Laporan --------------------------------------------------------------
  console.log(`Laporan: ${reports.length}; tab Sheet: ${sheetIndexes.map((index) => `${index.tab}=${index.totalRows}`).join(", ")}`)
  console.log("")
  console.log(`DUPLIKAT: ${duplicates.length}`)
  for (const [key, holders] of duplicates) {
    console.log(`  ${key}`)
    for (const holder of holders) {
      console.log(
        `    ${holder.report.id}  ${holder.value}  `
        + `created ${holder.report.createdAtMillis > 0 ? new Date(holder.report.createdAtMillis).toISOString() : "-"}  `
        + `sheetRow ${holder.report.sheetRowNumber ?? "-"}`
      )
    }
  }

  console.log("")
  console.log(`TANPA NOMOR: ${missingNumbers.length}`)
  for (const report of missingNumbers) {
    console.log(`  ${report.id}  recordType=${report.recordType || "-"}  sync=${report.syncStatus || "-"}`)
  }
  if (legacyWithoutNumber.length > 0) {
    console.log(`Laporan legacy tanpa nomor (sebelum skema nomor): ${legacyWithoutNumber.length}`)
    for (const report of legacyWithoutNumber) {
      console.log(`  ${report.id}  ${report.nomorLaporan || "-"}`)
    }
  }

  console.log("")
  console.log(`LAPORAN TIDAK ADA DI SHEET: ${missingInSheet.length}`)
  for (const item of missingInSheet) {
    console.log(`  ${item.report.id}  ${item.number || "(tanpa nomor)"}  tab ${item.tab}`)
  }

  console.log("")
  console.log("BARIS SHEET TANPA ID (akan diberi ID saat sync):")
  for (const index of sheetIndexes) {
    console.log(
      `  ${index.tab.padEnd(8)} baris=${String(index.totalRows).padStart(3)}  `
      + `tanpaID=${String(index.rowsWithoutId).padStart(3)}  laporan=${reportsPerTab.get(index.tab) ?? 0}`
    )
  }

  console.log("")
  console.log("COUNTER:")
  console.log("prefix                 current   target   status")
  for (const row of counterRows) {
    console.log(
      `${row.prefix.padEnd(21)} ${String(row.current).padStart(7)}   ${String(row.target).padStart(6)}   ${row.status}`
    )
  }

  const problems = duplicates.length
    + missingNumbers.length
    + missingInSheet.length
    + counterRows.filter((row) => row.status !== "ok").length

  console.log("")
  console.log(`Total temuan: ${problems}`)
  if (strict && problems > 0) process.exitCode = 1
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
