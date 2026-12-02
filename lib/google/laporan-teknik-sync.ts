import { randomUUID } from "node:crypto"
import { Readable } from "node:stream"

import { google } from "googleapis"
import { Timestamp, type Firestore } from "firebase-admin/firestore"

import {
  calculateLineStopMinutesFromSheetCells,
  formatLineStopColumn,
  normalizeLineStops,
  resolveTotalLineStopMinutes,
} from "../../features/input-laporan-teknik/lib/line-stop"

type SheetsClient = ReturnType<typeof google.sheets>
type DriveClient = ReturnType<typeof google.drive>

export const SHEET_TITLES = ["LKM", "PM", "LKT", "Gas", "Listrik", "Air"] as const
export type SheetTitle = (typeof SHEET_TITLES)[number]

/** Hanya kolom yang benar-benar dibutuhkan petugas yang ditampilkan di Sheet. */
const WORKFLOW_HEADERS = [
  "Tanggal Kejadian",
  "Bulan Kejadian",
  "Tahun Kejadian",
  "Nomor Dokumen",
  "Kode Dokumen",
  "Jam Kerja",
  "Tim Kerja",
  "Line",
  "Teknisi",
  "Mesin",
  "Kategori",
  "Deskripsi",
  "Tindakan",
  "Waktu Diterima",
  "Waktu Dikerjakan",
  "Waktu Selesai",
  "Waktu Diserahkan",
  "Line Stop",
  "Line Start",
  "Spare Part",
  "Link Foto LKM",
  "Link Foto Sebelum",
  "Link Foto Sesudah",
]

const METER_HEADERS = [
  "Tanggal Kejadian",
  "Jam Kerja",
  "Nomor Meter",
  "Nama Meter",
  "Pembacaan",
  "Unit",
  "Pemakaian",
  "Link Foto Meter",
  "Mesin",
  "Line",
  "Tim Kerja",
]

/**
 * Identitas baris Sheet. Kolom ini disembunyikan agar petugas hanya melihat
 * kolom operasional, tetapi sync memakai ID laporan Firestore (bukan nomor
 * dokumen) supaya dua laporan bernomor sama tidak saling menimpa.
 */
export const REPORT_ID_HEADER = "ID Laporan"

/** PM bukan pekerjaan downtime, jadi seluruh waktu downtime tidak ditampilkan. */
const DOWNTIME_TIME_HEADERS = [
  "Waktu Diterima",
  "Waktu Dikerjakan",
  "Waktu Selesai",
  "Waktu Diserahkan",
  "Line Stop",
  "Line Start",
]

function workflowHeaders(isLkm: boolean, photoHeader = "Link Foto LKM"): string[] {
  const headers = [...WORKFLOW_HEADERS]
  const photoIndex = headers.indexOf("Link Foto LKM")
  if (photoIndex >= 0) headers[photoIndex] = photoHeader
  if (!isLkm) {
    for (const header of DOWNTIME_TIME_HEADERS) {
      const index = headers.indexOf(header)
      if (index >= 0) headers.splice(index, 1)
    }
    return headers
  }
  // Hanya LKM yang memiliki nomor mesin (setelah Mesin) serta repair time & downtime line stop (setelah Line Start).
  const machineIndex = headers.indexOf("Mesin")
  if (machineIndex >= 0) headers.splice(machineIndex + 1, 0, "Nomor Mesin")
  const lineStartIndex = headers.indexOf("Line Start")
  headers.splice(lineStartIndex >= 0 ? lineStartIndex + 1 : headers.length, 0, "Repair Time Menit", "Downtime Line Stop Menit")
  return headers
}

const GAS_METER_HEADERS = METER_HEADERS.filter((header) => header !== "Nama Meter")
const WATER_METER_HEADERS = [
  ...METER_HEADERS.slice(0, 7),
  "pH",
  "Debit",
  ...METER_HEADERS.slice(7),
]

export const SHEET_HEADERS: Record<SheetTitle, string[]> = {
  LKM: [...workflowHeaders(true), REPORT_ID_HEADER],
  PM: [...workflowHeaders(false), REPORT_ID_HEADER],
  LKT: [...workflowHeaders(false, "Link Foto LKT"), REPORT_ID_HEADER],
  Gas: [...GAS_METER_HEADERS, REPORT_ID_HEADER],
  Listrik: [...METER_HEADERS, REPORT_ID_HEADER],
  Air: [...WATER_METER_HEADERS, REPORT_ID_HEADER],
}

/** Rentang ini sengaja lebih lebar dari jumlah kolom agar aman saat header bertambah. */
const READ_RANGE = "A1:ZZ1"

export interface SyncAttachment {
  name?: string
  path?: string
  downloadUrl?: string
  contentType?: string
  category?: string
  driveFileId?: string
  driveWebViewLink?: string
  /** Diisi bila salinan Drive gagal; laporan tetap masuk Sheet dan dicoba lagi. */
  driveError?: string
}

export interface SyncReport {
  id: string
  nomorLaporan?: string
  tanggalKejadian?: unknown
  line?: string
  area?: string
  machineName?: string
  kategori?: string
  prioritas?: string
  deskripsi?: string
  tindakanSementara?: string
  pelaporNama?: string
  teknisiNama?: string
  recordType?: string
  recordData?: Record<string, unknown>
  status?: string
  syncStatus?: "not_synced" | "synced" | "failed"
  downtimeMenit?: number
  attachments?: SyncAttachment[]
  createdAt?: unknown
  updatedAt?: unknown
  /** Waktu percobaan sinkron terakhir; dipakai backoff auto-sync saat gagal. */
  syncedAt?: unknown
}

export interface GoogleSyncConfig {
  spreadsheetId: string
  driveFolderId: string
  /** Wajib bila folder foto berada di Shared Drive (service account tidak punya kuota My Drive). */
  sharedDriveId?: string
  /**
   * Web app Apps Script milik pemilik folder. Dipakai agar unggah Drive memakai
   * kuota pemilik folder, bukan kuota service account yang bernilai 0.
   */
  uploadWebhookUrl?: string
  uploadSecret?: string
  auth: InstanceType<typeof google.auth.JWT>
}

export interface SyncSummary {
  processed: number
  synced: number
  failed: number
  errors: Array<{ id: string; message: string }>
}

export function getGoogleSyncConfig(): GoogleSyncConfig | null {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON
  const spreadsheetId = process.env.GOOGLE_SHEET_ID
  const driveFolderId = process.env.GOOGLE_DRIVE_FOLDER_ID
  if (!raw || !spreadsheetId || !driveFolderId) return null

  const sharedDriveId = process.env.GOOGLE_DRIVE_SHARED_DRIVE_ID?.trim() || undefined
  const uploadWebhookUrl = process.env.GOOGLE_DRIVE_UPLOAD_WEBHOOK_URL?.trim() || undefined
  const uploadSecret = process.env.GOOGLE_DRIVE_UPLOAD_SECRET?.trim() || undefined

  try {
    const parsed = JSON.parse(raw) as { client_email: string; private_key: string }
    if (!parsed.client_email || !parsed.private_key) return null
    return {
      spreadsheetId,
      driveFolderId,
      ...(sharedDriveId ? { sharedDriveId } : {}),
      ...(uploadWebhookUrl && uploadSecret ? { uploadWebhookUrl, uploadSecret } : {}),
      auth: new google.auth.JWT({
        email: parsed.client_email,
        key: parsed.private_key.replace(/\\n/g, "\n"),
        scopes: [
          "https://www.googleapis.com/auth/spreadsheets",
          "https://www.googleapis.com/auth/drive",
        ],
      }),
    }
  } catch (error) {
    console.error("GOOGLE_SERVICE_ACCOUNT_JSON tidak valid:", error)
    return null
  }
}

/** Laporan lama tanpa recordType mengikuti tab LKM dan diberi catatan legacy. */
export function sheetForRecordType(recordType?: string): SheetTitle {
  switch (recordType) {
    case "pm":
      return "PM"
    case "lkt":
      return "LKT"
    case "gas-meter":
      return "Gas"
    case "electricity-meter":
      return "Listrik"
    case "water-meter":
      return "Air"
    case "lkm":
    default:
      return "LKM"
  }
}

function stringValue(value: unknown): string {
  if (value === null || value === undefined) return ""
  if (typeof value === "string") return value
  if (typeof value === "number" || typeof value === "boolean") return String(value)
  return ""
}

function numberValue(value: unknown): number | "" {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value)
  return ""
}

const SHEET_TIME_ZONE = "Asia/Jakarta"

const MONTH_NAMES_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const

const SHEET_DATE_CELL = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/

export function formatSheetDateParts(value: unknown): {
  date: string
  month: string
  year: number | ""
} {
  const date = toDateValue(value)
  if (!date) return { date: "", month: "", year: "" }
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: SHEET_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(date)
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? ""
  const day = get("day")
  const monthNum = Number(get("month"))
  const yearNum = Number(get("year"))
  return {
    date: day,
    month: MONTH_NAMES_ID[monthNum - 1] ?? "",
    year: Number.isFinite(yearNum) && yearNum > 0 ? yearNum : "",
  }
}

function parseDatePartsFromSheetCell(value: unknown): { day: string; month: string; year: number | "" } {
  const text = stringValue(value).trim()
  const match = SHEET_DATE_CELL.exec(text)
  if (!match) return { day: text, month: "", year: "" }
  const monthNum = Number(match[2])
  const yearNum = Number(match[3])
  return {
    day: match[1].padStart(2, "0"),
    month: MONTH_NAMES_ID[monthNum - 1] ?? "",
    year: Number.isFinite(yearNum) && yearNum > 0 ? yearNum : "",
  }
}

const ISO_LOCAL_DATETIME = /^(\d{4}-\d{2}-\d{2})[T\s](\d{2}):(\d{2})(?::\d{2})?/

/**
 * Memastikan format jam yang ditulis ke Google Sheet selalu 24 jam (`YYYY-MM-DD HH:mm`),
 * tanpa `T` maupun AM/PM. Mendukung teks multi-baris (mis. multi Line Stop).
 */
export function formatSheetDateTime24(value: unknown): string {
  const raw = stringValue(value).trim()
  if (!raw) return ""
  return raw
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim()
      if (!trimmed) return ""
      const direct = ISO_LOCAL_DATETIME.exec(trimmed)
      if (direct) return `${direct[1]} ${direct[2]}:${direct[3]}`
      const parsed = toDateValue(trimmed)
      if (!parsed) return trimmed
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: SHEET_TIME_ZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).formatToParts(parsed)
      const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? ""
      return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}`
    })
    .filter(Boolean)
    .join("\n")
}

function toDateValue(value: unknown): Date | null {
  if (!value) return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  if (typeof value === "object" && value !== null && "toDate" in value) {
    try {
      const date = (value as { toDate: () => Date }).toDate()
      return date instanceof Date && !Number.isNaN(date.getTime()) ? date : null
    } catch {
      return null
    }
  }
  if (typeof value === "string" || typeof value === "number") {
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? null : date
  }
  return null
}

/**
 * Format kolom "Tanggal Kejadian" untuk petugas. Zona Asia/Jakarta:
 * LKM/PM cukup tanggal (dd/MM/yyyy), meter perlu jam (dd/MM/yyyy HH:mm).
 */
export function formatSheetDate(value: unknown, withTime: boolean): string {
  const date = toDateValue(value)
  if (!date) return ""

  const options: Intl.DateTimeFormatOptions = {
    timeZone: SHEET_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }
  if (withTime) {
    options.hour = "2-digit"
    options.minute = "2-digit"
    options.hourCycle = "h23"
  }

  const parts = new Intl.DateTimeFormat("en-GB", options).formatToParts(date)
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? ""
  const base = `${pick("day")}/${pick("month")}/${pick("year")}`
  if (!withTime) return base
  return `${base} ${pick("hour")}:${pick("minute")}`
}

export function toIsoString(value: unknown): string {
  if (!value) return ""
  if (value instanceof Date) return value.toISOString()
  if (typeof value === "object" && value !== null && "toDate" in value) {
    try {
      const date = (value as { toDate: () => Date }).toDate()
      return date instanceof Date && !Number.isNaN(date.getTime()) ? date.toISOString() : ""
    } catch {
      return ""
    }
  }
  if (typeof value === "string" || typeof value === "number") {
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? String(value) : date.toISOString()
  }
  return ""
}

function reportNumber(report: SyncReport): string {
  const data = report.recordData ?? {}
  return stringValue(data.nomorLkm)
    || stringValue(data.nomorPm)
    || stringValue(data.nomorLkt)
    || stringValue(data.nomorMeter)
    || stringValue(report.nomorLaporan)
}

/**
 * Nomor dokumen yang ditampilkan di Sheet: Nomor Dokumen untuk LKM/PM/LKT,
 * Nomor Meter untuk tab meter. Nomor ini informatif, bukan identitas baris.
 */
export function sheetDocumentNumber(sheet: SheetTitle, report: SyncReport): string {
  const data = report.recordData ?? {}
  if (sheet === "LKM") return stringValue(data.nomorLkm) || reportNumber(report)
  if (sheet === "PM") return stringValue(data.nomorPm) || reportNumber(report)
  if (sheet === "LKT") return stringValue(data.nomorLkt) || reportNumber(report)
  return stringValue(data.nomorMeter) || reportNumber(report)
}

/**
 * Kunci baris Sheet. Sejak duplikat nomor ditemukan, identitas baris memakai ID
 * laporan Firestore sehingga satu laporan selalu punya satu baris sendiri.
 */
export function sheetRowKey(_sheet: SheetTitle, report: SyncReport): string {
  return report.id
}

/** Kolom nomor dokumen pada header Sheet, dipakai untuk urutan tampilan. */
export function sheetNumberColumn(sheet: SheetTitle): number {
  return SHEET_HEADERS[sheet].indexOf(
    sheet === "LKM" || sheet === "PM" || sheet === "LKT" ? "Nomor Dokumen" : "Nomor Meter"
  )
}

/** Kolom identitas baris (ID laporan Firestore) pada header Sheet. */
export function sheetIdColumn(sheet: SheetTitle): number {
  return SHEET_HEADERS[sheet].indexOf(REPORT_ID_HEADER)
}

interface ParsedSheetKey {
  dateKey: number
  sequence: number
}

/**
 * Nomor dokumen berformat `<jenis>-<ddMMyy>-<urutan>` (format lama bisa
 * menyisipkan kode regu sebelum urutan). Tanggal dan urutan harus dipisah agar
 * `...-100` benar-benar dianggap lebih besar dari `...-099`.
 */
function parseSheetKey(value: string): ParsedSheetKey | null {
  const match = /^[a-z]+-(\d{6}|\d{8})-(?:[^-\s]+-)?(\d+)$/i.exec(value.trim())
  if (!match) return null

  const datePart = match[1]
  const sequence = Number(match[2])
  if (!Number.isSafeInteger(sequence)) return null

  const year = datePart.length === 6
    ? 2000 + Number(datePart.slice(4, 6))
    : Number(datePart.slice(0, 4))
  const month = datePart.length === 6
    ? Number(datePart.slice(2, 4))
    : Number(datePart.slice(4, 6))
  const day = datePart.length === 6
    ? Number(datePart.slice(0, 2))
    : Number(datePart.slice(6, 8))

  const dateKey = Date.UTC(year, month - 1, day)
  return Number.isFinite(dateKey) ? { dateKey, sequence } : null
}

/**
 * Urutan baris Sheet: nomor dokumen terbesar di atas. Nomor yang tidak bisa
 * dibaca (data legacy) diletakkan paling bawah agar tidak mengacak urutan.
 */
export function compareSheetRowKeys(a: string, b: string): number {
  const left = parseSheetKey(a)
  const right = parseSheetKey(b)
  if (left && right) {
    if (left.dateKey !== right.dateKey) return right.dateKey - left.dateKey
    if (left.sequence !== right.sequence) return right.sequence - left.sequence
    return b.localeCompare(a)
  }
  if (left) return -1
  if (right) return 1
  return b.localeCompare(a)
}

function sortSheetRows(rows: unknown[][], keyColumn: number, idColumn: number): unknown[][] {
  const column = keyColumn >= 0 ? keyColumn : 1
  return [...rows].sort((a, b) => {
    const byNumber = compareSheetRowKeys(stringValue(a[column]), stringValue(b[column]))
    // Nomor sama (data lama) tetap punya urutan stabil berdasarkan ID laporan.
    if (byNumber !== 0) return byNumber
    return stringValue(a[idColumn]).localeCompare(stringValue(b[idColumn]))
  })
}

function sparePartsLabel(value: unknown): string {
  if (!Array.isArray(value)) return ""
  return value
    .map((item) => {
      if (!item || typeof item !== "object") return ""
      const part = item as { name?: unknown; quantity?: unknown }
      const name = stringValue(part.name)
      const quantity = numberValue(part.quantity)
      return name ? `${name}${quantity !== "" ? ` (${String(quantity)})` : ""}` : ""
    })
    .filter(Boolean)
    .join(", ")
}

/**
 * Foto dikelompokkan per kategori ke kolom masing-masing. Beberapa foto dalam
 * satu kategori tetap berada di sel yang sama, dipisah dengan baris baru.
 */
function photoLinksByCategory(
  attachments: SyncAttachment[],
  buckets: Record<string, string[]>
): Record<string, string> {
  const result: Record<string, string> = {}
  for (const [column, categories] of Object.entries(buckets)) {
    result[column] = attachments
      .filter((item) => categories.includes(stringValue(item.category)))
      // Yang ditampilkan di Sheet adalah salinan Drive; URL Supabase tetap
      // disimpan di Firestore sebagai sumber gambar, bukan untuk ditampilkan.
      .map((item) => stringValue(item.driveWebViewLink))
      .filter(Boolean)
      .join("\n")
  }
  return result
}

export function buildSheetRow(sheet: SheetTitle, report: SyncReport): unknown[] {
  const data = report.recordData ?? {}
  const attachments = report.attachments ?? []
  const jamKerja = stringValue(data.jamKerja) || stringValue(data.shift)
  const kategori = stringValue(data.kategoriKerusakan) || stringValue(report.kategori)

  if (sheet === "LKM" || sheet === "PM" || sheet === "LKT") {
    const mainPhotoColumn = sheet === "LKT" ? "lkt" : "lkm"
    // Foto tanpa kategori (data lama) dan foto pendukung masuk ke kolom foto utama.
    const photos = photoLinksByCategory(attachments, {
      [mainPhotoColumn]: [mainPhotoColumn, "support", ""],
      before: ["before"],
      after: ["after"],
    })
    const kodeDokumen = sheet === "LKM"
      ? stringValue(data.kodeDowntime)
      : sheet === "PM" ? stringValue(data.kodePm) : stringValue(data.kodeLkt)

    const lineStops = sheet === "LKM" ? normalizeLineStops(data) : []
    const totalLineStopMenit = sheet === "LKM" ? resolveTotalLineStopMinutes(data) : 0
    const dateParts = formatSheetDateParts(report.tanggalKejadian)

    return [
      dateParts.date,
      dateParts.month,
      dateParts.year,
      sheetDocumentNumber(sheet, report),
      kodeDokumen,
      jamKerja,
      stringValue(data.timKerja),
      stringValue(report.line),
      stringValue(report.teknisiNama),
      stringValue(report.machineName) || stringValue(data.nomorMesin),
      ...(sheet === "LKM" ? [stringValue(data.nomorMesin)] : []),
      kategori,
      stringValue(report.deskripsi),
      stringValue(report.tindakanSementara),
      ...(sheet === "LKM"
        ? [
            formatSheetDateTime24(data.waktuDiterima),
            formatSheetDateTime24(data.waktuDikerjakan),
            formatSheetDateTime24(data.waktuSelesai),
            formatSheetDateTime24(data.waktuDiserahkan),
            formatSheetDateTime24(formatLineStopColumn(lineStops, "lineStop")),
            formatSheetDateTime24(formatLineStopColumn(lineStops, "lineStart")),
            numberValue(report.downtimeMenit),
            totalLineStopMenit,
          ]
        : []),
      sparePartsLabel(data.sparePartsUsed),
      photos[mainPhotoColumn],
      photos.before,
      photos.after,
      report.id,
    ]
  }

  const photos = photoLinksByCategory(attachments, {
    meter: ["meter", "lkm", "support", ""],
  })

  if (sheet === "Gas") {
    const gasReadings = Array.isArray(data.gasReadings)
      ? data.gasReadings.filter((item): item is { location?: unknown; reading?: unknown; usage?: unknown; unit?: unknown } =>
          Boolean(item && typeof item === "object")
        )
      : []

    if (gasReadings.length > 0) {
      const readingSummary = gasReadings
        .map((item) => `${stringValue(item.location)}: ${String(numberValue(item.reading))} M3`)
        .join("\n")
      const locationList = gasReadings
        .map((item) => stringValue(item.location))
        .filter(Boolean)
        .join("\n")
      return [
        formatSheetDate(report.tanggalKejadian, true),
        jamKerja,
        sheetDocumentNumber(sheet, report),
        readingSummary,
        "M3",
        numberValue(data.usage),
        photos.meter,
        stringValue(report.machineName) || "Rekap Meteran Gas",
        locationList || stringValue(report.line),
        stringValue(data.timKerja),
        report.id,
      ]
    }
  }

  return [
    formatSheetDate(report.tanggalKejadian, true),
    jamKerja,
    sheetDocumentNumber(sheet, report),
    ...(sheet === "Gas" ? [] : [stringValue(data.meterName)]),
    numberValue(data.reading),
    sheet === "Gas" ? (stringValue(data.unit) || "M3") : stringValue(data.unit),
    numberValue(data.usage),
    ...(sheet === "Air" ? [numberValue(data.ph), numberValue(data.debit)] : []),
    photos.meter,
    stringValue(report.machineName) || stringValue(data.nomorMesin),
    stringValue(report.line),
    stringValue(data.timKerja),
    report.id,
  ]
}

function safeFileNamePart(value: string): string {
  return value
    .trim()
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80)
}

export function buildDriveFileName(
  report: SyncReport,
  attachment: SyncAttachment,
  index: number
): string {
  const number = safeFileNamePart(reportNumber(report) || report.id) || "laporan"
  const category = safeFileNamePart(attachment.category ?? "foto") || "foto"
  const original = safeFileNamePart(attachment.name ?? "foto.jpg") || `foto-${index + 1}.jpg`
  return `${number}__${category}__${index + 1}__${original}`
}

function driveQueryString(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'")
}

interface SheetTabIds {
  byTitle: Map<string, number>
}

async function readTabIds(sheets: SheetsClient, spreadsheetId: string): Promise<SheetTabIds> {
  const metadata = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: "sheets.properties(title,sheetId)",
  })
  const byTitle = new Map<string, number>()
  for (const item of metadata.data.sheets ?? []) {
    const title = item.properties?.title
    const sheetId = item.properties?.sheetId
    if (title && typeof sheetId === "number") byTitle.set(title, sheetId)
  }
  return { byTitle }
}

async function ensureTabs(sheets: SheetsClient, spreadsheetId: string): Promise<SheetTabIds> {
  const tabs = await readTabIds(sheets, spreadsheetId)
  const requests = SHEET_TITLES
    .filter((title) => !tabs.byTitle.has(title))
    .map((title) => ({ addSheet: { properties: { title } } }))

  if (requests.length > 0) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: { requests },
    })
    console.log("Sheet tab dibuat:", requests.length)
    return readTabIds(sheets, spreadsheetId)
  }

  return tabs
}

const SHEET_HEADER_ALIASES: Record<string, string[]> = {
  "Repair Time Menit": ["Downtime Menit"],
  "Downtime Line Stop Menit": ["Total Line Stop Menit"],
}

/**
 * Memetakan ulang baris Sheet lama ke susunan header baru berdasarkan nama kolom
 * agar penambahan atau perubahan nama kolom (mis. Repair Time Menit & Downtime
 * Line Stop Menit) tidak menggeser atau merusak data yang sudah ada di Sheet.
 */
export function remapSheetRowsForHeaders(
  existingHeaders: string[],
  expectedHeaders: string[],
  rows: unknown[][]
): unknown[][] {
  const existingIndex = new Map<string, number>()
  existingHeaders.forEach((header, index) => {
    const key = stringValue(header).trim()
    if (key && !existingIndex.has(key)) existingIndex.set(key, index)
  })

  const dateIndex = existingIndex.get("Tanggal Kejadian")
  const lineStopIndex = existingIndex.get("Line Stop")
  const lineStartIndex = existingIndex.get("Line Start")

  return rows.map((row) =>
    expectedHeaders.map((header) => {
      const directIndex = existingIndex.get(header)
      if (directIndex !== undefined) {
        if (header === "Tanggal Kejadian" && expectedHeaders.includes("Bulan Kejadian")) {
          return parseDatePartsFromSheetCell(row[directIndex]).day
        }
        return row[directIndex] ?? ""
      }
      const aliasIndex = SHEET_HEADER_ALIASES[header]
        ?.map((alias) => existingIndex.get(alias))
        .find((index) => index !== undefined)
      if (aliasIndex !== undefined) {
        return row[aliasIndex] ?? ""
      }
      if ((header === "Bulan Kejadian" || header === "Tahun Kejadian") && dateIndex !== undefined) {
        const parsed = parseDatePartsFromSheetCell(row[dateIndex])
        return header === "Bulan Kejadian" ? parsed.month : parsed.year
      }
      if (
        header === "Downtime Line Stop Menit"
        && lineStopIndex !== undefined
        && lineStartIndex !== undefined
      ) {
        return calculateLineStopMinutesFromSheetCells(row[lineStopIndex], row[lineStartIndex])
      }
      return ""
    })
  )
}

/**
 * Sembunyikan kolom ID laporan agar tampilan petugas tetap sama seperti
 * sebelumnya, sementara sync masih bisa memakai identitas yang unik.
 * Kolom operasional di sebelah kirinya ikut dipastikan terlihat bila jumlah
 * kolom bertambah dari layout lama.
 */
async function hideReportIdColumn(
  sheets: SheetsClient,
  spreadsheetId: string,
  sheet: SheetTitle,
  sheetId: number | undefined
) {
  const index = sheetIdColumn(sheet)
  if (index < 0 || typeof sheetId !== "number") return

  const requests = []
  if (index > 0) {
    requests.push({
      updateDimensionProperties: {
        range: { sheetId, dimension: "COLUMNS", startIndex: 0, endIndex: index },
        properties: { hiddenByUser: false },
        fields: "hiddenByUser",
      },
    })
  }
  requests.push({
    updateDimensionProperties: {
      range: { sheetId, dimension: "COLUMNS", startIndex: index, endIndex: index + 1 },
      properties: { hiddenByUser: true },
      fields: "hiddenByUser",
    },
  })

  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: { requests },
  })
}

async function ensureHeader(
  sheets: SheetsClient,
  spreadsheetId: string,
  sheet: SheetTitle,
  sheetId?: number
) {
  const current = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `'${sheet}'!${READ_RANGE}`,
  })
  const existing = (current.data.values?.[0] ?? []).map((value) => stringValue(value))
  const expected = SHEET_HEADERS[sheet]

  if (existing.length === expected.length && existing.every((value, index) => value === expected[index])) {
    return
  }

  const hasMatchingHeaders = existing.some((header) => expected.includes(header))
  if (hasMatchingHeaders) {
    const full = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `'${sheet}'!A:ZZ`,
      valueRenderOption: "UNFORMATTED_VALUE",
    })
    const existingRows = (full.data.values ?? [])
      .slice(1)
      .filter((row) => row.some((cell) => stringValue(cell).trim()))

    if (existingRows.length > 0) {
      const remapped = remapSheetRowsForHeaders(existing, expected, existingRows)
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `'${sheet}'!A1`,
        valueInputOption: "RAW",
        requestBody: { values: [expected, ...remapped] },
      })
      await hideReportIdColumn(sheets, spreadsheetId, sheet, sheetId)
      return
    }
  }

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `'${sheet}'!A1`,
    valueInputOption: "RAW",
    requestBody: { values: [expected] },
  })
  await hideReportIdColumn(sheets, spreadsheetId, sheet, sheetId)
}

export interface SheetRowsSnapshot {
  rows: unknown[][]
  /** ID laporan Firestore -> indeks baris pada `rows`. */
  byId: Map<string, number>
  /** Nomor dokumen -> indeks baris, hanya untuk baris lama tanpa ID laporan. */
  byNumber: Map<string, number>
  rowCount: number
}

async function readSheetRows(
  sheets: SheetsClient,
  spreadsheetId: string,
  sheet: SheetTitle
): Promise<SheetRowsSnapshot> {
  const response = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `'${sheet}'!A:ZZ`,
    // Angka dibaca sebagai angka agar penulisan ulang tidak mengubah tipe sel.
    valueRenderOption: "UNFORMATTED_VALUE",
  })
  const allRows = response.data.values ?? []
  const numberColumn = sheetNumberColumn(sheet)
  const idColumn = sheetIdColumn(sheet)
  const byId = new Map<string, number>()
  const byNumber = new Map<string, number>()
  const rows: unknown[][] = []

  for (const row of allRows.slice(1)) {
    // Lewati baris kosong agar tidak ikut terbawa ke urutan baru.
    if (!row.some((cell) => stringValue(cell).trim())) continue
    rows.push([...row])
  }

  rows.forEach((row, index) => {
    const id = idColumn >= 0 ? stringValue(row[idColumn]).trim() : ""
    if (id) {
      byId.set(id, index)
      return
    }
    const number = numberColumn >= 0 ? stringValue(row[numberColumn]).trim() : ""
    if (number) byNumber.set(number, index)
  })

  return { rows, byId, byNumber, rowCount: Math.max(allRows.length - 1, 0) }
}

/**
 * Tempatkan satu laporan sebagai satu baris: cocokkan lewat ID laporan, lalu
 * fallback ke nomor dokumen untuk baris lama yang belum punya ID. Nomor yang
 * sudah terpakai dihapus dari fallback agar laporan kedua dengan nomor sama
 * mendapat baris baru, bukan menimpa baris pertama.
 */
export function placeSheetRow(
  snapshot: Pick<SheetRowsSnapshot, "rows" | "byId" | "byNumber">,
  sheet: SheetTitle,
  report: SyncReport,
  row: unknown[]
): void {
  const number = sheetDocumentNumber(sheet, report)
  const existingIndex = snapshot.byId.get(report.id)
    ?? (number ? snapshot.byNumber.get(number) : undefined)

  if (existingIndex !== undefined && snapshot.rows[existingIndex]) {
    snapshot.rows[existingIndex] = row
    snapshot.byId.set(report.id, existingIndex)
  } else {
    snapshot.rows.push(row)
    snapshot.byId.set(report.id, snapshot.rows.length - 1)
  }

  if (number) snapshot.byNumber.delete(number)
}

/** Nomor baris Sheet (1-based, header baris 1) per ID laporan setelah diurutkan. */
export function sheetRowNumbersById(rows: unknown[][], idColumn: number): Map<string, number> {
  const rowNumbers = new Map<string, number>()
  rows.forEach((row, index) => {
    const id = idColumn >= 0 ? stringValue(row[idColumn]).trim() : ""
    if (id) rowNumbers.set(id, index + 2)
  })
  return rowNumbers
}

interface DriveCopy {
  driveFileId?: string
  driveWebViewLink?: string
  driveError?: string
}

/** Unggah lewat web app Apps Script yang berjalan atas akun pemilik folder. */
async function uploadViaAppsScript(
  config: GoogleSyncConfig,
  bytes: Buffer,
  fileName: string,
  mimeType: string
): Promise<{ id: string; webViewLink: string }> {
  if (!config.uploadWebhookUrl || !config.uploadSecret) {
    throw new Error("Web hook upload Drive belum dikonfigurasi")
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
    signal: AbortSignal.timeout(120_000),
  })
  if (!response.ok) {
    throw new Error(`Web hook upload Drive mengembalikan HTTP ${response.status}`)
  }

  const result = (await response.json()) as {
    ok?: boolean
    id?: string
    url?: string
    error?: string
  }
  if (!result.ok || !result.id) {
    throw new Error(result.error || "Web hook upload Drive gagal")
  }

  return {
    id: result.id,
    webViewLink: result.url || `https://drive.google.com/file/d/${result.id}/view`,
  }
}

async function copyAttachmentToDrive(
  drive: DriveClient,
  config: GoogleSyncConfig,
  report: SyncReport,
  attachment: SyncAttachment,
  index: number
): Promise<DriveCopy> {
  if (attachment.driveFileId && attachment.driveWebViewLink) {
    return {
      driveFileId: attachment.driveFileId,
      driveWebViewLink: attachment.driveWebViewLink,
    }
  }

  const name = buildDriveFileName(report, attachment, index)
  const label = attachment.name ?? attachment.path ?? "lampiran"

  try {
    const existing = await drive.files.list({
      q: `'${driveQueryString(config.driveFolderId)}' in parents and name = '${driveQueryString(name)}' and trashed = false`,
      fields: "files(id,webViewLink)",
      pageSize: 1,
      ...(config.sharedDriveId
        ? {
            corpora: "drive",
            driveId: config.sharedDriveId,
            includeItemsFromAllDrives: true,
            supportsAllDrives: true,
          }
        : {}),
    })
    const found = existing.data.files?.[0]
    if (found?.id) {
      return {
        driveFileId: found.id,
        driveWebViewLink: found.webViewLink ?? `https://drive.google.com/file/d/${found.id}/view`,
      }
    }

    if (!attachment.downloadUrl) {
      return { driveError: `Tidak ada URL unduhan Supabase untuk ${label}` }
    }

    const response = await fetch(attachment.downloadUrl)
    if (!response.ok) {
      throw new Error(`Gagal mengunduh dari Supabase (HTTP ${response.status})`)
    }
    const bytes = Buffer.from(await response.arrayBuffer())
    const mimeType = attachment.contentType || "image/jpeg"

    if (config.uploadWebhookUrl && config.uploadSecret) {
      const uploaded = await uploadViaAppsScript(config, bytes, name, mimeType)
      return {
        driveFileId: uploaded.id,
        driveWebViewLink: uploaded.webViewLink,
      }
    }

    const created = await drive.files.create({
      requestBody: { name, parents: [config.driveFolderId] },
      media: {
        mimeType,
        // googleapis multipart upload membutuhkan stream, bukan Buffer mentah.
        body: Readable.from(bytes),
      },
      fields: "id,webViewLink",
      supportsAllDrives: Boolean(config.sharedDriveId),
    })

    if (!created.data.id) throw new Error("Drive tidak mengembalikan ID file")
    return {
      driveFileId: created.data.id,
      driveWebViewLink: created.data.webViewLink ?? `https://drive.google.com/file/d/${created.data.id}/view`,
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    // Kegagalan Drive tidak boleh menghalangi penulisan baris Sheet.
    // Error disimpan supaya cron mencoba lagi pada putaran berikutnya.
    return { driveError: `Gagal menyalin ${label} ke Drive: ${message}` }
  }
}

/** Menghapus isi tiap tab kecuali header, dipakai mode rebuild oleh admin. */
export async function clearSheetData(config: GoogleSyncConfig) {
  const sheets = google.sheets({ version: "v4", auth: config.auth })
  const tabs = await ensureTabs(sheets, config.spreadsheetId)
  await Promise.all(SHEET_TITLES.map(async (sheet) => {
    // Hapus seluruh isi termasuk baris header lama. Jika hanya baris data yang
    // dihapus, kolom header yang lebih lebar dari layout baru akan tertinggal.
    await sheets.spreadsheets.values.clear({
      spreadsheetId: config.spreadsheetId,
      range: `'${sheet}'!A1:ZZ10000`,
    })
    await ensureHeader(sheets, config.spreadsheetId, sheet, tabs.byTitle.get(sheet))
  }))
}

/** Dilempar saat sync lain masih berjalan, supaya dua user tidak saling timpa. */
export class SyncInProgressError extends Error {
  constructor() {
    super("Sinkronisasi Sheet sedang berjalan. Coba lagi sebentar.")
    this.name = "SyncInProgressError"
  }
}

const SYNC_LOCK_TTL_MS = 3 * 60 * 1000

function syncLockRef(db: Firestore) {
  return db
    .collection("projects")
    .doc("input-laporan-teknik")
    .collection("locks")
    .doc("sheet-sync")
}

/**
 * Kunci sederhana di Firestore. Bila proses sebelumnya mati di tengah jalan,
 * kunci kedaluwarsa setelah 3 menit sehingga sync tidak terkunci selamanya.
 */
async function acquireSyncLock(db: Firestore): Promise<() => Promise<void>> {
  const lockRef = syncLockRef(db)
  const owner = randomUUID()

  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(lockRef)
    const lockedAt = snapshot.exists ? snapshot.get("lockedAt") : null
    const lockedMillis = lockedAt && typeof lockedAt.toMillis === "function"
      ? (lockedAt as { toMillis: () => number }).toMillis()
      : 0

    if (lockedMillis > 0 && Date.now() - lockedMillis < SYNC_LOCK_TTL_MS) {
      throw new SyncInProgressError()
    }

    transaction.set(lockRef, { owner, lockedAt: Timestamp.fromDate(new Date()) })
  })

  return async () => {
    try {
      await lockRef.delete()
    } catch (error) {
      console.error("Gagal melepas kunci sync:", error)
    }
  }
}

export async function syncReports(
  db: Firestore,
  reports: SyncReport[],
  config: GoogleSyncConfig,
  options?: { clearFirst?: boolean }
): Promise<SyncSummary> {
  const releaseLock = await acquireSyncLock(db)
  try {
    // Rebuild juga harus berada di dalam kunci agar sync lain tidak menulis
    // baris ketika tab sedang dikosongkan.
    if (options?.clearFirst) await clearSheetData(config)
    return await runSyncReports(db, reports, config)
  } finally {
    await releaseLock()
  }
}

async function runSyncReports(
  db: Firestore,
  reports: SyncReport[],
  config: GoogleSyncConfig
): Promise<SyncSummary> {
  const sheets = google.sheets({ version: "v4", auth: config.auth })
  const drive = google.drive({ version: "v3", auth: config.auth })
  const syncedAt = new Date().toISOString()
  const summary: SyncSummary = { processed: 0, synced: 0, failed: 0, errors: [] }

  const tabs = await ensureTabs(sheets, config.spreadsheetId)
  await Promise.all(SHEET_TITLES.map((sheet) =>
    ensureHeader(sheets, config.spreadsheetId, sheet, tabs.byTitle.get(sheet))
  ))

  const grouped = new Map<SheetTitle, SyncReport[]>()
  for (const report of reports) {
    const sheet = sheetForRecordType(report.recordType)
    const bucket = grouped.get(sheet) ?? []
    bucket.push(report)
    grouped.set(sheet, bucket)
  }

  for (const [sheet, bucket] of grouped) {
    const snapshot = await readSheetRows(sheets, config.spreadsheetId, sheet)
    const numberColumn = sheetNumberColumn(sheet)
    const idColumn = sheetIdColumn(sheet)
    const pending: Array<{
      reportId: string
      attachments: SyncAttachment[]
      syncStatus: "synced" | "failed"
      message?: string
    }> = []

    for (const report of bucket) {
      summary.processed += 1
      try {
        const attachments = [...(report.attachments ?? [])]
        const driveCopies = await Promise.all(
          attachments.map((attachment, index) =>
            copyAttachmentToDrive(drive, config, report, attachment, index)
          )
        )
        const updatedAttachments = attachments.map((attachment, index) => {
          const copy = driveCopies[index] ?? {}
          const next = { ...attachment, ...copy }
          if (!copy.driveError) delete next.driveError
          return next
        })
        const driveErrors = updatedAttachments
          .map((item) => item.driveError)
          .filter((message): message is string => Boolean(message))
        const row = buildSheetRow(sheet, { ...report, attachments: updatedAttachments })

        placeSheetRow(snapshot, sheet, report, row)

        pending.push({
          reportId: report.id,
          attachments: updatedAttachments,
          syncStatus: driveErrors.length > 0 ? "failed" : "synced",
          ...(driveErrors.length > 0 ? { message: driveErrors.join(" | ") } : {}),
        })
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        console.error("Gagal sinkron laporan:", report.id, message)
        summary.failed += 1
        summary.errors.push({ id: report.id, message })
        try {
          await db
            .collection("projects")
            .doc("input-laporan-teknik")
            .collection("reports")
            .doc(report.id)
            .update({
              syncStatus: "failed",
              // Catat waktu percobaan agar auto-sync bisa memberi jeda sebelum retry.
              syncedAt: Timestamp.fromDate(new Date(syncedAt)),
              sheetTab: null,
              sheetRowNumber: null,
            })
        } catch (updateError) {
          console.error("Gagal menandai sync failed:", report.id, updateError)
        }
      }
    }

    // Seluruh tab ditulis sekali dalam urutan nomor dokumen terbesar di atas.
    const sorted = sortSheetRows(snapshot.rows, numberColumn, idColumn)
    const rowNumbers = sheetRowNumbersById(sorted, idColumn)

    let writeError: string | null = null
    try {
      if (sorted.length > 0) {
        await sheets.spreadsheets.values.update({
          spreadsheetId: config.spreadsheetId,
          range: `'${sheet}'!A2`,
          valueInputOption: "RAW",
          requestBody: { values: sorted },
        })
      }
      if (snapshot.rowCount > sorted.length) {
        await sheets.spreadsheets.values.clear({
          spreadsheetId: config.spreadsheetId,
          range: `'${sheet}'!A${sorted.length + 2}:ZZ${snapshot.rowCount + 1}`,
        })
      }
    } catch (error) {
      writeError = error instanceof Error ? error.message : String(error)
      console.error("Gagal menulis tab Sheet:", sheet, writeError)
    }

    for (const item of pending) {
      const rowNumber = rowNumbers.get(item.reportId) ?? null
      try {
        await db
          .collection("projects")
          .doc("input-laporan-teknik")
          .collection("reports")
          .doc(item.reportId)
          .update({
            attachments: item.attachments,
            syncStatus: writeError ? "failed" : item.syncStatus,
            syncedAt: Timestamp.fromDate(new Date(syncedAt)),
            sheetTab: sheet,
            sheetRowNumber: writeError ? null : rowNumber,
          })
      } catch (updateError) {
        console.error("Gagal menyimpan status sync:", item.reportId, updateError)
      }

      if (writeError) {
        summary.failed += 1
        summary.errors.push({ id: item.reportId, message: writeError })
      } else if (item.syncStatus === "failed") {
        summary.failed += 1
        summary.errors.push({ id: item.reportId, message: item.message ?? "Gagal menyalin foto ke Drive" })
      } else {
        summary.synced += 1
      }
    }
  }

  // values.update dapat membuka kembali kolom yang tersembunyi saat baris
  // ditulis sampai ke kolom tersebut, jadi sembunyikan lagi setelah penulisan.
  await Promise.all(SHEET_TITLES.map((tab) =>
    hideReportIdColumn(sheets, config.spreadsheetId, tab, tabs.byTitle.get(tab))
  ))

  return summary
}
