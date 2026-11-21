"use client"

import { useEffect, useState } from "react"

import { resolveAttachmentUrl } from "../data/reports-firestore"
import type { ReportAttachment } from "../model/types"

interface AttachmentThumbnailProps {
  attachment: ReportAttachment
  className?: string
  alt?: string
  linked?: boolean
}

/** Menampilkan lampiran melalui signed URL Supabase yang dibuat saat render. */
export function AttachmentThumbnail({ attachment, className, alt, linked = false }: AttachmentThumbnailProps) {
  const [resolved, setResolved] = useState({ path: attachment.path, url: attachment.downloadUrl })
  const url = resolved.path === attachment.path ? resolved.url : attachment.downloadUrl

  useEffect(() => {
    let active = true
    resolveAttachmentUrl(attachment).then((signedUrl) => {
      if (active) setResolved({ path: attachment.path, url: signedUrl })
    })
    return () => {
      active = false
    }
  }, [attachment])

  // eslint-disable-next-line @next/next/no-img-element
  const image = <img src={url} alt={alt ?? attachment.name} className={className} />

  return linked
    ? <a href={url} target="_blank" rel="noreferrer">{image}</a>
    : image
}
