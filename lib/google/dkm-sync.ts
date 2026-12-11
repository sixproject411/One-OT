import { randomUUID } from "node:crypto"
import { Readable } from "node:stream"
import { google } from "googleapis"
import { Timestamp, type Firestore } from "firebase-admin/firestore"

import { DKM_PROJECT_ID, DKM_SHEET_TAB, DKM_STAGE_META } from "@/features/daftar-kerusakan-mesin/model/constants"
import type { DkmStage } from "@/features/daftar-kerusakan-mesin/model/types"
import { getGoogleSyncConfig, type GoogleSyncConfig } from "./laporan-teknik-sync"

export const DKM_REPORT_ID_HEADER = "ID Laporan"

export const DKM_SHEET_HEADERS = [
  "Nomor Laporan",
  "Nomor DKM",
  "Kode DKM",
  "Tanggal Kejadian",
  "Divisi",
  "Line",
  "Nama Mesin",
  "Nomor Mesin",
  "Uraian Kendala",
  "Tahap Saat Ini",
  "No. Tahap",
  "Pelapor",
  "Tgl Input (Tahap 1)",
  "Tgl Cek Teknik (Tahap 2)",
  "Catatan Teknik",
  "Tgl Persiapan Alat/Bahan (Tahap 3)",
  "Alat & Bahan",
  "Tgl Selesai (Tahap 4)",
  "Catatan Selesai",
  "Tgl Verifikasi SM/Admin (Tahap 5)",
  "Diverifikasi Oleh",
  "Link Foto Drive",
  "Terakhir Update",
  DKM_REPORT_ID_HEADER,
] as const

export interface DkmSyncAttachment {
  name: string
  path: string
  downloadUrl: string
  thumbnailPath?: string
  thumbnailUrl?: string
  thumbnailSize?: number
  contentType: string
  size: number
  uploadedAt?: unknown
  storageState?: "hot" | "archived"
  archivedAt?: unknown
  driveFileId?: string
  driveWebViewLink?: string
}

export interface DkmSyncStageEntry {
  at?: unknown
  byUid?: string
  byName?: string
  note?: string
}

export interface DkmSyncReport {
  id: string
  nomorLaporan?: string
  nomorDkm?: string
  kodeDkm?: string
  tanggalKejadian?: unknown
  divisi?: string
  line?: string
  namaMesin?: string
  nomorMesin?: string
  uraianKendala?: string
  attachments?: DkmSyncAttachment[]
  stage?: DkmStage
  stageNumber?: number
  stageHistory?: Partial<Record<DkmStage, DkmSyncStageEntry>>
  catatanTeknik?: string
  alatDanBahan?: string
  catatanSelesai?: string
  catatanVerifikasi?: string
  syncStatus?: string
  syncedAt?: unknown
  sheetTab?: string | null
  sheetRowNumber?: number | null
  createdByName?: string
  updatedAt?: unknown
}

export interface DkmSyncSummary {
  processed: number
  synced: number
  failed: number
  errors: Array<{ id: string; message: string }>
}

export class DkmSyncInProgressError extends Error {
  constructor() {
    super("Sinkronisasi DKM sedang berjalan. Coba lagi sebentar.")
    this.name = "DkmSyncInProgressError"
  }
}

const SHEET_TIME_ZONE = "Asia/Jakarta"
const WIB_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  timeZone: SHEET_TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
})

export function formatWibDateTime(value: unknown): string {
  if (!value) return ""
  let date: Date | null = null
  if (value instanceof Date) {
    date = value
  } else if (typeof value === "number" && Number.isFinite(value)) {
    date = new Date(value)
  } else if (typeof value === "string") {
    const parsed = new Date(value)
    if (!Number.isNaN(parsed.getTime())) date = parsed
  } else if (typeof value === "object" && "toDate" in value && typeof (value as { toDate: () => Date }).toDate === "function") {
    date = (value as { toDate: () => Date }).toDate()
  } else if (typeof value === "object" && "_seconds" in value) {
    date = new Date(Number((value as { _seconds: number })._seconds) * 1000)
  }
  if (!date || Number.isNaN(date.getTime())) return ""
  return `${WIB_FORMATTER.format(date)} WIB`
}

export function colIndexToLetter(indexZeroBased: number): string {
  let n = indexZeroBased + 1
  let out = ""
  while (n > 0) {
    const rem = (n - 1) % 26
    out = String.fromCharCode(65 + rem) + out
    n = Math.floor((n - 1) / 26)
  }
  return out
}

export function buildDkmDriveFileName(
  report: Pick<DkmSyncReport, "id" | "nomorDkm">,
  attachment: Pick<DkmSyncAttachment, "name" | "contentType">,
  index: number
): string {
  const base = (report.nomorDkm || `dkm-${report.id.slice(0, 8)}`)
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
  const extFromName = attachment.name.match(/\.([a-zA-Z0-9]{2,5})$/)?.[1]?.toLowerCase()
  const ext =
    extFromName ||
    (attachment.contentType?.includes("png")
      ? "png"
      : attachment.contentType?.includes("webp")
        ? "webp"
        : "jpg")
  return `${base}-foto-${index + 1}.${ext}`
}

export function buildDkmSheetRow(report: DkmSyncReport): Array<string | number> {
  const stage: DkmStage = report.stage ?? "input_laporan"
  const meta = DKM_STAGE_META[stage] ?? DKM_STAGE_META.input_laporan
  const history = report.stageHistory ?? {}
  const verifierEntry = history.verifikasi_sm_admin

  const driveLinks = (report.attachments ?? [])
    .map((att) => att.driveWebViewLink?.trim() || att.downloadUrl?.trim())
    .filter((url): url is string => Boolean(url))
    .join("\n")

  return [
    report.nomorLaporan ?? "",
    report.nomorDkm ?? "",
    report.kodeDkm ?? "",
    formatWibDateTime(report.tanggalKejadian),
    report.divisi ?? "",
    report.line ?? "",
    report.namaMesin ?? "",
    report.nomorMesin ?? "",
    report.uraianKendala ?? "",
    meta.label,
    meta.number,
    report.createdByName ?? "",
    formatWibDateTime(history.input_laporan?.at),
    formatWibDateTime(history.pengecekan_teknik?.at),
    report.catatanTeknik || history.pengecekan_teknik?.note || "",
    formatWibDateTime(history.persiapan_alat_bahan?.at),
    report.alatDanBahan || history.persiapan_alat_bahan?.note || "",
    formatWibDateTime(history.selesai_pengerjaan?.at),
    report.catatanSelesai || history.selesai_pengerjaan?.note || "",
    formatWibDateTime(verifierEntry?.at),
    verifierEntry?.byName
      ? report.catatanVerifikasi
        ? `${verifierEntry.byName} — ${report.catatanVerifikasi}`
        : verifierEntry.byName
      : "",
    driveLinks,
    formatWibDateTime(report.updatedAt || new Date()),
    report.id,
  ]
}

async function uploadViaAppsScript(
  config: GoogleSyncConfig,
  bytes: Buffer,
  fileName: string,
  mimeType: string
): Promise<{ id: string; webViewLink: string }> {
  if (!config.uploadWebhookUrl || !config.uploadSecret) {
    throw new Error("Webhook upload Drive belum dikonfigurasi.")
  }
  const response = await fetch(config.uploadWebhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      secret: config.uploadSecret,
      folderId: config.driveFolderId,
      fileName,
      mimeType,
      base64: bytes.toString("base64"),
    }),
    signal: AbortSignal.timeout(30_000),
  })
  if (!response.ok) {
    throw new Error(`Webhook upload Drive HTTP ${response.status}`)
  }
  const result = (await response.json()) as {
    ok?: boolean
    id?: string
    url?: string
    error?: string
  }
  if (!result.ok || !result.id) {
    throw new Error(result.error || "Webhook upload Drive gagal.")
  }
  return {
    id: result.id,
    webViewLink: result.url || `https://drive.google.com/file/d/${result.id}/view`,
  }
}

async function copyDkmAttachmentToDrive(
  drive: ReturnType<typeof google.drive>,
  config: GoogleSyncConfig,
  report: DkmSyncReport,
  attachment: DkmSyncAttachment,
  index: number
): Promise<{ driveFileId?: string; driveWebViewLink?: string }> {
  if (attachment.driveFileId && attachment.driveWebViewLink) {
    return {
      driveFileId: attachment.driveFileId,
      driveWebViewLink: attachment.driveWebViewLink,
    }
  }
  if (!attachment.downloadUrl) return {}

  const fileName = buildDkmDriveFileName(report, attachment, index)
  const res = await fetch(attachment.downloadUrl, { signal: AbortSignal.timeout(20_000) })
  if (!res.ok) {
    throw new Error(`Gagal mengunduh foto (${res.status}) untuk diunggah ke Drive.`)
  }
  const bytes = Buffer.from(await res.arrayBuffer())
  const mimeType = attachment.contentType || "image/jpeg"

  if (config.uploadWebhookUrl && config.uploadSecret) {
    const uploaded = await uploadViaAppsScript(config, bytes, fileName, mimeType)
    return { driveFileId: uploaded.id, driveWebViewLink: uploaded.webViewLink }
  }

  const created = await drive.files.create({
    requestBody: {
      name: fileName,
      parents: [config.driveFolderId],
      mimeType,
    },
    media: {
      mimeType,
      body: Readable.from(bytes),
    },
    fields: "id, webViewLink",
    supportsAllDrives: true,
  })
  const id = created.data.id ?? undefined
  const webViewLink =
    created.data.webViewLink ?? (id ? `https://drive.google.com/file/d/${id}/view` : undefined)
  return { driveFileId: id, driveWebViewLink: webViewLink }
}

const SYNC_LOCK_TTL_MS = 3 * 60 * 1000

async function acquireDkmSyncLock(db: Firestore): Promise<() => Promise<void>> {
  const lockRef = db
    .collection("projects")
    .doc(DKM_PROJECT_ID)
    .collection("locks")
    .doc("sheet-sync")
  const owner = randomUUID()
  const now = Date.now()

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(lockRef)
    const expiresAt = Number(snap.data()?.expiresAt ?? 0)
    if (snap.exists && expiresAt > now) {
      throw new DkmSyncInProgressError()
    }
    tx.set(lockRef, { owner, acquiredAt: now, expiresAt: now + SYNC_LOCK_TTL_MS })
  })

  return async () => {
    await db
      .runTransaction(async (tx) => {
        const snap = await tx.get(lockRef)
        if (snap.exists && snap.data()?.owner === owner) {
          tx.delete(lockRef)
        }
      })
      .catch(() => {})
  }
}

async function ensureDkmSheetTab(
  sheets: ReturnType<typeof google.sheets>,
  spreadsheetId: string
): Promise<number> {
  const meta = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: "sheets(properties(sheetId,title))",
  })
  const existing = meta.data.sheets?.find((s) => s.properties?.title === DKM_SHEET_TAB)
  let sheetId = existing?.properties?.sheetId

  if (sheetId === undefined || sheetId === null) {
    const added = await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: {
        requests: [{ addSheet: { properties: { title: DKM_SHEET_TAB } } }],
      },
    })
    sheetId = added.data.replies?.[0]?.addSheet?.properties?.sheetId ?? 0
  }

  const lastCol = colIndexToLetter(DKM_SHEET_HEADERS.length - 1)
  const headerRes = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `'${DKM_SHEET_TAB}'!A1:${lastCol}1`,
  })
  const existingHeaders = headerRes.data.values?.[0] ?? []
  const headersMatch =
    existingHeaders.length === DKM_SHEET_HEADERS.length &&
    DKM_SHEET_HEADERS.every((h, idx) => existingHeaders[idx] === h)

  if (!headersMatch) {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `'${DKM_SHEET_TAB}'!A1:${lastCol}1`,
      valueInputOption: "RAW",
      requestBody: { values: [[...DKM_SHEET_HEADERS]] },
    })
  }

  // Hide the trailing "ID Laporan" column and freeze row 1
  const idColIdx = DKM_SHEET_HEADERS.length - 1
  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [
        {
          updateSheetProperties: {
            properties: {
              sheetId,
              gridProperties: { frozenRowCount: 1 },
            },
            fields: "gridProperties.frozenRowCount",
          },
        },
        {
          updateDimensionProperties: {
            range: {
              sheetId,
              dimension: "COLUMNS",
              startIndex: idColIdx,
              endIndex: idColIdx + 1,
            },
            properties: { hiddenByUser: true },
            fields: "hiddenByUser",
          },
        },
      ],
    },
  })

  return sheetId
}

export async function syncDkmReports(
  db: Firestore,
  reports: DkmSyncReport[],
  configOverride?: GoogleSyncConfig | null
): Promise<DkmSyncSummary> {
  const summary: DkmSyncSummary = { processed: reports.length, synced: 0, failed: 0, errors: [] }
  if (reports.length === 0) return summary

  const config = configOverride ?? getGoogleSyncConfig()
  if (!config) {
    throw new Error("Konfigurasi Google Sheets / Drive belum lengkap.")
  }

  const releaseLock = await acquireDkmSyncLock(db)
  try {
    const sheets = google.sheets({ version: "v4", auth: config.auth })
    const drive = google.drive({ version: "v3", auth: config.auth })

    await ensureDkmSheetTab(sheets, config.spreadsheetId)

    const idColLetter = colIndexToLetter(DKM_SHEET_HEADERS.length - 1)
    const lastColLetter = idColLetter

    // Read only Column B (Nomor DKM) and trailing ID column to locate existing rows cheaply
    const [idColRes, nomorColRes] = await Promise.all([
      sheets.spreadsheets.values.get({
        spreadsheetId: config.spreadsheetId,
        range: `'${DKM_SHEET_TAB}'!${idColLetter}2:${idColLetter}`,
      }),
      sheets.spreadsheets.values.get({
        spreadsheetId: config.spreadsheetId,
        range: `'${DKM_SHEET_TAB}'!B2:B`,
      }),
    ])

    const byId = new Map<string, number>()
    const byNomor = new Map<string, number>()
    const idValues = idColRes.data.values ?? []
    const nomorValues = nomorColRes.data.values ?? []
    const existingRowCount = Math.max(idValues.length, nomorValues.length)

    for (let i = 0; i < existingRowCount; i++) {
      const rowNum = i + 2
      const idVal = String(idValues[i]?.[0] ?? "").trim()
      const nomorVal = String(nomorValues[i]?.[0] ?? "").trim()
      if (idVal) byId.set(idVal, rowNum)
      if (nomorVal) byNomor.set(nomorVal, rowNum)
    }

    const updates: Array<{ range: string; values: Array<Array<string | number>> }> = []
    const appends: Array<{ report: DkmSyncReport; row: Array<string | number>; driveByPath: Map<string, { driveFileId?: string; driveWebViewLink?: string }> }> = []
    const updatedItems: Array<{ report: DkmSyncReport; rowNumber: number; driveByPath: Map<string, { driveFileId?: string; driveWebViewLink?: string }> }> = []

    for (const report of reports) {
      try {
        const driveByPath = new Map<string, { driveFileId?: string; driveWebViewLink?: string }>()
        const nextAttachments: DkmSyncAttachment[] = []
        const rawAttachments = report.attachments ?? []

        for (let i = 0; i < rawAttachments.length; i++) {
          const att = rawAttachments[i]
          const copied = await copyDkmAttachmentToDrive(drive, config, report, att, i)
          if (copied.driveFileId || copied.driveWebViewLink) {
            driveByPath.set(att.path, copied)
          }
          nextAttachments.push({ ...att, ...copied })
        }

        const enriched: DkmSyncReport = { ...report, attachments: nextAttachments }
        const rowValues = buildDkmSheetRow(enriched)

        const existingRow =
          byId.get(report.id) ??
          (report.nomorDkm ? byNomor.get(report.nomorDkm.trim()) : undefined)

        if (existingRow) {
          updates.push({
            range: `'${DKM_SHEET_TAB}'!A${existingRow}:${lastColLetter}${existingRow}`,
            values: [rowValues],
          })
          updatedItems.push({ report: enriched, rowNumber: existingRow, driveByPath })
        } else {
          appends.push({ report: enriched, row: rowValues, driveByPath })
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : "Gagal memproses sinkronisasi DKM."
        summary.failed++
        summary.errors.push({ id: report.id, message })
        await db
          .collection("projects")
          .doc(DKM_PROJECT_ID)
          .collection("reports")
          .doc(report.id)
          .update({
            syncStatus: "failed",
            syncError: message.slice(0, 500),
          })
          .catch(() => {})
      }
    }

    // 1. In-place batchUpdate for existing rows (stage/status updates!)
    if (updates.length > 0) {
      await sheets.spreadsheets.values.batchUpdate({
        spreadsheetId: config.spreadsheetId,
        requestBody: {
          valueInputOption: "USER_ENTERED",
          data: updates,
        },
      })
    }

    // 2. Append brand-new rows
    let nextAppendRow = existingRowCount + 2
    if (appends.length > 0) {
      const appendRes = await sheets.spreadsheets.values.append({
        spreadsheetId: config.spreadsheetId,
        range: `'${DKM_SHEET_TAB}'!A:${lastColLetter}`,
        valueInputOption: "USER_ENTERED",
        insertDataOption: "INSERT_ROWS",
        requestBody: {
          values: appends.map((a) => a.row),
        },
      })
      const updatedRange = appendRes.data.updates?.updatedRange ?? ""
      const rowMatch = updatedRange.match(/![A-Z]+(\d+):/)
      if (rowMatch) {
        nextAppendRow = Number(rowMatch[1])
      }
    }

    const syncedAt = Timestamp.now()
    const allSucceeded = [
      ...updatedItems,
      ...appends.map((item, idx) => ({
        report: item.report,
        rowNumber: nextAppendRow + idx,
        driveByPath: item.driveByPath,
      })),
    ]

    for (const item of allSucceeded) {
      const ref = db
        .collection("projects")
        .doc(DKM_PROJECT_ID)
        .collection("reports")
        .doc(item.report.id)
      // Transactional attachment merge prevents overwriting concurrent edits/uploads
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref)
        if (!snap.exists) return
        const freshAttachments = (snap.data()?.attachments ?? []) as DkmSyncAttachment[]
        const mergedAttachments = freshAttachments.map((att) => {
          const copied = item.driveByPath.get(att.path)
          return copied ? { ...att, ...copied } : att
        })
        tx.update(ref, {
          attachments: mergedAttachments,
          syncStatus: "synced",
          syncedAt,
          syncError: null,
          sheetTab: DKM_SHEET_TAB,
          sheetRowNumber: item.rowNumber,
        })
      })
      summary.synced++
    }

    return summary
  } finally {
    await releaseLock()
  }
}
