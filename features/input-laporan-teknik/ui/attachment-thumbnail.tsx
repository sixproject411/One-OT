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
 * Tabel memakai URL publik langsung agar tidak mengirim satu request signed URL
 * per foto. Jika URL publik gagal dimuat, komponen mencoba signed URL sebelum
 * menampilkan placeholder.
 */
export function AttachmentThumbnail({
  attachment,
  className,
  alt,
  linked = false,
  signed = true,
}: AttachmentThumbnailProps) {
  const [url, setUrl] = useState(attachment.downloadUrl)
  const [triedFallback, setTriedFallback] = useState(signed)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!signed) return

    let active = true
    resolveAttachmentUrl(attachment).then((signedUrl) => {
      if (active) setUrl(signedUrl)
    })
    return () => {
      active = false
    }
  }, [attachment, signed])

  function handleError() {
    if (triedFallback) {
      setFailed(true)
      return
    }
    setTriedFallback(true)
    resolveAttachmentUrl(attachment).then((signedUrl) => setUrl(signedUrl))
  }

  if (failed) {
    return <div className={className}>Foto tidak tersedia</div>
  }

  const image = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={alt ?? attachment.name}
      className={className}
      onError={handleError}
    />
  )

  // Klik foto membuka salinan Drive. URL Supabase tetap dipakai sebagai
  // sumber <img> agar thumbnail tampil, tetapi tidak dijadikan tautan.
  const linkUrl = attachment.driveWebViewLink?.trim() || url

  return linked
    ? <a href={linkUrl} target="_blank" rel="noreferrer">{image}</a>
    : image
}
