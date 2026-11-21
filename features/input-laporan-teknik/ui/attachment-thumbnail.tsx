"use client"

import { useEffect, useState } from "react"

import { resolveAttachmentUrl } from "../data/reports-firestore"
import type { ReportAttachment } from "../model/types"

interface AttachmentThumbnailProps {
  attachment: ReportAttachment
  className?: string
  alt?: string
  linked?: boolean
  signed?: boolean
}

/**
 * Menampilkan lampiran. Tabel memakai URL publik langsung agar tidak
 * mengirim satu request signed URL per foto; detail sheet memakai signed URL.
 */
export function AttachmentThumbnail({
  attachment,
  className,
  alt,
  linked = false,
  signed = true,
}: AttachmentThumbnailProps) {
  const [resolved, setResolved] = useState({ path: attachment.path, url: attachment.downloadUrl })
  const url = !signed || resolved.path === attachment.path ? resolved.url : attachment.downloadUrl

  useEffect(() => {
    if (!signed) return

    let active = true
    resolveAttachmentUrl(attachment).then((signedUrl) => {
      if (active) setResolved({ path: attachment.path, url: signedUrl })
    })
    return () => {
      active = false
    }
  }, [attachment, signed])

  // eslint-disable-next-line @next/next/no-img-element
  const image = <img src={url} alt={alt ?? attachment.name} className={className} />

  return linked
    ? <a href={url} target="_blank" rel="noreferrer">{image}</a>
    : image
}
