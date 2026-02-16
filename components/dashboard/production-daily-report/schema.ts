import * as z from "zod"

import type { DailyReportData } from "./dashboard"

export const reportFormSchema = z.object({
  line: z.string().min(1, "Line is required"),
  shift: z.string().min(1, "Shift is required"),
  date: z.date({ message: "Date is required" }),
  productName: z.string().min(1, "Product name is required"),
  targetPlan: z.number().min(0, "Target plan must be 0 or more").or(z.nan()),
  actualOutput: z.number().min(0, "Actual output must be 0 or more").or(z.nan()),
  wasteBB: z.string(),
  wasteAllu: z.string(),
  wasteKarton: z.string(),
  issues: z.array(
    z.object({
      id: z.string(),
      text: z.string(),
    })
  ),
})

export type ReportFormValues = z.infer<typeof reportFormSchema>

type NormalizableReportValues = Partial<Omit<ReportFormValues, "issues">> & {
  issues?: Array<Partial<ReportFormValues["issues"][number]>>
}

export function normalizeReportFormValues(value: NormalizableReportValues): DailyReportData {
  return {
    line: value.line ?? "",
    shift: value.shift ?? "",
    date: value.date ? new Date(value.date) : new Date(),
    productName: value.productName ?? "",
    targetPlan: Number.isNaN(value.targetPlan) ? 0 : (value.targetPlan ?? 0),
    actualOutput: Number.isNaN(value.actualOutput) ? 0 : (value.actualOutput ?? 0),
    wasteBB: value.wasteBB ?? "",
    wasteAllu: value.wasteAllu ?? "",
    wasteKarton: value.wasteKarton ?? "",
    issues: (value.issues ?? []).map((issue) => ({
      id: issue?.id || crypto.randomUUID(),
      text: issue?.text ?? "",
    })),
  }
}
