/**
 * Backfill storageState untuk lampiran laporan teknik lama dan menghitung
 * pemakaian awal. Dry-run adalah default; tulis dengan --apply.
 *
 *   pnpm tsx scripts/backfill-laporan-teknik-storage.ts
 *   pnpm tsx scripts/backfill-laporan-teknik-storage.ts --apply
 */

import { readFileSync } from "node:fs"
import path from "node:path"
import { getApps, initializeApp, cert } from "firebase-admin/app"
import { getFirestore, type QueryDocumentSnapshot } from "firebase-admin/firestore"

function loadEnvFile(fileName: string): void {
  try {
    const raw = readFileSync(path.join(process.cwd(), fileName), "utf8")
    raw.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith("#")) return
      const separator = trimmed.indexOf("=")
      if (separator <= 0) return
      const key = trimmed.slice(0, separator).trim()
      const value = trimmed.slice(separator + 1).trim().replace(/^['\"]|['\"]$/g, "")
      if (!process.env[key]) process.env[key] = value
    })
  } catch {
    // env file opsional
  }
}

loadEnvFile(".env")
loadEnvFile(".env.local")

const apply = process.argv.includes("--apply")

async function main() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY || process.env.GOOGLE_SERVICE_ACCOUNT_JSON
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT_KEY / GOOGLE_SERVICE_ACCOUNT_JSON belum dikonfigurasi.")
  const app = getApps().length > 0 ? getApps()[0]! : initializeApp({ credential: cert(JSON.parse(raw)) })
  const db = getFirestore(app)
  const reports = db.collection("projects").doc("input-laporan-teknik").collection("reports")

  const budgetBytes = Number(process.env.LAPORAN_STORAGE_BUDGET_BYTES) > 0
    ? Number(process.env.LAPORAN_STORAGE_BUDGET_BYTES)
    : 800_000_000

  let scanned = 0
  let attachments = 0
  let patched = 0
  let totalBytes = 0
  let cursor: QueryDocumentSnapshot | null = null

  while (true) {
    let pageQuery = reports.orderBy("__name__").limit(400)
    if (cursor) pageQuery = pageQuery.startAfter(cursor)
    const snapshot = await pageQuery.get()
    if (snapshot.empty) break

    for (const document of snapshot.docs) {
      const data = document.data()
      const items = data.attachments
      if (!Array.isArray(items)) continue
      let hasChange = false
      const next = items.map((item: Record<string, unknown>) => {
        attachments += 1
        if (item.storageState === "archived") return item
        const size = Number.isFinite(item.size) ? Number(item.size) : 0
        totalBytes += size
        if (item.storageState === "hot") return item
        hasChange = true
        patched += 1
        return { ...item, storageState: "hot" }
      })
      if (hasChange && apply) {
        await document.ref.update({ attachments: next })
      }
    }

    scanned += snapshot.size
    cursor = snapshot.docs[snapshot.docs.length - 1] ?? null
    if (snapshot.size < 400) break
  }

  const status = {
    totalBytes,
    budgetBytes,
    highWaterBytes: Math.round(budgetBytes * 0.85),
    lowWaterBytes: Math.round(budgetBytes * 0.7),
    archivedCount: 0,
    skippedCount: 0,
    scannedReports: scanned,
    lastRunAt: new Date().toISOString(),
    ok: true,
  }

  if (apply) {
    await db
      .collection("projects")
      .doc("input-laporan-teknik")
      .collection("meta")
      .doc("storage-usage")
      .set(status, { merge: true })
  }

  console.log(JSON.stringify({ mode: apply ? "apply" : "dry-run", scannedReports: scanned, attachments, patched, totalBytes, status }, null, 2))
}

main().catch((error) => {
  console.error("backfill gagal:", error)
  process.exitCode = 1
})
