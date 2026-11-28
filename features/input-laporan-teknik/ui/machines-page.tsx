"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ArrowLeft, Pencil, Plus, Trash2 } from "lucide-react"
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

import { createMachine, deleteMachine, subscribeMachines, updateMachine } from "../data/machines-firestore"
import type { Machine } from "../model/types"

export function MachinesPage() {
  const [machines, setMachines] = useState<Machine[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Machine | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)

  const [form, setForm] = useState({
    code: "",
    name: "",
    line: "",
    area: "",
    active: true,
  })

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
      setForm({
        code: editing.code,
        name: editing.name,
        line: editing.line,
        area: editing.area,
        active: editing.active,
      })
    } else {
      setForm({ code: "", name: "", line: "", area: "", active: true })
    }
  }, [editing])

  function openCreate() {
    setEditing(null)
    setOpen(true)
  }

  function openEdit(machine: Machine) {
    setEditing(machine)
    setOpen(true)
  }

  async function handleSave(event: React.FormEvent) {
    event.preventDefault()
    setSaving(true)
    try {
      if (editing) {
        await updateMachine(editing.id, {
          code: form.code.trim(),
          name: form.name.trim(),
          line: form.line.trim(),
          area: form.area.trim(),
          active: form.active,
        })
        toast.success("Data mesin diperbarui.")
      } else {
        await createMachine({
          code: form.code.trim(),
          name: form.name.trim(),
          line: form.line.trim(),
          area: form.area.trim(),
          active: form.active,
        })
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
              Kelola daftar mesin produksi yang tersedia untuk pelaporan teknis.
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

      {loading ? (
        <div className="h-64 flex items-center justify-center text-muted-foreground">Memuat data mesin...</div>
      ) : (
        <div className="rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-20">Kode</TableHead>
                <TableHead>Nama Mesin</TableHead>
                <TableHead className="w-40">Line</TableHead>
                <TableHead className="w-40">Area</TableHead>
                <TableHead className="w-16">Aktif</TableHead>
                <TableHead className="text-right w-24">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {machines.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-12 text-center text-sm text-muted-foreground">
                    Belum ada data mesin. Tekan &quot;Tambah Mesin&quot; untuk menambahkan.
                  </TableCell>
                </TableRow>
              )}
              {machines.map((machine) => (
                <TableRow key={machine.id} className="transition-colors hover:bg-muted/50">
                  <TableCell className="whitespace-nowrap font-mono text-sm">{machine.code}</TableCell>
                  <TableCell className="whitespace-nowrap font-medium">{machine.name}</TableCell>
                  <TableCell className="whitespace-nowrap text-sm">{machine.line || "-"}</TableCell>
                  <TableCell className="whitespace-nowrap text-sm">{machine.area || "-"}</TableCell>
                  <TableCell className="whitespace-nowrap text-sm">
                    <Badge variant={machine.active ? "default" : "secondary"}>
                      {machine.active ? "Aktif" : "Tidak Aktif"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => openEdit(machine)}
                      disabled={deleting === machine.id}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="icon"
                      onClick={() => handleDelete(machine)}
                      disabled={deleting === machine.id}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Mesin" : "Tambah Mesin"}</DialogTitle>
            <DialogDescription>
              Isi data mesin produksi untuk digunakan dalam pelaporan teknis.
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
                  placeholder="Contoh: MG-01"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="machine-name">Nama Mesin</Label>
                <Input
                  id="machine-name"
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  placeholder="Contoh: Giling Gula"
                  required
                />
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="machine-line">Line</Label>
                <Input
                  id="machine-line"
                  value={form.line}
                  onChange={(event) => setForm({ ...form, line: event.target.value })}
                  placeholder="Contoh: Line 09"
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
            </div>
            <div className="space-y-2">
              <Label htmlFor="machine-active">Status</Label>
              <Select
                value={form.active ? "true" : "false"}
                onValueChange={(value) => setForm({ ...form, active: value === "true" })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pilih status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="true">Aktif</SelectItem>
                  <SelectItem value="false">Tidak Aktif</SelectItem>
                </SelectContent>
              </Select>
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
