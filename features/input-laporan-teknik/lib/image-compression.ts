const MAX_DIMENSION = 1600
const TARGET_BYTES = 800 * 1024
const QUALITY_STEPS = [0.82, 0.7, 0.6, 0.5]

export const MAX_PHOTO_BYTES = 10 * 1024 * 1024
export const MAX_SOURCE_PHOTO_BYTES = 25 * 1024 * 1024

type DecodedImage = ImageBitmap | HTMLImageElement

async function decodeImage(file: File): Promise<DecodedImage | null> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" })
    } catch {
      // Fall back to an <img> element below (older browsers or HEIC).
    }
  }

  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const image = new window.Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      resolve(null)
    }
    image.src = url
  })
}

/**
 * Downscale and re-encode a photo as JPEG before uploading.
 * Returns the original file when compression is not possible or does not help.
 */
export async function compressImageFile(file: File): Promise<File> {
  if (typeof document === "undefined") return file
  if (!file.type.startsWith("image/")) return file
  if (file.type === "image/gif" || file.type === "image/svg+xml") return file

  const decoded = await decodeImage(file)
  if (!decoded) return file

  const sourceWidth = decoded.width
  const sourceHeight = decoded.height
  if (!sourceWidth || !sourceHeight) {
    if ("close" in decoded) decoded.close()
    return file
  }

  const scale = Math.min(1, MAX_DIMENSION / Math.max(sourceWidth, sourceHeight))
  const targetWidth = Math.max(1, Math.round(sourceWidth * scale))
  const targetHeight = Math.max(1, Math.round(sourceHeight * scale))

  const canvas = document.createElement("canvas")
  canvas.width = targetWidth
  canvas.height = targetHeight
  const context = canvas.getContext("2d")
  if (!context) {
    if ("close" in decoded) decoded.close()
    return file
  }

  context.drawImage(decoded, 0, 0, targetWidth, targetHeight)
  if ("close" in decoded) decoded.close()

  let compressed: Blob | null = null
  for (const quality of QUALITY_STEPS) {
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/jpeg", quality)
    })
    if (!blob) continue
    compressed = blob
    if (blob.size <= TARGET_BYTES) break
  }

  if (!compressed || compressed.size >= file.size) return file

  const baseName = file.name.replace(/\.[^.]+$/, "") || "foto"
  return new File([compressed], `${baseName}.jpg`, {
    type: "image/jpeg",
    lastModified: Date.now(),
  })
}
