import type { ReportAttachment } from "../model/types"

export type AttachmentImageSize = "thumb" | "full"

export function isArchivedAttachment(attachment: ReportAttachment): boolean {
  return attachment.storageState === "archived"
}

function driveImageUrl(fileId: string, size: AttachmentImageSize): string {
  const width = size === "thumb" ? "w200" : "w1600"
  return `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=${width}`
}

function driveAlternateUrl(fileId: string, size: AttachmentImageSize): string {
  const width = size === "thumb" ? "w200" : "w1600"
  return `https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}=${width}`
}

/**
 * Sumber gambar utama. Foto arsip selalu dibaca dari Drive; foto hot memakai
 * thumbnail Supabase untuk tabel dan file asli untuk tampilan detail.
 */
export function getAttachmentImageUrl(
  attachment: ReportAttachment,
  size: AttachmentImageSize = "thumb"
): string | null {
  if (isArchivedAttachment(attachment)) {
    return attachment.driveFileId ? driveImageUrl(attachment.driveFileId, size) : null
  }
  if (size === "thumb" && attachment.thumbnailUrl) return attachment.thumbnailUrl
  return attachment.downloadUrl || null
}

/** Sumber cadangan bila URL utama gagal dimuat. */
export function getAttachmentFallbackUrl(
  attachment: ReportAttachment,
  size: AttachmentImageSize = "thumb"
): string | null {
  if (isArchivedAttachment(attachment)) {
    return attachment.driveFileId ? driveAlternateUrl(attachment.driveFileId, size) : null
  }
  return attachment.downloadUrl || null
}

/** Tautan yang dipakai saat foto diklik — selalu utamakan Drive. */
export function getAttachmentOpenUrl(attachment: ReportAttachment): string | null {
  if (attachment.driveWebViewLink?.trim()) return attachment.driveWebViewLink.trim()
  return getAttachmentImageUrl(attachment, "full")
}

export function buildAttachmentSourceChain(
  attachment: ReportAttachment,
  size: AttachmentImageSize,
  signedUrl?: string | null
): string[] {
  const urls = [
    getAttachmentImageUrl(attachment, size),
    getAttachmentFallbackUrl(attachment, size),
    isArchivedAttachment(attachment) ? null : signedUrl || null,
  ]
  return urls.filter((url): url is string => Boolean(url)).filter((url, index, all) => all.indexOf(url) === index)
}
