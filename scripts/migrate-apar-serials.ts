import { readFileSync } from "node:fs"
import path from "node:path"

import { getApp, getApps, initializeApp } from "firebase/app"
import { getAuth, signInWithEmailAndPassword } from "firebase/auth"
import { collection, doc, getDocs, serverTimestamp, writeBatch } from "firebase/firestore"
import { getFirestore } from "firebase/firestore"

import { APAR_SERIAL_PREFIX, buildAparSerialNumber } from "./seed-apar-august-data"

const APAR_PROJECT_ID = "apar-management"
const MIGRATION_ACTOR_UID = "migrate-apar-serials"
const BATCH_WRITE_LIMIT = 450

const DOTTED_LOCATION_PATTERN = /^\d{2,4}\.\d{2,4}\.\d{2,4}$/
const SERIAL_PATTERN = /^WFPDN-(CO|PW|FB)-(?!000$)\d{3}$/
const SERIAL_CATEGORY_PATTERN = /^WFPDN-(CO|PW|FB)-\d{3}$/

export type AparSerialMigrationDoc = { id: string; data: Record<string, unknown> }

export type AparSerialMigrationInput = {
  assets: AparSerialMigrationDoc[]
  events: AparSerialMigrationDoc[]
  findings: AparSerialMigrationDoc[]
  existingAssets: AparSerialMigrationDoc[]
}

export type AparSerialAssetCopy = { fromId: string; toSerial: string; data: Record<string, unknown> }
export type AparSerialReferenceUpdate = { id: string; serialNumber: string; locationId: string }
export type AparSerialMaximum = { category: string; maximum: number }

export type AparSerialMigrationPlan = {
  ok: boolean
  errors: string[]
  assetCopies: AparSerialAssetCopy[]
  serialMaximums: AparSerialMaximum[]
  eventUpdates: AparSerialReferenceUpdate[]
  findingUpdates: AparSerialReferenceUpdate[]
  assetDeletes: string[]
}

type SerialPrefix = keyof typeof APAR_SERIAL_PREFIX

function isKnownType(type: unknown): type is SerialPrefix {
  return typeof type === "string" && type in APAR_SERIAL_PREFIX
}

function categoryOf(serial: string): string | null {
  const match = /^WFPDN-(CO|PW|FB)-\d{3}$/.exec(serial)
  return match ? match[1] : null
}

function numberOf(serial: string): number {
  return Number(serial.slice(-3))
}

/** Split writes into batches below the Firestore 500-write limit. */
export function chunkIntoBatches<T>(writes: T[], limit = BATCH_WRITE_LIMIT): T[][] {
  const chunks: T[][] = []
  for (let index = 0; index < writes.length; index += limit) chunks.push(writes.slice(index, index + limit))
  return chunks
}

/**
 * Pure migration plan: dotted-ID asset docs are copied to serial-ID docs,
 * event/finding foreign keys are rewritten to serial + location snapshot,
 * then old asset docs are deleted. Produces no Firestore writes.
 */
export function planAparSerialMigration(input: AparSerialMigrationInput): AparSerialMigrationPlan {
  const errors: string[] = []
  const assetCopies: AparSerialAssetCopy[] = []
  const eventUpdates: AparSerialReferenceUpdate[] = []
  const findingUpdates: AparSerialReferenceUpdate[] = []
  const assetDeletes: string[] = []
  const serialByLocation = new Map<string, string>()
  const seenSerial = new Map<string, string>()

  const existingById = new Map(input.existingAssets.map((item) => [item.id, item.data]))

  for (const asset of input.assets) {
    const type = (asset.data as { type?: unknown }).type
    if (!DOTTED_LOCATION_PATTERN.test(asset.id)) {
      errors.push(`${asset.id}: ID sumber bukan kode lokasi (format 01.01.01)`)
      continue
    }
    if (!isKnownType(type)) {
      errors.push(`${asset.id}: jenis APAR tidak dikenal (${String(type)})`)
      continue
    }
    const serial = buildAparSerialNumber(type, asset.id)
    if (!SERIAL_PATTERN.test(serial)) {
      errors.push(`${asset.id}: nomor seri hasil ${serial} tidak valid`)
      continue
    }
    const clash = seenSerial.get(serial)
    if (clash) {
      errors.push(`${asset.id} tabrakan ${clash} -> ${serial}`)
      continue
    }
    seenSerial.set(serial, asset.id)
    serialByLocation.set(asset.id, serial)

    const existing = existingById.get(serial)
    const alreadyMigrated =
      existing != null &&
      (existing as { legacyId?: unknown; locationId?: unknown; serialNumber?: unknown }).legacyId === asset.id
    if (alreadyMigrated) {
      assetDeletes.push(asset.id)
      continue
    }
    if (existing != null) {
      errors.push(`${asset.id} tabrakan dokumen ${serial} milik aset lain`)
      serialByLocation.delete(asset.id)
      continue
    }

    const { aparId: _removed, ...rest } = asset.data
    assetCopies.push({
      fromId: asset.id,
      toSerial: serial,
      data: { ...rest, serialNumber: serial, locationId: asset.id, legacyId: asset.id },
    })
    assetDeletes.push(asset.id)
  }

  const rewrite = (kind: string, docs: AparSerialMigrationDoc[], updates: AparSerialReferenceUpdate[]): void => {
    for (const item of docs) {
      const record = item.data as { aparId?: unknown; serialNumber?: unknown }
      if (typeof record.serialNumber === "string" && SERIAL_CATEGORY_PATTERN.test(record.serialNumber)) continue
      if (typeof record.aparId !== "string") {
        errors.push(`${kind} ${item.id}: tanpa aparId maupun serialNumber`)
        continue
      }
      const serial = serialByLocation.get(record.aparId)
      if (!serial) {
        errors.push(`${kind} ${item.id}: aparId ${record.aparId} tanpa aset sumber`)
        continue
      }
      updates.push({ id: item.id, serialNumber: serial, locationId: record.aparId })
    }
  }
  rewrite("event", input.events, eventUpdates)
  rewrite("finding", input.findings, findingUpdates)

  const maximumByCategory = new Map<string, number>()
  const observe = (serial: string): void => {
    const category = categoryOf(serial)
    if (!category) return
    maximumByCategory.set(category, Math.max(maximumByCategory.get(category) ?? 0, numberOf(serial)))
  }
  for (const copy of assetCopies) observe(copy.toSerial)
  for (const existing of input.existingAssets) observe(existing.id)
  const serialMaximums: AparSerialMaximum[] = [...maximumByCategory.entries()]
    .map(([category, maximum]) => ({ category, maximum }))
    .sort((a, b) => a.category.localeCompare(b.category))

  return { ok: errors.length === 0, errors, assetCopies, serialMaximums, eventUpdates, findingUpdates, assetDeletes }
}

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

function isSerialDocId(id: string): boolean {
  return SERIAL_CATEGORY_PATTERN.test(id)
}

async function main(): Promise<void> {
  const apply = process.argv.includes("--apply")
  const force = process.argv.includes("--force")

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
  // Tulis APAR wajib admin setelah rules dikunci.
  const adminEmail = process.env.APAR_ADMIN_EMAIL
  const adminPassword = process.env.APAR_ADMIN_PASSWORD
  if (!adminEmail || !adminPassword) throw new Error("Set APAR_ADMIN_EMAIL dan APAR_ADMIN_PASSWORD di .env.local (akun admin).")
  await signInWithEmailAndPassword(getAuth(app), adminEmail, adminPassword)

  const [assetSnapshot, eventSnapshot, findingSnapshot] = await Promise.all([
    getDocs(collection(db, "projects", APAR_PROJECT_ID, "assets")),
    getDocs(collection(db, "projects", APAR_PROJECT_ID, "events")),
    getDocs(collection(db, "projects", APAR_PROJECT_ID, "findings")),
  ])

  const oldAssets: AparSerialMigrationDoc[] = []
  const existingAssets: AparSerialMigrationDoc[] = []
  for (const item of assetSnapshot.docs) {
    const target = isSerialDocId(item.id) ? existingAssets : oldAssets
    target.push({ id: item.id, data: item.data() as Record<string, unknown> })
  }

  const migrationPlan = planAparSerialMigration({
    assets: oldAssets,
    events: eventSnapshot.docs.map((item) => ({ id: item.id, data: item.data() as Record<string, unknown> })),
    findings: findingSnapshot.docs.map((item) => ({ id: item.id, data: item.data() as Record<string, unknown> })),
    existingAssets,
  })

  console.log(
    `Aset lama: ${oldAssets.length}, salin: ${migrationPlan.assetCopies.length}, hapus: ${migrationPlan.assetDeletes.length}, ` +
      `event: ${migrationPlan.eventUpdates.length}, temuan: ${migrationPlan.findingUpdates.length}, ` +
      `counter: ${migrationPlan.serialMaximums.length}, galat: ${migrationPlan.errors.length}`
  )
  for (const copy of migrationPlan.assetCopies) console.log(`  ${copy.fromId} -> ${copy.toSerial}`)
  for (const counter of migrationPlan.serialMaximums) console.log(`  counter ${counter.category}: ${counter.maximum}`)
  for (const line of migrationPlan.errors) console.log(`  GALAT: ${line}`)
  if (migrationPlan.errors.length > 0 && apply && !force) {
    console.error("Ada galat migrasi. Periksa manual atau jalankan ulang dengan --force untuk tulis yang tak konflik.")
    process.exit(1)
  }
  if (!apply) {
    console.log("Dry run. Tidak ada data Firestore ditulis. Jalankan ulang dengan --apply untuk menulis.")
    process.exit(0)
  }

  // Urutan: salin aset -> counter -> event/temuan -> hapus aset lama.
  const copyChunks = chunkIntoBatches(migrationPlan.assetCopies)
  for (const chunk of copyChunks) {
    const batch = writeBatch(db)
    for (const copy of chunk) {
      batch.set(doc(db, "projects", APAR_PROJECT_ID, "assets", copy.toSerial), {
        ...copy.data,
        updatedAt: serverTimestamp(),
        updatedBy: MIGRATION_ACTOR_UID,
      })
    }
    await batch.commit()
  }

  const counterChunks = chunkIntoBatches(migrationPlan.serialMaximums)
  for (const chunk of counterChunks) {
    const batch = writeBatch(db)
    for (const counter of chunk) {
      batch.set(doc(db, "projects", APAR_PROJECT_ID, "serialMaximums", counter.category), { maximum: counter.maximum }, { merge: true })
    }
    await batch.commit()
  }

  const referenceChunks = chunkIntoBatches([...migrationPlan.eventUpdates.map((item) => ({ ...item, kind: "events" as const })), ...migrationPlan.findingUpdates.map((item) => ({ ...item, kind: "findings" as const }))])
  for (const chunk of referenceChunks) {
    const batch = writeBatch(db)
    for (const item of chunk) {
      batch.update(doc(db, "projects", APAR_PROJECT_ID, item.kind, item.id), {
        serialNumber: item.serialNumber,
        locationId: item.locationId,
        updatedAt: serverTimestamp(),
      })
    }
    await batch.commit()
  }

  const deleteChunks = chunkIntoBatches(migrationPlan.assetDeletes)
  for (const chunk of deleteChunks) {
    const batch = writeBatch(db)
    for (const id of chunk) batch.delete(doc(db, "projects", APAR_PROJECT_ID, "assets", id))
    await batch.commit()
  }

  console.log(
    `Migrasi identitas APAR ditulis: ${migrationPlan.assetCopies.length} aset, ${migrationPlan.eventUpdates.length} event, ` +
      `${migrationPlan.findingUpdates.length} temuan, ${migrationPlan.assetDeletes.length} aset lama dihapus.`
  )
  process.exit(0)
}

const invokedAsCli = process.argv[1] != null && path.basename(process.argv[1]) === "migrate-apar-serials.ts"
if (invokedAsCli) {
  main().catch((error) => {
    console.error("Migrasi identitas APAR gagal:", error)
    process.exit(1)
  })
}
