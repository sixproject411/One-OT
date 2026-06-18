import { readFileSync } from "node:fs"
import path from "node:path"
import { getApp, getApps, initializeApp } from "firebase/app"
import { collection, doc, getDoc, getDocs, serverTimestamp, setDoc } from "firebase/firestore"
import { getFirestore } from "firebase/firestore"

import { sanitizeMonthKey } from "@/features/production-flow/data/shared/month-key-utils"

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

interface DatasetConfig {
  label: string
  collectionName: string
}

const DATASETS: DatasetConfig[] = [
  { label: "RP Update", collectionName: "productionFlowRpWafer" },
  { label: "RP Awal", collectionName: "productionFlowRpWaferAwal" },
  { label: "LHP Input FG", collectionName: "productionFlowLhpInputFg" },
  { label: "EEPE", collectionName: "productionFlowEepePershiftMonthly" },
  { label: "EEPE Manual", collectionName: "productionFlowEepeManualMonthly" },
  { label: "BP Rekap BS", collectionName: "productionFlowBpRekapBs" },
  { label: "RP Items", collectionName: "productionFlowRpWaferItems" },
  { label: "RP Awal Items", collectionName: "productionFlowRpWaferAwalItems" },
  { label: "LHP Items", collectionName: "productionFlowLhpInputFgItems" },
]

interface CliOptions {
  force: boolean
  projectId: string | null
}

function parseCliOptions(): CliOptions {
  const args = process.argv.slice(2)
  let force = false
  let projectId: string | null = null

  args.forEach((arg) => {
    if (arg === "--force") {
      force = true
      return
    }
    if (arg.startsWith("--project=")) {
      projectId = arg.replace("--project=", "").trim() || null
    }
  })

  return { force, projectId }
}

async function resolveProjectIds(projectIdFilter: string | null): Promise<string[]> {
  if (projectIdFilter) return [projectIdFilter]

  const snapshot = await getDocs(collection(db, "projects"))
  return snapshot.docs.map((projectDoc) => projectDoc.id)
}

async function migrateDataset(projectId: string, dataset: DatasetConfig, force: boolean): Promise<"migrated" | "skipped" | "invalid-month" | "missing-latest"> {
  const latestRef = doc(db, "projects", projectId, dataset.collectionName, "latest")
  const latestSnapshot = await getDoc(latestRef)
  if (!latestSnapshot.exists()) return "missing-latest"

  const latestData = latestSnapshot.data()
  const monthKey = sanitizeMonthKey(latestData?.metadata?.monthKey)
  if (!monthKey) return "invalid-month"

  const monthRef = doc(db, "projects", projectId, dataset.collectionName, monthKey)
  const monthSnapshot = await getDoc(monthRef)
  if (monthSnapshot.exists() && !force) return "skipped"

  await setDoc(
    monthRef,
    {
      ...latestData,
      metadata: {
        ...(latestData?.metadata ?? {}),
        monthKey,
      },
      migratedFromLatestAt: serverTimestamp(),
    },
    { merge: true },
  )

  return "migrated"
}

async function run(): Promise<void> {
  const options = parseCliOptions()
  const projectIds = await resolveProjectIds(options.projectId)

  if (projectIds.length === 0) {
    console.log("Tidak ada project untuk dimigrasikan.")
    return
  }

  console.log("Memulai migrasi latest -> monthKey")
  console.log(`Target project: ${options.projectId ?? "ALL"}`)
  console.log(`Force overwrite: ${options.force ? "YA" : "TIDAK"}`)

  let migrated = 0
  let skipped = 0
  let invalidMonth = 0
  let missingLatest = 0

  for (const projectId of projectIds) {
    console.log(`\nProject: ${projectId}`)

    for (const dataset of DATASETS) {
      const result = await migrateDataset(projectId, dataset, options.force)
      if (result === "migrated") {
        migrated += 1
        console.log(`  [migrated] ${dataset.label}`)
      } else if (result === "skipped") {
        skipped += 1
        console.log(`  [skipped] ${dataset.label}: already exists (use --force to overwrite)`)
      } else if (result === "invalid-month") {
        invalidMonth += 1
        console.log(`  [invalid-month] ${dataset.label}: invalid monthKey on latest doc`)
      } else {
        missingLatest += 1
        console.log(`  [missing-latest] ${dataset.label}: latest doc not found`)
      }
    }
  }

  console.log("\nRingkasan migrasi")
  console.log(`  Migrated     : ${migrated}`)
  console.log(`  Skipped      : ${skipped}`)
  console.log(`  Invalid month: ${invalidMonth}`)
  console.log(`  Missing latest: ${missingLatest}`)
}

run().catch((error) => {
  console.error("Migrasi gagal:", error)
  process.exit(1)
})
