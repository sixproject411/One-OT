"use client"

import * as React from "react"
import { Copy, Check } from "lucide-react"
import { format } from "date-fns"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import type { DailyReportData } from "./dashboard"

interface ReportPreviewProps {
  data: DailyReportData
}

export function ReportPreview({ data }: ReportPreviewProps) {
  const [copied, setCopied] = React.useState(false)

  // Calculate achievement safely
  const achievement = data.targetPlan > 0 
    ? Math.round((data.actualOutput / data.targetPlan) * 100) 
    : 0

  // Generate the formatted text string
  const generateReportText = () => {
    const dateStr = data.date ? format(data.date, "yyyy") : "2026" // Using year as per example, or full date? Example showed "2026"
    
    // Constructing lines based on the requested format:
    // LINE 19
    // WF VA Jar 240 g (6 Jar x 5 pcs) 2026 PND 8496/9961 (117%)
    // BS BB : %
    // BS allu : % 
    // BS Karton : %
    // Kendala : 
    // 1. Issue...
    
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
    const text = generateReportText()
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      toast.success("Report copied to clipboard!")
      setTimeout(() => setCopied(false), 2000)
    } catch (err) {
      toast.error("Failed to copy text")
    }
  }

  return (
    <div className="space-y-4">
      <div className="relative rounded-lg border bg-muted/50 p-4 font-mono text-sm shadow-sm">
        <div className="absolute right-2 top-2">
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
        
        {/* Visual Preview */}
        <div className="whitespace-pre-wrap leading-relaxed text-foreground/90 select-all">
          <div>
            <span className="font-bold text-primary">LINE {data.line}</span>
          </div>
          <div>
            {data.productName} <span className="font-semibold text-sky-600">PND {data.targetPlan}/{data.actualOutput}</span> 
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
                  <li key={issue.id} className="flex gap-2">
                    <span className="text-muted-foreground">{index + 1}.</span>
                    <span>{issue.text || <span className="italic text-muted-foreground opacity-50">(Empty issue)</span>}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <span className="text-muted-foreground italic text-xs">No issues listed.</span>
            )}
          </div>
        </div>
      </div>

      <Button 
        className="w-full gap-2 font-semibold" 
        size="lg" 
        onClick={handleCopy}
      >
        {copied ? <Check className="h-5 w-5" /> : <Copy className="h-5 w-5" />}
        {copied ? "Copied!" : "Copy Report to Clipboard"}
      </Button>
    </div>
  )
}
