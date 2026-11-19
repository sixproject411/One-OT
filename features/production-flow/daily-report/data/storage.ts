<<<<<<< HEAD
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const STORAGE_BUCKET = process.env.NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET || "daily-reports"

function requireSupabaseConfig() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error(
      "Supabase Storage belum dikonfigurasi. Set NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY di .env.local.",
    )
  }
  return { url: SUPABASE_URL, key: SUPABASE_ANON_KEY }
}
=======
import { deleteObject, getDownloadURL, ref, uploadBytesResumable } from "firebase/storage"
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)

import {
  DAILY_REPORT_ATTACHMENT_LIMITS,
  type DailyReportAttachment,
} from "@/features/production-flow/daily-report/model/schema"
import { compressImageFile, generateVideoThumbnail, getImageDimensions } from "@/features/production-flow/daily-report/model/media"
<<<<<<< HEAD
=======
import { storage } from "@/lib/firebase/config"
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)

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

<<<<<<< HEAD
function publicUrlFor(path: string): string {
  const { url } = requireSupabaseConfig()
  return `${url}/storage/v1/object/public/${STORAGE_BUCKET}/${path}`
}

function uploadBlobWithProgress(path: string, blob: Blob, contentType: string, onProgress?: (value: number) => void): Promise<string> {
  const { url, key } = requireSupabaseConfig()
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open("POST", `${url}/storage/v1/object/${STORAGE_BUCKET}/${path}`)
    xhr.setRequestHeader("Authorization", `Bearer ${key}`)
    xhr.setRequestHeader("apikey", key)
    xhr.setRequestHeader("Content-Type", contentType)
    xhr.setRequestHeader("x-upsert", "false")
    if (onProgress) {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          onProgress((event.loaded / event.total) * 100)
        }
      }
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(publicUrlFor(path))
      } else {
        reject(new Error(xhr.responseText || `Upload gagal (${xhr.status})`))
      }
    }
    xhr.onerror = () => reject(new Error("Network error saat upload"))
    xhr.send(blob)
  })
}

async function deleteStorageObject(path: string): Promise<void> {
  const { url, key } = requireSupabaseConfig()
  const response = await fetch(`${url}/storage/v1/object/${STORAGE_BUCKET}/${path}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${key}`,
      apikey: key,
    },
  })
  if (!response.ok && response.status !== 404) {
    throw new Error(await response.text())
  }
}

=======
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

>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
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
<<<<<<< HEAD
        await deleteStorageObject(path)
      } catch (error) {
        console.error("deleteDailyReportAttachment error:", error)
=======
        await deleteObject(ref(storage, path))
      } catch (error) {
        const storageError = error as { code?: string }
        if (storageError.code !== "storage/object-not-found") {
          throw error
        }
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
      }
    }),
  )
}

export async function deleteDailyReportAttachments(attachments: Array<Pick<DailyReportAttachment, "storagePath" | "thumbnailStoragePath">>): Promise<void> {
  for (const attachment of attachments) {
    await deleteDailyReportAttachment(attachment)
  }
}
