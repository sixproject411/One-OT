import { readFileSync } from "node:fs"
import path from "node:path"

import { getApp, getApps, initializeApp } from "firebase/app"
import { getAuth, signInWithEmailAndPassword } from "firebase/auth"
import { collection, getDocs, serverTimestamp, writeBatch } from "firebase/firestore"
import { getFirestore } from "firebase/firestore"

import { APAR_SERIAL_PREFIX, buildAparSerialNumber, needsSerialMigration } from "./seed-apar-august-data"

const APAR_PROJECT_ID = "apar-management"
const MIGRATION_ACTOR_UID = "migrate-apar-serials"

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

type SerialPrefix = keyof typeof APAR_SERIAL_PREFIX

function isKnownType(type: unknown): type is SerialPrefix {
  return typeof type === "string" && type in APAR_SERIAL_PREFIX
}

async function main(): Promise<void> {
  const apply = process.argv.includes("--apply")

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
  const db = getFirestore(app)
  // Baca APAR wajib login setelah rules dikunci.
  const adminEmail = process.env.APAR_ADMIN_EMAIL
  const adminPassword = process.env.APAR_ADMIN_PASSWORD
  if (!adminEmail || !adminPassword) throw new Error("Set APAR_ADMIN_EMAIL dan APAR_ADMIN_PASSWORD di .env.local (akun admin).")
  await signInWithEmailAndPassword(getAuth(app), adminEmail, adminPassword)

  const snapshot = await getDocs(collection(db, "projects", APAR_PROJECT_ID, "assets"))
  const docs = snapshot.docs.map((item) => ({ id: item.id, ref: item.ref, data: item.data() as { type?: unknown; serialNumber?: unknown } }))

  const byType = new Map<SerialPrefix, typeof docs>()
  const unknown: string[] = []
  for (const item of docs) {
    if (!isKnownType(item.data.type)) {
      unknown.push(item.id)
      continue
    }
    const group = byType.get(item.data.type) ?? []
    group.push(item)
    byType.set(item.data.type, group)
  }

  const planned: Array<{ id: string; serial: string }> = []
  const skipped: string[] = []
  const conflicts: string[] = []
  const seen = new Map<string, string>()
  for (const [type, group] of byType) {
    for (const item of group.sort((a, b) => a.id.localeCompare(b.id, "id"))) {
      const serial = buildAparSerialNumber(type, item.id)
      const clash = seen.get(`${type}:${serial}`)
      if (clash) {
        conflicts.push(`${item.id} tabrakan ${clash} -> ${serial}`)
        continue
      }
      seen.set(`${type}:${serial}`, item.id)
      if (!needsSerialMigration(item.data.serialNumber)) {
        if (item.data.serialNumber !== serial) conflicts.push(`${item.id} serial ${item.data.serialNumber} beda harapan ${serial} (manual)`)
        else skipped.push(item.id)
        continue
      }
      planned.push({ id: item.id, serial })
    }
  }

  console.log(`Aset dibaca: ${docs.length}, tulis: ${planned.length}, skip: ${skipped.length}, konflik: ${conflicts.length}, tipe tak dikenal: ${unknown.length}`)
  for (const item of planned) console.log(`  ${item.id} -> ${item.serial}`)
  for (const line of conflicts) console.log(`  KONFLIK: ${line}`)
  if (unknown.length > 0) console.log(`  Tipe tak dikenal (dilewati): ${unknown.join(", ")}`)
  if (conflicts.length > 0 && apply && !process.argv.includes("--force")) {
    console.error("Ada konflik serial. Periksa manual atau jalankan ulang dengan --force untuk tulis yang tak konflik.")
    process.exit(1)
  }
  if (!apply) {
    console.log("Dry run. Tidak ada data Firestore ditulis. Jalankan ulang dengan --apply untuk menulis.")
    process.exit(0)
  }

  const batch = writeBatch(db)
  for (const item of planned) {
    const target = docs.find((candidate) => candidate.id === item.id)
    if (!target) continue
    batch.update(target.ref, { serialNumber: item.serial, updatedAt: serverTimestamp(), updatedBy: MIGRATION_ACTOR_UID })
  }
  await batch.commit()
  console.log(`Serial diperbarui: ${planned.length}`)
  process.exit(0)
}

main().catch((error) => {
  console.error("Migrasi serial APAR gagal:", error)
  process.exit(1)
})
