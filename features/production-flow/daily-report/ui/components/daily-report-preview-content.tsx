"use client"

import { Download } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"

interface DailyReportPreviewContentProps {
  previewText: string
  onExportXlsx: () => void
}

export function DailyReportPreviewContent({ previewText, onExportXlsx }: DailyReportPreviewContentProps) {
  return (
    <Card className="py-4 sm:py-6">
      <CardHeader className="px-4 sm:px-6">
        <CardTitle>Preview Teks</CardTitle>
        <CardDescription>Gunakan preview ini untuk copy ke WA/email dan arsip harian.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 px-4 sm:px-6">
        <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
          <Button
            type="button"
            variant="outline"
            className="w-full sm:w-auto"
            onClick={async () => {
              await navigator.clipboard.writeText(previewText)
              toast.success("Preview disalin ke clipboard.")
            }}
          >
            Copy Text
          </Button>
          <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={onExportXlsx}>
            <Download className="mr-2 h-4 w-4" /> Export XLSX
          </Button>
        </div>
        <Textarea value={previewText} readOnly rows={22} className="font-mono text-xs" />
      </CardContent>
    </Card>
  )
}
