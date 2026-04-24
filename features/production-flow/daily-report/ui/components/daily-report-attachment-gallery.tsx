"use client"

import { useMemo, useState } from "react"
import { ArrowLeft, ArrowRight, Download, ImageIcon, PlayCircle, Trash2 } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import type { DailyReportAttachment } from "@/features/production-flow/daily-report/model/schema"
import { cn } from "@/lib/utils"

interface DailyReportAttachmentGalleryProps {
  attachments: DailyReportAttachment[]
  title: string
  emptyLabel: string
  isMobile: boolean
  editable?: boolean
  dirtyPrefix?: string
  isDirtyPath?: (path: string) => boolean
  onUpdateCaption?: (attachmentId: string, caption: string) => void
  onDelete?: (attachmentId: string) => void
  onMove?: (attachmentId: string, direction: "left" | "right") => void
}

function formatBytes(value: number): string {
  if (value <= 0) return "0 B"
  const units = ["B", "KB", "MB", "GB"]
  let size = value
  let unitIndex = 0
  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024
    unitIndex += 1
  }
  return `${size.toFixed(size >= 10 || unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`
}

export function DailyReportAttachmentGallery({
  attachments,
  title,
  emptyLabel,
  isMobile,
  editable = false,
  dirtyPrefix,
  isDirtyPath,
  onUpdateCaption,
  onDelete,
  onMove,
}: DailyReportAttachmentGalleryProps) {
  const [activeAttachmentId, setActiveAttachmentId] = useState<string | null>(null)
  const activeAttachment = useMemo(
    () => attachments.find((attachment) => attachment.id === activeAttachmentId) ?? null,
    [activeAttachmentId, attachments],
  )

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Label>{title}</Label>
        <Badge variant="outline">{attachments.length}</Badge>
      </div>

      {attachments.length === 0 ? (
        <div className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">{emptyLabel}</div>
      ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {attachments.map((attachment, index) => {
            const previewUrl = attachment.fileType === "video" ? attachment.thumbnailUrl || attachment.fileUrl : attachment.fileUrl
            const captionPath = dirtyPrefix ? `${dirtyPrefix}.${attachment.id}.caption` : ""

            return (
              <Card key={attachment.id} className="gap-0 overflow-hidden py-0">
                <button
                  type="button"
                  className="group relative block aspect-video w-full overflow-hidden bg-muted"
                  onClick={() => setActiveAttachmentId(attachment.id)}
                >
                  {previewUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={previewUrl} alt={attachment.fileName} className="h-full w-full object-cover transition group-hover:scale-[1.02]" loading="lazy" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-muted-foreground">
                      {attachment.fileType === "video" ? <PlayCircle className="h-10 w-10" /> : <ImageIcon className="h-10 w-10" />}
                    </div>
                  )}
                  {attachment.fileType === "video" ? (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/20 text-white">
                      <PlayCircle className="h-12 w-12" />
                    </div>
                  ) : null}
                </button>

                <CardContent className="space-y-2 p-3 sm:space-y-3">
                  <div className="space-y-1">
                    <p className="truncate text-sm font-medium">{attachment.fileName}</p>
                    <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                      <span>{formatBytes(attachment.fileSize)}</span>
                      {typeof attachment.duration === "number" && Number.isFinite(attachment.duration) ? <span>{attachment.duration.toFixed(1)} dtk</span> : null}
                    </div>
                  </div>

                  {editable ? (
                    <div className="space-y-1">
                      <Label htmlFor={`caption-${attachment.id}`} className="text-xs">Caption</Label>
                      <Input
                        id={`caption-${attachment.id}`}
                        value={attachment.caption}
                        className={cn(captionPath && isDirtyPath?.(captionPath) && "ring-1 ring-amber-500/40 bg-amber-500/10")}
                        onChange={(event) => onUpdateCaption?.(attachment.id, event.target.value)}
                        placeholder="Tambahkan caption"
                      />
                    </div>
                  ) : attachment.caption ? (
                    <p className="text-sm text-muted-foreground">{attachment.caption}</p>
                  ) : null}

                  <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                    <Button type="button" size="sm" variant="outline" className="w-full justify-center sm:w-auto" asChild>
                      <a href={attachment.fileUrl} download={attachment.fileName} target="_blank" rel="noreferrer">
                        <Download className="h-4 w-4 sm:mr-2" />
                        <span className="hidden sm:inline">Download</span>
                      </a>
                    </Button>
                    {editable ? (
                      <>
                        <Button type="button" size="sm" variant="outline" className="w-full justify-center sm:size-icon sm:w-auto" onClick={() => onMove?.(attachment.id, "left")} disabled={index === 0}>
                          <ArrowLeft className="h-4 w-4" />
                          <span className="ml-2 sm:hidden">Geser Kiri</span>
                        </Button>
                        <Button type="button" size="sm" variant="outline" className="w-full justify-center sm:size-icon sm:w-auto" onClick={() => onMove?.(attachment.id, "right")} disabled={index === attachments.length - 1}>
                          <ArrowRight className="h-4 w-4" />
                          <span className="ml-2 sm:hidden">Geser Kanan</span>
                        </Button>
                        <Button type="button" size="sm" variant="destructive" className="col-span-2 w-full justify-center sm:col-span-1 sm:w-auto" onClick={() => onDelete?.(attachment.id)}>
                          <Trash2 className="mr-2 h-4 w-4" /> Hapus
                        </Button>
                      </>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {isMobile ? (
        <Sheet open={Boolean(activeAttachment)} onOpenChange={(open) => !open && setActiveAttachmentId(null)}>
          <SheetContent side="bottom" className="max-h-[92svh] overflow-y-auto px-0">
            {activeAttachment ? (
              <>
                <SheetHeader>
                  <SheetTitle className="truncate pr-8">{activeAttachment.fileName}</SheetTitle>
                </SheetHeader>
                <div className="space-y-4 py-4">
                  {activeAttachment.fileType === "video" ? (
                    <video src={activeAttachment.fileUrl} controls preload="metadata" className="max-h-[70svh] w-full rounded-md bg-black" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={activeAttachment.fileUrl} alt={activeAttachment.fileName} className="max-h-[70svh] w-full rounded-md object-contain" />
                  )}
                  {activeAttachment.caption ? <p className="text-sm text-muted-foreground">{activeAttachment.caption}</p> : null}
                </div>
              </>
            ) : null}
          </SheetContent>
        </Sheet>
      ) : (
        <Dialog open={Boolean(activeAttachment)} onOpenChange={(open) => !open && setActiveAttachmentId(null)}>
          <DialogContent className="max-w-4xl">
            {activeAttachment ? (
              <>
                <DialogHeader>
                  <DialogTitle className="truncate pr-8">{activeAttachment.fileName}</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  {activeAttachment.fileType === "video" ? (
                    <video src={activeAttachment.fileUrl} controls preload="metadata" className="max-h-[70svh] w-full rounded-md bg-black" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={activeAttachment.fileUrl} alt={activeAttachment.fileName} className="max-h-[70svh] w-full rounded-md object-contain" />
                  )}
                  {activeAttachment.caption ? <p className="text-sm text-muted-foreground">{activeAttachment.caption}</p> : null}
                </div>
              </>
            ) : null}
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
