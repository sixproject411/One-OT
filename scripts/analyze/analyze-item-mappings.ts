import { readFileSync } from "node:fs"
import path from "node:path"
import { getApp, getApps, initializeApp } from "firebase/app"
import { collection, getDocs, orderBy, query } from "firebase/firestore"
import { getFirestore } from "firebase/firestore"

// ---------------------------------------------------------------------------
// Env loader
// ---------------------------------------------------------------------------
function loadEnvFile(fileName: string): void {
  const filePath = path.join(process.cwd(), fileName)
  try {
    const raw = readFileSync(filePath, "utf8")
    raw.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith("#")) return
      const separatorIndex = trimmed.indexOf("=")
      if (separatorIndex <= 0) return
      const key = trimmed.slice(0, separatorIndex).trim()
      const valueRaw = trimmed.slice(separatorIndex + 1).trim()
      const unquoted = valueRaw.replace(/^['\"]|['\"]$/g, "")
      if (!process.env[key]) process.env[key] = unquoted
    })
  } catch {
    // ignore missing env file
  }
}

loadEnvFile(".env")
loadEnvFile(".env.local")

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
}

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp()
const db = getFirestore(app)

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface CliOptions {
  projectIdFilter: string | null
  monthFilter: string | null
}

interface ProductionItem {
  itemNo: string
  item: string
  lines?: string[]
}

interface MappingDoc {
  id: string
  lineCode: string
  rpItemNo: string
  rpItemName: string
  rpAwalItemNo: string
  rpAwalItemName: string
  lhpItemNo: string
  lhpItemName: string
  createdAt: Date | null
}

interface MonthItems {
  monthKey: string
  rp: ProductionItem[]
  rpAwal: ProductionItem[]
  lhp: ProductionItem[]
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function parseCliOptions(): CliOptions {
  const args = process.argv.slice(2)
  let projectIdFilter: string | null = null
  let monthFilter: string | null = null
  for (const arg of args) {
    if (arg.startsWith("--project=")) {
      projectIdFilter = arg.replace("--project=", "").trim() || null
    } else if (arg.startsWith("--month=")) {
      monthFilter = arg.replace("--month=", "").trim() || null
    }
  }
  return { projectIdFilter, monthFilter }
}

function toCreatedAtMonth(date: Date | null): string {
  if (!date) return "unknown"
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  return `${y}-${m}`
}

function toFirestoreDate(raw: unknown): Date | null {
  if (!raw) return null
  if (raw instanceof Date) return raw
  if (typeof raw === "object" && raw !== null && "toDate" in raw) {
    return (raw as { toDate: () => Date }).toDate()
  }
  return null
}

function parseItemsField(raw: unknown): ProductionItem[] {
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw
    if (!Array.isArray(parsed)) return []
    return parsed.map((item: Record<string, unknown>) => ({
      itemNo: String(item.itemNo ?? item.item_no ?? ""),
      item: String(item.item ?? item.itemName ?? ""),
      lines: Array.isArray(item.lines) ? item.lines.map(String) : [],
    }))
  } catch {
    return []
  }
}

function printSeparator(char = "-", width = 72): void {
  console.log(char.repeat(width))
}

// ---------------------------------------------------------------------------
// Fetch helpers
// ---------------------------------------------------------------------------
async function getAllProjectIds(projectIdFilter: string | null): Promise<string[]> {
  if (projectIdFilter) return [projectIdFilter]
  const snap = await getDocs(collection(db, "projects"))
  return snap.docs.map((d) => d.id)
}

async function getMappings(projectId: string): Promise<MappingDoc[]> {
  const colRef = collection(db, "projects", projectId, "productionFlowItemMappingsByLine")
  const q = query(colRef, orderBy("createdAt", "asc"))
  const snap = await getDocs(q)
  return snap.docs.map((d) => {
    const data = d.data() as Record<string, unknown>
    return {
      id: d.id,
      lineCode: String(data.lineCode ?? ""),
      rpItemNo: String(data.rpItemNo ?? ""),
      rpItemName: String(data.rpItemName ?? ""),
      rpAwalItemNo: String(data.rpAwalItemNo ?? ""),
      rpAwalItemName: String(data.rpAwalItemName ?? ""),
      lhpItemNo: String(data.lhpItemNo ?? ""),
      lhpItemName: String(data.lhpItemName ?? ""),
      createdAt: toFirestoreDate(data.createdAt),
    }
  })
}

async function getMonthItems(
  projectId: string,
  monthFilter: string | null,
): Promise<MonthItems[]> {
  const ITEM_COLLECTIONS = [
    { key: "rp" as const, colName: "productionFlowRpWaferItems" },
    { key: "rpAwal" as const, colName: "productionFlowRpWaferAwalItems" },
    { key: "lhp" as const, colName: "productionFlowLhpInputFgItems" },
  ]

  const monthMap: Map<string, { rp: ProductionItem[]; rpAwal: ProductionItem[]; lhp: ProductionItem[] }> = new Map()

  for (const { key, colName } of ITEM_COLLECTIONS) {
    const colRef = collection(db, "projects", projectId, colName)
    const snap = await getDocs(colRef)
    for (const docSnap of snap.docs) {
      const monthKey = docSnap.id
      if (monthKey === "latest") continue
      if (monthFilter && monthKey !== monthFilter) continue
      const data = docSnap.data() as Record<string, unknown>
      const items = parseItemsField(data.items)
      if (!monthMap.has(monthKey)) {
        monthMap.set(monthKey, { rp: [], rpAwal: [], lhp: [] })
      }
      monthMap.get(monthKey)![key] = items
    }
  }

  return Array.from(monthMap.entries())
    .map(([monthKey, data]) => ({ monthKey, ...data }))
    .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
}

// ---------------------------------------------------------------------------
// Matching logic
// ---------------------------------------------------------------------------
interface MatchResult {
  rpItemNo: string
  rpItemName: string
  rpLines: string[]
  rpAwalItemNo: string
  rpAwalItemName: string
  rpAwalLines: string[]
  lhpItemNo: string
  lhpItemName: string
  lhpLines: string[]
  mappingId: string | null
  lineCode: string
  matchType: "full" | "partial-rp" | "partial-lhp" | "none"
}

function buildMatchResults(
  monthItems: MonthItems,
  mappings: MappingDoc[],
): {
  matched: MatchResult[]
  unmatchedRp: ProductionItem[]
  unmatchedRpAwal: ProductionItem[]
  unmatchedLhp: ProductionItem[]
} {
  // Build lookup sets from mappings
  const mappingByRp = new Map<string, MappingDoc>()
  const mappingByLhp = new Map<string, MappingDoc>()
  for (const m of mappings) {
    if (m.rpItemNo) mappingByRp.set(m.rpItemNo, m)
    if (m.lhpItemNo) mappingByLhp.set(m.lhpItemNo, m)
  }

  const matched: MatchResult[] = []
  const usedRpAwalNos = new Set<string>()
  const usedLhpNos = new Set<string>()

  // For each RP item, find mapping
  for (const rpItem of monthItems.rp) {
    const mapping = mappingByRp.get(rpItem.itemNo)
    if (!mapping) continue

    const rpAwalItem = monthItems.rpAwal.find((a) => a.itemNo === mapping.rpAwalItemNo) ?? null
    const lhpItem = monthItems.lhp.find((l) => l.itemNo === mapping.lhpItemNo) ?? null

    if (rpAwalItem) usedRpAwalNos.add(rpAwalItem.itemNo)
    if (lhpItem) usedLhpNos.add(lhpItem.itemNo)

    let matchType: MatchResult["matchType"] = "none"
    if (rpAwalItem && lhpItem) matchType = "full"
    else if (rpAwalItem || lhpItem) matchType = "partial-rp"

    matched.push({
      rpItemNo: rpItem.itemNo,
      rpItemName: rpItem.item,
      rpLines: rpItem.lines ?? [],
      rpAwalItemNo: rpAwalItem?.itemNo ?? mapping.rpAwalItemNo,
      rpAwalItemName: rpAwalItem?.item ?? mapping.rpAwalItemName,
      rpAwalLines: rpAwalItem?.lines ?? [],
      lhpItemNo: lhpItem?.itemNo ?? mapping.lhpItemNo,
      lhpItemName: lhpItem?.item ?? mapping.lhpItemName,
      lhpLines: lhpItem?.lines ?? [],
      mappingId: mapping.id,
      lineCode: mapping.lineCode,
      matchType,
    })
  }

  // LHP items matched via mapping but not covered by RP (LHP-only mappings)
  for (const lhpItem of monthItems.lhp) {
    if (usedLhpNos.has(lhpItem.itemNo)) continue
    const mapping = mappingByLhp.get(lhpItem.itemNo)
    if (!mapping) continue
    usedLhpNos.add(lhpItem.itemNo)

    matched.push({
      rpItemNo: mapping.rpItemNo,
      rpItemName: mapping.rpItemName,
      rpLines: [],
      rpAwalItemNo: mapping.rpAwalItemNo,
      rpAwalItemName: mapping.rpAwalItemName,
      rpAwalLines: [],
      lhpItemNo: lhpItem.itemNo,
      lhpItemName: lhpItem.item,
      lhpLines: lhpItem.lines ?? [],
      mappingId: mapping.id,
      lineCode: mapping.lineCode,
      matchType: "partial-lhp",
    })
  }

  const matchedRpNos = new Set(matched.map((m) => m.rpItemNo).filter(Boolean))
  const unmatchedRp = monthItems.rp.filter((i) => !matchedRpNos.has(i.itemNo))
  const unmatchedRpAwal = monthItems.rpAwal.filter((i) => !usedRpAwalNos.has(i.itemNo))
  const unmatchedLhp = monthItems.lhp.filter((i) => !usedLhpNos.has(i.itemNo))

  return { matched, unmatchedRp, unmatchedRpAwal, unmatchedLhp }
}

// ---------------------------------------------------------------------------
// Report per month
// ---------------------------------------------------------------------------
function printMonthDetail(monthItems: MonthItems, mappings: MappingDoc[]): void {
  const { monthKey, rp, rpAwal, lhp } = monthItems
  printSeparator("-")
  console.log(`Bulan: ${monthKey}  |  RP Update: ${rp.length} item  |  RP Awal: ${rpAwal.length} item  |  LHP: ${lhp.length} item`)
  printSeparator("-")

  if (rp.length === 0 && rpAwal.length === 0 && lhp.length === 0) {
    console.log("  (tidak ada item)")
    return
  }

  const { matched, unmatchedRp, unmatchedRpAwal, unmatchedLhp } = buildMatchResults(monthItems, mappings)

  // ---- Matched items ----
  const fullMatch = matched.filter((m) => m.matchType === "full")
  const partialMatch = matched.filter((m) => m.matchType !== "full")

  console.log(`\n  MATCHED: ${matched.length} (full: ${fullMatch.length}, partial: ${partialMatch.length})`)
  if (matched.length > 0) {
    console.log(
      "  " +
        "Line".padEnd(6) +
        "RP ItemNo".padEnd(22) +
        "RP Awal ItemNo".padEnd(22) +
        "LHP ItemNo".padEnd(22) +
        "Status",
    )
    console.log("  " + "-".repeat(90))
    for (const m of matched) {
      const rpNo = m.rpItemNo ? m.rpItemNo.padEnd(22) : "(none)".padEnd(22)
      const rpaNo = m.rpAwalItemNo ? m.rpAwalItemNo.padEnd(22) : "(none)".padEnd(22)
      const lhpNo = m.lhpItemNo ? m.lhpItemNo.padEnd(22) : "(none)".padEnd(22)
      const status = m.matchType === "full" ? "FULL" : m.matchType === "partial-rp" ? "PARTIAL(RP)" : "PARTIAL(LHP)"
      console.log(`  ${("Line " + m.lineCode).padEnd(6)}  ${rpNo}${rpaNo}${lhpNo}${status}`)
    }
  }

  // ---- Unmatched RP ----
  if (unmatchedRp.length > 0) {
    console.log(`\n  UNMATCHED RP Update (${unmatchedRp.length} item):`)
    for (const item of unmatchedRp) {
      const lines = item.lines?.join(", ") ?? ""
      console.log(`    ${item.itemNo.padEnd(22)} ${item.item.padEnd(40)} lines:[${lines}]`)
    }
  }

  // ---- Unmatched RP Awal ----
  if (unmatchedRpAwal.length > 0) {
    console.log(`\n  UNMATCHED RP Awal (${unmatchedRpAwal.length} item):`)
    for (const item of unmatchedRpAwal) {
      const lines = item.lines?.join(", ") ?? ""
      console.log(`    ${item.itemNo.padEnd(22)} ${item.item.padEnd(40)} lines:[${lines}]`)
    }
  }

  // ---- Unmatched LHP ----
  if (unmatchedLhp.length > 0) {
    console.log(`\n  UNMATCHED LHP (${unmatchedLhp.length} item):`)
    for (const item of unmatchedLhp) {
      const lines = item.lines?.join(", ") ?? ""
      console.log(`    ${item.itemNo.padEnd(22)} ${item.item.padEnd(40)} lines:[${lines}]`)
    }
  }
}

// ---------------------------------------------------------------------------
// Main project analysis
// ---------------------------------------------------------------------------
async function analyzeProject(
  projectId: string,
  monthFilter: string | null,
): Promise<void> {
  printSeparator("=")
  console.log(`PROJECT: ${projectId}`)
  printSeparator("=")

  const [mappings, allMonthItems] = await Promise.all([
    getMappings(projectId),
    getMonthItems(projectId, monthFilter),
  ])

  // Summary header
  console.log(`\nTotal mappings (global): ${mappings.length}`)

  if (mappings.length > 0) {
    // Group mappings by createdAt month for info
    const byCreatedMonth: Map<string, number> = new Map()
    for (const m of mappings) {
      const mk = toCreatedAtMonth(m.createdAt)
      byCreatedMonth.set(mk, (byCreatedMonth.get(mk) ?? 0) + 1)
    }
    const sorted = Array.from(byCreatedMonth.entries()).sort((a, b) => a[0].localeCompare(b[0]))
    console.log("  Distribusi createdAt: " + sorted.map(([mk, c]) => `${mk}:${c}`).join("  |  "))
  }

  if (allMonthItems.length === 0) {
    console.log("\nTidak ada item data per bulan.")
    return
  }

  // Summary table
  console.log(`\nSummary per bulan:`)
  console.log(
    "  " +
      "Bulan".padEnd(12) +
      "RP Update".padStart(12) +
      "RP Awal".padStart(10) +
      "LHP".padStart(8) +
      "Matched".padStart(10) +
      "Unmatched-RP".padStart(14) +
      "Unmatched-LHP".padStart(15),
  )
  printSeparator("-", 85)

  for (const mi of allMonthItems) {
    const { matched, unmatchedRp, unmatchedLhp } = buildMatchResults(mi, mappings)
    console.log(
      "  " +
        mi.monthKey.padEnd(12) +
        String(mi.rp.length).padStart(12) +
        String(mi.rpAwal.length).padStart(10) +
        String(mi.lhp.length).padStart(8) +
        String(matched.length).padStart(10) +
        String(unmatchedRp.length).padStart(14) +
        String(unmatchedLhp.length).padStart(15),
    )
  }

  // Detail per bulan
  console.log("\n")
  for (const mi of allMonthItems) {
    printMonthDetail(mi, mappings)
    console.log()
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function run(): Promise<void> {
  const options = parseCliOptions()
  console.log("Analyze Item Mappings")
  console.log(`  Project filter : ${options.projectIdFilter ?? "ALL"}`)
  console.log(`  Month filter   : ${options.monthFilter ?? "ALL"}`)

  const projectIds = await getAllProjectIds(options.projectIdFilter)
  if (projectIds.length === 0) {
    console.log("\nTidak ada project ditemukan.")
    return
  }

  // Only analyze projects that might have data (skip others)
  console.log(`\nTotal project: ${projectIds.length}`)

  for (const pid of projectIds) {
    await analyzeProject(pid, options.monthFilter)
    console.log()
  }

  console.log("Selesai.")
}

run().catch((error) => {
  console.error("Script gagal:", error)
  process.exit(1)
})
