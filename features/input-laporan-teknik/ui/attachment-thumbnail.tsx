"use client"

import { useEffect, useMemo, useState } from "react"

import { cn } from "@/lib/utils"
import { resolveAttachmentUrl } from "../data/reports-firestore"
import {
  buildAttachmentSourceChain,
  getAttachmentOpenUrl,
  isArchivedAttachment,
  type AttachmentImageSize,
} from "../lib/attachment-url"
import type { ReportAttachment } from "../model/types"

interface AttachmentThumbnailProps {
  attachment: ReportAttachment
  className?: string
  alt?: string
  linked?: boolean
  signed?: boolean
  size?: AttachmentImageSize
}

interface ThumbnailState {
  attachment: ReportAttachment
  size: AttachmentImageSize
  sourceIndex: number
  failed: boolean
  signedUrl: string | null
}

/**
 * Tabel memakai thumbnail Supabase saat foto masih hot, dan thumbnail Drive
 * setelah foto diarsipkan. Setiap sumber punya fallback agar gambar rusak
 * tidak pernah ditampilkan tanpa penjelasan.
 */
export function AttachmentThumbnail({
  attachment,
  className,
  alt,
  linked = false,
  signed = true,
  size = "thumb",
}: AttachmentThumbnailProps) {
  const [state, setState] = useState<ThumbnailState>({
    attachment,
    size,
    sourceIndex: 0,
    failed: false,
    signedUrl: null,
  })

  // State direset lewat identitas attachment, bukan lewat effect.
  const current: ThumbnailState = state.attachment === attachment && state.size === size
    ? state
    : { attachment, size, sourceIndex: 0, failed: false, signedUrl: null }

  const archived = isArchivedAttachment(attachment)
  const sources = useMemo(
    () => buildAttachmentSourceChain(attachment, size, current.signedUrl),
    [attachment, size, current.signedUrl]
  )

  useEffect(() => {
    if (!signed || archived) return
    let active = true
    resolveAttachmentUrl(attachment).then((url) => {
      if (!active || !url) return
      setState((previous) => {
        const matches = previous.attachment === attachment && previous.size === size
        return {
          attachment,
          size,
          signedUrl: url,
          sourceIndex: matches ? previous.sourceIndex : 0,
          failed: matches ? previous.failed : false,
        }
      })
    })
    return () => {
      active = false
    }
  }, [attachment, archived, signed, size])

  function handleError() {
    setState((previous) => {
      const base: ThumbnailState = previous.attachment === attachment && previous.size === size
        ? previous
        : { attachment, size, sourceIndex: 0, failed: false, signedUrl: null }
      if (base.sourceIndex < sources.length - 1) {
        return { ...base, sourceIndex: base.sourceIndex + 1 }
      }
      return { ...base, failed: true }
    })
  }

  const openUrl = getAttachmentOpenUrl(attachment)

  if (current.failed || sources.length === 0) {
    return (
      <div
        className={cn(
          "flex flex-col items-center justify-center gap-0.5 rounded-md border bg-muted/40 p-1 text-center text-[9px] leading-tight text-muted-foreground",
          className
        )}
      >
        <span>Foto tidak tersedia</span>
        {openUrl && (
          <a href={openUrl} target="_blank" rel="noreferrer" className="underline">
            Buka di Drive
          </a>
        )}
      </div>
    )
  }

  const currentSource = sources[Math.min(current.sourceIndex, sources.length - 1)]!
  const image = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={currentSource}
      alt={alt ?? attachment.name}
      className={className}
      loading="lazy"
      onError={handleError}
    />
  )

  // Klik foto selalu membuka salinan Drive, bukan URL Supabase.
  const linkUrl = openUrl ?? currentSource
  return linked
    ? <a href={linkUrl} target="_blank" rel="noreferrer">{image}</a>
    : image
}
