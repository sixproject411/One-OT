"use client"

import { useMemo, useState } from "react"
import { Check, Copy, Download } from "lucide-react"
import { toast } from "sonner"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { copyToClipboard, downloadJSON } from "@/lib/utils/export-helper"

interface ExportJsonDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  jsonData: string
  filename: string
  title: string
  description?: string
}

export function ExportJsonDialog({
  open,
  onOpenChange,
  jsonData,
  filename,
  title,
  description,
}: ExportJsonDialogProps) {
  const [copied, setCopied] = useState(false)

  const stats = useMemo(() => {
    const lineCount = jsonData ? jsonData.split("\n").length : 0
    const sizeInBytes = new Blob([jsonData]).size
    const sizeInKB = sizeInBytes > 0 ? (sizeInBytes / 1024).toFixed(2) : "0.00"

    return {
      lineCount,
      sizeInKB,
    }
  }, [jsonData])

  async function handleCopy() {
    const success = await copyToClipboard(jsonData)
    if (success) {
      setCopied(true)
      toast.success("JSON copied to clipboard")
      window.setTimeout(() => setCopied(false), 2000)
    } else {
      toast.error("Failed to copy JSON")
    }
  }

  function handleDownload() {
    downloadJSON(jsonData, filename)
    toast.success(`Downloaded ${filename}`)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[720px] max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
          <div className="flex flex-wrap items-center gap-2 pt-2 text-xs text-muted-foreground">
            <Badge variant="outline">{stats.lineCount} lines</Badge>
            <Badge variant="outline">{stats.sizeInKB} KB</Badge>
            <Badge variant="outline" className="font-mono">
              {filename}
            </Badge>
          </div>
        </DialogHeader>

        <div className="flex-1 min-h-0">
          <ScrollArea className="h-[360px] sm:h-[420px] w-full rounded-md border bg-muted/40">
            <pre className="p-4 text-xs font-mono text-foreground whitespace-pre-wrap">
              <code>{jsonData}</code>
            </pre>
          </ScrollArea>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={handleCopy}
            className="gap-2"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                Copy JSON
              </>
            )}
          </Button>
          <Button type="button" onClick={handleDownload} className="gap-2">
            <Download className="h-4 w-4" />
            Download
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
