import { deleteObject, getDownloadURL, ref, uploadBytesResumable } from "firebase/storage"

import {
  DAILY_REPORT_ATTACHMENT_LIMITS,
  type DailyReportAttachment,
} from "@/features/production-flow/daily-report/model/schema"
import { compressImageFile, generateVideoThumbnail, getImageDimensions } from "@/features/production-flow/daily-report/model/media"
import { storage } from "@/lib/firebase/config"

type UploadKind = "photo" | "video"

interface UploadDailyReportAttachmentInput {
  projectId: string
  monthKey: string
  dateKey: string
  file: File
  kind: UploadKind
  onProgress?: (value: number) => void
}

function sanitizeFileName(fileName: string): string {
  return fileName.replace(/[^a-zA-Z0-9._-]/g, "-")
}

function buildBaseName(fileName: string): string {
  const sanitized = sanitizeFileName(fileName)
  const dotIndex = sanitized.lastIndexOf(".")
  return dotIndex > 0 ? sanitized.slice(0, dotIndex) : sanitized
}

function buildId(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `attachment-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function buildStoragePath(projectId: string, monthKey: string, dateKey: string, folder: string, fileName: string): string {
  return ["projects", projectId, "daily-report", monthKey, dateKey, folder, fileName].join("/")
}

function uploadBlobWithProgress(path: string, blob: Blob, contentType: string, onProgress?: (value: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(ref(storage, path), blob, { contentType })
    task.on(
      "state_changed",
      (snapshot) => {
        if (!onProgress || snapshot.totalBytes <= 0) return
        onProgress((snapshot.bytesTransferred / snapshot.totalBytes) * 100)
      },
      (error) => reject(error),
      async () => {
        try {
          resolve(await getDownloadURL(task.snapshot.ref))
        } catch (error) {
          reject(error)
        }
      },
    )
  })
}

export async function uploadDailyReportAttachment(input: UploadDailyReportAttachmentInput): Promise<{ attachment: DailyReportAttachment | null; error: string | null }> {
  const { projectId, monthKey, dateKey, file, kind, onProgress } = input

  try {
    if (file.size > DAILY_REPORT_ATTACHMENT_LIMITS.maxFileSizeBytes) {
      return { attachment: null, error: `File ${file.name} melebihi batas 10 MB.` }
    }

    const attachmentId = buildId()
    const baseName = buildBaseName(file.name)
    const uploadedAt = new Date().toISOString()

    if (kind === "photo") {
      const compressed = file.type.startsWith("image/")
        ? await compressImageFile(file)
        : null
      const fallbackDimensions = compressed ? { width: compressed.width, height: compressed.height } : await getImageDimensions(file)
      const photoBlob = compressed?.blob ?? file
      const photoName = `${attachmentId}-${baseName}.jpg`
      const storagePath = buildStoragePath(projectId, monthKey, dateKey, "photos", photoName)
      const fileUrl = await uploadBlobWithProgress(storagePath, photoBlob, "image/jpeg", onProgress)

      return {
        attachment: {
          id: attachmentId,
          fileName: file.name,
          fileUrl,
          storagePath,
          fileType: "photo",
          mimeType: "image/jpeg",
          fileSize: photoBlob.size,
          uploadedAt,
          caption: "",
          width: fallbackDimensions.width,
          height: fallbackDimensions.height,
        },
        error: null,
      }
    }

    const videoName = `${attachmentId}-${sanitizeFileName(file.name)}`
    const storagePath = buildStoragePath(projectId, monthKey, dateKey, "videos", videoName)
    const thumbnail = await generateVideoThumbnail(file)
    const thumbnailName = `${attachmentId}-${baseName}.jpg`
    const thumbnailStoragePath = buildStoragePath(projectId, monthKey, dateKey, "thumbnails", thumbnailName)

    const [fileUrl, thumbnailUrl] = await Promise.all([
      uploadBlobWithProgress(storagePath, file, file.type || "video/mp4", onProgress),
      uploadBlobWithProgress(thumbnailStoragePath, thumbnail.blob, "image/jpeg"),
    ])

    return {
      attachment: {
        id: attachmentId,
        fileName: file.name,
        fileUrl,
        storagePath,
        fileType: "video",
        mimeType: file.type || "video/mp4",
        fileSize: file.size,
        uploadedAt,
        caption: "",
        thumbnailUrl,
        thumbnailStoragePath,
        width: thumbnail.width,
        height: thumbnail.height,
        duration: thumbnail.duration,
      },
      error: null,
    }
  } catch (error) {
    console.error("uploadDailyReportAttachment error:", error)
    return { attachment: null, error: `Gagal upload file ${file.name}.` }
  }
}

export async function deleteDailyReportAttachment(attachment: Pick<DailyReportAttachment, "storagePath" | "thumbnailStoragePath">): Promise<void> {
  const paths = [attachment.storagePath, attachment.thumbnailStoragePath].filter((value): value is string => Boolean(value))
  await Promise.all(
    paths.map(async (path) => {
      try {
        await deleteObject(ref(storage, path))
      } catch (error) {
        const storageError = error as { code?: string }
        if (storageError.code !== "storage/object-not-found") {
          throw error
        }
      }
    }),
  )
}

export async function deleteDailyReportAttachments(attachments: Array<Pick<DailyReportAttachment, "storagePath" | "thumbnailStoragePath">>): Promise<void> {
  for (const attachment of attachments) {
    await deleteDailyReportAttachment(attachment)
  }
}
