import { format } from "date-fns"
import { id as idLocale } from "date-fns/locale"
import * as z from "zod"

export const LINE_MIN = 0
export const LINE_MAX = 25
export const MP_CODE_REGEX = /^MP\d{2}$/

export const ISSUE_CATEGORIES = ["Oven", "Sheet", "Book", "MP", "Other"] as const

const quantitySchema = z.number().min(0, "Value must be 0 or more").or(z.nan()).optional().nullable()

const issueSchema = z.object({
  id: z.string(),
  category: z.enum(ISSUE_CATEGORIES),
  mpCode: z.string().optional(),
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
    bb: z.string(),
    allu: z.string(),
    karton: z.string(),
  }),
  issues: z.array(issueSchema),
})

export const reportFormSchema = z
  .object({
    meta: z.object({
      siteTitle: z.string().min(1, "Site title is required"),
      date: z.date({ message: "Date is required" }),
    }),
    lines: z.array(lineSchema).min(1, "Add at least one line"),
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
          if (!issue.mpCode?.trim()) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ["lines", index, "issues", issueIndex, "mpCode"],
              message: "MP code is required for MP category",
            })
            return
          }

          if (!MP_CODE_REGEX.test(issue.mpCode.trim())) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ["lines", index, "issues", issueIndex, "mpCode"],
              message: "MP code must follow MP00 format",
            })
          }
        }
      })
    })
  })

export type ReportFormValues = z.infer<typeof reportFormSchema>
export type DailyReportLine = ReportFormValues["lines"][number]
export type DailyReportEntry = DailyReportLine["entries"][number]
export type DailyReportIssue = DailyReportLine["issues"][number]
export type IssueCategory = DailyReportIssue["category"]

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
    text: "",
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
      bb: "",
      allu: "",
      karton: "",
    },
    issues: [createIssueEntry()],
  }
}

export function createDefaultReportValues(): ReportFormValues {
  return {
    meta: {
      siteTitle: "Hasil Produksi Wafer UPA Pandaan",
      date: new Date(),
    },
    lines: [createLine(19)],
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
  const fractionDigits = Number.isInteger(normalized) ? 0 : 1
  return new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: 1,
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
