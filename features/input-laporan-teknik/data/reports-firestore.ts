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
  startAfter,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type QueryConstraint,
  type Unsubscribe,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"
import { requireSupabase } from "@/lib/supabase/client"
import { getAttachmentImageUrl } from "../lib/attachment-url"
import { compressImageFile, createThumbnail, MAX_PHOTO_BYTES } from "../lib/image-compression"
import { fetchLaporanStorageStatus } from "../lib/storage-status-client"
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
  nextSequenceFromCounter,
  NUMBERING_VERSION,
  RECORD_NUMBER_FIELD,
  type NumberedRecordType,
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

function formatRecordNumber(prefix: string, sequence: number) {
  return `${prefix}${String(sequence).padStart(3, "0")}`
}

function isNumberedRecordType(type?: TechnicalRecordType): type is NumberedRecordType {
  return type === "lkm"
    || type === "pm"
    || type === "lkt"
    || type === "gas-meter"
    || type === "electricity-meter"
    || type === "water-meter"
}

/**
 * Preview nomor. Nilai counter adalah nomor yang akan dipakai berikutnya
 * (commit sebelumnya menyinkronkannya ke `storedMax + 1`), jadi preview hanya
 * membaca. Counter ditulis di transaksi yang sama dengan pembuatan laporan.
 */
function getNextRecordNumber(dateTime: string, type: NumberedRecordType) {
  const prefix = buildRecordNumberPrefix(dateTime, type)
  const counterRef = doc(recordCountersRef(), prefix)

  return getDoc(counterRef).then((snapshot) => {
    const { sequence } = nextSequenceFromCounter(snapshot.data()?.value)
    return formatRecordNumber(prefix, sequence)
  })
}

export function getNextLkmNumber(dateTime: string) {
  return getNextRecordNumber(dateTime, "lkm")
}

export function getNextPmNumber(dateTime: string) {
  return getNextRecordNumber(dateTime, "pm")
}

export function getNextLktNumber(dateTime: string) {
  return getNextRecordNumber(dateTime, "lkt")
}

export function getNextMeterNumber(dateTime: string, type: MeterRecordType) {
  return getNextRecordNumber(dateTime, type)
}

export function peekNextLkmNumber(dateTime: string) {
  return getNextLkmNumber(dateTime)
}

export function peekNextPmNumber(dateTime: string) {
  return getNextPmNumber(dateTime)
}

export function peekNextLktNumber(dateTime: string) {
  return getNextLktNumber(dateTime)
}

export function peekNextMeterNumber(dateTime: string, type: MeterRecordType) {
  return getNextMeterNumber(dateTime, type)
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

/**
 * Mengambil pembacaan terakhir untuk seluruh titik meteran (gas, listrik, atau air)
 * dalam 1 query agar form batch tidak melakukan banyak query terpisah per titik.
 */
export async function getLatestMeterReadingsBefore(
  type: MeterRecordType,
  dateTime: string
): Promise<Record<string, number>> {
  const readingDate = new Date(dateTime)
  if (Number.isNaN(readingDate.getTime())) return {}

  const reportsQuery = query(
    reportsRef(),
    where("recordType", "==", type),
    where("tanggalKejadian", "<", Timestamp.fromDate(readingDate)),
    orderBy("tanggalKejadian", "desc"),
    limit(150)
  )
  const snapshot = await getDocs(reportsQuery)
  const byLocation: Record<string, number> = {}

  for (const item of snapshot.docs) {
    const data = item.data() as Partial<LaporanTeknik>
    const batchReadings = data.recordData?.gasReadings
    if (Array.isArray(batchReadings) && batchReadings.length > 0) {
      for (const entry of batchReadings) {
        const key = entry?.location?.trim().toLowerCase()
        if (!key || key in byLocation) continue
        if (typeof entry.reading === "number" && Number.isFinite(entry.reading)) {
          byLocation[key] = entry.reading
        }
      }
      continue
    }

    const reading = data.recordData?.reading
    if (typeof reading !== "number" || !Number.isFinite(reading)) continue
    const key = (data.line?.trim() || data.recordData?.meterName?.trim() || data.machineName?.trim() || "").toLowerCase()
    if (!key || key in byLocation) continue
    byLocation[key] = reading
  }

  return byLocation
}

export async function getLatestGasReadingsBefore(
  dateTime: string
): Promise<Record<string, number>> {
  return getLatestMeterReadingsBefore("gas-meter", dateTime)
}

/** Tampilan live hanya memuat laporan terbaru; riwayat diambil bertahap. */
export const LIVE_REPORT_LIMIT = 50

export function subscribeReports(
  onData: (reports: LaporanTeknik[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const reportsQuery = query(reportsRef(), orderBy("createdAt", "desc"), limit(LIVE_REPORT_LIMIT))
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

export interface ReportPage {
  reports: LaporanTeknik[]
  nextCursor: Timestamp | null
  hasMore: boolean
}

/** Ambil laporan lebih lama secara kursor, bukan dengan offset. */
export async function fetchOlderReports(
  before: Timestamp | null,
  pageSize = 50
): Promise<ReportPage> {
  const constraints: QueryConstraint[] = [orderBy("createdAt", "desc"), limit(pageSize + 1)]
  if (before) constraints.push(startAfter(before))

  const snapshot = await getDocs(query(reportsRef(), ...constraints))
  const hasMore = snapshot.docs.length > pageSize
  const docs = snapshot.docs.slice(0, pageSize)
  const nextCursor = docs.length > 0
    ? (docs[docs.length - 1]!.data().createdAt as Timestamp | null)
    : null

  return {
    reports: docs.map((item) => ({
      ...(item.data() as Omit<LaporanTeknik, "id">),
      id: item.id,
    })),
    nextCursor,
    hasMore,
  }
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

  // Katup darurat: laporan teknik adalah penyewa yang bisa digusur dari bucket
  // bersama. Jika pemakaian sudah di atas 95% budget, tolak upload sebelum
  // foto baru memperparah kondisi. Kegagalan membaca status = fail open.
  const status = await fetchLaporanStorageStatus()
  if (status && status.totalBytes >= status.budgetBytes * 0.95) {
    throw new Error(
      "Penyimpanan foto laporan teknik hampir penuh. Sinkronisasi/cleanup belum sempat berjalan; silakan coba lagi beberapa saat."
    )
  }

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

    // Thumbnail hanya untuk tabel. Kegagalan thumbnail tidak menggagalkan foto.
    let thumbnailPath: string | undefined
    let thumbnailUrl: string | undefined
    let thumbnailSize: number | undefined
    const thumbnail = await createThumbnail(originalFile)
    if (thumbnail) {
      const thumbnailName = `${safeName.replace(/\.[^.]+$/, "")}.${thumbnail.name.split(".").pop() ?? "webp"}`
      const candidatePath = `projects/${LAPORAN_PROJECT_ID}/reports/${uploadId}/thumbnails/${thumbnailName}`
      const thumbnailUpload = await supabase.storage
        .from(STORAGE_BUCKET)
        .upload(candidatePath, thumbnail, { contentType: thumbnail.type, upsert: false })
      if (thumbnailUpload.error) {
        console.warn("Gagal mengunggah thumbnail, tabel akan memakai foto asli:", thumbnailUpload.error.message)
      } else {
        thumbnailPath = candidatePath
        thumbnailSize = thumbnail.size
        thumbnailUrl = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(candidatePath).data.publicUrl
      }
    }

    attachments.push({
      name: originalFile.name,
      path,
      downloadUrl: data.publicUrl,
      contentType,
      size: file.size,
      createdAt: Timestamp.now(),
      category,
      storageState: "hot",
      ...(thumbnailPath ? { thumbnailPath, thumbnailUrl, thumbnailSize } : {}),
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
  if (attachment.storageState === "archived") {
    return getAttachmentImageUrl(attachment, "full") ?? attachment.driveWebViewLink ?? ""
  }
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

/**
 * Hapus file Supabase. Foto yang sudah diarsipkan tidak punya file di Supabase
 * dan salinan Drive-nya sengaja dipertahankan sebagai arsip permanen.
 */
export async function deleteReportAttachment(attachment: ReportAttachment) {
  if (attachment.storageState === "archived") return
  const paths = [attachment.path, attachment.thumbnailPath].filter((path): path is string => Boolean(path))
  if (paths.length === 0) return

  const { error } = await requireSupabase()
    .storage
    .from(STORAGE_BUCKET)
    .remove(paths)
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
  const now = new Date()
  const recordType = metadata?.recordType
  const recordData: TechnicalRecordData | undefined = metadata?.recordData
    ? { ...metadata.recordData }
    : isNumberedRecordType(recordType) ? {} : undefined
  const numbering = isNumberedRecordType(recordType)
    ? {
        type: recordType,
        prefix: buildRecordNumberPrefix(values.tanggalKejadian, recordType),
        field: RECORD_NUMBER_FIELD[recordType],
        counterRef: doc(recordCountersRef(), buildRecordNumberPrefix(values.tanggalKejadian, recordType)),
      }
    : null

  // Counter dan laporan ditulis dalam satu transaksi. Isi counter adalah nomor
  // berikutnya: create = 1, update = nilai lama + 1, sesuai aturan Firestore.
  // Jika transaksi gagal, counter ikut gugur supaya tidak ada nomor hangus.
  await runTransaction(db, async (transaction) => {
    if (numbering && recordData) {
      const counterSnapshot = await transaction.get(numbering.counterRef)
      const { sequence, nextCounterValue } = nextSequenceFromCounter(counterSnapshot.data()?.value)
      transaction.set(numbering.counterRef, {
        value: nextCounterValue,
        prefix: numbering.prefix,
        recordType: numbering.type,
        field: numbering.field,
        numberingVersion: NUMBERING_VERSION,
        updatedAt: serverTimestamp(),
      })
      recordData[numbering.field] = formatRecordNumber(numbering.prefix, sequence)
    }

    transaction.set(documentRef, {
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
      ...(recordType ? { recordType } : {}),
      ...(recordData ? { recordData } : {}),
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
      numberingVersion: NUMBERING_VERSION,
    })

    transaction.set(logRef, {
      fromStatus: null,
      toStatus: "reported",
      note: "Laporan dibuat",
      byUid: actor.uid,
      byName: actor.name,
      createdAt: serverTimestamp(),
    })
  })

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
  const snapshot = await getDoc(reportRef(reportId))
  if (!snapshot.exists()) return

  const data = snapshot.data() as LaporanTeknik
  const attachments = data.attachments ?? []

  // Hapus file Supabase hanya untuk attachment yang masih hot.
  // Attachment archived (file sudah dihapus, gambar dari Drive) diabaikan,
  // dan salinan Drive dipertahankan sebagai arsip permanen.
  const supabase = requireSupabase()
  const paths: string[] = []
  for (const attachment of attachments) {
    if (attachment.storageState === "archived") continue
    if (attachment.path) paths.push(attachment.path)
    if (attachment.thumbnailPath) paths.push(attachment.thumbnailPath)
  }
  if (paths.length > 0) {
    await supabase.storage.from(STORAGE_BUCKET).remove(paths)
  }

  await deleteDoc(reportRef(reportId))
}
