"use client"

import { useEffect, useState } from "react"
import { Camera, Loader2, Upload } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { createReport, uploadReportAttachments } from "../data/reports-firestore"
import { LAPORAN_PRIORITIES, KERUSAKAN_CATEGORIES } from "../model/types"
import { laporanTeknikFormSchema, type LaporanTeknikFormValues } from "../model/schema"
import { CATEGORY_LABELS, PRIORITY_LABELS } from "../model/constants"
import type { Machine } from "../model/types"
import { DateTime24Input } from "./datetime-24-input"

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  machines: Machine[]
  actor: { uid: string; name: string }
}

function nowForInput() {
  const now = new Date()
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset())
  return now.toISOString().slice(0, 16)
}

export function ReportFormDialog({ open, onOpenChange, machines, actor }: Props) {
  const [saving, setSaving] = useState(false)
  const [files, setFiles] = useState<File[]>([])
  const [values, setValues] = useState<LaporanTeknikFormValues>({
    tanggalKejadian: nowForInput(),
    line: "",
    area: "",
    machineId: "",
    kategori: "mekanik",
    prioritas: "medium",
    deskripsi: "",
    tindakanSementara: "",
    teknisiNama: "",
    downtimeMenit: 0,
  })

  useEffect(() => {
    if (!open) setFiles([])
  }, [open])

  async function submit() {
    const parsed = laporanTeknikFormSchema.safeParse(values)
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Data laporan belum valid.")
      return
    }
    const machine = machines.find((item) => item.id === values.machineId)
    if (!machine) {
      toast.error("Mesin yang dipilih tidak ditemukan.")
      return
    }

    setSaving(true)
    try {
      const uploadId = typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`
      const attachments = files.length > 0
        ? await uploadReportAttachments(uploadId, files)
        : []
      await createReport(parsed.data, machine.name, actor, attachments)
      toast.success("Laporan teknik berhasil dibuat.")
      onOpenChange(false)
      setValues({
        tanggalKejadian: nowForInput(),
        line: machine.line,
        area: machine.area,
        machineId: "",
        kategori: "mekanik",
        prioritas: "medium",
        deskripsi: "",
        tindakanSementara: "",
        teknisiNama: "",
        downtimeMenit: 0,
      })
    } catch (error) {
      console.error(error)
      toast.error(error instanceof Error ? error.message : "Gagal membuat laporan.")
    } finally {
      setSaving(false)
    }
  }

  function selectMachine(machineId: string) {
    const machine = machines.find((item) => item.id === machineId)
    setValues((current) => ({
      ...current,
      machineId,
      line: machine?.line ?? current.line,
      area: machine?.area ?? current.area,
    }))
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Laporan Kerusakan Baru</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label>Tanggal dan jam kejadian</Label>
            <DateTime24Input value={values.tanggalKejadian} onChange={(value) => setValues({ ...values, tanggalKejadian: value })} />
          </div>
          <div className="space-y-2">
            <Label>Mesin</Label>
            <Select value={values.machineId} onValueChange={selectMachine}>
              <SelectTrigger><SelectValue placeholder="Pilih mesin" /></SelectTrigger>
              <SelectContent>{machines.filter((item) => item.active).map((item) => <SelectItem key={item.id} value={item.id}>{item.code} - {item.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-2"><Label>Line</Label><Input value={values.line} onChange={(event) => setValues({ ...values, line: event.target.value })} /></div>
          <div className="space-y-2"><Label>Area</Label><Input value={values.area} onChange={(event) => setValues({ ...values, area: event.target.value })} /></div>
          <div className="space-y-2">
            <Label>Kategori</Label>
            <Select value={values.kategori} onValueChange={(value) => setValues({ ...values, kategori: value as LaporanTeknikFormValues["kategori"] })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{KERUSAKAN_CATEGORIES.map((value) => <SelectItem key={value} value={value}>{CATEGORY_LABELS[value]}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Prioritas</Label>
            <Select value={values.prioritas} onValueChange={(value) => setValues({ ...values, prioritas: value as LaporanTeknikFormValues["prioritas"] })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{LAPORAN_PRIORITIES.map((value) => <SelectItem key={value} value={value}>{PRIORITY_LABELS[value]}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-2 md:col-span-2"><Label>Deskripsi kerusakan</Label><Textarea rows={4} value={values.deskripsi} onChange={(event) => setValues({ ...values, deskripsi: event.target.value })} /></div>
          <div className="space-y-2 md:col-span-2"><Label>Tindakan sementara</Label><Textarea rows={3} value={values.tindakanSementara} onChange={(event) => setValues({ ...values, tindakanSementara: event.target.value })} /></div>
          <div className="space-y-2"><Label>Teknisi penanganan</Label><Input value={values.teknisiNama} onChange={(event) => setValues({ ...values, teknisiNama: event.target.value })} /></div>
          <div className="space-y-2"><Label>Downtime (menit)</Label><Input type="number" min={0} max={10080} value={values.downtimeMenit} onChange={(event) => setValues({ ...values, downtimeMenit: Number(event.target.value) })} /></div>
          <div className="space-y-2 md:col-span-2">
            <Label>Foto kerusakan</Label>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" asChild><label className="cursor-pointer"><Camera className="mr-2 h-4 w-4" />Ambil Foto<input className="hidden" type="file" accept="image/*" capture="environment" onChange={(event) => setFiles(Array.from(event.target.files ?? []))} /></label></Button>
              <Button type="button" variant="outline" asChild><label className="cursor-pointer"><Upload className="mr-2 h-4 w-4" />Pilih Foto<input className="hidden" type="file" accept="image/*" multiple onChange={(event) => setFiles(Array.from(event.target.files ?? []))} /></label></Button>
            </div>
            {files.length > 0 && <p className="text-xs text-muted-foreground">{files.length} foto dipilih</p>}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Batal</Button>
          <Button onClick={submit} disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Simpan Laporan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
