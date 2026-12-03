"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Image from "next/image"
import { Camera, Upload, X } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import { MAX_SOURCE_PHOTO_BYTES } from "../lib/image-compression"
import { CameraCaptureDialog } from "./camera-capture-dialog"

interface PhotoInputProps {
  id: string
  label: string
  files: File[]
  onChange: (files: File[]) => void
}

export function PhotoInput({ id, label, files, onChange }: PhotoInputProps) {
  const storageRef = useRef<HTMLInputElement>(null)
  const [cameraOpen, setCameraOpen] = useState(false)
  const previews = useMemo(() => files.map((file) => URL.createObjectURL(file)), [files])

  useEffect(() => () => {
    previews.forEach((url) => URL.revokeObjectURL(url))
  }, [previews])

  function addFiles(selected: File[]) {
    if (selected.length === 0) return

    const accepted: File[] = []
    for (const file of selected) {
      if (!file.type.startsWith("image/")) {
        toast.error(`${file.name}: hanya file gambar yang didukung.`)
        continue
      }
      if (file.size > MAX_SOURCE_PHOTO_BYTES) {
        toast.error(`${file.name}: ukuran maksimal 25 MB sebelum dikompres.`)
        continue
      }
      accepted.push(file)
    }

    if (accepted.length > 0) {
      onChange([...files, ...accepted])
    }
  }

  function remove(index: number) {
    onChange(files.filter((_, fileIndex) => fileIndex !== index))
  }

  return (
    <div className={cn(
      "space-y-3 rounded-xl border border-dashed p-3.5 transition-colors",
      files.length > 0 ? "border-primary/35 bg-primary/[0.02]" : "border-border bg-card hover:border-primary/35"
    )}>
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={`${id}-storage`} className="text-sm font-medium">{label}</Label>
        <Badge
          variant={files.length > 0 ? "secondary" : "outline"}
          className="text-[10px] font-medium"
        >
          {files.length > 0 ? `${files.length} foto` : "Opsional"}
        </Badge>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" size="sm" onClick={() => setCameraOpen(true)} className="h-9 gap-1.5 rounded-lg">
          <Camera className="h-4 w-4" />
          Kamera
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => storageRef.current?.click()} className="h-9 gap-1.5 rounded-lg">
          <Upload className="h-4 w-4" />
          Galeri
        </Button>
        <input
          ref={storageRef}
          id={`${id}-storage`}
          className="hidden"
          type="file"
          accept="image/*"
          multiple
          onChange={(event) => {
            addFiles(Array.from(event.target.files ?? []))
            event.target.value = ""
          }}
        />
      </div>
      {previews.length > 0 && (
        <div className="grid grid-cols-2 gap-2 pt-1">
          {previews.map((preview, index) => (
            <div key={preview} className="group relative overflow-hidden rounded-lg border bg-muted/20 shadow-xs">
              <Image
                src={preview}
                alt={`${label} ${index + 1}`}
                width={300}
                height={128}
                unoptimized
                className="h-28 w-full object-cover transition-transform duration-200 group-hover:scale-105"
              />
              <Button
                type="button"
                variant="destructive"
                size="icon"
                className="absolute right-1.5 top-1.5 h-6 w-6 rounded-full shadow-sm"
                onClick={() => remove(index)}
                aria-label={`Hapus ${label} ${index + 1}`}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
        </div>
      )}
      <CameraCaptureDialog
        open={cameraOpen}
        onOpenChange={setCameraOpen}
        onCapture={(file) => addFiles([file])}
      />
    </div>
  )
}
