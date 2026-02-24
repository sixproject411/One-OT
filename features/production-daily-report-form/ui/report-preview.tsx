"use client"

import * as React from "react"
import { Check, Copy } from "lucide-react"
import { useFormContext, useWatch } from "react-hook-form"
import { toast } from "sonner"
import { type ZodIssue } from "zod"

import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  computeDailyTotals,
  computeDailyWasteTotalsNumeric,
  computeEntryAchievement,
  computeLossOutputCtn,
  computeOvenStopMinutes,
  formatPercent,
  formatFixedTwoDecimals,
  formatReportDate,
  padLineNumber,
  reportFormSchema,
  toNumberOrZero,
  type DailyReportLine,
  type ReportFormValues,
} from "../model/schema"

interface ReportPreviewProps {
  onValidationFailed?: (issues: ZodIssue[], values: ReportFormValues) => void
}

function sortLinesAscending(lines: DailyReportLine[]): DailyReportLine[] {
  return [...lines].sort((first, second) => first.lineNumber - second.lineNumber)
}

export function buildReportText(
  values: Pick<ReportFormValues, "meta" | "lines" | "summaryOverrides" | "additionalNotes" | "accumulation">
): string {
  const sortedLines = sortLinesAscending(values.lines)
  const offLines = sortedLines.filter((line) => line.isOff)
  const activeLines = sortedLines.filter((line) => !line.isOff)

  const reportLines: string[] = [
    `${values.meta.siteTitle}, ${formatReportDate(values.meta.date)}`,
    "=================================",
  ]

  if (offLines.length > 0) {
    offLines.forEach((line) => {
      reportLines.push(`LINE ${padLineNumber(line.lineNumber)} OFF`)
    })
    reportLines.push("")
  }

  activeLines.forEach((line) => {
    reportLines.push(`LINE ${padLineNumber(line.lineNumber)}`)

    line.entries.forEach((entry) => {
      if (entry.kind === "product") {
        const plan = toNumberOrZero(entry.plan)
        const actual = toNumberOrZero(entry.actual)
        const percent = computeEntryAchievement(plan, actual)
        reportLines.push(`${entry.name || "-"} ${plan}/${actual} (${percent})`)
        return
      }

      reportLines.push(entry.text || "-")
    })

    const bbValue = typeof line.waste.bb === "number" && !Number.isNaN(line.waste.bb) ? `${formatPercent(line.waste.bb)}%` : "- %"
    const alluValue = typeof line.waste.allu === "number" && !Number.isNaN(line.waste.allu) ? `${formatPercent(line.waste.allu)}%` : "- %"
    const kartonValue =
      typeof line.waste.karton === "number" && !Number.isNaN(line.waste.karton) ? `${formatPercent(line.waste.karton)}%` : "- %"

    reportLines.push(`BS BB : ${bbValue}`)
    reportLines.push(`BS allu : ${alluValue}`)
    reportLines.push(`BS Karton : ${kartonValue}`)
    reportLines.push("Kendala :")

    if (line.issues.length > 0) {
      line.issues.forEach((issue, issueIndex) => {
        const issueText = issue.text || "-"

        if (issue.category === "Other") {
          reportLines.push(`${issueIndex + 1}. ${issueText}`)
          return
        }

        if (issue.category === "Oven") {
          const ovenStartText = issue.ovenTextStart?.trim() ?? ""
          const ovenEndText = issue.ovenTextEnd?.trim() || issue.text?.trim() || ""

          const stopSegments = issue.ovenStops
            .map((stop) => {
              const minutes = computeOvenStopMinutes(stop)
              const durationText = stop.showStopOvenText !== false ? `stop oven ${minutes} menit` : `${minutes} menit`
              const lossOutputCtn = formatFixedTwoDecimals(
                computeLossOutputCtn(
                  minutes,
                  typeof stop.targetPerHourCtn === "number" && !Number.isNaN(stop.targetPerHourCtn)
                    ? stop.targetPerHourCtn
                    : 0
                )
              )
              const reasonText = stop.reason?.trim()
              return reasonText
                ? `${durationText} ${reasonText} loss output ${lossOutputCtn} ctn`
                : `${durationText} loss output ${lossOutputCtn} ctn`
            })
            .filter(Boolean)

          const ovenSegments: string[] = []
          if (ovenStartText) {
            ovenSegments.push(ovenStartText)
          }
          ovenSegments.push(...stopSegments)
          if (ovenEndText) {
            ovenSegments.push(ovenEndText)
          }
          const ovenDescription = ovenSegments.length > 0 ? ovenSegments.join(", ") : "-"

          reportLines.push(`${issueIndex + 1}. [Oven] ${ovenDescription}`)
          return
        }

        if (issue.category === "MP") {
          const mpPrefix = issue.mpCode?.trim() ? `[${issue.mpCode.trim().toUpperCase()}]` : "[MP]"
          reportLines.push(`${issueIndex + 1}. ${mpPrefix} ${issueText}`)
          return
        }

        reportLines.push(`${issueIndex + 1}. [${issue.category}] ${issueText}`)
      })
    } else {
      reportLines.push("1. -")
    }

    reportLines.push("")
  })

  const totals = computeDailyTotals(values.lines)
  const wasteTotals = computeDailyWasteTotalsNumeric(values.lines)
  const summaryOverrides = values.summaryOverrides

  const hasManualTotal = Boolean(summaryOverrides?.totalEnabled)
  const effectiveTotalPlan =
    hasManualTotal && typeof summaryOverrides?.totalPlan === "number" && !Number.isNaN(summaryOverrides.totalPlan)
      ? Math.max(0, summaryOverrides.totalPlan)
      : totals.totalPlan
  const effectiveTotalActual =
    hasManualTotal && typeof summaryOverrides?.totalActual === "number" && !Number.isNaN(summaryOverrides.totalActual)
      ? Math.max(0, summaryOverrides.totalActual)
      : totals.totalActual

  const effectiveTotalPercent =
    effectiveTotalPlan > 0 ? `${formatPercent((effectiveTotalActual / effectiveTotalPlan) * 100)}%` : "- %"

  const effectiveWasteBb =
    typeof summaryOverrides?.wasteBb === "number" && !Number.isNaN(summaryOverrides.wasteBb)
      ? Math.max(0, Math.min(100, summaryOverrides.wasteBb))
      : wasteTotals.bb
  const effectiveWasteAllu =
    typeof summaryOverrides?.wasteAllu === "number" && !Number.isNaN(summaryOverrides.wasteAllu)
      ? Math.max(0, Math.min(100, summaryOverrides.wasteAllu))
      : wasteTotals.allu
  const effectiveWasteKarton =
    typeof summaryOverrides?.wasteKarton === "number" && !Number.isNaN(summaryOverrides.wasteKarton)
      ? Math.max(0, Math.min(100, summaryOverrides.wasteKarton))
      : wasteTotals.karton

  reportLines.push(`Total Harian : ${effectiveTotalPlan}/${effectiveTotalActual} (${effectiveTotalPercent})`)
  reportLines.push(`BS BB : ${effectiveWasteBb === null ? "- %" : `${formatPercent(effectiveWasteBb)}%`}`)
  reportLines.push(`BS allu : ${effectiveWasteAllu === null ? "- %" : `${formatPercent(effectiveWasteAllu)}%`}`)
  reportLines.push(`BS Karton : ${effectiveWasteKarton === null ? "- %" : `${formatPercent(effectiveWasteKarton)}%`}`)

  const accumulation = values.accumulation
  if (accumulation.enabled && accumulation.generatedAt) {
    reportLines.push("")
    reportLines.push(`Akumulasi ${formatReportDate(accumulation.startDate)} - ${formatReportDate(accumulation.endDate)}`)

    accumulation.lines.forEach((line) => {
      reportLines.push(`[LINE ${padLineNumber(line.lineNumber)}] :`)

      line.products.forEach((product) => {
        const percent = product.plan > 0 ? `${formatPercent((product.actual / product.plan) * 100)}%` : "0%"
        reportLines.push(`${product.name} ${product.plan}/${product.actual} (${percent})`)
      })
    })

    const totalPercent = accumulation.totalPlan > 0 ? `${formatPercent((accumulation.totalActual / accumulation.totalPlan) * 100)}%` : "0%"
    reportLines.push("")
    reportLines.push(`Total Akumulasi : ${accumulation.totalPlan}/${accumulation.totalActual} (${totalPercent})`)
  }

  const trimmedAdditionalNotes = values.additionalNotes.trim()
  if (trimmedAdditionalNotes) {
    reportLines.push("")
    reportLines.push(trimmedAdditionalNotes)
  }

  return reportLines.join("\n")
}

export function ReportPreview({ onValidationFailed }: ReportPreviewProps) {
  const [copied, setCopied] = React.useState(false)
  const { control, getValues, trigger } = useFormContext<ReportFormValues>()

  const meta = useWatch({ control, name: "meta" })
  const lines = useWatch({ control, name: "lines" })
  const summaryOverrides = useWatch({ control, name: "summaryOverrides" })
  const additionalNotes = useWatch({ control, name: "additionalNotes" })
  const accumulation = useWatch({ control, name: "accumulation" })
  const deferredLines = React.useDeferredValue(lines)

  const previewValues = React.useMemo(
    () => ({
      meta: meta ?? { siteTitle: "Hasil Produksi Wafer UPA Pandaan", date: new Date() },
      lines: deferredLines ?? [],
      summaryOverrides:
        summaryOverrides ?? {
          totalEnabled: false,
          totalPlan: Number.NaN,
          totalActual: Number.NaN,
          wasteBb: Number.NaN,
          wasteAllu: Number.NaN,
          wasteKarton: Number.NaN,
        },
      additionalNotes: additionalNotes ?? "",
      accumulation:
        accumulation ?? {
          enabled: false,
          startDate: new Date(),
          endDate: new Date(),
          generatedAt: null,
          sourceCount: 0,
          totalPlan: 0,
          totalActual: 0,
          lines: [],
        },
    }),
    [accumulation, additionalNotes, deferredLines, meta, summaryOverrides]
  )

  const previewText = React.useMemo(() => buildReportText(previewValues), [previewValues])

  const handleCopy = React.useCallback(async () => {
    await trigger(undefined, { shouldFocus: true })
    const currentValues = getValues()
    const validation = reportFormSchema.safeParse(currentValues)

    if (!validation.success) {
      onValidationFailed?.(validation.error.issues, currentValues)
      return
    }

    const textToCopy = buildReportText(validation.data)

    try {
      await navigator.clipboard.writeText(textToCopy)
      setCopied(true)
      toast.success("Report copied to clipboard")
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error("Failed to copy text")
    }
  }, [getValues, onValidationFailed, trigger])

  return (
    <div className="space-y-3">
      <div className="rounded-lg border bg-muted/50 p-4 font-mono text-sm shadow-sm">
        <div className="mb-3 flex items-center justify-between gap-2 border-b pb-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Preview Message</p>
          <Button
            size="icon"
            variant="ghost"
            className="h-10 w-10 text-muted-foreground hover:text-foreground"
            onClick={handleCopy}
          >
            {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
            <span className="sr-only">Copy report</span>
          </Button>
        </div>

        <div className="overflow-hidden rounded-[inherit]">
          <ScrollArea className="h-[52svh] min-h-[260px] pr-2 sm:h-[56svh] lg:h-[60svh]">
            <pre className="max-w-full select-all whitespace-pre-wrap break-words font-mono leading-relaxed text-foreground/90">
              {previewText}
            </pre>
          </ScrollArea>
        </div>
      </div>

      <Button className="h-10 w-full gap-2 font-semibold sm:h-11" size="lg" onClick={handleCopy}>
        {copied ? <Check className="h-5 w-5" /> : <Copy className="h-5 w-5" />}
        {copied ? "Copied!" : "Copy Report to Clipboard"}
      </Button>
    </div>
  )
}
