export const MP_CODE_REGEX = /^MP\d{2}$/

export const DAILY_REPORT_ATTACHMENT_LIMITS = {
  maxPhotos: 20,
  maxVideos: 5,
  maxFileSizeBytes: 10 * 1024 * 1024,
} as const

export const ISSUE_CATEGORIES = ["Oven", "Sheet", "Book", "MP", "Other"] as const

export type IssueCategory = (typeof ISSUE_CATEGORIES)[number]

export interface DailyReportProductRow {
  id: string
  name: string
  plan: number
  actual: number
}

export interface DailyReportOvenStopMinutes {
  id: string
  mode: "minutes"
  showStopOvenText: boolean
  minutes: number | null
  targetPerHourCtn: number | null
  reason: string
}

export interface DailyReportOvenStopRange {
  id: string
  mode: "range"
  showStopOvenText: boolean
  start: string
  end: string
  targetPerHourCtn: number | null
  reason: string
}

export type DailyReportOvenStop = DailyReportOvenStopMinutes | DailyReportOvenStopRange

export interface DailyReportIssue {
  id: string
  category: IssueCategory
  mpCode: string
  ovenStops: DailyReportOvenStop[]
  ovenTextStart: string
  ovenTextEnd: string
  text: string
}

export interface DailyReportLine {
  id: string
  lineNumber: number
  isOff: boolean
  mpCodes: string[]
  products: DailyReportProductRow[]
  badstock: {
    bb: number
    allu: number
    karton: number
  }
  issues: DailyReportIssue[]
  notes: string
}

export type DailyReportAttachmentType = "photo" | "video"

export interface DailyReportAttachment {
  id: string
  fileName: string
  fileUrl: string
  storagePath: string
  fileType: DailyReportAttachmentType
  mimeType: string
  fileSize: number
  uploadedAt: string
  caption: string
  thumbnailUrl?: string
  thumbnailStoragePath?: string
  width?: number
  height?: number
  duration?: number
}

export interface DailyReportAttachments {
  photos: DailyReportAttachment[]
  videos: DailyReportAttachment[]
}

export interface DailyReportValues {
  meta: {
    siteTitle: string
    date: string
  }
  lines: DailyReportLine[]
  additionalNotes: string
  attachments: DailyReportAttachments
}

export interface DailyReportTotals {
  totalPlan: number
  totalActual: number
  achievementPct: number
  avgBadstockBb: number
  avgBadstockAllu: number
  avgBadstockKarton: number
}

function generateId(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `id-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function isValidTime(value: string): boolean {
  return /^([01]\d|2[0-3]):([0-5]\d)$/.test(value)
}

function toFiniteNumber(value: number): number {
  return Number.isFinite(value) ? value : 0
}

export function createEmptyProductRow(): DailyReportProductRow {
  return {
    id: generateId(),
    name: "",
    plan: 0,
    actual: 0,
  }
}

export function createEmptyDailyReportAttachments(): DailyReportAttachments {
  return {
    photos: [],
    videos: [],
  }
}

export function createOvenStopEntry(): DailyReportOvenStop {
  return {
    id: generateId(),
    mode: "minutes",
    showStopOvenText: true,
    minutes: null,
    targetPerHourCtn: null,
    reason: "",
  }
}

export function createIssueEntry(): DailyReportIssue {
  return {
    id: generateId(),
    category: "Other",
    mpCode: "",
    ovenStops: [],
    ovenTextStart: "",
    ovenTextEnd: "",
    text: "",
  }
}

export function createEmptyLine(lineNumber: number): DailyReportLine {
  return {
    id: generateId(),
    lineNumber,
    isOff: false,
    mpCodes: [],
    products: [createEmptyProductRow()],
    badstock: {
      bb: 0,
      allu: 0,
      karton: 0,
    },
    issues: [],
    notes: "",
  }
}

export function parseTimeStringToMinutes(value: string): number | null {
  if (!isValidTime(value)) return null
  const [hour, minute] = value.split(":")
  const hourValue = Number(hour)
  const minuteValue = Number(minute)
  return hourValue * 60 + minuteValue
}

export function computeOvenStopMinutes(stop: DailyReportOvenStop): number {
  if (stop.mode === "minutes") {
    return Number.isFinite(stop.minutes) && stop.minutes !== null && stop.minutes > 0 ? stop.minutes : 0
  }

  const startMinutes = parseTimeStringToMinutes(stop.start)
  const endMinutes = parseTimeStringToMinutes(stop.end)
  if (startMinutes === null || endMinutes === null) return 0
  if (endMinutes >= startMinutes) return endMinutes - startMinutes
  return 24 * 60 - startMinutes + endMinutes
}

export function computeLossOutputCtn(stopMinutes: number, targetPerHourCtn: number | null): number {
  if (!Number.isFinite(stopMinutes) || stopMinutes <= 0) return 0
  if (!Number.isFinite(targetPerHourCtn) || targetPerHourCtn === null || targetPerHourCtn <= 0) return 0
  const hours = stopMinutes / 60
  return hours * targetPerHourCtn
}

export function todayDateKey(): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
  return formatter.format(new Date())
}

export function createDefaultDailyReportValues(): DailyReportValues {
  return {
    meta: {
      siteTitle: "Laporan Produksi Harian",
      date: todayDateKey(),
    },
    lines: [createEmptyLine(1)],
    additionalNotes: "",
    attachments: createEmptyDailyReportAttachments(),
  }
}

export function listDailyReportAttachments(values: DailyReportValues): DailyReportAttachment[] {
  return [...values.attachments.photos, ...values.attachments.videos]
}

export function computeDailyReportTotals(values: DailyReportValues): DailyReportTotals {
  let totalPlan = 0
  let totalActual = 0
  let weightedBb = 0
  let weightedAllu = 0
  let weightedKarton = 0

  for (const line of values.lines) {
    if (line.isOff) continue
    const linePlan = line.products.reduce((sum, item) => sum + toFiniteNumber(item.plan), 0)
    const lineActual = line.products.reduce((sum, item) => sum + toFiniteNumber(item.actual), 0)
    totalPlan += linePlan
    totalActual += lineActual

    weightedBb += toFiniteNumber(line.badstock.bb) * lineActual
    weightedAllu += toFiniteNumber(line.badstock.allu) * lineActual
    weightedKarton += toFiniteNumber(line.badstock.karton) * lineActual
  }

  const denom = totalActual > 0 ? totalActual : 1
  return {
    totalPlan,
    totalActual,
    achievementPct: totalPlan > 0 ? (totalActual / totalPlan) * 100 : 0,
    avgBadstockBb: weightedBb / denom,
    avgBadstockAllu: weightedAllu / denom,
    avgBadstockKarton: weightedKarton / denom,
  }
}

export function validateDailyReportValues(values: DailyReportValues): string[] {
  const errors: string[] = []
  if (!values.meta.date) errors.push("Tanggal wajib diisi.")
  if (!values.meta.siteTitle.trim()) errors.push("Judul laporan wajib diisi.")
  if (values.lines.length === 0) errors.push("Minimal ada satu line.")
  if (values.attachments.photos.length > DAILY_REPORT_ATTACHMENT_LIMITS.maxPhotos) {
    errors.push(`Maksimal ${DAILY_REPORT_ATTACHMENT_LIMITS.maxPhotos} foto per tanggal.`)
  }
  if (values.attachments.videos.length > DAILY_REPORT_ATTACHMENT_LIMITS.maxVideos) {
    errors.push(`Maksimal ${DAILY_REPORT_ATTACHMENT_LIMITS.maxVideos} video per tanggal.`)
  }

  for (const attachment of listDailyReportAttachments(values)) {
    if (!attachment.fileUrl.trim()) {
      errors.push(`Lampiran ${attachment.fileName || attachment.id} belum memiliki URL file.`)
    }
    if (!attachment.storagePath.trim()) {
      errors.push(`Lampiran ${attachment.fileName || attachment.id} belum memiliki path storage.`)
    }
    if (attachment.fileSize > DAILY_REPORT_ATTACHMENT_LIMITS.maxFileSizeBytes) {
      errors.push(`Lampiran ${attachment.fileName || attachment.id} melebihi batas 10 MB.`)
    }
    if (attachment.fileType === "video" && attachment.thumbnailUrl && !attachment.thumbnailStoragePath?.trim()) {
      errors.push(`Thumbnail video ${attachment.fileName || attachment.id} belum lengkap.`)
    }
  }

  const seen = new Set<number>()
  for (const line of values.lines) {
    if (seen.has(line.lineNumber)) {
      errors.push(`Line ${line.lineNumber} duplikat.`)
    }
    seen.add(line.lineNumber)

    if (!line.isOff && line.products.every((product) => !product.name.trim())) {
      errors.push(`Line ${line.lineNumber} belum punya produk.`)
    }

    for (const mpCode of line.mpCodes) {
      const normalized = mpCode.trim().toUpperCase()
      if (!MP_CODE_REGEX.test(normalized)) {
        errors.push(`Line ${line.lineNumber} memiliki MP code tidak valid (${mpCode}).`)
      }
    }

    const lineMpSet = new Set(line.mpCodes.map((code) => code.trim().toUpperCase()))

    line.issues.forEach((issue, issueIndex) => {
      if (issue.category === "MP") {
        const normalizedMpCode = issue.mpCode.trim().toUpperCase()
        if (!normalizedMpCode) {
          errors.push(`Line ${line.lineNumber} kendala #${issueIndex + 1}: MP code wajib diisi.`)
          return
        }
        if (!MP_CODE_REGEX.test(normalizedMpCode)) {
          errors.push(`Line ${line.lineNumber} kendala #${issueIndex + 1}: format MP code tidak valid.`)
          return
        }
        if (!lineMpSet.has(normalizedMpCode)) {
          errors.push(`Line ${line.lineNumber} kendala #${issueIndex + 1}: MP code tidak ada di daftar MP line.`)
        }
      }

      if (issue.category === "Oven") {
        issue.ovenStops.forEach((stop, stopIndex) => {
          if (!Number.isFinite(stop.targetPerHourCtn) || stop.targetPerHourCtn === null || stop.targetPerHourCtn <= 0) {
            errors.push(`Line ${line.lineNumber} kendala #${issueIndex + 1} stop #${stopIndex + 1}: target/hr wajib diisi.`)
          }

          if (stop.mode === "minutes") {
            if (!Number.isFinite(stop.minutes) || stop.minutes === null || stop.minutes < 0) {
              errors.push(`Line ${line.lineNumber} kendala #${issueIndex + 1} stop #${stopIndex + 1}: menit tidak valid.`)
            }
          }

          if (stop.mode === "range") {
            if (!isValidTime(stop.start)) {
              errors.push(`Line ${line.lineNumber} kendala #${issueIndex + 1} stop #${stopIndex + 1}: jam mulai tidak valid.`)
            }
            if (!isValidTime(stop.end)) {
              errors.push(`Line ${line.lineNumber} kendala #${issueIndex + 1} stop #${stopIndex + 1}: jam selesai tidak valid.`)
            }
          }
        })
      }
    })
  }

  return errors
}
