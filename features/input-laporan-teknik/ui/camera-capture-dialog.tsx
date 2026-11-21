"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Camera, RefreshCw, Upload, X } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

type CameraStatus = "idle" | "requesting" | "active" | "denied" | "unsupported" | "error"

interface CameraCaptureDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCapture: (file: File) => void
}

function cameraErrorMessage(error: unknown): { status: CameraStatus; message: string } {
  const name = error instanceof DOMException ? error.name : ""
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return { status: "denied", message: "Izin kamera ditolak. Aktifkan izin kamera untuk situs ini di browser, lalu coba lagi." }
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return { status: "unsupported", message: "Kamera tidak ditemukan pada perangkat ini." }
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return { status: "error", message: "Kamera sedang digunakan aplikasi lain. Tutup aplikasi kamera lain lalu coba lagi." }
  }
  if (name === "OverconstrainedError" || name === "ConstraintNotSatisfiedError") {
    return { status: "error", message: "Kamera belakang tidak tersedia. Coba gunakan kamera sistem." }
  }
  if (name === "SecurityError") {
    return { status: "unsupported", message: "Kamera hanya dapat dipakai melalui koneksi HTTPS." }
  }
  return { status: "error", message: "Kamera gagal dibuka. Silakan coba lagi atau gunakan kamera sistem." }
}

/**
 * Kamera di dalam halaman. Memakai getUserMedia sehingga tidak membuka aplikasi
 * kamera sistem yang pada Android Chrome dapat me-reload halaman dan menghilangkan
 * seluruh isi formulir.
 */
export function CameraCaptureDialog({ open, onOpenChange, onCapture }: CameraCaptureDialogProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const fallbackRef = useRef<HTMLInputElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [status, setStatus] = useState<CameraStatus>("idle")
  const [message, setMessage] = useState("")

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
  }, [])

  const startCamera = useCallback(async () => {
    stopCamera()
    setStatus("requesting")
    setMessage("")

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setStatus("unsupported")
      setMessage("Browser ini tidak mendukung kamera langsung. Gunakan kamera sistem atau unggah dari penyimpanan.")
      return
    }
    if (typeof window !== "undefined" && !window.isSecureContext) {
      setStatus("unsupported")
      setMessage("Kamera hanya dapat dipakai melalui koneksi HTTPS.")
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" } },
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play().catch(() => undefined)
      }
      setStatus("active")
    } catch (error) {
      console.error("Gagal membuka kamera:", error)
      const result = cameraErrorMessage(error)
      setStatus(result.status)
      setMessage(result.message)
    }
  }, [stopCamera])

  useEffect(() => {
    let cancelled = false
    if (open) {
      void Promise.resolve().then(() => {
        if (!cancelled) void startCamera()
      })
    }
    return () => {
      cancelled = true
      stopCamera()
    }
  }, [open, startCamera, stopCamera])

  function capture() {
    const video = videoRef.current
    if (!video?.videoWidth || !video.videoHeight) {
      toast.error("Kamera belum siap. Tunggu sebentar lalu coba lagi.")
      return
    }

    const scale = Math.min(1, 1600 / Math.max(video.videoWidth, video.videoHeight))
    const canvas = document.createElement("canvas")
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale))
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale))
    const context = canvas.getContext("2d")
    if (!context) {
      toast.error("Gagal memproses gambar dari kamera.")
      return
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height)

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          toast.error("Gagal menyimpan hasil foto. Coba lagi.")
          return
        }
        const file = new File([blob], `kamera-${Date.now()}.jpg`, {
          type: "image/jpeg",
          lastModified: Date.now(),
        })
        onCapture(file)
        stopCamera()
        onOpenChange(false)
      },
      "image/jpeg",
      0.85
    )
  }

  function close() {
    stopCamera()
    setStatus("idle")
    setMessage("")
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (!next) {
        close()
        return
      }
      onOpenChange(next)
    }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Ambil foto dari kamera</DialogTitle>
          <DialogDescription>
            Arahkan kamera ke objek lalu tekan Ambil Foto. Foto langsung masuk ke formulir tanpa meninggalkan halaman.
          </DialogDescription>
        </DialogHeader>

        <div className="relative aspect-video overflow-hidden rounded-lg border bg-black">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="h-full w-full object-cover"
          />
          {status !== "active" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center text-sm text-white">
              {status === "requesting" ? "Menyiapkan kamera..." : message || "Kamera tidak tersedia."}
            </div>
          )}
        </div>

        <input
          ref={fallbackRef}
          className="hidden"
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) onCapture(file)
            event.target.value = ""
            close()
          }}
        />

        <DialogFooter className="flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={close}>
            <X className="mr-2 h-4 w-4" />Batal
          </Button>
          {status !== "active" && (
            <Button type="button" variant="outline" onClick={() => fallbackRef.current?.click()}>
              <Upload className="mr-2 h-4 w-4" />Kamera sistem
            </Button>
          )}
          {status === "error" || status === "denied" || status === "unsupported" ? (
            <Button type="button" onClick={() => void startCamera()}>
              <RefreshCw className="mr-2 h-4 w-4" />Coba lagi
            </Button>
          ) : (
            <Button type="button" onClick={capture} disabled={status !== "active"}>
              <Camera className="mr-2 h-4 w-4" />Ambil Foto
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
