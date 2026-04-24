"use client"

import { useMemo, useRef, useState } from "react"
import { Loader2, Upload } from "lucide-react"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import {
  DAILY_REPORT_ATTACHMENT_LIMITS,
  type DailyReportAttachment,
  type DailyReportValues,
} from "@/features/production-flow/daily-report/model/schema"
import { uploadDailyReportAttachment, deleteDailyReportAttachment } from "@/features/production-flow/daily-report/data/storage"
import { DailyReportAttachmentGallery } from "@/features/production-flow/daily-report/ui/components/daily-report-attachment-gallery"

interface UploadItem {
  id: string
  fileName: string
  progress: number
  type: "photo" | "video"
}

interface DailyReportAttachmentsSectionProps {
  projectId: string
  reportMonthKey: string
  values: DailyReportValues
  setValues: React.Dispatch<React.SetStateAction<DailyReportValues>>
  isMobile: boolean
  isDirtyPath: (path: string) => boolean
}

function buildUploadId(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `upload-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function moveAttachment<T>(items: T[], itemId: string, direction: "left" | "right", getId: (item: T) => string): T[] {
  const index = items.findIndex((item) => getId(item) === itemId)
  if (index < 0) return items
  const targetIndex = direction === "left" ? index - 1 : index + 1
  if (targetIndex < 0 || targetIndex >= items.length) return items
  const nextItems = [...items]
  const currentItem = nextItems[index]
  nextItems[index] = nextItems[targetIndex]
  nextItems[targetIndex] = currentItem
  return nextItems
}

export function DailyReportAttachmentsSection({
  projectId,
  reportMonthKey,
  values,
  setValues,
  isMobile,
  isDirtyPath,
}: DailyReportAttachmentsSectionProps) {
  const photoInputRef = useRef<HTMLInputElement | null>(null)
  const videoInputRef = useRef<HTMLInputElement | null>(null)
  const [uploads, setUploads] = useState<UploadItem[]>([])
  const [busy, setBusy] = useState(false)

  const uploadSummary = useMemo(
    () => ({
      photosRemaining: DAILY_REPORT_ATTACHMENT_LIMITS.maxPhotos - values.attachments.photos.length,
      videosRemaining: DAILY_REPORT_ATTACHMENT_LIMITS.maxVideos - values.attachments.videos.length,
    }),
    [values.attachments.photos.length, values.attachments.videos.length],
  )

  const handleUpload = async (fileList: FileList | null, type: "photo" | "video") => {
    if (!fileList || fileList.length === 0) return

    const files = Array.from(fileList)
    const remaining = type === "photo" ? uploadSummary.photosRemaining : uploadSummary.videosRemaining
    if (remaining <= 0) {
      toast.error(type === "photo" ? "Batas foto harian sudah penuh." : "Batas video harian sudah penuh.")
      return
    }

    const acceptedFiles = files.slice(0, remaining)
    if (acceptedFiles.length < files.length) {
      toast.info(`Hanya ${remaining} file ${type === "photo" ? "foto" : "video"} yang diproses.`)
    }

    setBusy(true)

    for (const file of acceptedFiles) {
      if (file.size > DAILY_REPORT_ATTACHMENT_LIMITS.maxFileSizeBytes) {
        toast.error(`File ${file.name} melebihi batas 10 MB.`)
        continue
      }

      const uploadId = buildUploadId()
      setUploads((prev) => [...prev, { id: uploadId, fileName: file.name, progress: 0, type }])

      const result = await uploadDailyReportAttachment({
        projectId,
        monthKey: reportMonthKey,
        dateKey: values.meta.date,
        file,
        kind: type,
        onProgress: (progress) => {
          setUploads((prev) => prev.map((item) => (item.id === uploadId ? { ...item, progress } : item)))
        },
      })

      setUploads((prev) => prev.filter((item) => item.id !== uploadId))

      if (result.error || !result.attachment) {
        toast.error(result.error ?? `Gagal upload ${file.name}.`)
        continue
      }

      setValues((prev) => ({
        ...prev,
        attachments: {
          ...prev.attachments,
          [type === "photo" ? "photos" : "videos"]: [...prev.attachments[type === "photo" ? "photos" : "videos"], result.attachment as DailyReportAttachment],
        },
      }))
      toast.success(`${file.name} berhasil diunggah.`)
    }

    setBusy(false)
  }

  const handleDelete = async (type: "photo" | "video", attachmentId: string) => {
    const attachment = values.attachments[type === "photo" ? "photos" : "videos"].find((item) => item.id === attachmentId)
    if (!attachment) return

    try {
      await deleteDailyReportAttachment(attachment)
      setValues((prev) => ({
        ...prev,
        attachments: {
          ...prev.attachments,
          [type === "photo" ? "photos" : "videos"]: prev.attachments[type === "photo" ? "photos" : "videos"].filter((item) => item.id !== attachmentId),
        },
      }))
      toast.success(`${attachment.fileName} dihapus.`)
    } catch (error) {
      console.error(error)
      toast.error(`Gagal menghapus ${attachment.fileName}.`)
    }
  }

  const handleUpdateCaption = (type: "photo" | "video", attachmentId: string, caption: string) => {
    setValues((prev) => ({
      ...prev,
      attachments: {
        ...prev.attachments,
        [type === "photo" ? "photos" : "videos"]: prev.attachments[type === "photo" ? "photos" : "videos"].map((item) =>
          item.id === attachmentId ? { ...item, caption } : item,
        ),
      },
    }))
  }

  const handleMove = (type: "photo" | "video", attachmentId: string, direction: "left" | "right") => {
    setValues((prev) => ({
      ...prev,
      attachments: {
        ...prev.attachments,
        [type === "photo" ? "photos" : "videos"]: moveAttachment(
          prev.attachments[type === "photo" ? "photos" : "videos"],
          attachmentId,
          direction,
          (item) => item.id,
        ),
      },
    }))
  }

  return (
    <Card className="py-4 sm:py-6">
      <CardHeader className="gap-2 px-4 sm:px-6">
        <CardTitle>Dokumentasi</CardTitle>
        <CardDescription>Upload foto dan video untuk tanggal report aktif. Video hanya tampil saat diputar manual, tanpa autoplay.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 px-4 sm:space-y-4 sm:px-6">
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="rounded-lg border p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">Foto</p>
                <p className="text-xs text-muted-foreground">Maks. {DAILY_REPORT_ATTACHMENT_LIMITS.maxPhotos} per tanggal, 10 MB per file.</p>
              </div>
              <Badge variant="secondary">Sisa {Math.max(0, uploadSummary.photosRemaining)}</Badge>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => photoInputRef.current?.click()} disabled={uploadSummary.photosRemaining <= 0 || busy}>
                {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />} Upload Foto
              </Button>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(event) => {
                  void handleUpload(event.target.files, "photo")
                  event.target.value = ""
                }}
              />
            </div>
          </div>

          <div className="rounded-lg border p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">Video</p>
                <p className="text-xs text-muted-foreground">Maks. {DAILY_REPORT_ATTACHMENT_LIMITS.maxVideos} per tanggal, 10 MB per file.</p>
              </div>
              <Badge variant="secondary">Sisa {Math.max(0, uploadSummary.videosRemaining)}</Badge>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => videoInputRef.current?.click()} disabled={uploadSummary.videosRemaining <= 0 || busy}>
                {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />} Upload Video
              </Button>
              <input
                ref={videoInputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                multiple
                className="hidden"
                onChange={(event) => {
                  void handleUpload(event.target.files, "video")
                  event.target.value = ""
                }}
              />
            </div>
          </div>
        </div>

        {uploads.length > 0 ? (
          <Alert>
            <AlertTitle>Upload sedang berjalan</AlertTitle>
            <AlertDescription className="space-y-3 pt-2">
              {uploads.map((upload) => (
                <div key={upload.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate">{upload.fileName}</span>
                    <span>{Math.round(upload.progress)}%</span>
                  </div>
                  <Progress value={upload.progress} />
                </div>
              ))}
            </AlertDescription>
          </Alert>
        ) : null}

        <DailyReportAttachmentGallery
          attachments={values.attachments.photos}
          title="Foto Tersimpan"
          emptyLabel="Belum ada foto untuk report ini."
          isMobile={isMobile}
          editable
          dirtyPrefix="attachments.photos"
          isDirtyPath={isDirtyPath}
          onUpdateCaption={(attachmentId, caption) => handleUpdateCaption("photo", attachmentId, caption)}
          onDelete={(attachmentId) => void handleDelete("photo", attachmentId)}
          onMove={(attachmentId, direction) => handleMove("photo", attachmentId, direction)}
        />

        <DailyReportAttachmentGallery
          attachments={values.attachments.videos}
          title="Video Tersimpan"
          emptyLabel="Belum ada video untuk report ini."
          isMobile={isMobile}
          editable
          dirtyPrefix="attachments.videos"
          isDirtyPath={isDirtyPath}
          onUpdateCaption={(attachmentId, caption) => handleUpdateCaption("video", attachmentId, caption)}
          onDelete={(attachmentId) => void handleDelete("video", attachmentId)}
          onMove={(attachmentId, direction) => handleMove("video", attachmentId, direction)}
        />
      </CardContent>
    </Card>
  )
}
