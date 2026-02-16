"use client"

import * as React from "react"
import { Check, Copy } from "lucide-react"
import { useFormContext, useWatch } from "react-hook-form"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { DailyReportData } from "./dashboard"
import {
  normalizeReportFormValues,
  reportFormSchema,
  type ReportFormValues,
} from "./schema"

function buildReportText(data: DailyReportData): string {
  const achievement = data.targetPlan > 0 ? Math.round((data.actualOutput / data.targetPlan) * 100) : 0

  return [
    `LINE ${data.line}`,
    `${data.productName} PND ${data.targetPlan}/${data.actualOutput} (${achievement}%)`,
    data.wasteBB ? `BS BB : ${data.wasteBB}%` : null,
    data.wasteAllu ? `BS allu : ${data.wasteAllu}%` : null,
    data.wasteKarton ? `BS Karton : ${data.wasteKarton}%` : null,
    "Kendala :",
    ...data.issues.map((issue, index) => `${index + 1}. ${issue.text}`),
  ]
    .filter(Boolean)
    .join("\n")
}

export function ReportPreview() {
  const [copied, setCopied] = React.useState(false)
  const { control, getValues } = useFormContext<ReportFormValues>()

  const line = useWatch({ control, name: "line" })
  const productName = useWatch({ control, name: "productName" })
  const targetPlan = useWatch({ control, name: "targetPlan" })
  const actualOutput = useWatch({ control, name: "actualOutput" })
  const wasteBB = useWatch({ control, name: "wasteBB" })
  const wasteAllu = useWatch({ control, name: "wasteAllu" })
  const wasteKarton = useWatch({ control, name: "wasteKarton" })
  const issues = useWatch({ control, name: "issues" })
  const shift = useWatch({ control, name: "shift" })
  const date = useWatch({ control, name: "date" })

  const deferredProductName = React.useDeferredValue(productName)
  const deferredIssues = React.useDeferredValue(issues)

  const previewData = React.useMemo(
    () =>
      normalizeReportFormValues({
        line,
        shift,
        date,
        productName: deferredProductName,
        targetPlan,
        actualOutput,
        wasteBB,
        wasteAllu,
        wasteKarton,
        issues: deferredIssues,
      }),
    [
      actualOutput,
      date,
      deferredIssues,
      deferredProductName,
      line,
      shift,
      targetPlan,
      wasteAllu,
      wasteBB,
      wasteKarton,
    ]
  )

  const achievement =
    previewData.targetPlan > 0 ? Math.round((previewData.actualOutput / previewData.targetPlan) * 100) : 0

  const handleCopy = React.useCallback(async () => {
    const currentValues = getValues()
    const validation = reportFormSchema.safeParse(currentValues)

    if (!validation.success) {
      const flattened = validation.error.flatten()
      const firstErrors = Object.values(flattened.fieldErrors)
        .flat()
        .filter(Boolean)
        .slice(0, 3)

      toast.error("Report belum bisa disalin", {
        description:
          firstErrors.join(" | ") || "Lengkapi data wajib seperti line, shift, tanggal, dan nama produk.",
      })
      return
    }

    const normalizedValues = normalizeReportFormValues(currentValues)
    const textToCopy = buildReportText(normalizedValues)

    try {
      await navigator.clipboard.writeText(textToCopy)
      setCopied(true)
      toast.success("Report copied to clipboard")
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error("Failed to copy text")
    }
  }, [getValues])

  return (
    <div className="space-y-3">
      <div className="rounded-lg border bg-muted/50 p-4 font-mono text-sm shadow-sm">
        <div className="mb-3 flex items-center justify-between gap-2 border-b pb-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Preview Message</p>
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8 text-muted-foreground hover:text-foreground"
            onClick={handleCopy}
          >
            {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
            <span className="sr-only">Copy report</span>
          </Button>
        </div>

        <ScrollArea className="max-h-[52svh] pr-2 sm:max-h-[56svh] lg:max-h-[60svh]">
          <div className="select-all whitespace-pre-wrap break-words leading-relaxed text-foreground/90">
            <div>
              <span className="font-bold text-primary">LINE {previewData.line}</span>
            </div>
            <div>
              {previewData.productName}{" "}
              <span className="font-semibold text-primary">
                PND {previewData.targetPlan}/{previewData.actualOutput}
              </span>
              <span className={achievement >= 100 ? "font-bold text-emerald-600" : "font-bold text-amber-600"}>
                {" "}({achievement}%)
              </span>
            </div>

            {(previewData.wasteBB || previewData.wasteAllu || previewData.wasteKarton) && (
              <div className="mt-2 text-muted-foreground">
                {previewData.wasteBB && <div>BS BB : {previewData.wasteBB}%</div>}
                {previewData.wasteAllu && <div>BS allu : {previewData.wasteAllu}%</div>}
                {previewData.wasteKarton && <div>BS Karton : {previewData.wasteKarton}%</div>}
              </div>
            )}

            <div className="mt-4">
              <div className="mb-2 font-semibold underline decoration-primary/30 decoration-wavy underline-offset-4">
                Kendala :
              </div>
              {previewData.issues.length > 0 ? (
                <ul className="list-none space-y-1">
                  {previewData.issues.map((issue, index) => (
                    <li key={issue.id} className="flex items-start gap-2">
                      <span className="text-muted-foreground">{index + 1}.</span>
                      <span className="min-w-0 flex-1 break-words">
                        {issue.text || (
                          <span className="italic text-xs text-muted-foreground opacity-50">(Empty issue)</span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <span className="text-xs italic text-muted-foreground">No issues listed.</span>
              )}
            </div>
          </div>
        </ScrollArea>
      </div>

      <Button className="h-10 w-full gap-2 font-semibold sm:h-11" size="lg" onClick={handleCopy}>
        {copied ? <Check className="h-5 w-5" /> : <Copy className="h-5 w-5" />}
        {copied ? "Copied!" : "Copy Report to Clipboard"}
      </Button>
    </div>
  )
}
