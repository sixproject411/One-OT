import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"
import { requireSupabase } from "@/lib/supabase/client"
import { compressImageFile, MAX_PHOTO_BYTES } from "../lib/image-compression"
import type { LaporanTeknikFormValues } from "../model/schema"
import type {
  LaporanStatus,
  LaporanTeknik,
  LaporanTeknikLog,
  KerusakanCategory,
  MeterRecordType,
  TechnicalRecordData,
  TechnicalRecordType,
  ReportAttachment,
  ReportAttachmentCategory,
} from "../model/types"
import { STATUS_TRANSITIONS } from "../model/constants"
import {
  buildRecordNumberPrefix,
  parseRecordSequence,
  RECORD_NUMBER_FIELD,
  RECORD_NUMBER_FIELD_PATH,
  type NumberedRecordType,
  type NumberField,
} from "../model/numbering"

export {
  buildRecordNumberPrefix,
  buildLkmNumberPrefix,
  getOperationalDate,
  getOperationalDateKey,
} from "../model/numbering"

export const LAPORAN_PROJECT_ID = "input-laporan-teknik"
const STORAGE_BUCKET = process.env.NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET || "daily-reports"

interface Actor {
  uid: string
  name: string
}

export function reportsRef() {
  return collection(db, "projects", LAPORAN_PROJECT_ID, "reports")
}

export function reportRef(reportId: string) {
  return doc(db, "projects", LAPORAN_PROJECT_ID, "reports", reportId)
}

export function logsRef(reportId: string) {
  return collection(db, "projects", LAPORAN_PROJECT_ID, "reports", reportId, "logs")
}

function buildNomorLaporan(date: Date, documentId: string) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  return `LT-${year}${month}-${documentId.slice(-6).toUpperCase()}`
}

export function recordCountersRef() {
  return collection(db, "projects", LAPORAN_PROJECT_ID, "counters")
}

const STORED_NUMBER_SCAN_LIMIT = 1000

/** Cari laporan tersimpan yang nomornya masuk prefix hari operasional ini. */
function storedNumbersQuery(prefix: string, type: NumberedRecordType) {
  const fieldPath = RECORD_NUMBER_FIELD_PATH[type]
  return query(
    reportsRef(),
    where(fieldPath, ">=", prefix),
    where(fieldPath, "<", `${prefix}\uf8ff`),
    limit(STORED_NUMBER_SCAN_LIMIT)
  )
}

async function getMaxStoredSequence(prefix: string, type: NumberedRecordType) {
  const snapshot = await getDocs(storedNumbersQuery(prefix, type))
  const field = RECORD_NUMBER_FIELD[type]
  let max = 0
  for (const item of snapshot.docs) {
    const recordData = (item.data() as Partial<LaporanTeknik>).recordData
    const value = recordData?.[field]
    if (typeof value !== "string") continue
    const sequence = parseRecordSequence(value, prefix)
    if (sequence !== null && sequence > max) max = sequence
  }
  return max
}

function readCounterValue(data: Record<string, unknown> | undefined) {
  const value = Number(data?.value ?? 0)
  return Number.isSafeInteger(value) && value >= 0 ? value : 0
}

function formatRecordNumber(prefix: string, sequence: number) {
  return `${prefix}${String(sequence).padStart(3, "0")}`
}

/**
 * Nomor dihitung dari laporan yang benar-benar tersimpan (dan counter sebagai
 * pengaman konkurensi), bukan dari jam kerja/regu. Prefix memakai hari
 * operasional dengan cutoff 06:00.
 */
async function getNextRecordNumber(dateTime: string, type: NumberedRecordType, field: NumberField) {
  const prefix = buildRecordNumberPrefix(dateTime, type)
  const counterRef = doc(recordCountersRef(), prefix)
  const storedMax = await getMaxStoredSequence(prefix, type)

  const sequence = await runTransaction(db, async (transaction) => {
    const counterSnapshot = await transaction.get(counterRef)
    const next = Math.max(readCounterValue(counterSnapshot.data()), storedMax) + 1

    transaction.set(counterRef, {
      value: next,
      prefix,
      recordType: type,
      field,
      updatedAt: serverTimestamp(),
    }, { merge: true })

    return next
  })

  return formatRecordNumber(prefix, sequence)
}

/** Preview saja: tidak menulis counter agar nomor tersimpan tetap berurutan. */
function peekNextRecordNumber(dateTime: string, type: NumberedRecordType) {
  const prefix = buildRecordNumberPrefix(dateTime, type)
  const counterRef = doc(recordCountersRef(), prefix)

  return Promise.all([
    getDoc(counterRef),
    getMaxStoredSequence(prefix, type),
  ]).then(([counterSnapshot, storedMax]) => ({
    prefix,
    next: Math.max(readCounterValue(counterSnapshot.data()), storedMax) + 1,
  }))
}

export function getNextLkmNumber(dateTime: string) {
  return getNextRecordNumber(dateTime, "lkm", "nomorLkm")
}

export function getNextPmNumber(dateTime: string) {
  return getNextRecordNumber(dateTime, "pm", "nomorPm")
}

export function getNextMeterNumber(dateTime: string, type: MeterRecordType) {
  return getNextRecordNumber(dateTime, type, "nomorMeter")
}

export function peekNextLkmNumber(dateTime: string) {
  return peekNextRecordNumber(dateTime, "lkm").then(({ prefix, next }) => formatRecordNumber(prefix, next))
}

export function peekNextPmNumber(dateTime: string) {
  return peekNextRecordNumber(dateTime, "pm").then(({ prefix, next }) => formatRecordNumber(prefix, next))
}

export function peekNextMeterNumber(dateTime: string, type: MeterRecordType) {
  return peekNextRecordNumber(dateTime, type).then(({ prefix, next }) => formatRecordNumber(prefix, next))
}

export interface LastMeterRecord {
  meterName: string
  reading: number
  unit: string
  readingDate: Date | null
}

/** Identitas meter terakhir untuk satu jenis, dipakai sebagai nilai awal formulir. */
export async function getLatestMeterIdentity(
  type: MeterRecordType,
  excludeReportId?: string
): Promise<{ meterName: string; unit: string } | null> {
  const reportsQuery = query(
    reportsRef(),
    where("recordType", "==", type),
    orderBy("tanggalKejadian", "desc"),
    limit(10)
  )
  const snapshot = await getDocs(reportsQuery)

  for (const item of snapshot.docs) {
    if (excludeReportId && item.id === excludeReportId) continue
    const data = item.data() as Partial<LaporanTeknik>
    const meterName = data.recordData?.meterName?.trim() || data.machineName?.trim()
    if (!meterName) continue
    return { meterName, unit: data.recordData?.unit ?? "" }
  }

  return null
}

/**
 * Pencatatan terakhir untuk identitas meter yang sama, sebelum tanggal input.
 * Memakai tanggal pembacaan (bukan createdAt) agar input backdate tetap
 * dihitung terhadap pembacaan sebelumnya secara kronologis.
 */
export async function getLastMeterRecord(
  type: MeterRecordType,
  meterName: string,
  dateTime: string,
  excludeReportId?: string
): Promise<LastMeterRecord | null> {
  const identity = meterName.trim()
  const readingDate = new Date(dateTime)
  if (!identity || Number.isNaN(readingDate.getTime())) return null

  const reportsQuery = query(
    reportsRef(),
    where("recordType", "==", type),
    where("recordData.meterName", "==", identity),
    where("tanggalKejadian", "<", Timestamp.fromDate(readingDate)),
    orderBy("tanggalKejadian", "desc"),
    limit(5)
  )
  const snapshot = await getDocs(reportsQuery)

  for (const item of snapshot.docs) {
    if (excludeReportId && item.id === excludeReportId) continue
    const data = item.data() as Partial<LaporanTeknik>
    const reading = data.recordData?.reading
    if (typeof reading !== "number" || !Number.isFinite(reading)) continue

    return {
      meterName: data.recordData?.meterName?.trim() || data.machineName || identity,
      reading,
      unit: data.recordData?.unit ?? "",
      readingDate: data.tanggalKejadian?.toDate() ?? null,
    }
  }

  return null
}

export function subscribeReports(
  onData: (reports: LaporanTeknik[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const reportsQuery = query(reportsRef(), orderBy("createdAt", "desc"), limit(200))
  return onSnapshot(
    reportsQuery,
    (snapshot) => {
      onData(snapshot.docs.map((item) => ({
        ...(item.data() as Omit<LaporanTeknik, "id">),
        id: item.id,
      })))
    },
    (error) => onError?.(error)
  )
}

export function subscribeLogs(
  reportId: string,
  onData: (logs: LaporanTeknikLog[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const logsQuery = query(logsRef(reportId), orderBy("createdAt", "asc"))
  return onSnapshot(
    logsQuery,
    (snapshot) => {
      onData(snapshot.docs.map((item) => ({
        ...(item.data() as Omit<LaporanTeknikLog, "id">),
        id: item.id,
      })))
    },
    (error) => onError?.(error)
  )
}

/**
 * `uploadId` boleh berupa reportId (saat edit) atau UUID baru (saat input baru).
 * Upload dilakukan sebelum dokumen laporan dibuat agar foto gagal tidak
 * menghasilkan laporan tanpa lampiran.
 */
export async function uploadReportAttachments(
  uploadId: string,
  files: File[],
  category: ReportAttachmentCategory = "support"
): Promise<ReportAttachment[]> {
  const attachments: ReportAttachment[] = []
  const supabase = requireSupabase()

  for (const originalFile of files) {
    if (!originalFile.type.startsWith("image/")) {
      throw new Error(`Format file tidak didukung: ${originalFile.name}`)
    }

    const file = await compressImageFile(originalFile)
    if (file.size > MAX_PHOTO_BYTES) {
      throw new Error(`Ukuran foto maksimal 10 MB: ${originalFile.name}`)
    }

    const extension = file.name.includes(".")
      ? file.name.slice(file.name.lastIndexOf(".")).toLowerCase()
      : ".jpg"
    const safeName = `${Date.now()}-${crypto.randomUUID()}${extension}`
    const path = `projects/${LAPORAN_PROJECT_ID}/reports/${uploadId}/attachments/${safeName}`
    const contentType = file.type || "image/jpeg"
    const { error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(path, file, { contentType, upsert: false })
    if (error) {
      console.error("Gagal upload lampiran Supabase", {
        bucket: STORAGE_BUCKET,
        path,
        status: "status" in error ? error.status : undefined,
        message: error.message,
      })
      const reason = /signature|jwt|unauthorized|403/i.test(error.message)
        ? "konfigurasi Supabase tidak valid (URL dan kunci tidak cocok)"
        : /row-level security|42501/i.test(error.message)
          ? "izin unggah Supabase ditolak"
          : error.message
      throw new Error(`Gagal mengunggah ${originalFile.name}: ${reason}`)
    }

    const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path)

    attachments.push({
      name: originalFile.name,
      path,
      downloadUrl: data.publicUrl,
      contentType,
      size: file.size,
      createdAt: Timestamp.now(),
      category,
    })
  }

  return attachments
}

/**
 * URL publik tidak bisa dijamin aman (tergantung policy bucket Supabase).
 * Selalu minta signed URL yang berlaku 1 jam saat lampiran akan ditampilkan;
 * fallback ke URL lama hanya bila pembuatan signed URL gagal.
 */
export async function resolveAttachmentUrl(attachment: ReportAttachment): Promise<string> {
  try {
    const { data, error } = await requireSupabase()
      .storage
      .from(STORAGE_BUCKET)
      .createSignedUrl(attachment.path, 60 * 60)
    if (error) throw error
    return data.signedUrl
  } catch (error) {
    console.error("Gagal membuat signed URL lampiran:", error)
    return attachment.downloadUrl
  }
}

export async function deleteReportAttachment(attachment: ReportAttachment) {
  const { error } = await requireSupabase()
    .storage
    .from(STORAGE_BUCKET)
    .remove([attachment.path])
  if (error) throw new Error(`Gagal menghapus foto ${attachment.name}: ${error.message}`)
}

export async function updateReportAttachments(
  reportId: string,
  attachments: ReportAttachment[],
  actorUid: string
) {
  await updateDoc(reportRef(reportId), {
    attachments,
    updatedAt: serverTimestamp(),
    updatedBy: actorUid,
  })
}

export async function createReport(
  values: LaporanTeknikFormValues,
  machineName: string,
  actor: Actor,
  attachments: ReportAttachment[] = [],
  metadata?: {
    recordType: TechnicalRecordType
    recordData?: TechnicalRecordData
  }
) {
  const documentRef = doc(reportsRef())
  const logRef = doc(logsRef(documentRef.id))
  const batch = writeBatch(db)
  const now = new Date()

  batch.set(documentRef, {
    nomorLaporan: buildNomorLaporan(now, documentRef.id),
    tanggalKejadian: Timestamp.fromDate(new Date(values.tanggalKejadian)),
    line: values.line.trim(),
    area: values.area?.trim() ?? "",
    machineId: values.machineId,
    machineName,
    kategori: values.kategori,
    prioritas: values.prioritas,
    deskripsi: values.deskripsi.trim(),
    tindakanSementara: values.tindakanSementara?.trim() ?? "",
    ...(metadata?.recordType ? { recordType: metadata.recordType } : {}),
    ...(metadata?.recordData ? { recordData: metadata.recordData } : {}),
    pelaporNama: actor.name,
    teknisiNama: values.teknisiNama?.trim() ?? "",
    status: "reported",
    downtimeMenit: values.downtimeMenit,
    attachments,
    syncStatus: "not_synced",
    syncedAt: null,
    sheetRowNumber: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdBy: actor.uid,
    updatedBy: actor.uid,
  })

  batch.set(logRef, {
    fromStatus: null,
    toStatus: "reported",
    note: "Laporan dibuat",
    byUid: actor.uid,
    byName: actor.name,
    createdAt: serverTimestamp(),
  })

  await batch.commit()
  return documentRef.id
}

export interface CaptureRecordInput {
  type: TechnicalRecordType
  dateTime: string
  line: string
  area: string
  machineId: string
  machineName: string
  description: string
  action?: string
  technician: string
  downtime?: number
  kategori?: KerusakanCategory
  recordData?: TechnicalRecordData
  actor: Actor
}

export async function getReportById(reportId: string): Promise<LaporanTeknik | null> {
  const snapshot = await getDoc(reportRef(reportId))
  if (!snapshot.exists()) return null
  return {
    ...(snapshot.data() as Omit<LaporanTeknik, "id">),
    id: snapshot.id,
  }
}

export async function createCaptureRecord(input: CaptureRecordInput, attachments: ReportAttachment[] = []) {
  return createReport(
    {
      tanggalKejadian: input.dateTime,
      line: input.line,
      area: input.area,
      machineId: input.machineId,
      kategori: input.kategori ?? "lainnya",
      prioritas: "medium",
      deskripsi: input.description,
      tindakanSementara: input.action ?? "",
      teknisiNama: input.technician,
      downtimeMenit: input.downtime ?? 0,
    },
    input.machineName,
    input.actor,
    attachments,
    {
      recordType: input.type,
      recordData: input.recordData,
    }
  )
}

export async function updateCaptureRecord(
  reportId: string,
  input: CaptureRecordInput,
  attachments?: ReportAttachment[]
) {
  await updateDoc(reportRef(reportId), {
    tanggalKejadian: Timestamp.fromDate(new Date(input.dateTime)),
    line: input.line.trim(),
    area: input.area?.trim() ?? "",
    machineId: input.machineId,
    machineName: input.machineName,
    kategori: input.kategori ?? "lainnya",
    deskripsi: input.description.trim(),
    tindakanSementara: input.action?.trim() ?? "",
    teknisiNama: input.technician?.trim() ?? "",
    downtimeMenit: input.downtime ?? 0,
    recordType: input.type,
    recordData: input.recordData ?? {},
    ...(attachments ? { attachments } : {}),
    syncStatus: "not_synced",
    syncedAt: null,
    updatedAt: serverTimestamp(),
    updatedBy: input.actor.uid,
  })
}

export async function updateReportStatus(input: {
  reportId: string
  fromStatus: LaporanStatus
  toStatus: LaporanStatus
  note?: string
  actor: Actor
}) {
  if (!STATUS_TRANSITIONS[input.fromStatus].includes(input.toStatus)) {
    throw new Error(
      `Transisi status ${input.fromStatus} -> ${input.toStatus} tidak diperbolehkan.`
    )
  }

  const batch = writeBatch(db)
  batch.update(reportRef(input.reportId), {
    status: input.toStatus,
    syncStatus: "not_synced",
    syncedAt: null,
    updatedAt: serverTimestamp(),
    updatedBy: input.actor.uid,
  })

  batch.set(doc(logsRef(input.reportId)), {
    fromStatus: input.fromStatus,
    toStatus: input.toStatus,
    note: input.note?.trim() ?? "",
    byUid: input.actor.uid,
    byName: input.actor.name,
    createdAt: serverTimestamp(),
  })

  await batch.commit()
}

export async function deleteReport(reportId: string) {
  await deleteDoc(reportRef(reportId))
}
