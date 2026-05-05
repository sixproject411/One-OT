import { readFileSync } from "node:fs"
import path from "node:path"
import { getApp, getApps, initializeApp } from "firebase/app"
import { getFirestore } from "firebase/firestore"

import { seedQuickAttendanceMasterData } from "../lib/firebase/seed-quick-attendance"

const PROJECT_ID = "quick-attendance"
const ADMIN_EMAIL = "iwan.dwp@gmail.com"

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
      const unquoted = valueRaw.replace(/^['"]|['"]$/g, "")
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

async function seed() {
  console.log("🚀 Seeding Quick Attendance master data...")
  console.log(`📁 Project: ${PROJECT_ID}`)

  const result = await seedQuickAttendanceMasterData(db, PROJECT_ID, ADMIN_EMAIL)

  if (!result.success) {
    console.error("❌ Seed gagal:")
    console.error(`   ${result.error ?? result.message}`)
    process.exit(1)
  }

  console.log("✅ Seed berhasil")
  console.log(`   ${result.message}`)
}

seed().catch((error) => {
  console.error("❌ Unexpected seed error:")
  console.error(error)
  process.exit(1)
})
