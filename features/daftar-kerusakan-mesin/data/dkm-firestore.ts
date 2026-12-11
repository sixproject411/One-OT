import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  startAfter,
  Timestamp,
  where,
  type QueryConstraint,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from "firebase/firestore"

import {
  compressImageFile,
  createThumbnail,
  MAX_PHOTO_BYTES,
  MAX_SOURCE_PHOTO_BYTES,
} from "@/features/input-laporan-teknik/lib/image-compression"
import { db } from "@/lib/firebase/config"
import { requireSupabase } from "@/lib/supabase/client"
import {
  DKM_LIVE_LIMIT,
  DKM_NUMBERING_VERSION,
  DKM_PAGE_SIZE,
  DKM_PROJECT_ID,
} from "../model/constants"
import {
  buildDkmCode,
  buildDkmFallbackReportNumber,
  buildDkmNumberPrefix,
  formatDkmNumber,
  getDkmStageNumber,
  isDkmVerifier,
  isValidDkmStageTransition,
  nextDkmSequenceFromCounter,
} from "../model/numbering"
import type { AdvanceDkmStageValues, CreateDkmFormValues } from "../model/schema"
import type {
  DkmActor,
  DkmAttachment,
  DkmLog,
  DkmReport,
  DkmStage,
} from "../model/types"

const STORAGE_BUCKET = process.env.NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET || "daily-reports"

function reportsRef() {
  return collection(db, "projects", DKM_PROJECT_ID, "reports")
}

function reportDocRef(reportId: string) {
  return doc(db, "projects", DKM_PROJECT_ID, "reports", reportId)
}

function reportLogsRef(reportId: string) {
  return collection(db, "projects", DKM_PROJECT_ID, "reports", reportId, "logs")
}

function counterDocRef(prefix: string) {
  return doc(db, "projects", DKM_PROJECT_ID, "counters", prefix)
}

function sanitizeFileName(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/_+/g, "_")
  return cleaned.slice(0, 80) || "foto.jpg"
}

export function parseLocalDateTimeInput(value: string): Date {
  const parsed = new Date(value)
  if (!Number.isNaN(parsed.getTime())) return parsed
  return new Date()
}

export async function uploadDkmAttachments(files: File[]): Promise<DkmAttachment[]> {
  if (files.length === 0) return []
  const supabase = requireSupabase()

  const uploadBatchId =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

  const uploaded: DkmAttachment[] = []
  for (let i = 0; i < files.length; i++) {
    const raw = files[i]
    if (raw.size > MAX_SOURCE_PHOTO_BYTES) {
      throw new Error(`Ukuran foto "${raw.name}" melebihi batas 25 MB.`)
    }
    const compressed = await compressImageFile(raw)
    if (compressed.size > MAX_PHOTO_BYTES) {
      throw new Error(`Ukuran foto "${raw.name}" masih melebihi 10 MB setelah kompresi.`)
    }

    const safeName = `${Date.now()}-${i + 1}-${sanitizeFileName(compressed.name)}`
    const storagePath = `projects/${DKM_PROJECT_ID}/reports/${uploadBatchId}/attachments/${safeName}`

    const { error: uploadError } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(storagePath, compressed, {
        contentType: compressed.type || "image/jpeg",
        upsert: false,
      })
    if (uploadError) {
      throw new Error(`Gagal mengunggah foto "${raw.name}": ${uploadError.message}`)
    }

    const { data: pubData } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(storagePath)

    let thumbnailPath: string | undefined
    let thumbnailUrl: string | undefined
    let thumbnailSize: number | undefined
    try {
      const thumb = await createThumbnail(compressed)
      if (thumb) {
        const tPath = `projects/${DKM_PROJECT_ID}/reports/${uploadBatchId}/thumbnails/${safeName.replace(/\.[^.]+$/, "")}.webp`
        const { error: thumbErr } = await supabase.storage
          .from(STORAGE_BUCKET)
          .upload(tPath, thumb, { contentType: "image/webp", upsert: false })
        if (!thumbErr) {
          const { data: thumbPub } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(tPath)
          thumbnailPath = tPath
          thumbnailUrl = thumbPub.publicUrl
          thumbnailSize = thumb.size
        }
      }
    } catch {
      // Thumbnail failure is non-fatal
    }

    uploaded.push({
      name: raw.name,
      path: storagePath,
      downloadUrl: pubData.publicUrl,
      ...(thumbnailPath ? { thumbnailPath, thumbnailUrl, thumbnailSize } : {}),
      contentType: compressed.type || "image/jpeg",
      size: compressed.size,
      uploadedAt: Timestamp.now(),
      storageState: "hot",
    })
  }

  return uploaded
}

export async function createDkmReport(input: {
  values: CreateDkmFormValues
  attachments: DkmAttachment[]
  actor: DkmActor
}): Promise<{ id: string; nomorDkm: string; kodeDkm: string }> {
  const eventDate = parseLocalDateTimeInput(input.values.tanggalKejadian)
  const prefix = buildDkmNumberPrefix(eventDate)
  const reportRef = doc(reportsRef())
  const logRef = doc(reportLogsRef(reportRef.id))
  const counterRef = counterDocRef(prefix)

  const kodeDkm = buildDkmCode({
    tanggalKejadian: eventDate,
    divisi: input.values.divisi,
    line: input.values.line,
    namaMesin: input.values.namaMesin,
    nomorMesin: input.values.nomorMesin,
  })
  const nomorLaporan = buildDkmFallbackReportNumber(eventDate, reportRef.id)
  let nomorDkm = ""

  await runTransaction(db, async (tx) => {
    const counterSnap = await tx.get(counterRef)
    const { sequence, nextCounterValue } = nextDkmSequenceFromCounter(
      counterSnap.exists() ? counterSnap.data()?.value : undefined
    )
    nomorDkm = formatDkmNumber(prefix, sequence)
    const nowTs = Timestamp.now()

    tx.set(counterRef, {
      value: nextCounterValue,
      prefix,
      numberingVersion: DKM_NUMBERING_VERSION,
      updatedAt: serverTimestamp(),
    })

    tx.set(reportRef, {
      nomorLaporan,
      nomorDkm,
      kodeDkm,
      numberingVersion: DKM_NUMBERING_VERSION,
      tanggalKejadian: Timestamp.fromDate(eventDate),
      divisi: input.values.divisi.trim(),
      line: input.values.line.trim(),
      namaMesin: input.values.namaMesin.trim(),
      nomorMesin: input.values.nomorMesin.trim(),
      uraianKendala: input.values.uraianKendala.trim(),
      attachments: input.attachments,
      stage: "input_laporan" satisfies DkmStage,
      stageNumber: 1,
      stageHistory: {
        input_laporan: {
          at: nowTs,
          byUid: input.actor.uid,
          byName: input.actor.name,
          note: "Laporan DKM dibuat",
        },
      },
      catatanTeknik: "",
      alatDanBahan: "",
      catatanSelesai: "",
      catatanVerifikasi: "",
      syncStatus: "not_synced",
      syncedAt: null,
      syncError: null,
      sheetTab: null,
      sheetRowNumber: null,
      createdBy: input.actor.uid,
      createdByName: input.actor.name,
      updatedBy: input.actor.uid,
      updatedByName: input.actor.name,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })

    tx.set(logRef, {
      fromStage: null,
      toStage: "input_laporan",
      note: `Laporan DKM dibuat (${nomorDkm})`,
      byUid: input.actor.uid,
      byName: input.actor.name,
      createdAt: serverTimestamp(),
    })
  })

  return { id: reportRef.id, nomorDkm, kodeDkm }
}

export async function advanceDkmStage(input: {
  reportId: string
  values: AdvanceDkmStageValues
  extraAttachments?: DkmAttachment[]
  actor: DkmActor
}): Promise<void> {
  const ref = reportDocRef(input.reportId)
  const logRef = doc(reportLogsRef(input.reportId))

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists()) {
      throw new Error("Laporan DKM tidak ditemukan.")
    }
    const current = snap.data() as Omit<DkmReport, "id">
    const fromStage = current.stage
    const toStage = input.values.nextStage

    if (!isValidDkmStageTransition(fromStage, toStage)) {
      throw new Error("Perpindahan tahap tidak valid.")
    }
    if (toStage === "verifikasi_sm_admin" && !isDkmVerifier(input.actor)) {
      throw new Error("Hanya Admin atau Section Manager yang berhak memverifikasi Tahap 5.")
    }

    const nowTs = Timestamp.now()
    const note = input.values.note.trim()
    const nextStageHistory = {
      ...(current.stageHistory || {}),
      [toStage]: {
        at: nowTs,
        byUid: input.actor.uid,
        byName: input.actor.name,
        ...(note ? { note } : {}),
      },
    }

    const mergedAttachments =
      input.extraAttachments && input.extraAttachments.length > 0
        ? [...(current.attachments || []), ...input.extraAttachments]
        : current.attachments || []

    const patch: Record<string, unknown> = {
      stage: toStage,
      stageNumber: getDkmStageNumber(toStage),
      stageHistory: nextStageHistory,
      attachments: mergedAttachments,
      syncStatus: "not_synced",
      syncedAt: null,
      syncError: null,
      updatedBy: input.actor.uid,
      updatedByName: input.actor.name,
      updatedAt: serverTimestamp(),
    }

    if (toStage === "pengecekan_teknik" && note) {
      patch.catatanTeknik = note
    } else if (toStage === "persiapan_alat_bahan") {
      if (input.values.alatDanBahan?.trim()) {
        patch.alatDanBahan = input.values.alatDanBahan.trim()
      } else if (note) {
        patch.alatDanBahan = note
      }
    } else if (toStage === "selesai_pengerjaan" && note) {
      patch.catatanSelesai = note
    } else if (toStage === "verifikasi_sm_admin" && note) {
      patch.catatanVerifikasi = note
    }

    tx.update(ref, patch)
    tx.set(logRef, {
      fromStage,
      toStage,
      note:
        note ||
        (toStage === "persiapan_alat_bahan" && input.values.alatDanBahan?.trim()
          ? `Persiapan alat/bahan: ${input.values.alatDanBahan.trim()}`
          : "Tahap diperbarui"),
      byUid: input.actor.uid,
      byName: input.actor.name,
      createdAt: serverTimestamp(),
    })
  })
}

export async function deleteDkmReport(reportId: string): Promise<void> {
  await deleteDoc(reportDocRef(reportId))
}

function mapReport(snap: QueryDocumentSnapshot): DkmReport {
  return { id: snap.id, ...(snap.data() as Omit<DkmReport, "id">) }
}

export function subscribeDkmReports(
  onData: (reports: DkmReport[], lastDoc: QueryDocumentSnapshot | null) => void,
  onError: (err: Error) => void,
  filters?: { stage?: DkmStage | "all"; divisi?: string; line?: string }
): Unsubscribe {
  const constraints: QueryConstraint[] = []
  if (filters?.stage && filters.stage !== "all") {
    constraints.push(where("stage", "==", filters.stage))
  }
  if (filters?.divisi && filters.divisi !== "all") {
    constraints.push(where("divisi", "==", filters.divisi))
  }
  if (filters?.line && filters.line !== "all") {
    constraints.push(where("line", "==", filters.line))
  }
  constraints.push(orderBy("createdAt", "desc"), limit(DKM_LIVE_LIMIT))

  return onSnapshot(
    query(reportsRef(), ...constraints),
    (snapshot) => {
      const items = snapshot.docs.map(mapReport)
      const lastDoc = snapshot.docs.length > 0 ? snapshot.docs[snapshot.docs.length - 1] : null
      onData(items, lastDoc)
    },
    (error) => onError(error)
  )
}

export async function fetchMoreDkmReports(
  afterDoc: QueryDocumentSnapshot,
  filters?: { stage?: DkmStage | "all"; divisi?: string; line?: string }
): Promise<{ reports: DkmReport[]; lastDoc: QueryDocumentSnapshot | null; hasMore: boolean }> {
  const constraints: QueryConstraint[] = []
  if (filters?.stage && filters.stage !== "all") {
    constraints.push(where("stage", "==", filters.stage))
  }
  if (filters?.divisi && filters.divisi !== "all") {
    constraints.push(where("divisi", "==", filters.divisi))
  }
  if (filters?.line && filters.line !== "all") {
    constraints.push(where("line", "==", filters.line))
  }
  constraints.push(orderBy("createdAt", "desc"), startAfter(afterDoc), limit(DKM_PAGE_SIZE))

  const snap = await getDocs(query(reportsRef(), ...constraints))
  const reports = snap.docs.map(mapReport)
  const lastDoc = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null
  return { reports, lastDoc, hasMore: snap.docs.length === DKM_PAGE_SIZE }
}

export function subscribeDkmLogs(
  reportId: string,
  onData: (logs: DkmLog[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    query(reportLogsRef(reportId), orderBy("createdAt", "desc"), limit(50)),
    (snapshot) => {
      onData(
        snapshot.docs.map((item) => ({
          id: item.id,
          ...(item.data() as Omit<DkmLog, "id">),
        }))
      )
    },
    (error) => onError(error)
  )
}

export function subscribeDkmMachineNames(
  onData: (names: string[]) => void
): Unsubscribe {
  const ref = collection(db, "projects", "input-laporan-teknik", "machines")
  return onSnapshot(
    query(ref, orderBy("name", "asc"), limit(300)),
    (snap) => {
      const names = snap.docs
        .map((d) => String(d.data()?.name ?? "").trim())
        .filter(Boolean)
      onData(names)
    },
    () => {
      // Fallback silently to static machine list if user has no access yet
      onData([])
    }
  )
}
