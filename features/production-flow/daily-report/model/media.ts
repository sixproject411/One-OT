export interface CompressedImageResult {
  blob: Blob
  width: number
  height: number
}

export interface VideoThumbnailResult {
  blob: Blob
  duration: number
  width: number
  height: number
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error("Gagal memuat gambar."))
    image.src = url
  })
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("Gagal membuat blob media."))
        return
      }
      resolve(blob)
    }, type, quality)
  })
}

export async function compressImageFile(
  file: File,
  options?: { maxWidthOrHeight?: number; quality?: number },
): Promise<CompressedImageResult> {
  const maxWidthOrHeight = options?.maxWidthOrHeight ?? 1920
  const quality = options?.quality ?? 0.82
  const objectUrl = URL.createObjectURL(file)

  try {
    const image = await loadImage(objectUrl)
    const scale = Math.min(1, maxWidthOrHeight / Math.max(image.width, image.height))
    const width = Math.max(1, Math.round(image.width * scale))
    const height = Math.max(1, Math.round(image.height * scale))
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext("2d")
    if (!context) throw new Error("Canvas tidak tersedia.")
    context.drawImage(image, 0, 0, width, height)

    const blob = await canvasToBlob(canvas, "image/jpeg", quality)
    return { blob, width, height }
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

export function getImageDimensions(file: File): Promise<{ width: number; height: number }> {
  const objectUrl = URL.createObjectURL(file)

  return loadImage(objectUrl)
    .then((image) => ({ width: image.width, height: image.height }))
    .finally(() => {
      URL.revokeObjectURL(objectUrl)
    })
}

export function generateVideoThumbnail(file: File): Promise<VideoThumbnailResult> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const video = document.createElement("video")
    video.preload = "metadata"
    video.muted = true
    video.playsInline = true

    const cleanup = () => {
      URL.revokeObjectURL(objectUrl)
      video.src = ""
    }

    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : 0
      const seekTime = duration > 0 ? Math.min(Math.max(duration * 0.1, 0.1), Math.max(duration - 0.1, 0.1)) : 0
      video.currentTime = seekTime
    }

    video.onseeked = async () => {
      try {
        const width = video.videoWidth || 640
        const height = video.videoHeight || 360
        const canvas = document.createElement("canvas")
        canvas.width = width
        canvas.height = height
        const context = canvas.getContext("2d")
        if (!context) throw new Error("Canvas tidak tersedia.")
        context.drawImage(video, 0, 0, width, height)
        const blob = await canvasToBlob(canvas, "image/jpeg", 0.8)
        resolve({
          blob,
          duration: Number.isFinite(video.duration) ? video.duration : 0,
          width,
          height,
        })
      } catch (error) {
        reject(error)
      } finally {
        cleanup()
      }
    }

    video.onerror = () => {
      cleanup()
      reject(new Error("Gagal membuat thumbnail video."))
    }

    video.src = objectUrl
  })
}
