"use client"

import * as React from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { Camera, ImagePlus, Loader2, Trash2 } from "lucide-react"
import { useForm, useWatch } from "react-hook-form"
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
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useAuth } from "@/lib/firebase/auth-context"
import {
  createDkmReport,
  parseLocalDateTimeInput,
  uploadDkmAttachments,
} from "../data/dkm-firestore"
import { requestDkmSync } from "../lib/dkm-sync-client"
import {
  DKM_DIVISI_OPTIONS,
  DKM_LINE_OPTIONS,
  DKM_MACHINE_FALLBACK_OPTIONS,
} from "../model/constants"
import { buildDkmCode, buildDkmNumberPrefix } from "../model/numbering"
import { createDkmFormSchema, type CreateDkmFormValues } from "../model/schema"
import type { DkmActor } from "../model/types"

type DkmFormDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  actor: DkmActor | null
  machineNames: string[]
}

function defaultDateTimeLocal(): string {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`
}

export function DkmFormDialog({
  open,
  onOpenChange,
  actor,
  machineNames,
}: DkmFormDialogProps) {
  const { user } = useAuth()
  const [files, setFiles] = React.useState<File[]>([])
  const [previews, setPreviews] = React.useState<string[]>([])
  const fileInputRef = React.useRef<HTMLInputElement | null>(null)
  const cameraInputRef = React.useRef<HTMLInputElement | null>(null)
  const machineDatalistId = React.useId()

  const form = useForm<CreateDkmFormValues>({
    resolver: zodResolver(createDkmFormSchema),
    defaultValues: {
      tanggalKejadian: defaultDateTimeLocal(),
      divisi: "Produksi",
      line: "Line 09",
      namaMesin: "",
      nomorMesin: "01",
      uraianKendala: "",
    },
  })

  const watchedTanggal = useWatch({ control: form.control, name: "tanggalKejadian" })
  const watchedDivisi = useWatch({ control: form.control, name: "divisi" })
  const watchedLine = useWatch({ control: form.control, name: "line" })
  const watchedMesin = useWatch({ control: form.control, name: "namaMesin" })
  const watchedNoMesin = useWatch({ control: form.control, name: "nomorMesin" })

  const mergedMachines = React.useMemo(() => {
    const set = new Set<string>([...machineNames, ...DKM_MACHINE_FALLBACK_OPTIONS])
    return Array.from(set).sort((a, b) => a.localeCompare(b, "id"))
  }, [machineNames])

  const previewDate = parseLocalDateTimeInput(watchedTanggal)
  const previewNomor = `${buildDkmNumberPrefix(previewDate)}XXX`
  const previewKode = buildDkmCode({
    tanggalKejadian: previewDate,
    divisi: watchedDivisi || "div",
    line: watchedLine || "l00",
    namaMesin: watchedMesin || "mesin",
    nomorMesin: watchedNoMesin || "00",
  })

  React.useEffect(() => {
    if (open) {
      form.reset({
        tanggalKejadian: defaultDateTimeLocal(),
        divisi: "Produksi",
        line: "Line 09",
        namaMesin: "",
        nomorMesin: "01",
        uraianKendala: "",
      })
      setFiles([])
    }
  }, [open, form])

  React.useEffect(() => {
    const urls = files.map((file) => URL.createObjectURL(file))
    setPreviews(urls)
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [files])

  function handleAddFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? [])
    if (selected.length === 0) return
    setFiles((prev) => [...prev, ...selected].slice(0, 6))
    event.target.value = ""
  }

  function removeFile(index: number) {
    setFiles((prev) => prev.filter((_, idx) => idx !== index))
  }

  async function onSubmit(values: CreateDkmFormValues) {
    if (!actor) {
      toast.error("Sesi pengguna belum siap.")
      return
    }
    try {
      const attachments = await uploadDkmAttachments(files)
      const created = await createDkmReport({ values, attachments, actor })
      toast.success(`Laporan DKM ${created.nomorDkm} tersimpan (Tahap 1).`)
      onOpenChange(false)

      // Trigger background sync to Google Sheets & Drive
      void requestDkmSync(user, { auto: true }).then((res) => {
        if (!res.ok && res.error) {
          toast.warning(`Tersimpan di aplikasi, sinkron Sheet tertunda: ${res.error}`)
        }
      })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menyimpan laporan DKM.")
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"
        showCloseButton={!form.formState.isSubmitting}
        onInteractOutside={(e) => {
          if (form.formState.isSubmitting) e.preventDefault()
        }}
        onEscapeKeyDown={(e) => {
          if (form.formState.isSubmitting) e.preventDefault()
        }}
      >
        <DialogHeader>
          <DialogTitle>Buat Laporan Daftar Kerusakan Mesin (DKM)</DialogTitle>
          <DialogDescription>
            Laporkan potensi kerusakan mesin atau order perbaikan ke Divisi Teknik.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-2 rounded-lg border bg-muted/40 p-3 text-xs sm:grid-cols-2">
          <div>
            <p className="text-muted-foreground">Nomor DKM (otomatis)</p>
            <p className="mt-0.5 font-mono text-sm font-semibold">{previewNomor}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Kode DKM (otomatis)</p>
            <p className="mt-0.5 break-all font-mono text-sm font-semibold">{previewKode}</p>
          </div>
        </div>

        <Form {...form}>
          <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="tanggalKejadian"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Tanggal &amp; Jam Kejadian</FormLabel>
                    <FormControl>
                      <Input type="datetime-local" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="divisi"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Divisi Pelapor</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Pilih divisi" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {DKM_DIVISI_OPTIONS.map((div) => (
                          <SelectItem key={div} value={div}>
                            {div}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <FormField
                control={form.control}
                name="line"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Line</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Pilih line" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {DKM_LINE_OPTIONS.map((line) => (
                          <SelectItem key={line} value={line}>
                            {line}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="namaMesin"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nama Mesin</FormLabel>
                    <FormControl>
                      <Input
                        list={machineDatalistId}
                        autoComplete="off"
                        placeholder="Contoh: Oven / Packing Primer"
                        {...field}
                      />
                    </FormControl>
                    <datalist id={machineDatalistId}>
                      {mergedMachines.map((name) => (
                        <option key={name} value={name} />
                      ))}
                    </datalist>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="nomorMesin"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nomor Mesin</FormLabel>
                    <FormControl>
                      <Input autoComplete="off" placeholder="01" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="uraianKendala"
              render={({ field }) => (
                <FormItem>
                  <div className="flex items-baseline justify-between gap-2">
                    <FormLabel>Uraian Kendala / Order Perbaikan</FormLabel>
                    <span className="text-xs text-muted-foreground">
                      {field.value.length}/2000
                    </span>
                  </div>
                  <FormControl>
                    <Textarea
                      rows={4}
                      maxLength={2000}
                      placeholder="Jelaskan gejala kerusakan, bagian mesin yang bermasalah, atau kebutuhan perbaikan..."
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <FormLabel>Dokumentasi Foto (maks. 6 foto)</FormLabel>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => cameraInputRef.current?.click()}
                    disabled={form.formState.isSubmitting || files.length >= 6}
                  >
                    <Camera className="mr-2 h-4 w-4" />
                    Kamera
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={form.formState.isSubmitting || files.length >= 6}
                  >
                    <ImagePlus className="mr-2 h-4 w-4" />
                    Galeri
                  </Button>
                </div>
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={handleAddFiles}
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handleAddFiles}
                />
              </div>

              {files.length === 0 ? (
                <div className="flex items-center gap-2 rounded-md border border-dashed p-4 text-xs text-muted-foreground">
                  <Camera className="h-4 w-4 shrink-0" />
                  <span>Belum ada foto dipilih. Foto akan otomatis dikompresi &amp; disimpan ke Google Drive.</span>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {previews.map((url, idx) => (
                    <div key={url} className="group relative overflow-hidden rounded-md border">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={url}
                        alt={files[idx]?.name ?? `Foto ${idx + 1}`}
                        className="h-28 w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => removeFile(idx)}
                        className="absolute right-1.5 top-1.5 rounded-md bg-black/70 p-1 text-white hover:bg-black"
                        aria-label={`Hapus foto ${idx + 1}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={form.formState.isSubmitting}
                onClick={() => onOpenChange(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                className="min-h-11"
                disabled={form.formState.isSubmitting}
              >
                {form.formState.isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Menyimpan...
                  </>
                ) : (
                  "Simpan Laporan DKM"
                )}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
