/**
 * scripts/migrate-daily-report-draft.ts
 *
 * Migrates the legacy global "latest" daily report draft document to per-monthKey documents.
 *
 * Usage:
 *   tsx scripts/migrate-daily-report-draft.ts
 *   tsx scripts/migrate-daily-report-draft.ts --project=my-project-id
 *   tsx scripts/migrate-daily-report-draft.ts --dry-run
 *
 * What it does:
 *   1. For each project (or the specified --project), reads the "latest" draft doc
 *   2. Derives the monthKey from the doc's "updatedAt" timestamp
 *   3. Writes the draft data to the per-monthKey doc (if not already present)
 *   4. Deletes the "latest" doc (unless --dry-run)
 */

import { readFileSync } from "node:fs"
import path from "node:path"
import { getApp, getApps, initializeApp } from "firebase/app"
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
} from "firebase/firestore"
import { getFirestore } from "firebase/firestore"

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

const DRAFT_COLLECTION = "productionFlowDailyReportDraft"
const DRAFT_LEGACY_DOC_ID = "latest"

const args = process.argv.slice(2)
const projectArgRaw = args.find((a) => a.startsWith("--project="))
const projectArgValue = projectArgRaw ? projectArgRaw.split("=")[1] : null
const isDryRun = args.includes("--dry-run")

function toMonthKey(rawTimestamp: unknown): string | null {
  if (!rawTimestamp || typeof rawTimestamp !== "object") return null
  if (!("toDate" in rawTimestamp)) return null
  const date = (rawTimestamp as { toDate: () => Date }).toDate()
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  return `${y}-${m}`
}

async function getProjectIds(): Promise<string[]> {
  if (projectArgValue) return [projectArgValue]
  const snap = await getDocs(collection(db, "projects"))
  return snap.docs.map((d) => d.id)
}

async function migrateDraftForProject(projectId: string): Promise<void> {
  console.log(`\n  Project: ${projectId}`)

  const legacyRef = doc(db, "projects", projectId, DRAFT_COLLECTION, DRAFT_LEGACY_DOC_ID)
  const legacySnap = await getDoc(legacyRef)

  if (!legacySnap.exists()) {
    console.log(`    No "latest" draft found — skipping.`)
    return
  }

  const data = legacySnap.data() as Record<string, unknown>
  const monthKey = toMonthKey(data.updatedAt)

  if (!monthKey) {
    console.log(`    "latest" draft exists but has no updatedAt timestamp — cannot derive monthKey.`)
    console.log(`    You may need to manually assign a monthKey and delete the "latest" doc.`)
    return
  }

  console.log(`    Found "latest" draft. updatedAt monthKey = ${monthKey}`)

  const targetRef = doc(db, "projects", projectId, DRAFT_COLLECTION, monthKey)
  const targetSnap = await getDoc(targetRef)

  if (targetSnap.exists()) {
    console.log(`    Target doc "${monthKey}" already exists — will NOT overwrite.`)
    if (!isDryRun) {
      await deleteDoc(legacyRef)
      console.log(`    Deleted "latest" draft (target already had data).`)
    } else {
      console.log(`    [dry-run] Would delete "latest" draft.`)
    }
    return
  }

  if (isDryRun) {
    console.log(`    [dry-run] Would copy "latest" → "${monthKey}" and delete "latest".`)
    return
  }

  await setDoc(targetRef, data)
  console.log(`    Copied "latest" → "${monthKey}".`)

  await deleteDoc(legacyRef)
  console.log(`    Deleted "latest" draft.`)
}

async function main() {
  console.log("=== Daily Report Draft Migration ===")
  console.log(`Mode: ${isDryRun ? "DRY RUN" : "LIVE"}`)

  if (!firebaseConfig.projectId) {
    console.error("ERROR: Firebase project ID not found. Check .env.local")
    process.exit(1)
  }

  const projectIds = await getProjectIds()
  console.log(`\nProjects to process: ${projectIds.join(", ") || "(none)"}`)

  for (const projectId of projectIds) {
    await migrateDraftForProject(projectId)
  }

  console.log("\n=== Done ===")
}

main().catch((err) => {
  console.error("Fatal error:", err)
  process.exit(1)
})
