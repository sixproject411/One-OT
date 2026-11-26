/**
 * Koreksi sekali kali counter nomor Input Laporan Teknik.
 *
 * Nilai counter adalah NOMOR BERIKUTNYA. Script ini menyamakannya dengan
 * `nomor terbesar yang benar-benar tersimpan + 1` per prefix hari operasional,
 * sehingga gap lama hilang tanpa mengubah data laporan.
 *
 * Dry-run adalah default; tulis dengan --apply.
 *
 *   pnpm tsx scripts/repair-laporan-teknik-counters.ts
 *   pnpm tsx scripts/repair-laporan-teknik-counters.ts --apply
 *
 * Perlu FIREBASE_SERVICE_ACCOUNT_KEY / GOOGLE_SERVICE_ACCOUNT_JSON di .env.local.
 * Koreksi memakai Admin SDK karena rules client hanya mengizinkan counter naik
 * satu langkah (`value == resource.data.value + 1`).
 */

import { readFileSync } from "node:fs"
import path from "node:path"
import { getApps, initializeApp, cert } from "firebase-admin/app"
import { getFirestore, Timestamp, type DocumentReference, type QueryDocumentSnapshot } from "firebase-admin/firestore"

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

const PREFIX_TYPES = [
  { token: "lkm", recordType: "lkm", field: "nomorLkm" },
  { token: "pm", recordType: "pm", field: "nomorPm" },
  { token: "lkt", recordType: "lkt", field: "nomorLkt" },
  { token: "gas", recordType: "gas-meter", field: "nomorMeter" },
  { token: "listrik", recordType: "electricity-meter", field: "nomorMeter" },
  { token: "air", recordType: "water-meter", field: "nomorMeter" },
] as const

const PREFIX_INFO = new Map<string, (typeof PREFIX_TYPES)[number]>(
  PREFIX_TYPES.map((item) => [item.token, item])
)

const NUMBER_FIELDS = ["nomorLkm", "nomorPm", "nomorLkt", "nomorMeter"] as const

/** Skema baru memakai prefix `jenis-ddMMyy-` tanpa token regu. */
const CANONICAL_PREFIX = /^(lkm|pm|lkt|gas|listrik|air)-\d{6}-$/

interface StoredNumber {
  prefix: string
  sequence: number
}

/**
 * Terima format baru `lkm-ddMMyy-NNN`, format lama yang menyisipkan regu,
 * huruf kapital, dan tanggal `yyyyMMdd` yang pernah dipakai sebagian data.
 */
function parseStoredNumber(value: unknown): StoredNumber | null {
  if (typeof value !== "string") return null
  const match = /^(lkm|pm|lkt|gas|listrik|air)-(\d{6}|\d{8})-(?:.*?)(\d+)$/.exec(value.trim().toLowerCase())
  if (!match) return null

  const token = match[1]!
  if (!PREFIX_INFO.has(token)) return null

  const rawDate = match[2]!
  const dateKey = rawDate.length === 8
    ? `${rawDate.slice(6, 8)}${rawDate.slice(4, 6)}${rawDate.slice(2, 4)}`
    : rawDate
  const sequence = Number(match[3])
  if (!Number.isSafeInteger(sequence) || sequence <= 0) return null

  return { prefix: `${token}-${dateKey}-`, sequence }
}

interface CounterPlan {
  prefix: string
  recordType: string
  field: string
  maxStored: number
  current: number | null
  target: number
  action: "create" | "update" | "skip"
  reason: string
}

async function main() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY || process.env.GOOGLE_SERVICE_ACCOUNT_JSON
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT_KEY / GOOGLE_SERVICE_ACCOUNT_JSON belum dikonfigurasi.")

  const app = getApps().length > 0 ? getApps()[0]! : initializeApp({ credential: cert(JSON.parse(raw)) })
  const db = getFirestore(app)
  const projectRef = db.collection("projects").doc("input-laporan-teknik")
  const reports = projectRef.collection("reports")
  const counters = projectRef.collection("counters")

  const maxStored = new Map<string, number>()
  let scanned = 0
  let parsedNumbers = 0
  let cursor: QueryDocumentSnapshot | null = null

  // Baca bertahap supaya tidak memuat seluruh lampiran laporan ke memori.
  while (true) {
    let pageQuery = reports.orderBy("__name__").limit(400).select("recordData")
    if (cursor) pageQuery = pageQuery.startAfter(cursor)
    const snapshot = await pageQuery.get()
    if (snapshot.empty) break

    for (const document of snapshot.docs) {
      scanned += 1
      const recordData = document.get("recordData")
      if (!recordData || typeof recordData !== "object") continue

      for (const field of NUMBER_FIELDS) {
        const value = (recordData as Record<string, unknown>)[field]
        const stored = parseStoredNumber(value)
        if (!stored) continue
        parsedNumbers += 1
        maxStored.set(stored.prefix, Math.max(maxStored.get(stored.prefix) ?? 0, stored.sequence))
      }
    }
    cursor = snapshot.docs[snapshot.docs.length - 1]!
  }

  const existingCounters = new Map<string, { current: number; ref: DocumentReference }>()
  const counterSnapshot = await counters.get()
  for (const document of counterSnapshot.docs) {
    const value = Number(document.get("value") ?? 0)
    existingCounters.set(document.id, {
      current: Number.isSafeInteger(value) ? value : 0,
      ref: document.ref,
    })
  }

  const prefixes = new Set<string>([...maxStored.keys(), ...existingCounters.keys()])
  const plans: CounterPlan[] = []

  for (const prefix of [...prefixes].sort()) {
    const token = prefix.split("-")[0] ?? ""
    const info = PREFIX_INFO.get(token)
    if (!CANONICAL_PREFIX.test(prefix)) {
      plans.push({
        prefix,
        recordType: info?.recordType ?? "unknown",
        field: info?.field ?? "unknown",
        maxStored: 0,
        current: existingCounters.get(prefix)?.current ?? null,
        target: 1,
        action: "skip",
        reason: "counter lama berkode regu, tidak dipakai skema baru",
      })
      continue
    }
    if (!info) {
      plans.push({
        prefix,
        recordType: "unknown",
        field: "unknown",
        maxStored: 0,
        current: existingCounters.get(prefix)?.current ?? null,
        target: 1,
        action: "skip",
        reason: "prefix tidak dikenali",
      })
      continue
    }

    const highest = maxStored.get(prefix) ?? 0
    const existing = existingCounters.get(prefix)
    const current = existing?.current ?? null
    const target = highest > 0 ? highest + 1 : 1

    if (highest === 0) {
      plans.push({
        prefix,
        recordType: info.recordType,
        field: info.field,
        maxStored: 0,
        current,
        target,
        action: current === null || current === target ? "skip" : "update",
        reason: "tidak ada nomor tersimpan; counter dikembalikan ke 1",
      })
      continue
    }

    if (current === target) {
      plans.push({
        prefix,
        recordType: info.recordType,
        field: info.field,
        maxStored: highest,
        current,
        target,
        action: "skip",
        reason: "sudah sesuai",
      })
      continue
    }

    plans.push({
      prefix,
      recordType: info.recordType,
      field: info.field,
      maxStored: highest,
      current,
      target,
      action: existing ? "update" : "create",
      reason: current === null ? "counter belum ada" : `counter lama ${current} → ${target}`,
    })
  }

  console.log(`Laporan dipindai: ${scanned}; nomor dikenali: ${parsedNumbers}`)
  console.log(`Counter ada: ${existingCounters.size}; prefix terlibat: ${prefixes.size}`)
  console.log("")
  console.log("prefix                 nomorMax   counter   target   aksi")
  for (const plan of plans) {
    console.log(
      `${plan.prefix.padEnd(21)} ${String(plan.maxStored).padStart(8)}   `
      + `${String(plan.current ?? "-").padStart(7)}   ${String(plan.target).padStart(6)}   `
      + `${plan.action.padEnd(6)} ${plan.reason}`
    )
  }

  const changes = plans.filter((plan) => plan.action !== "skip")
  console.log("")
  console.log(`Perubahan: ${changes.length}`)

  if (!apply) {
    console.log("DRY RUN — tidak ada data yang ditulis. Tambahkan --apply untuk menulis.")
    return
  }

  for (let index = 0; index < changes.length; index += 400) {
    const batch = db.batch()
    for (const plan of changes.slice(index, index + 400)) {
      batch.set(counters.doc(plan.prefix), {
        value: plan.target,
        prefix: plan.prefix,
        recordType: plan.recordType,
        field: plan.field,
        updatedAt: Timestamp.now(),
      })
    }
    await batch.commit()
  }

  console.log(`SELESAI: ${changes.length} counter diperbarui.`)
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
