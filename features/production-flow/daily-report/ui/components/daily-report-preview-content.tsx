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
    <Card>
      <CardHeader>
        <CardTitle>Preview Teks</CardTitle>
        <CardDescription>Gunakan preview ini untuk copy ke WA/email dan arsip harian.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={async () => {
              await navigator.clipboard.writeText(previewText)
              toast.success("Preview disalin ke clipboard.")
            }}
          >
            Copy Text
          </Button>
          <Button type="button" variant="outline" onClick={onExportXlsx}>
            <Download className="mr-2 h-4 w-4" /> Export XLSX
          </Button>
        </div>
        <Textarea value={previewText} readOnly rows={22} className="font-mono text-xs" />
      </CardContent>
    </Card>
  )
}
