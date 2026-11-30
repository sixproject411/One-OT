"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { ArrowLeft, Eye, FileText, Pencil, Plus, Search, Trash2, Wrench } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"

import { createMachine, deleteMachine, subscribeMachines, updateMachine } from "../data/machines-firestore"
import type { Machine, MachineComponentPart } from "../model/types"

const EMPTY_COMPONENT: MachineComponentPart = {
  partArea: "",
  sparePart: "",
  maintenanceNotes: "",
}

interface MachineFormState {
  code: string
  name: string
  line: string
  area: string
  active: boolean
  specifications: string
  notes: string
  components: MachineComponentPart[]
}

function emptyForm(): MachineFormState {
  return {
    code: "",
    name: "",
    line: "",
    area: "",
    active: true,
    specifications: "",
    notes: "",
    components: [{ ...EMPTY_COMPONENT }],
  }
}

function machineToForm(machine: Machine): MachineFormState {
  const existingComponents = Array.isArray(machine.components) && machine.components.length > 0
    ? machine.components.map((item) => ({
        partArea: item.partArea ?? "",
        sparePart: item.sparePart ?? "",
        maintenanceNotes: item.maintenanceNotes ?? "",
      }))
    : [{ ...EMPTY_COMPONENT }]

  return {
    code: machine.code,
    name: machine.name,
    line: machine.line,
    area: machine.area,
    active: machine.active,
    specifications: machine.specifications ?? "",
    notes: machine.notes ?? "",
    components: existingComponents,
  }
}

export function MachinesPage() {
  const [machines, setMachines] = useState<Machine[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Machine | null>(null)
  const [selected, setSelected] = useState<Machine | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)

  const [form, setForm] = useState<MachineFormState>(emptyForm)

  useEffect(() => {
    const unsub = subscribeMachines(
      (data) => {
        setMachines(data)
        setLoading(false)
      },
      (err) => {
        console.error(err)
        setError(err instanceof Error ? err.message : "Gagal memuat data mesin.")
        setLoading(false)
      }
    )
    return () => unsub()
  }, [])

  useEffect(() => {
    if (editing) {
      setForm(machineToForm(editing))
    } else {
      setForm(emptyForm())
    }
  }, [editing])

  const filteredMachines = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    if (!keyword) return machines

    return machines.filter((machine) => {
      const componentText = (machine.components ?? [])
        .map((item) => `${item.partArea} ${item.sparePart} ${item.maintenanceNotes ?? ""}`)
        .join(" ")
      return [
        machine.code,
        machine.name,
        machine.line,
        machine.area,
        machine.specifications ?? "",
        machine.notes ?? "",
        componentText,
      ].some((field) => field.toLowerCase().includes(keyword))
    })
  }, [machines, search])

  const activeSelected = useMemo(
    () => (selected ? machines.find((item) => item.id === selected.id) ?? selected : null),
    [machines, selected]
  )

  function openCreate() {
    setEditing(null)
    setForm(emptyForm())
    setOpen(true)
  }

  function openEdit(machine: Machine) {
    setEditing(machine)
    setForm(machineToForm(machine))
    setOpen(true)
  }

  function addComponentRow() {
    setForm((current) => ({
      ...current,
      components: [...current.components, { ...EMPTY_COMPONENT }],
    }))
  }

  function updateComponentRow(index: number, field: keyof MachineComponentPart, value: string) {
    setForm((current) => ({
      ...current,
      components: current.components.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item
      ),
    }))
  }

  function removeComponentRow(index: number) {
    setForm((current) => ({
      ...current,
      components: current.components.length === 1
        ? [{ ...EMPTY_COMPONENT }]
        : current.components.filter((_, itemIndex) => itemIndex !== index),
    }))
  }

  async function handleSave(event: React.FormEvent) {
    event.preventDefault()
    setSaving(true)
    try {
      const cleanedComponents: MachineComponentPart[] = form.components
        .map((item) => ({
          partArea: item.partArea.trim(),
          sparePart: item.sparePart.trim(),
          maintenanceNotes: item.maintenanceNotes?.trim() || "",
        }))
        .filter((item) => item.partArea || item.sparePart || item.maintenanceNotes)

      const payload = {
        code: form.code.trim(),
        name: form.name.trim(),
        line: form.line.trim(),
        area: form.area.trim(),
        active: form.active,
        specifications: form.specifications.trim(),
        notes: form.notes.trim(),
        components: cleanedComponents,
      }

      if (editing) {
        await updateMachine(editing.id, payload)
        toast.success("Data mesin diperbarui.")
      } else {
        await createMachine(payload)
        toast.success("Data mesin ditambahkan.")
      }
      setOpen(false)
    } catch (saveError) {
      console.error(saveError)
      toast.error("Gagal menyimpan data mesin.")
    } finally {
      setSaving(false)
      setEditing(null)
    }
  }

  async function handleDelete(machine: Machine) {
    if (!window.confirm(`Hapus mesin "${machine.name}"?`)) return
    setDeleting(machine.id)
    try {
      await deleteMachine(machine.id)
      if (selected?.id === machine.id) setSelected(null)
      toast.success("Data mesin dihapus.")
    } catch (deleteError) {
      console.error(deleteError)
      toast.error("Gagal menghapus data mesin.")
    } finally {
      setDeleting(null)
    }
  }

  return (
    <div className="min-h-screen space-y-6 px-4 pb-12 pt-6 sm:px-6 lg:px-10">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex items-start gap-3">
          <Button variant="ghost" size="icon" asChild className="mt-1 shrink-0">
            <Link href="/projects/input-laporan-teknik/riwayat-mesin" aria-label="Kembali ke Riwayat Mesin">
              <ArrowLeft className="h-5 w-5" />
            </Link>
          </Button>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-muted-foreground">Input Laporan Teknik</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Data Mesin</h1>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              Informasi dasar, spesifikasi, catatan penting, serta daftar bagian &amp; kebutuhan spare part tiap mesin sebagai panduan maintenance.
            </p>
          </div>
        </div>
        <Button type="button" onClick={openCreate} disabled={loading} className="gap-2 shadow-sm">
          <Plus className="h-4 w-4" />
          Tambah Mesin
        </Button>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          {error}
        </div>
      )}

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Cari nama mesin, kode, spesifikasi, atau spare part..."
          className="pl-9"
        />
      </div>

      {loading ? (
        <div className="flex h-64 items-center justify-center text-muted-foreground">Memuat data mesin...</div>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-24">Kode</TableHead>
                <TableHead>Nama Mesin</TableHead>
                <TableHead className="w-40">Line / Area</TableHead>
                <TableHead className="min-w-[200px]">Spesifikasi</TableHead>
                <TableHead className="min-w-[180px]">Bagian &amp; Spare Part</TableHead>
                <TableHead className="w-24">Status</TableHead>
                <TableHead className="w-32 text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredMachines.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="py-12 text-center text-sm text-muted-foreground">
                    {machines.length === 0
                      ? 'Belum ada data mesin. Tekan "Tambah Mesin" untuk menambahkan.'
                      : "Tidak ada mesin yang cocok dengan pencarian."}
                  </TableCell>
                </TableRow>
              )}
              {filteredMachines.map((machine) => {
                const components = machine.components ?? []
                return (
                  <TableRow key={machine.id} className="transition-colors hover:bg-muted/50">
                    <TableCell className="whitespace-nowrap font-mono text-sm">{machine.code || "-"}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelected(machine)}
                        className="text-left font-medium hover:text-primary hover:underline"
                      >
                        {machine.name}
                      </button>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm">
                      <p>{machine.line || "-"}</p>
                      {machine.area && <p className="text-xs text-muted-foreground">{machine.area}</p>}
                    </TableCell>
                    <TableCell>
                      <p className="line-clamp-2 max-w-xs text-sm text-muted-foreground">
                        {machine.specifications || "-"}
                      </p>
                    </TableCell>
                    <TableCell>
                      {components.length === 0 ? (
                        <span className="text-xs text-muted-foreground">-</span>
                      ) : (
                        <div className="space-y-1">
                          <Badge variant="outline" className="text-[11px]">
                            {components.length} bagian
                          </Badge>
                          <p className="line-clamp-1 max-w-xs text-xs text-muted-foreground">
                            {components.map((item) => item.partArea || item.sparePart).filter(Boolean).join(", ")}
                          </p>
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm">
                      <Badge variant={machine.active ? "default" : "secondary"}>
                        {machine.active ? "Aktif" : "Tidak Aktif"}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setSelected(machine)}
                        aria-label={`Lihat detail ${machine.name}`}
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => openEdit(machine)}
                        disabled={deleting === machine.id}
                        aria-label={`Edit ${machine.name}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        size="icon"
                        onClick={() => handleDelete(machine)}
                        disabled={deleting === machine.id}
                        aria-label={`Hapus ${machine.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <Sheet open={Boolean(activeSelected)} onOpenChange={(isOpen) => !isOpen && setSelected(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          {activeSelected && (
            <>
              <SheetHeader className="border-b pb-4">
                <div className="flex items-start justify-between gap-3 pr-6">
                  <div>
                    <SheetTitle className="text-xl">{activeSelected.name}</SheetTitle>
                    <SheetDescription className="mt-1">
                      {activeSelected.code ? `Kode: ${activeSelected.code} · ` : ""}
                      {activeSelected.line || "Tanpa line"}
                      {activeSelected.area ? ` / ${activeSelected.area}` : ""}
                    </SheetDescription>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-1.5"
                    onClick={() => openEdit(activeSelected)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                </div>
              </SheetHeader>

              <div className="mt-5 space-y-5">
                <section className="space-y-2 rounded-xl border bg-card p-4">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-muted-foreground" />
                    <h3 className="text-sm font-semibold">Spesifikasi Mesin</h3>
                  </div>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                    {activeSelected.specifications || "Belum ada spesifikasi yang dicatat."}
                  </p>
                </section>

                {activeSelected.notes && (
                  <section className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/50 p-4">
                    <h3 className="text-sm font-semibold text-amber-900">Catatan Penting</h3>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-amber-950/80">
                      {activeSelected.notes}
                    </p>
                  </section>
                )}

                <section className="space-y-3 rounded-xl border bg-card p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Wrench className="h-4 w-4 text-muted-foreground" />
                      <h3 className="text-sm font-semibold">Bagian Mesin &amp; Kebutuhan Spare Part</h3>
                    </div>
                    <Badge variant="outline" className="text-[11px]">
                      {(activeSelected.components ?? []).length} bagian
                    </Badge>
                  </div>
                  {(activeSelected.components ?? []).length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Belum ada daftar bagian &amp; spare part. Klik Edit untuk menambahkan.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {(activeSelected.components ?? []).map((item, index) => (
                        <div key={`${item.partArea}-${index}`} className="rounded-lg border bg-muted/20 p-3 text-sm">
                          <p className="font-semibold text-foreground">
                            {item.partArea || `Bagian #${index + 1}`}
                          </p>
                          <p className="mt-1 text-muted-foreground">
                            <span className="font-medium text-foreground">Spare Part:</span>{" "}
                            {item.sparePart || "-"}
                          </p>
                          {item.maintenanceNotes && (
                            <p className="mt-1 text-xs text-muted-foreground">
                              <span className="font-medium text-foreground">Catatan Maintenance:</span>{" "}
                              {item.maintenanceNotes}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Mesin" : "Tambah Mesin"}</DialogTitle>
            <DialogDescription>
              Isi informasi dasar, spesifikasi, catatan penting, serta daftar bagian &amp; spare part mesin untuk panduan maintenance.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="machine-code">Kode Mesin</Label>
                <Input
                  id="machine-code"
                  value={form.code}
                  onChange={(event) => setForm({ ...form, code: event.target.value })}
                  placeholder="Contoh: OVN-01"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="machine-name">Nama Mesin</Label>
                <Input
                  id="machine-name"
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  placeholder="Contoh: Mesin Oven"
                  required
                />
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="machine-line">Line</Label>
                <Input
                  id="machine-line"
                  value={form.line}
                  onChange={(event) => setForm({ ...form, line: event.target.value })}
                  placeholder="Contoh: Line 18"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="machine-area">Area</Label>
                <Input
                  id="machine-area"
                  value={form.area}
                  onChange={(event) => setForm({ ...form, area: event.target.value })}
                  placeholder="Contoh: Produksi"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="machine-active">Status</Label>
                <Select
                  value={form.active ? "true" : "false"}
                  onValueChange={(value) => setForm({ ...form, active: value === "true" })}
                >
                  <SelectTrigger id="machine-active" className="w-full">
                    <SelectValue placeholder="Pilih status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="true">Aktif</SelectItem>
                    <SelectItem value="false">Tidak Aktif</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="machine-specifications">Spesifikasi Mesin</Label>
              <Textarea
                id="machine-specifications"
                rows={3}
                value={form.specifications}
                onChange={(event) => setForm({ ...form, specifications: event.target.value })}
                placeholder="Contoh: Kapasitas, merek/tipe, daya motor, tegangan, temperatur kerja, dll."
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="machine-notes">Catatan Penting (opsional)</Label>
              <Textarea
                id="machine-notes"
                rows={2}
                value={form.notes}
                onChange={(event) => setForm({ ...form, notes: event.target.value })}
                placeholder="Catatan khusus yang tidak boleh hilang saat maintenance/operasional..."
              />
            </div>

            <div className="space-y-3 rounded-xl border bg-muted/10 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Wrench className="h-4 w-4 text-muted-foreground" />
                  <Label>Bagian Mesin &amp; Kebutuhan Spare Part</Label>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addComponentRow}
                  className="gap-1.5"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah bagian
                </Button>
              </div>
              <div className="space-y-3">
                {form.components.map((item, index) => (
                  <div key={index} className="space-y-2 rounded-lg border bg-background p-3">
                    <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                      <div className="space-y-1">
                        <Label htmlFor={`part-area-${index}`} className="text-xs">Bagian / Komponen</Label>
                        <Input
                          id={`part-area-${index}`}
                          value={item.partArea}
                          onChange={(event) => updateComponentRow(index, "partArea", event.target.value)}
                          placeholder="Contoh: Bagian A (Conveyor)"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor={`part-spare-${index}`} className="text-xs">Spare Part yang Digunakan</Label>
                        <Input
                          id={`part-spare-${index}`}
                          value={item.sparePart}
                          onChange={(event) => updateComponentRow(index, "sparePart", event.target.value)}
                          placeholder="Contoh: Bearing 6204, Belt A42"
                        />
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="sm:mt-5"
                        onClick={() => removeComponentRow(index)}
                        aria-label={`Hapus bagian ${index + 1}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`part-notes-${index}`} className="text-xs">Catatan Maintenance (opsional)</Label>
                      <Input
                        id={`part-notes-${index}`}
                        value={item.maintenanceNotes ?? ""}
                        onChange={(event) => updateComponentRow(index, "maintenanceNotes", event.target.value)}
                        placeholder="Contoh: Cek kelonggaran & lumasi tiap 1 bulan"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Menyimpan..." : editing ? "Simpan Perubahan" : "Simpan Mesin"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
