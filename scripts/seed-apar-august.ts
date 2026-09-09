import { readFileSync } from "node:fs"
import path from "node:path"

import { getApp, getApps, initializeApp } from "firebase/app"
import { getAuth, signInWithEmailAndPassword } from "firebase/auth"
import { getFirestore } from "firebase/firestore"

import { AUGUST_APAR_WORKBOOK_PATH, loadAparAugustSeedPlan, seedAparAugust } from "./seed-apar-august-data"

function loadEnvFile(fileName: string): void {
  try {
    const raw = readFileSync(path.join(process.cwd(), fileName), "utf8")
    raw.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim()
      const separatorIndex = trimmed.indexOf("=")
      if (!trimmed || trimmed.startsWith("#") || separatorIndex <= 0) return
      const key = trimmed.slice(0, separatorIndex).trim()
      const value = trimmed.slice(separatorIndex + 1).trim().replace(/^['"]|['"]$/g, "")
      if (!process.env[key]) process.env[key] = value
    })
  } catch {
    // Optional local environment file.
  }
}

async function main(): Promise<void> {
  const apply = process.argv.includes("--apply")
  const plan = await loadAparAugustSeedPlan(AUGUST_APAR_WORKBOOK_PATH)
  const areaSummary = plan.areas.map((area) => `${area}: ${plan.assets.filter((asset) => asset.currentArea === area).length}`).join(", ")

  console.log(`APAR Agustus: ${plan.assets.length} aset, ${plan.areas.length} area`)
  console.log(areaSummary)
  if (!apply) {
    console.log("Dry run. Tidak ada data Firestore ditulis. Jalankan ulang dengan --apply untuk menulis.")
    return
  }

  loadEnvFile(".env")
  loadEnvFile(".env.local")
  const app = getApps().length === 0
    ? initializeApp({
        apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
        authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
        databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
        projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
        storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
        messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
        appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
        measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
      })
    : getApp()
  // Rules APAR wajib admin untuk tulis; sign-in sebelum operasi Firestore.
  const adminEmail = process.env.APAR_ADMIN_EMAIL
  const adminPassword = process.env.APAR_ADMIN_PASSWORD
  if (!adminEmail || !adminPassword) throw new Error("Set APAR_ADMIN_EMAIL dan APAR_ADMIN_PASSWORD di .env.local (akun admin).")
  await signInWithEmailAndPassword(getAuth(app), adminEmail, adminPassword)
  const admin = getAuth(app).currentUser
  if (!admin?.email) throw new Error("Sign-in admin gagal.")
  const result = await seedAparAugust(getFirestore(app), plan, { uid: admin.uid, name: "Seeder APAR Agustus", email: admin.email })
  console.log(`Area dibuat: ${result.areaConfigsCreated}, skip: ${result.areaConfigsSkipped}`)
  console.log(`Aset dibuat: ${result.assetsCreated}, skip: ${result.assetsSkipped}`)
  // Firestore client keeps the event loop alive; exit explicitly.
  process.exit(0)
}

main().catch((error) => {
  console.error("Seed APAR Agustus gagal:", error)
  process.exit(1)
})
