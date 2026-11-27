/**
 * Audit + koreksi nomor Input Laporan Teknik.
 *
 * Tiga pekerjaan, semua dry-run kecuali diberi flag tulis:
 *   1. Deteksi nomor dobel (dua dokumen dengan prefix dan urutan yang sama).
 *   2. Rapikan nomor dobel dengan memberi nomor baru setelah nomor terbesar.
 *      Butuh `--renumber` dan `--apply`.
 *   3. Samakan counter dengan `nomor terbesar tersimpan + 1` per prefix.
 *
 * Contoh:
 *   pnpm tsx scripts/repair-laporan-teknik-counters.ts
 *   pnpm tsx scripts/repair-laporan-teknik-counters.ts --renumber
 *   pnpm tsx scripts/repair-laporan-teknik-counters.ts --renumber --apply
 *
 * Perlu FIREBASE_SERVICE_ACCOUNT_KEY / GOOGLE_SERVICE_ACCOUNT_JSON di .env.local.
 * Koreksi memakai Admin SDK karena rules client hanya mengizinkan counter naik
 * satu langkah (`value == resource.data.value + 1`).
 */

import { getApps, initializeApp, cert } from "firebase-admin/app"
import { getFirestore, Timestamp, type DocumentReference, type QueryDocumentSnapshot } from "firebase-admin/firestore"

import { NUMBERING_VERSION } from "../features/input-laporan-teknik/model/numbering"
import {
  CANONICAL_PREFIX,
  NUMBER_FIELDS,
  PREFIX_INFO,
  formatRecordNumber,
  loadEnvFile,
  numberIdentity,
  parseStoredNumber,
} from "./laporan-teknik-numbering"

loadEnvFile(".env")
loadEnvFile(".env.local")

const apply = process.argv.includes("--apply")
const renumber = process.argv.includes("--renumber")

interface StoredReportNumber {
  id: string
  field: string
  value: string
  prefix: string
  sequence: number
  createdAtMillis: number
  recordType: string
  machineName: string
  pelaporNama: string
}

interface RenumberPlan {
  report: StoredReportNumber
  newValue: string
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

function toMillis(value: unknown): number {
  if (!value) return 0
  if (value instanceof Date) return value.getTime()
  if (typeof value === "object" && "toMillis" in value) {
    return (value as { toMillis: () => number }).toMillis()
  }
  return 0
}

async function main() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY || process.env.GOOGLE_SERVICE_ACCOUNT_JSON
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT_KEY / GOOGLE_SERVICE_ACCOUNT_JSON belum dikonfigurasi.")

  const app = getApps().length > 0 ? getApps()[0]! : initializeApp({ credential: cert(JSON.parse(raw)) })
  const db = getFirestore(app)
  const projectRef = db.collection("projects").doc("input-laporan-teknik")
  const reports = projectRef.collection("reports")
  const counters = projectRef.collection("counters")

  /** prefix -> urutan -> dokumen yang memakai urutan tersebut. */
  const byNumber = new Map<string, Map<number, StoredReportNumber[]>>()
  /** identitas nomor -> dokumen, untuk deteksi dobel yang sebenarnya. */
  const byIdentity = new Map<string, StoredReportNumber[]>()
  const maxStored = new Map<string, number>()
  let scanned = 0
  let parsedNumbers = 0
  let cursor: QueryDocumentSnapshot | null = null

  // Baca bertahap supaya tidak memuat seluruh lampiran laporan ke memori.
  while (true) {
    let pageQuery = reports.orderBy("__name__").limit(400).select(
      "recordData", "recordType", "createdAt", "machineName", "pelaporNama"
    )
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
        const report: StoredReportNumber = {
          id: document.id,
          field,
          value: String(value).trim(),
          prefix: stored.prefix,
          sequence: stored.sequence,
          createdAtMillis: toMillis(document.get("createdAt")),
          recordType: String(document.get("recordType") ?? ""),
          machineName: String(document.get("machineName") ?? ""),
          pelaporNama: String(document.get("pelaporNama") ?? ""),
        }

        const sequences = byNumber.get(stored.prefix) ?? new Map<number, StoredReportNumber[]>()
        const holders = sequences.get(stored.sequence) ?? []
        holders.push(report)
        sequences.set(stored.sequence, holders)
        byNumber.set(stored.prefix, sequences)
        maxStored.set(stored.prefix, Math.max(maxStored.get(stored.prefix) ?? 0, stored.sequence))

        const identity = numberIdentity(stored, report.value)
        const sameNumber = byIdentity.get(identity) ?? []
        sameNumber.push(report)
        byIdentity.set(identity, sameNumber)
      }
    }
    cursor = snapshot.docs[snapshot.docs.length - 1]!
  }

  // --- Duplikat -------------------------------------------------------------
  const duplicates: Array<{ identity: string; prefix: string; sequence: number; reports: StoredReportNumber[] }> = []
  for (const [identity, holders] of byIdentity) {
    if (holders.length > 1) {
      const sorted = [...holders].sort((a, b) =>
        a.createdAtMillis - b.createdAtMillis || a.id.localeCompare(b.id)
      )
      duplicates.push({
        identity,
        prefix: sorted[0]!.prefix,
        sequence: sorted[0]!.sequence,
        reports: sorted,
      })
    }
  }
  duplicates.sort((a, b) => a.identity.localeCompare(b.identity))

  // --- Rencana penomoran ulang ---------------------------------------------
  const renumberPlans: RenumberPlan[] = []
  const usedSequences = new Map<string, Set<number>>()
  for (const [prefix, sequences] of byNumber) {
    usedSequences.set(prefix, new Set(sequences.keys()))
  }

  for (const duplicate of duplicates) {
    const used = usedSequences.get(duplicate.prefix) ?? new Set<number>()
    usedSequences.set(duplicate.prefix, used)
    let next = (maxStored.get(duplicate.prefix) ?? 0) + 1

    // Dokumen paling awal dipertahankan; sisanya dipindah ke nomor kosong.
    for (const report of duplicate.reports.slice(1)) {
      while (used.has(next)) next += 1
      renumberPlans.push({
        report,
        newValue: formatRecordNumber(duplicate.prefix, next),
      })
      used.add(next)
      maxStored.set(duplicate.prefix, Math.max(maxStored.get(duplicate.prefix) ?? 0, next))
      next += 1
    }
  }

  // --- Rencana counter ------------------------------------------------------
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
  const counterPlans: CounterPlan[] = []

  for (const prefix of [...prefixes].sort()) {
    const token = prefix.split("-")[0] ?? ""
    const info = PREFIX_INFO.get(token)
    if (!CANONICAL_PREFIX.test(prefix)) {
      counterPlans.push({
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
      counterPlans.push({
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
      counterPlans.push({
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
      counterPlans.push({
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

    counterPlans.push({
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

  // --- Laporan --------------------------------------------------------------
  console.log(`Laporan dipindai: ${scanned}; nomor dikenali: ${parsedNumbers}`)
  console.log(`Nomor dobel: ${duplicates.length} kelompok`)

  for (const duplicate of duplicates) {
    console.log("")
    console.log(`DOBEL ${duplicate.identity}`)
    for (const report of duplicate.reports) {
      const created = report.createdAtMillis > 0
        ? new Date(report.createdAtMillis).toISOString()
        : "tanpa createdAt"
      const mark = report === duplicate.reports[0] ? "PERTAHANKAN" : "PINDAH"
      console.log(
        `  ${mark.padEnd(11)} ${report.id}  ${report.field}  ${created}  `
        + `${report.pelaporNama || "-"} / ${report.machineName || "-"}`
      )
    }
  }

  if (duplicates.length > 0) {
    console.log("")
    console.log(`Rencana nomor baru: ${renumber ? renumberPlans.length : 0} laporan`)
    if (!renumber) {
      console.log("Tambahkan --renumber untuk merencanakan penomoran ulang duplikat.")
    }
    for (const plan of renumberPlans) {
      console.log(`  ${plan.report.id}  ${plan.report.value} → ${plan.newValue}`)
    }
  }

  console.log("")
  console.log("prefix                 nomorMax   counter   target   aksi")
  for (const plan of counterPlans) {
    console.log(
      `${plan.prefix.padEnd(21)} ${String(plan.maxStored).padStart(8)}   `
      + `${String(plan.current ?? "-").padStart(7)}   ${String(plan.target).padStart(6)}   `
      + `${plan.action.padEnd(6)} ${plan.reason}`
    )
  }

  const counterChanges = counterPlans.filter((plan) => plan.action !== "skip")
  const appliedRenumbers = renumber ? renumberPlans : []
  console.log("")
  console.log(`Perubahan counter: ${counterChanges.length}`)
  console.log(`Perubahan nomor: ${appliedRenumbers.length}`)

  if (!apply) {
    console.log("DRY RUN — tidak ada data yang ditulis. Tambahkan --apply untuk menulis.")
    if (duplicates.length > 0 && !renumber) {
      console.log("Tambahkan --renumber --apply untuk sekaligus merapikan nomor dobel.")
    }
    return
  }

  const now = Timestamp.now()

  for (let index = 0; index < appliedRenumbers.length; index += 100) {
    const batch = db.batch()
    for (const plan of appliedRenumbers.slice(index, index + 100)) {
      const reportRef = reports.doc(plan.report.id)
      batch.update(reportRef, {
        [`recordData.${plan.report.field}`]: plan.newValue,
        // Baris Sheet lama memakai nomor lama; rebuild akan menulis ulang semuanya.
        syncStatus: "not_synced",
        syncedAt: null,
        sheetTab: null,
        sheetRowNumber: null,
        updatedAt: now,
      })
      batch.set(reportRef.collection("logs").doc(), {
        fromStatus: null,
        toStatus: "number_corrected",
        note: `Koreksi nomor dobel: ${plan.report.value} → ${plan.newValue}`,
        byUid: "system",
        byName: "Script perbaikan nomor",
        createdAt: now,
      })
    }
    await batch.commit()
  }

  for (let index = 0; index < counterChanges.length; index += 400) {
    const batch = db.batch()
    for (const plan of counterChanges.slice(index, index + 400)) {
      batch.set(counters.doc(plan.prefix), {
        value: plan.target,
        prefix: plan.prefix,
        recordType: plan.recordType,
        field: plan.field,
        numberingVersion: NUMBERING_VERSION,
        updatedAt: now,
      })
    }
    await batch.commit()
  }

  console.log("")
  console.log(`SELESAI: ${appliedRenumbers.length} nomor laporan dan ${counterChanges.length} counter diperbarui.`)
  if (appliedRenumbers.length > 0) {
    console.log("Jalankan rebuild Sheet agar baris lama yang bernomor dobel ikut diperbarui.")
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
