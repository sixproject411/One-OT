"use client"

import { useEffect, useMemo, useRef } from "react"
import Image from "next/image"
import { Camera, Upload, X } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { MAX_SOURCE_PHOTO_BYTES } from "../lib/image-compression"

interface PhotoInputProps {
  id: string
  label: string
  files: File[]
  onChange: (files: File[]) => void
}

export function PhotoInput({ id, label, files, onChange }: PhotoInputProps) {
  const cameraRef = useRef<HTMLInputElement>(null)
  const storageRef = useRef<HTMLInputElement>(null)
  const previews = useMemo(() => files.map((file) => URL.createObjectURL(file)), [files])

  useEffect(() => () => {
    previews.forEach((url) => URL.revokeObjectURL(url))
  }, [previews])

  function addFiles(selected: FileList | null) {
    if (!selected || selected.length === 0) return

    const accepted: File[] = []
    for (const file of Array.from(selected)) {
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
    <div className="space-y-2">
      <Label htmlFor={`${id}-camera`}>{label}</Label>
      <div className="flex flex-col gap-2">
        <Button type="button" onClick={() => cameraRef.current?.click()}>
          <Camera className="mr-2 h-4 w-4" />
          Ambil dari Kamera
        </Button>
        <Button type="button" variant="outline" onClick={() => storageRef.current?.click()}>
          <Upload className="mr-2 h-4 w-4" />
          Unggah dari Penyimpanan
        </Button>
        <input
          ref={cameraRef}
          id={`${id}-camera`}
          className="hidden"
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(event) => {
            addFiles(event.target.files)
            event.target.value = ""
          }}
        />
        <input
          ref={storageRef}
          id={`${id}-storage`}
          className="hidden"
          type="file"
          accept="image/*"
          multiple
          onChange={(event) => {
            addFiles(event.target.files)
            event.target.value = ""
          }}
        />
      </div>
      {previews.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          {previews.map((preview, index) => (
            <div key={preview} className="relative overflow-hidden rounded-md border">
              <Image
                src={preview}
                alt={`${label} ${index + 1}`}
                width={300}
                height={128}
                unoptimized
                className="h-32 w-full object-cover"
              />
              <Button
                type="button"
                variant="destructive"
                size="icon"
                className="absolute right-2 top-2 h-7 w-7"
                onClick={() => remove(index)}
                aria-label={`Hapus ${label} ${index + 1}`}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
