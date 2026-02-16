"use client"

import * as React from "react"
import { Copy, Check } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import type { DailyReportData } from "./dashboard"
import { reportFormSchema } from "./schema"

interface ReportPreviewProps {
  data: DailyReportData
}

export function ReportPreview({ data }: ReportPreviewProps) {
  const [copied, setCopied] = React.useState(false)

  const achievement = data.targetPlan > 0 ? Math.round((data.actualOutput / data.targetPlan) * 100) : 0

  const generateReportText = () => {
    const lines = [
      `LINE ${data.line}`,
      `${data.productName} PND ${data.targetPlan}/${data.actualOutput} (${achievement}%)`,
      data.wasteBB ? `BS BB : ${data.wasteBB}%` : null,
      data.wasteAllu ? `BS allu : ${data.wasteAllu}%` : null,
      data.wasteKarton ? `BS Karton : ${data.wasteKarton}%` : null,
      "Kendala :",
      ...data.issues.map((issue, index) => `${index + 1}. ${issue.text}`),
    ]

    return lines.filter(Boolean).join("\n")
  }

  const handleCopy = async () => {
    const validation = reportFormSchema.safeParse(data)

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

    const text = generateReportText()
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      toast.success("Report copied to clipboard")
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error("Failed to copy text")
    }
  }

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
            {copied ? (
              <Check className="h-4 w-4 text-emerald-500" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
            <span className="sr-only">Copy report</span>
          </Button>
        </div>

        <div className="max-h-[40vh] overflow-y-auto pr-1 sm:max-h-[45vh] lg:max-h-[calc(100svh-28rem)]">
          <div className="select-all whitespace-pre-wrap break-words leading-relaxed text-foreground/90">
          <div>
            <span className="font-bold text-primary">LINE {data.line}</span>
          </div>
          <div>
            {data.productName} <span className="font-semibold text-primary">PND {data.targetPlan}/{data.actualOutput}</span>
            <span className={achievement >= 100 ? "text-emerald-600 font-bold" : "text-amber-600 font-bold"}>
              {" "}({achievement}%)
            </span>
          </div>
          
          {(data.wasteBB || data.wasteAllu || data.wasteKarton) && (
            <div className="mt-2 text-muted-foreground">
              {data.wasteBB && <div>BS BB : {data.wasteBB}%</div>}
              {data.wasteAllu && <div>BS allu : {data.wasteAllu}%</div>}
              {data.wasteKarton && <div>BS Karton : {data.wasteKarton}%</div>}
            </div>
          )}
          
          <div className="mt-4">
            <div className="font-semibold underline decoration-wavy decoration-primary/30 underline-offset-4 mb-2">
              Kendala :
            </div>
            {data.issues.length > 0 ? (
              <ul className="list-none space-y-1">
                {data.issues.map((issue, index) => (
                  <li key={issue.id} className="flex items-start gap-2">
                    <span className="text-muted-foreground">{index + 1}.</span>
                    <span className="min-w-0 flex-1 break-words">
                      {issue.text || <span className="italic text-muted-foreground opacity-50">(Empty issue)</span>}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <span className="text-muted-foreground italic text-xs">No issues listed.</span>
            )}
          </div>
        </div>
        </div>
      </div>

      <Button className="h-10 w-full gap-2 font-semibold sm:h-11" size="lg" onClick={handleCopy}>
        {copied ? <Check className="h-5 w-5" /> : <Copy className="h-5 w-5" />}
        {copied ? "Copied!" : "Copy Report to Clipboard"}
      </Button>
    </div>
  )
}
