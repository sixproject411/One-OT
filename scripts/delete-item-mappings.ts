import { readFileSync } from "node:fs"
import path from "node:path"
import { getApp, getApps, initializeApp } from "firebase/app"
import { collection, deleteDoc, getDocs, writeBatch } from "firebase/firestore"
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
// CLI
// ---------------------------------------------------------------------------
function parseCliOptions(): { projectIdFilter: string | null; dryRun: boolean } {
  const args = process.argv.slice(2)
  let projectIdFilter: string | null = null
  let dryRun = false
  for (const arg of args) {
    if (arg.startsWith("--project=")) {
      projectIdFilter = arg.replace("--project=", "").trim() || null
    } else if (arg === "--dry-run") {
      dryRun = true
    }
  }
  return { projectIdFilter, dryRun }
}

async function getAllProjectIds(projectIdFilter: string | null): Promise<string[]> {
  if (projectIdFilter) return [projectIdFilter]
  const snap = await getDocs(collection(db, "projects"))
  return snap.docs.map((d) => d.id)
}

async function deleteAllMappings(projectId: string, dryRun: boolean): Promise<number> {
  const colRef = collection(db, "projects", projectId, "productionFlowItemMappingsByLine")
  const snap = await getDocs(colRef)
  if (snap.empty) return 0

  if (dryRun) {
    console.log(`  [dry-run] Would delete ${snap.docs.length} mappings`)
    return snap.docs.length
  }

  const CHUNK = 450
  const docs = snap.docs
  for (let i = 0; i < docs.length; i += CHUNK) {
    const batch = writeBatch(db)
    docs.slice(i, i + CHUNK).forEach((d) => batch.delete(d.ref))
    await batch.commit()
  }
  return docs.length
}

async function run(): Promise<void> {
  const { projectIdFilter, dryRun } = parseCliOptions()
  console.log("Delete Item Mappings (clean slate)")
  console.log(`  Project filter : ${projectIdFilter ?? "ALL"}`)
  console.log(`  Dry run        : ${dryRun ? "YA (tidak ada yang dihapus)" : "TIDAK (data AKAN dihapus)"}`)

  if (!dryRun) {
    console.log("\nWARNING: Semua mapping akan dihapus permanen!")
    console.log("Tekan Ctrl+C dalam 3 detik untuk batal...")
    await new Promise((resolve) => setTimeout(resolve, 3000))
  }

  const projectIds = await getAllProjectIds(projectIdFilter)
  if (projectIds.length === 0) {
    console.log("\nTidak ada project ditemukan.")
    return
  }

  let totalDeleted = 0
  for (const pid of projectIds) {
    const colRef = collection(db, "projects", pid, "productionFlowItemMappingsByLine")
    const snap = await getDocs(colRef)
    if (snap.empty) {
      console.log(`\nProject ${pid}: tidak ada mapping`)
      continue
    }
    console.log(`\nProject ${pid}: ${snap.docs.length} mapping ditemukan`)
    const deleted = await deleteAllMappings(pid, dryRun)
    totalDeleted += deleted
    if (!dryRun) console.log(`  Deleted: ${deleted}`)
  }

  console.log(`\nTotal mapping ${dryRun ? "yang akan dihapus" : "dihapus"}: ${totalDeleted}`)
  console.log("Selesai.")
}

run().catch((error) => {
  console.error("Script gagal:", error)
  process.exit(1)
})
