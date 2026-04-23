import {
  createEmptyDailyReportAttachments,
  createEmptyLine,
  createEmptyProductRow,
  createIssueEntry,
  createOvenStopEntry,
  MP_CODE_REGEX,
  type DailyReportAttachment,
  type DailyReportAttachments,
  type DailyReportIssue,
  type DailyReportLine,
  type DailyReportOvenStop,
  type DailyReportProductRow,
  type DailyReportValues,
  type IssueCategory,
} from "@/features/production-flow/daily-report/model/schema"

function toStringValue(value: unknown): string {
  return typeof value === "string" ? value : ""
}

function toNumberOrZero(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value
  return 0
}

function toNullableNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value
  return null
}

function normalizeIssueCategory(value: unknown): IssueCategory {
  const category = toStringValue(value)
  if (category === "Oven" || category === "Sheet" || category === "Book" || category === "MP" || category === "Other") {
    return category
  }
  return "Other"
}

function normalizeMpCodes(values: unknown): string[] {
  if (!Array.isArray(values)) return []
  return Array.from(
    new Set(
      values
        .map((item) => toStringValue(item).trim().toUpperCase())
        .filter((item) => MP_CODE_REGEX.test(item)),
    ),
  ).sort((a, b) => a.localeCompare(b))
}

function normalizeAttachment(raw: unknown, fileType: "photo" | "video"): DailyReportAttachment | null {
  if (!raw || typeof raw !== "object") return null
  const value = raw as Record<string, unknown>
  const fileUrl = toStringValue(value.fileUrl)
  const storagePath = toStringValue(value.storagePath)
  if (!fileUrl || !storagePath) return null

  return {
    id: toStringValue(value.id) || `${fileType}-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    fileName: toStringValue(value.fileName),
    fileUrl,
    storagePath,
    fileType,
    mimeType: toStringValue(value.mimeType),
    fileSize: toNumberOrZero(value.fileSize),
    uploadedAt: toStringValue(value.uploadedAt),
    caption: toStringValue(value.caption),
    thumbnailUrl: toStringValue(value.thumbnailUrl) || undefined,
    thumbnailStoragePath: toStringValue(value.thumbnailStoragePath) || undefined,
    width: typeof value.width === "number" && Number.isFinite(value.width) ? value.width : undefined,
    height: typeof value.height === "number" && Number.isFinite(value.height) ? value.height : undefined,
    duration: typeof value.duration === "number" && Number.isFinite(value.duration) ? value.duration : undefined,
  }
}

function normalizeAttachments(raw: unknown): DailyReportAttachments {
  if (!raw || typeof raw !== "object") return createEmptyDailyReportAttachments()
  const value = raw as Record<string, unknown>
  const photosRaw = Array.isArray(value.photos) ? value.photos : []
  const videosRaw = Array.isArray(value.videos) ? value.videos : []

  return {
    photos: photosRaw.map((item) => normalizeAttachment(item, "photo")).filter((item): item is DailyReportAttachment => item !== null),
    videos: videosRaw.map((item) => normalizeAttachment(item, "video")).filter((item): item is DailyReportAttachment => item !== null),
  }
}

function normalizeProductRow(raw: unknown): DailyReportProductRow {
  const base = createEmptyProductRow()
  if (!raw || typeof raw !== "object") return base
  const value = raw as Record<string, unknown>
  return {
    id: toStringValue(value.id) || base.id,
    name: toStringValue(value.name),
    plan: toNumberOrZero(value.plan),
    actual: toNumberOrZero(value.actual),
  }
}

function normalizeOvenStop(raw: unknown, fallbackTargetPerHourCtn: number | null): DailyReportOvenStop {
  const base = createOvenStopEntry()
  if (!raw || typeof raw !== "object") return base
  const value = raw as Record<string, unknown>
  const mode = value.mode === "range" ? "range" : "minutes"

  if (mode === "range") {
    return {
      id: toStringValue(value.id) || base.id,
      mode: "range",
      showStopOvenText: value.showStopOvenText !== false,
      start: toStringValue(value.start),
      end: toStringValue(value.end),
      targetPerHourCtn: toNullableNumber(value.targetPerHourCtn) ?? fallbackTargetPerHourCtn,
      reason: toStringValue(value.reason),
    }
  }

  return {
    id: toStringValue(value.id) || base.id,
    mode: "minutes",
    showStopOvenText: value.showStopOvenText !== false,
    minutes: toNullableNumber(value.minutes),
    targetPerHourCtn: toNullableNumber(value.targetPerHourCtn) ?? fallbackTargetPerHourCtn,
    reason: toStringValue(value.reason),
  }
}

function normalizeIssue(raw: unknown, fallbackTargetPerHourCtn: number | null): DailyReportIssue {
  const base = createIssueEntry()
  if (!raw || typeof raw !== "object") return base

  const value = raw as Record<string, unknown>
  const category = normalizeIssueCategory(value.category)

  const mpCodeCandidate = toStringValue(value.mpCode).trim().toUpperCase()
  const normalizedMpCode = category === "MP" && MP_CODE_REGEX.test(mpCodeCandidate) ? mpCodeCandidate : ""

  const rawStops = Array.isArray(value.ovenStops) ? value.ovenStops : []
  const ovenStops = category === "Oven" ? rawStops.map((item) => normalizeOvenStop(item, fallbackTargetPerHourCtn)) : []

  const legacyText = toStringValue(value.text)
  const ovenTextEnd = toStringValue(value.ovenTextEnd) || (category === "Oven" ? legacyText : "")

  return {
    id: toStringValue(value.id) || base.id,
    category,
    mpCode: normalizedMpCode,
    ovenStops,
    ovenTextStart: category === "Oven" ? toStringValue(value.ovenTextStart) : "",
    ovenTextEnd,
    text: category === "Oven" ? "" : legacyText,
  }
}

function normalizeLine(raw: unknown): DailyReportLine {
  const base = createEmptyLine(0)
  if (!raw || typeof raw !== "object") return base

  const value = raw as Record<string, unknown>
  const lineNumber = typeof value.lineNumber === "number" && Number.isFinite(value.lineNumber) ? value.lineNumber : 0
  const lineMpCodes = normalizeMpCodes(value.mpCodes)
  const legacyLineTargetPerHourCtn = toNullableNumber(value.targetPerHourCtn)
  const rawProducts = Array.isArray(value.products) ? value.products : []
  const rawIssues = Array.isArray(value.issues) ? value.issues : []
  const issues = rawIssues.map((item) => normalizeIssue(item, legacyLineTargetPerHourCtn))
  const issueMpCodes = issues
    .filter((issue) => issue.category === "MP" && MP_CODE_REGEX.test(issue.mpCode))
    .map((issue) => issue.mpCode)
  const mergedMpCodes = normalizeMpCodes([...lineMpCodes, ...issueMpCodes])

  return {
    id: toStringValue(value.id) || base.id,
    lineNumber,
    isOff: value.isOff === true,
    mpCodes: mergedMpCodes,
    products: rawProducts.length > 0 ? rawProducts.map((item) => normalizeProductRow(item)) : [createEmptyProductRow()],
    badstock: {
      bb: toNumberOrZero((value.badstock as Record<string, unknown> | undefined)?.bb),
      allu: toNumberOrZero((value.badstock as Record<string, unknown> | undefined)?.allu),
      karton: toNumberOrZero((value.badstock as Record<string, unknown> | undefined)?.karton),
    },
    issues,
    notes: toStringValue(value.notes),
  }
}

export function deserializeDailyReportValues(raw: unknown): DailyReportValues | null {
  if (!raw || typeof raw !== "object") return null
  const value = raw as Record<string, unknown>
  const rawMeta = value.meta
  if (!rawMeta || typeof rawMeta !== "object") return null

  const metaValue = rawMeta as Record<string, unknown>
  const rawLines = Array.isArray(value.lines) ? value.lines : []
  const lines = rawLines.map((item) => normalizeLine(item))

  return {
    meta: {
      siteTitle: toStringValue(metaValue.siteTitle),
      date: toStringValue(metaValue.date),
    },
    lines,
    additionalNotes: toStringValue(value.additionalNotes),
    attachments: normalizeAttachments(value.attachments),
  }
}

function serializeIssue(issue: DailyReportIssue): DailyReportIssue {
  if (issue.category !== "Oven") {
    return {
      ...issue,
      mpCode: issue.category === "MP" ? issue.mpCode.trim().toUpperCase() : "",
      ovenStops: [],
      ovenTextStart: "",
      ovenTextEnd: "",
      text: issue.text,
    }
  }

  return {
    ...issue,
    mpCode: "",
    text: "",
    ovenTextStart: issue.ovenTextStart,
    ovenTextEnd: issue.ovenTextEnd,
    ovenStops: issue.ovenStops.map((stop) => {
      if (stop.mode === "minutes") {
        return {
          ...stop,
          minutes: toNullableNumber(stop.minutes),
          targetPerHourCtn: toNullableNumber(stop.targetPerHourCtn),
        }
      }
      return {
        ...stop,
        targetPerHourCtn: toNullableNumber(stop.targetPerHourCtn),
      }
    }),
  }
}

export function serializeDailyReportValues(values: DailyReportValues): DailyReportValues {
  return {
    meta: {
      siteTitle: values.meta.siteTitle,
      date: values.meta.date,
    },
    lines: values.lines.map((line) => {
      const mpCodes = normalizeMpCodes(line.mpCodes)
      return {
        ...line,
        mpCodes,
        products: line.products.map((product) => ({
          ...product,
          plan: toNumberOrZero(product.plan),
          actual: toNumberOrZero(product.actual),
        })),
        badstock: {
          bb: toNumberOrZero(line.badstock.bb),
          allu: toNumberOrZero(line.badstock.allu),
          karton: toNumberOrZero(line.badstock.karton),
        },
        issues: line.issues.map((issue) => serializeIssue(issue)),
      }
    }),
    additionalNotes: values.additionalNotes,
    attachments: {
      photos: values.attachments.photos.map((attachment) => ({
        ...attachment,
        fileType: "photo" as const,
        fileSize: toNumberOrZero(attachment.fileSize),
      })),
      videos: values.attachments.videos.map((attachment) => ({
        ...attachment,
        fileType: "video" as const,
        fileSize: toNumberOrZero(attachment.fileSize),
        duration: toNullableNumber(attachment.duration) ?? undefined,
      })),
    },
  }
}
