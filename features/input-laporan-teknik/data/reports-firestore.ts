import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"
import { requireSupabase } from "@/lib/supabase/client"
import type { LaporanTeknikFormValues } from "../model/schema"
import type {
  LaporanStatus,
  LaporanTeknik,
  LaporanTeknikLog,
  ReportAttachment,
} from "../model/types"
import { STATUS_TRANSITIONS } from "../model/constants"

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

export async function uploadReportAttachments(
  reportId: string,
  files: File[]
): Promise<ReportAttachment[]> {
  const attachments: ReportAttachment[] = []
  const supabase = requireSupabase()

  for (const file of files) {
    if (!file.type.startsWith("image/")) {
      throw new Error(`Format file tidak didukung: ${file.name}`)
    }
    if (file.size > 10 * 1024 * 1024) {
      throw new Error(`Ukuran foto maksimal 10 MB: ${file.name}`)
    }

    const extension = file.name.includes(".")
      ? file.name.slice(file.name.lastIndexOf(".")).toLowerCase()
      : ".jpg"
    const safeName = `${Date.now()}-${crypto.randomUUID()}${extension}`
    const path = `projects/${LAPORAN_PROJECT_ID}/reports/${reportId}/attachments/${safeName}`
    const { error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(path, file, { contentType: file.type, upsert: false })
    if (error) throw new Error(`Gagal mengunggah ${file.name}: ${error.message}`)

    const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path)

    attachments.push({
      name: file.name,
      path,
      downloadUrl: data.publicUrl,
      contentType: file.type,
      size: file.size,
      createdAt: Timestamp.now(),
    })
  }

  return attachments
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
  attachments: ReportAttachment[]
) {
  await updateDoc(reportRef(reportId), {
    attachments,
    updatedAt: serverTimestamp(),
  })
}

export async function createReport(
  values: LaporanTeknikFormValues,
  machineName: string,
  actor: Actor,
  attachments: ReportAttachment[] = []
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
