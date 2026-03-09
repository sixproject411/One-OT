import { collection, doc, getDoc, getDocs, serverTimestamp, setDoc } from "firebase/firestore"

import { sanitizeMonthKey } from "@/features/production-flow/data/month-key-utils"
import { db } from "@/lib/firebase/config"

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
