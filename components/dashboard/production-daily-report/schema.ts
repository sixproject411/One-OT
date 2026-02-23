import { format, startOfMonth } from "date-fns"
import { id as idLocale } from "date-fns/locale"
import * as z from "zod"

export const LINE_MIN = 0
export const LINE_MAX = 25
export const MP_CODE_REGEX = /^MP\d{2}$/
const TIME_RANGE_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/

export const ISSUE_CATEGORIES = ["Oven", "Sheet", "Book", "MP", "Other"] as const

const quantitySchema = z.number().min(0, "Value must be 0 or more").or(z.nan()).optional().nullable()
const wastePercentSchema = z
  .number()
  .min(0, "BS value must be 0 or more")
  .max(100, "BS value must be 100 or less")
  .or(z.nan())
  .optional()
  .nullable()

const ovenStopSchema = z.discriminatedUnion("mode", [
  z.object({
    id: z.string(),
    mode: z.literal("minutes"),
    showStopOvenText: z.boolean().optional().default(true),
    minutes: quantitySchema,
    targetPerHourCtn: quantitySchema,
    reason: z.string(),
  }),
  z.object({
    id: z.string(),
    mode: z.literal("range"),
    showStopOvenText: z.boolean().optional().default(true),
    start: z.string().optional(),
    end: z.string().optional(),
    targetPerHourCtn: quantitySchema,
    reason: z.string(),
  }),
])

const issueSchema = z.object({
  id: z.string(),
  category: z.enum(ISSUE_CATEGORIES),
  mpCode: z.string().optional(),
  ovenStops: z.array(ovenStopSchema),
  ovenTextStart: z.string(),
  ovenTextEnd: z.string(),
  text: z.string(),
})

const productEntrySchema = z.object({
  id: z.string(),
  kind: z.literal("product"),
  name: z.string(),
  plan: quantitySchema,
  actual: quantitySchema,
})

const noteEntrySchema = z.object({
  id: z.string(),
  kind: z.literal("note"),
  text: z.string(),
})

const lineEntrySchema = z.discriminatedUnion("kind", [productEntrySchema, noteEntrySchema])

const lineSchema = z.object({
  id: z.string(),
  lineNumber: z
    .number({ message: "Line number is required" })
    .int("Line number must be a whole number")
    .min(LINE_MIN, `Line number must be ${LINE_MIN} or more`)
    .max(LINE_MAX, `Line number must be ${LINE_MAX} or less`),
  isOff: z.boolean(),
  mpCodes: z.array(z.string()),
  entries: z.array(lineEntrySchema),
  waste: z.object({
    bb: wastePercentSchema,
    allu: wastePercentSchema,
    karton: wastePercentSchema,
  }),
  issues: z.array(issueSchema),
})

const summaryOverridesSchema = z.object({
  totalEnabled: z.boolean(),
  totalPlan: quantitySchema,
  totalActual: quantitySchema,
  wasteBb: wastePercentSchema,
  wasteAllu: wastePercentSchema,
  wasteKarton: wastePercentSchema,
})

const accumulationProductSchema = z.object({
  name: z.string(),
  plan: z.number().min(0),
  actual: z.number().min(0),
})

const accumulationLineSchema = z.object({
  lineNumber: z
    .number({ message: "Line number is required" })
    .int("Line number must be a whole number")
    .min(LINE_MIN, `Line number must be ${LINE_MIN} or more`)
    .max(LINE_MAX, `Line number must be ${LINE_MAX} or less`),
  products: z.array(accumulationProductSchema),
})

const accumulationSchema = z.object({
  enabled: z.boolean(),
  startDate: z.date(),
  endDate: z.date(),
  generatedAt: z.date().nullable(),
  sourceCount: z.number().int().min(0),
  totalPlan: z.number().min(0),
  totalActual: z.number().min(0),
  lines: z.array(accumulationLineSchema),
})

export const reportFormSchema = z
  .object({
    meta: z.object({
      siteTitle: z.string().min(1, "Site title is required"),
      date: z.date({ message: "Date is required" }),
    }),
    lines: z.array(lineSchema).min(1, "Add at least one line"),
    summaryOverrides: summaryOverridesSchema,
    additionalNotes: z.string().max(3000, "Additional notes must be 3000 characters or less"),
    accumulation: accumulationSchema,
  })
  .superRefine((value, ctx) => {
    const seen = new Map<number, number>()

    value.lines.forEach((line, index) => {
      const existingIndex = seen.get(line.lineNumber)
      if (existingIndex !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["lines", index, "lineNumber"],
          message: `Line ${padLineNumber(line.lineNumber)} already exists`,
        })
      } else {
        seen.set(line.lineNumber, index)
      }

      if (line.isOff) {
        return
      }

      line.entries.forEach((entry, entryIndex) => {
        if (entry.kind !== "product") {
          return
        }

        if (!entry.name.trim()) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["lines", index, "entries", entryIndex, "name"],
            message: "Product name is required",
          })
        }
      })

      line.mpCodes.forEach((mpCode, mpCodeIndex) => {
        if (!MP_CODE_REGEX.test(mpCode)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["lines", index, "mpCodes", mpCodeIndex],
            message: "MP code must follow MP00 format",
          })
        }
      })

      line.issues.forEach((issue, issueIndex) => {
        if (issue.category === "MP") {
          const normalizedIssueMpCode = issue.mpCode?.trim().toUpperCase() ?? ""
          const normalizedLineMpCodes = line.mpCodes.map((mpCode) => mpCode.trim().toUpperCase())

          if (!normalizedIssueMpCode) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ["lines", index, "issues", issueIndex, "mpCode"],
              message: "MP code is required for MP category",
            })
            return
          }

          if (!MP_CODE_REGEX.test(normalizedIssueMpCode)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ["lines", index, "issues", issueIndex, "mpCode"],
              message: "MP code must follow MP00 format",
            })
            return
          }

          if (!normalizedLineMpCodes.includes(normalizedIssueMpCode)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ["lines", index, "issues", issueIndex, "mpCode"],
              message: "MP code must be selected in MP Codes for this line",
            })
          }
        }

        if (issue.category === "Oven") {
          issue.ovenStops.forEach((ovenStop, stopIndex) => {
            const hasTargetPerHour =
              typeof ovenStop.targetPerHourCtn === "number" && !Number.isNaN(ovenStop.targetPerHourCtn)

            if (!hasTargetPerHour) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ["lines", index, "issues", issueIndex, "ovenStops", stopIndex, "targetPerHourCtn"],
                message: "Target product per hour is required",
              })
            }

            if (ovenStop.mode === "minutes") {
              const minutes = toNumberOrZero(ovenStop.minutes)
              if (minutes < 0) {
                ctx.addIssue({
                  code: z.ZodIssueCode.custom,
                  path: ["lines", index, "issues", issueIndex, "ovenStops", stopIndex, "minutes"],
                  message: "Minutes must be 0 or more",
                })
              }
              return
            }

            const start = ovenStop.start?.trim() ?? ""
            const end = ovenStop.end?.trim() ?? ""

            if (!TIME_RANGE_REGEX.test(start)) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ["lines", index, "issues", issueIndex, "ovenStops", stopIndex, "start"],
                message: "Start time must use HH:mm format",
              })
            }

            if (!TIME_RANGE_REGEX.test(end)) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ["lines", index, "issues", issueIndex, "ovenStops", stopIndex, "end"],
                message: "End time must use HH:mm format",
              })
            }
          })
        }
      })
    })

    if (value.summaryOverrides.totalEnabled) {
      const hasPlan =
        typeof value.summaryOverrides.totalPlan === "number" && !Number.isNaN(value.summaryOverrides.totalPlan)
      const hasActual =
        typeof value.summaryOverrides.totalActual === "number" && !Number.isNaN(value.summaryOverrides.totalActual)

      if (!hasPlan) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["summaryOverrides", "totalPlan"],
          message: "Total plan is required when total override is enabled",
        })
      }

      if (!hasActual) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["summaryOverrides", "totalActual"],
          message: "Total actual is required when total override is enabled",
        })
      }
    }

    if (value.accumulation.startDate > value.accumulation.endDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["accumulation", "startDate"],
        message: "Start date must be before or equal to end date",
      })
    }
  })

export type ReportFormValues = z.infer<typeof reportFormSchema>
export type DailyReportLine = ReportFormValues["lines"][number]
export type DailyReportEntry = DailyReportLine["entries"][number]
export type DailyReportIssue = DailyReportLine["issues"][number]
export type DailyReportOvenStop = DailyReportIssue["ovenStops"][number]
export type IssueCategory = DailyReportIssue["category"]
export type AccumulationLine = ReportFormValues["accumulation"]["lines"][number]
export type AccumulationProduct = AccumulationLine["products"][number]

export function createProductEntry(): DailyReportEntry {
  return {
    id: crypto.randomUUID(),
    kind: "product",
    name: "",
    plan: Number.NaN,
    actual: Number.NaN,
  }
}

export function createNoteEntry(): DailyReportEntry {
  return {
    id: crypto.randomUUID(),
    kind: "note",
    text: "",
  }
}

export function createIssueEntry() {
  return {
    id: crypto.randomUUID(),
    category: "Other" as const,
    mpCode: "",
    ovenStops: [],
    ovenTextStart: "",
    ovenTextEnd: "",
    text: "",
  }
}

export function createOvenStopEntry(): DailyReportOvenStop {
  return {
    id: crypto.randomUUID(),
    mode: "minutes",
    showStopOvenText: true,
    minutes: Number.NaN,
    targetPerHourCtn: Number.NaN,
    reason: "",
  }
}

export function createLine(lineNumber: number): DailyReportLine {
  return {
    id: crypto.randomUUID(),
    lineNumber,
    isOff: false,
    mpCodes: [],
    entries: [createProductEntry()],
    waste: {
      bb: Number.NaN,
      allu: Number.NaN,
      karton: Number.NaN,
    },
    issues: [createIssueEntry()],
  }
}

export function createDefaultReportValues(): ReportFormValues {
  const now = new Date()

  return {
    meta: {
      siteTitle: "Hasil Produksi Wafer UPA Pandaan",
      date: now,
    },
    lines: [createLine(19)],
    summaryOverrides: {
      totalEnabled: false,
      totalPlan: Number.NaN,
      totalActual: Number.NaN,
      wasteBb: Number.NaN,
      wasteAllu: Number.NaN,
      wasteKarton: Number.NaN,
    },
    additionalNotes: "",
    accumulation: {
      enabled: false,
      startDate: startOfMonth(now),
      endDate: now,
      generatedAt: null,
      sourceCount: 0,
      totalPlan: 0,
      totalActual: 0,
      lines: [],
    },
  }
}

export function createEmptyAccumulation(metaDate: Date): ReportFormValues["accumulation"] {
  return {
    enabled: false,
    startDate: startOfMonth(metaDate),
    endDate: metaDate,
    generatedAt: null,
    sourceCount: 0,
    totalPlan: 0,
    totalActual: 0,
    lines: [],
  }
}

export function toNumberOrZero(value: number | null | undefined): number {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return 0
  }

  return value
}

export function padLineNumber(value: number): string {
  return value.toString().padStart(2, "0")
}

export function formatReportDate(value: Date): string {
  return format(value, "d MMMM yyyy", { locale: idLocale })
}

export function formatPercent(value: number): string {
  const normalized = Number.isFinite(value) ? value : 0
  const formatter = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
    useGrouping: false,
  })

  return formatter.format(normalized)
}

export function formatFixedTwoDecimals(value: number): string {
  const normalized = Number.isFinite(value) ? value : 0
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
    useGrouping: false,
  }).format(normalized)
}

export function computeEntryAchievement(plan: number, actual: number): string {
  if (plan <= 0) {
    return "- %"
  }

  return `${formatPercent((actual / plan) * 100)}%`
}

export function computeDailyTotals(lines: DailyReportLine[]) {
  let totalPlan = 0
  let totalActual = 0

  lines.forEach((line) => {
    if (line.isOff) {
      return
    }

    line.entries.forEach((entry) => {
      if (entry.kind !== "product") {
        return
      }

      totalPlan += toNumberOrZero(entry.plan)
      totalActual += toNumberOrZero(entry.actual)
    })
  })

  const totalPercent = totalPlan > 0 ? `${formatPercent((totalActual / totalPlan) * 100)}%` : "- %"

  return {
    totalPlan,
    totalActual,
    totalPercent,
  }
}

function clampWastePercent(value: number | null | undefined): number {
  const normalized = toNumberOrZero(value)
  return Math.max(0, Math.min(100, normalized))
}

export function computeDailyWasteTotals(lines: DailyReportLine[]) {
  const numericTotals = computeDailyWasteTotalsNumeric(lines)

  return {
    bb: numericTotals.bb === null ? "- %" : `${formatPercent(numericTotals.bb)}%`,
    allu: numericTotals.allu === null ? "- %" : `${formatPercent(numericTotals.allu)}%`,
    karton: numericTotals.karton === null ? "- %" : `${formatPercent(numericTotals.karton)}%`,
  }
}

export function computeDailyWasteTotalsNumeric(lines: DailyReportLine[]) {
  let totalActualWeight = 0
  let weightedBb = 0
  let weightedAllu = 0
  let weightedKarton = 0

  lines.forEach((line) => {
    if (line.isOff) {
      return
    }

    const lineActual = line.entries.reduce((sum, entry) => {
      if (entry.kind !== "product") {
        return sum
      }

      return sum + toNumberOrZero(entry.actual)
    }, 0)

    if (lineActual <= 0) {
      return
    }

    totalActualWeight += lineActual
    weightedBb += lineActual * clampWastePercent(line.waste.bb)
    weightedAllu += lineActual * clampWastePercent(line.waste.allu)
    weightedKarton += lineActual * clampWastePercent(line.waste.karton)
  })

  if (totalActualWeight <= 0) {
    return {
      bb: null,
      allu: null,
      karton: null,
    }
  }

  return {
    bb: weightedBb / totalActualWeight,
    allu: weightedAllu / totalActualWeight,
    karton: weightedKarton / totalActualWeight,
  }
}

export function parseTimeStringToMinutes(value: string): number | null {
  if (!TIME_RANGE_REGEX.test(value)) {
    return null
  }

  const [hours, minutes] = value.split(":")
  return Number.parseInt(hours, 10) * 60 + Number.parseInt(minutes, 10)
}

export function computeOvenStopMinutes(stop: DailyReportOvenStop): number {
  if (stop.mode === "minutes") {
    return Math.max(0, toNumberOrZero(stop.minutes))
  }

  const startMinutes = parseTimeStringToMinutes(stop.start ?? "")
  const endMinutes = parseTimeStringToMinutes(stop.end ?? "")

  if (startMinutes === null || endMinutes === null) {
    return 0
  }

  let delta = endMinutes - startMinutes
  if (delta < 0) {
    delta += 24 * 60
  }

  return delta
}

export function computeLossOutputCtn(stopMinutes: number, targetPerHourCtn: number): number {
  const rounded = Math.round((Math.max(0, stopMinutes) / 60) * Math.max(0, toNumberOrZero(targetPerHourCtn)) * 100) / 100
  return rounded
}
